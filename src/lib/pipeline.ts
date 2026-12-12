import { ask, emptyUsage } from "./claude";
import { createClients } from "./clients";
import { buildOutreach } from "./outreach";
import { loadPages, renderDocuments, type PagesByDoc } from "./pdf";
import { auditPrompt, commentsPrompt, profilePrompt, SYSTEM } from "./prompts";
import { DOC_TITLES, getProject } from "./projects";
import { runResearch } from "./research";
import { newRun, saveRun } from "./store";
import {
  AuditResult,
  CommentsResult,
  PARTIES,
  Profile,
  TRIBAL_QUESTIONS,
  type Run,
  type StageId,
  type StoredCoordination,
  type StoredFinding,
  type StoredTribalReview,
} from "./types";
import { isVerified, verifyCitation, verifyReg } from "./verify";

const now = () => new Date().toISOString();

async function log(run: Run, stage: StageId | "run", message: string) {
  run.log.push({ t: now(), stage, message });
  await saveRun(run);
}

async function stage<T>(run: Run, id: StageId, fn: () => Promise<{ value: T; detail: string }>): Promise<T> {
  const st = run.stages.find((s) => s.id === id)!;
  st.status = "running";
  st.startedAt = now();
  await saveRun(run);
  try {
    const { value, detail } = await fn();
    st.status = "done";
    st.detail = detail;
    st.endedAt = now();
    await saveRun(run);
    return value;
  } catch (err) {
    st.status = "error";
    st.detail = (err as Error).message;
    st.endedAt = now();
    run.status = "error";
    run.error = (err as Error).message;
    await saveRun(run);
    throw err;
  }
}

/** Create a run and start it in the background. Returns immediately with the run id. */
export async function startReview(projectId: string): Promise<string> {
  const { model } = createClients();
  const run = newRun(projectId, model);
  run.usage = emptyUsage();
  await saveRun(run);
  void executeReview(run).catch(() => {
    /* failure is recorded on the run */
  });
  return run.id;
}

/** Run the whole review and resolve with the finished run (used by CLI and tests). */
export async function runReview(projectId: string): Promise<Run> {
  const { model } = createClients();
  const run = newRun(projectId, model);
  run.usage = emptyUsage();
  await saveRun(run);
  await executeReview(run);
  return run;
}

async function executeReview(run: Run): Promise<void> {
  const project = getProject(run.projectId);
  if (!project) throw new Error(`Unknown project ${run.projectId}`);
  const { anthropic, tavily, model } = createClients();
  const usage = run.usage!;

  // 1. Extract
  const pages = await stage<PagesByDoc>(run, "extract", async () => {
    const p = await loadPages(project);
    run.pageCounts = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v?.length ?? 0]));
    const total = Object.values(run.pageCounts).reduce((a, b) => a + b, 0);
    await log(run, "extract", `Extracted ${total} pages from ${Object.keys(p).length} documents`);
    return { value: p, detail: `${total} pages from ${Object.keys(p).length} documents` };
  });
  const docsText = renderDocuments(pages, DOC_TITLES);

  // 2. Profile
  const profile = await stage<Profile>(run, "profile", async () => {
    const head: PagesByDoc = {
      IS: pages.IS?.slice(0, 3),
      APP_A: pages.APP_A?.slice(0, 12),
    };
    const out = await ask({
      client: anthropic,
      model,
      system: SYSTEM,
      stableContext: renderDocuments(head, DOC_TITLES),
      prompt: profilePrompt(),
      schema: Profile,
      effort: "low",
      maxTokens: 12000,
      usage,
      label: "profile",
    });
    run.profile = out;
    await log(run, "profile", `${out.projectName}: ${out.units ?? "?"} units, ${out.acres ?? "?"} acres, case ${out.caseNumber}`);
    return { value: out, detail: `${out.caseNumber}, ${out.units ?? "?"} units, ${out.acres ?? "?"} acres` };
  });

  // 3. Research (Tavily)
  const research = await stage(run, "research", async () => {
    let last = 0;
    const r = await runResearch(tavily, profile, (m) => {
      if (Date.now() - last > 400) {
        last = Date.now();
        void log(run, "research", m);
      }
    });
    run.research = r.sources;
    run.contacts = r.contacts;
    const kinds = new Set(r.sources.map((s) => s.kind)).size;
    await log(run, "research", `${r.sources.length} official sources across ${kinds} source types`);
    for (const w of r.warnings) await log(run, "research", `Warning: ${w}`);
    return { value: r, detail: `${r.sources.length} official sources, ${r.contacts.filter((c) => c.email).length} contacts` };
  });

  // 4. Audit
  const audit = await stage(run, "audit", async () => {
    await log(run, "audit", `Claude (${model}) is reading ${Object.values(pages).reduce((n, p) => n + (p?.length ?? 0), 0)} pages against ${research.sources.length} official sources`);
    let nFindings = 0;
    let nRows = 0;
    const raw = await ask({
      client: anthropic,
      model,
      system: SYSTEM,
      stableContext: docsText,
      onText: (snap) => {
        const f = (snap.match(/"priority"/g) ?? []).length;
        const c = (snap.match(/"nextAction"/g) ?? []).length;
        if (f > nFindings) {
          nFindings = f;
          void log(run, "audit", `Finding ${f} drafted`);
        }
        if (c > nRows) {
          nRows = c;
          void log(run, "audit", `Agency coordination: ${c} of 6 parties assessed`);
        }
      },
      prompt: auditPrompt(profile, research.sources),
      schema: AuditResult,
      effort: (process.env.AUDIT_EFFORT as "low" | "medium" | "high" | undefined) ?? "medium",
      maxTokens: 48000,
      usage,
      label: "audit",
    });

    // Traceability: verify every quote; drop findings with no verified document evidence.
    const findings: StoredFinding[] = [];
    let dropped = 0;
    for (const f of raw.findings) {
      // Keep the most decisive passages: verified first, at most 6 per finding.
      const evidence = f.evidence
        .map((c) => verifyCitation(c, pages))
        .sort((a, b) => Number(isVerified(b)) - Number(isVerified(a)))
        .slice(0, 6);
      const regulatory = f.regulatory.map((c) => verifyReg(c, research.sources));
      if (!evidence.some(isVerified)) {
        dropped += 1;
        await log(run, "audit", `Dropped finding "${f.title}": no document quote could be verified`);
        continue;
      }
      findings.push({ ...f, evidence, regulatory });
    }

    const coordination: StoredCoordination[] = PARTIES.map((party) => {
      const row = raw.coordination.find((c) => c.party === party);
      if (!row) {
        return {
          party,
          status: "unverified" as const,
          reason: "The audit did not return an assessment for this party.",
          evidence: [],
          authority: [],
          nextAction: "Reviewer to assess manually.",
        };
      }
      return {
        ...row,
        evidence: row.evidence.map((c) => verifyCitation(c, pages)),
        authority: row.authority.map((c) => verifyReg(c, research.sources)),
      };
    });

    const vc = (c: (typeof raw.findings)[number]["evidence"][number]) => verifyCitation(c, pages);
    const vr = (c: (typeof raw.findings)[number]["regulatory"][number]) => verifyReg(c, research.sources);
    const tribalReview: StoredTribalReview = {
      answers: TRIBAL_QUESTIONS.map((q) => {
        const a = raw.tribalReview.answers.find((x) => x.id === q.id);
        return a
          ? { ...a, question: q.text, evidence: a.evidence.slice(0, 4).map(vc), authority: a.authority.map(vr) }
          : { id: q.id, question: q.text, answer: "Not assessed by the audit.", state: "not_documented" as const, evidence: [], authority: [] };
      }),
      task: {
        ...raw.tribalReview.task,
        supportingEvidence: raw.tribalReview.task.supportingEvidence.slice(0, 4).map(vc),
        authority: raw.tribalReview.task.authority.map(vr),
      },
    };

    run.findings = findings;
    run.coordination = coordination;
    run.tribalReview = tribalReview;
    run.limitations = raw.limitations;
    await log(run, "audit", `${findings.length} findings with verified citations (${dropped} dropped), ${coordination.length} coordination rows`);
    return { value: raw, detail: `${findings.length} findings, ${coordination.length} coordination rows` };
  });

  // 5. Comments and outreach drafts
  await stage(run, "comments", async () => {
    const storedAudit: AuditResult = {
      findings: run.findings!.map((f) => ({
        ...f,
        evidence: f.evidence.filter(isVerified).map(({ doc, page, quote }) => ({ doc, page, quote })),
        regulatory: f.regulatory.filter((r) => r.verification === "exact").map(({ sourceId, quote }) => ({ sourceId, quote })),
      })),
      coordination: run.coordination!.map((c) => ({
        ...c,
        evidence: c.evidence.filter(isVerified).map(({ doc, page, quote }) => ({ doc, page, quote })),
        authority: c.authority.filter((r) => r.verification === "exact").map(({ sourceId, quote }) => ({ sourceId, quote })),
      })),
      tribalReview: audit.tribalReview,
      limitations: audit.limitations,
    };

    let nComments = 0;
    let nEmails = 0;
    const out = await ask({
      client: anthropic,
      model,
      system: SYSTEM,
      onText: (snap) => {
        const n = (snap.match(/"draftText"/g) ?? []).length;
        if (n > nComments) {
          nComments = n;
          void log(run, "comments", `Draft comment ${n} written`);
        }
        const e = (snap.match(/"subject"/g) ?? []).length;
        if (e > 0 && e !== nEmails) {
          nEmails = e;
          void log(run, "comments", `Outreach email ${e} drafted`);
        }
      },
      prompt: commentsPrompt(profile, storedAudit),
      schema: CommentsResult,
      effort: "low",
      maxTokens: 24000,
      usage,
      label: "comments",
    });

    const validIds = new Set(run.findings!.map((f) => f.id));
    run.comments = out.comments
      .filter((c) => validIds.has(c.findingId))
      .map((c, i) => ({
        id: `C${i + 1}`,
        number: i + 1,
        findingId: c.findingId,
        draftText: c.draftText,
        reviewerStatus: "pending" as const,
      }));
    run.internalTasks = out.internalTasks.map((t, i) => ({ id: `T${i + 1}`, ...t }));
    const { kept, dropped } = buildOutreach(out.outreach, run.contacts);
    run.outreach = kept;
    for (const d of dropped) await log(run, "comments", `Outreach draft blocked by guardrail: ${d}`);
    await log(run, "comments", `${run.comments.length} draft comments, ${run.internalTasks.length} internal tasks, ${kept.length} outreach drafts`);
    return {
      value: out,
      detail: `${run.comments.length} comments, ${run.internalTasks.length} tasks, ${kept.length} outreach drafts`,
    };
  });

  run.status = "complete";
  await log(run, "run", `Complete. ${usage.calls} Claude calls, ${usage.inputTokens + usage.cacheReadTokens} input tokens (${usage.cacheReadTokens} cached), ${usage.outputTokens} output tokens`);
}
