// End-to-end test for the review workflow.
//   npx tsx scripts/e2e.ts                 run the pipeline in-process (real Claude + Tavily) and assert
//   npx tsx scripts/e2e.ts --run <id>      re-assert an existing run (no API cost)
//   npx tsx scripts/e2e.ts --http <url>    drive a running Next server: UI pages, SSE, API, outbox, exports
import { loadRun } from "../src/lib/store";
import { runReview } from "../src/lib/pipeline";
import { checkOutbound, sendOutreach } from "../src/lib/outreach";
import { commentsCsv, reportMarkdown } from "../src/lib/report";
import { PARTIES, type Run } from "../src/lib/types";
import { isVerified } from "../src/lib/verify";

type Check = { name: string; ok: boolean; detail?: string };
const checks: Check[] = [];
const check = (name: string, ok: boolean, detail?: string) => checks.push({ name, ok, detail });

const args = process.argv.slice(2);
const arg = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);

function assertRun(run: Run) {
  check("run completed", run.status === "complete", run.error);
  check("all 5 stages done", run.stages.length === 5 && run.stages.every((s) => s.status === "done"));

  // Research: separate source types, official domains only.
  const kinds = new Set((run.research ?? []).map((s) => s.kind));
  check("research has statute + regulation + municipal code + agency guidance", ["statute", "regulation", "municipal_code", "agency_guidance"].every((k) => kinds.has(k as never)), [...kinds].join(","));
  const allowed = /(leginfo\.legislature\.ca\.gov|nahc\.ca\.gov|lci\.ca\.gov|opr\.ca\.gov|resources\.ca\.gov|riversideca\.gov|waterboards\.ca\.gov|wildlife\.ca\.gov|aqmd\.gov|^local$)/;
  check("every source is on an allow-listed official domain", (run.research ?? []).every((s) => allowed.test(s.domain)));

  // Traceability.
  const findings = run.findings ?? [];
  check("at least 3 findings", findings.length >= 3, String(findings.length));
  check("every finding has >=1 verified document citation", findings.every((f) => f.evidence.some(isVerified)));
  check("no finding cites more than 6 passages", findings.every((f) => f.evidence.length <= 6), findings.map((f) => f.evidence.length).join(","));
  const verifiedRatio = findings.flatMap((f) => f.evidence).filter(isVerified).length / Math.max(1, findings.flatMap((f) => f.evidence).length);
  check("citation verification rate >= 90%", verifiedRatio >= 0.9, `${(verifiedRatio * 100).toFixed(0)}%`);
  check("a regulatory citation was verified against a source", findings.some((f) => f.regulatory.some((r) => r.verification === "exact")));

  // Headline: a genuine cross-document discrepancy, with page citations in 2+ documents.
  const cross = findings.filter((f) => new Set(f.evidence.filter(isVerified).map((e) => e.doc)).size >= 2);
  check("a cross-document discrepancy is cited in 2+ documents", cross.length >= 1, cross.map((f) => f.title).join(" | "));
  const tribal = findings.find((f) => /tribal|AB ?52/i.test(`${f.title} ${f.description}`) && f.evidence.some((e) => e.doc === "IS" && isVerified(e)));
  check("AB 52 consultation inconsistency identified with verified IS citation", !!tribal, tribal?.title);
  check("case-number mismatch PR-2020 vs PR-2021 identified", findings.some((f) => /PR-2020-001114/.test(f.description) && /PR-2021-001114/.test(f.description)));

  // Coordination matrix.
  const rows = run.coordination ?? [];
  check("coordination matrix has exactly the 6 parties", rows.length === 6 && PARTIES.every((p) => rows.some((r) => r.party === p)));
  check("every coordination row has a next action", rows.every((r) => r.nextAction.trim().length > 10));
  const tribalRow = rows.find((r) => r.party === "Tribal consultation (AB 52)");
  check("tribal row exists, has evidence, and no tool outreach", !!tribalRow && tribalRow.evidence.length > 0 && !(run.outreach ?? []).some((o) => o.party === tribalRow.party));
  check("tribal next action is an internal task (no direct tribe contact)", !!tribalRow && !/\b(email|send|contact) (the )?(tribe|tribes|tribal)/i.test(tribalRow.nextAction), tribalRow?.nextAction.slice(0, 120));
  check("internal AB 52 task drafted for the City reviewer", (run.internalTasks ?? []).some((t) => t.party === "Tribal consultation (AB 52)"));

  // Tribal consultation review pathway (demo screen 4).
  const tr = run.tribalReview;
  const ids = ["tcr_in_is", "ab52_evidence", "status_documented", "mitigation_followup", "verify_with_lead_agency"];
  check("tribal pathway has the 5 questions in order", !!tr && tr.answers.map((a) => a.id).join() === ids.join());
  check("tribal answers cite verified document evidence", !!tr && tr.answers.filter((a) => a.evidence.some(isVerified)).length >= 3, tr?.answers.map((a) => `${a.id}:${a.evidence.filter(isVerified).length}`).join(" "));
  check("consultation status is NOT reported as fully documented", !!tr && tr.answers.find((a) => a.id === "status_documented")?.state !== "documented", tr?.answers.find((a) => a.id === "status_documented")?.state);
  check("tribal task: lead agency is responsible party", !!tr && /riverside|lead agency/i.test(tr.task.responsibleParty), tr?.task.responsibleParty);
  check("tribal task has trigger, evidence, status and next action", !!tr && tr.task.triggeringRequirement.length > 20 && tr.task.supportingEvidence.some(isVerified) && tr.task.currentStatus.length > 10 && tr.task.recommendedNextAction.length > 20);
  const tribalText = tr ? JSON.stringify(tr) : "";
  check("tribal pathway never says consultation is complete or tells anyone to contact tribes", !!tr && !/(consultation (is|has been) (complete|concluded)|contact (the |each |all )?(tribe|tribes))/i.test(tr.task.recommendedNextAction.replace(/(make )?no (statement|claim)[^.]*\./gi, "").replace(/(do not|don't|never|until)[^.]*\./gi, "")) && tribalText.length > 0);

  // Comments + outreach.
  check("draft comments generated", (run.comments ?? []).length >= 3, String(run.comments?.length));
  check("a draft comment asks to reconcile the case number", (run.comments ?? []).some((c) => /case number|PR-20(20|21)-001114/i.test(c.draftText)));
  check("comments all pending reviewer status", (run.comments ?? []).every((c) => c.reviewerStatus === "pending"));
  const out = run.outreach ?? [];
  check("outreach drafts for 3+ outside parties", out.length >= 3, out.map((o) => o.party).join(","));
  check("outreach never mentions tribes/AB 52/Appendix G", out.every((o) => checkOutbound(o) === null));
  check("at least one outreach has an official-domain recipient", out.some((o) => !!o.to && /@(riversideca\.gov|waterboards\.ca\.gov|wildlife\.ca\.gov)$/.test(o.to)), out.map((o) => o.to ?? "-").join(","));

  // Confidentiality: the withheld Soboba body must not appear anywhere in the stored run.
  const blob = JSON.stringify(run);
  check("redacted confidential letter body never reaches the run record", !/Tribal Traditional Use Areas/.test(blob));
}

async function libraryMode() {
  let run: Run | null;
  const existing = arg("--run");
  if (existing) {
    run = await loadRun(existing);
    if (!run) throw new Error(`No run ${existing}`);
  } else {
    const t0 = Date.now();
    run = await runReview("mikasa");
    console.log(`pipeline finished in ${((Date.now() - t0) / 1000).toFixed(0)}s (${run.usage?.outputTokens} output tokens)`);
  }
  assertRun(run);

  // Live outreach action: send everything, then verify the outbox, guardrails and exports.
  for (const o of run.outreach ?? []) await sendOutreach(run.id, o.id);
  const after = (await loadRun(run.id))!;
  check("all drafts can be 'sent' to the demo outbox", (after.outreach ?? []).every((o) => o.status === "sent" && !!o.sentAt));
  let blocked = false;
  try {
    await sendOutreach(run.id, "does-not-exist");
  } catch {
    blocked = true;
  }
  check("sending an unknown message is rejected", blocked);
  check("guardrail blocks an outbound message that mentions tribes", checkOutbound({ party: "CDFW", subject: "x", body: "Pechanga requested consultation" }) !== null);
  check("guardrail blocks any outreach to the tribal party", checkOutbound({ party: "Tribal consultation (AB 52)", subject: "x", body: "hello" }) !== null);
  const md = reportMarkdown(after);
  check("markdown report has all sections", ["## Findings", "## Agency coordination matrix", "## Draft comments", "## Outreach outbox", "## Limitations"].every((h) => md.includes(h)));
  check("comment sheet csv has a row per comment", commentsCsv(after).split("\n").length === (after.comments?.length ?? 0) + 1);
}

async function httpMode(base: string) {
  const get = async (p: string) => fetch(`${base}${p}`);
  const queue = await get("/");
  const queueHtml = await queue.text();
  check("queue page renders", queue.status === 200 && /CEQA Permit Review Copilot/.test(queueHtml));
  const projects = (await (await get("/api/projects")).json()) as Array<{ id: string; documents: Array<{ present: boolean }> }>;
  check("/api/projects lists Mikasa with documents present", projects[0]?.id === "mikasa" && projects[0].documents.filter((d) => d.present).length === 4);
  const pdf = await get("/api/pdf/IS");
  check("source PDF is served", pdf.status === 200 && pdf.headers.get("content-type") === "application/pdf");

  const start = await fetch(`${base}/api/runs`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId: "mikasa" }) });
  const { runId } = (await start.json()) as { runId: string };
  check("POST /api/runs returns a run id immediately", !!runId);
  const livePage = await get(`/run/${runId}`);
  check("run page renders", livePage.status === 200);

  // Consume SSE and record the live stage progression.
  const seen: string[] = [];
  const res = await get(`/api/runs/${runId}/events`);
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let last: Run | null = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const frame = buf.slice(0, i);
      buf = buf.slice(i + 2);
      if (!frame.startsWith("data: ")) continue;
      last = JSON.parse(frame.slice(6)) as Run;
      const running = last.stages.find((s) => s.status === "running")?.id;
      if (running && seen.at(-1) !== running) seen.push(running);
    }
  }
  check("SSE streamed live stage changes", seen.length >= 3, seen.join(" > "));
  const run = (await (await get(`/api/runs/${runId}`)).json()) as Run;
  check("SSE final frame matches stored run", last?.id === run.id && last?.status === "complete");
  assertRun(run);

  // Reviewer actions via API.
  const c1 = run.comments![0]!;
  const patched = await fetch(`${base}/api/runs/${runId}/comments/${c1.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ reviewerStatus: "accepted", editedText: `${c1.draftText} (edited)` }) });
  const pj = (await patched.json()) as { reviewerStatus: string; editedText?: string };
  check("reviewer can accept and edit a comment", patched.status === 200 && pj.reviewerStatus === "accepted" && !!pj.editedText?.endsWith("(edited)"));
  for (const o of run.outreach ?? []) {
    const r = await fetch(`${base}/api/runs/${runId}/outreach/${o.id}/send`, { method: "POST" });
    const j = (await r.json()) as { status: string };
    check(`send outreach to ${o.party}`, r.status === 200 && j.status === "sent");
  }
  const after = (await (await get(`/api/runs/${runId}`)).json()) as Run;
  check("outbox persisted all sent messages", (after.outreach ?? []).every((o) => o.status === "sent"));
  const md = await (await get(`/api/runs/${runId}/export?format=md`)).text();
  const csv = await (await get(`/api/runs/${runId}/export?format=csv`)).text();
  check("report export includes edited comment and sent outbox", md.includes("(edited)") && /\[sent /.test(md));
  check("csv export downloads", csv.startsWith('"Comment #"'));
  console.log(`http e2e run: ${runId}`);
}

const http = arg("--http");
if (http) await httpMode(http);
else await libraryMode();

let failed = 0;
for (const c of checks) {
  if (!c.ok) failed += 1;
  console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}${c.detail ? `  [${c.detail.slice(0, 140)}]` : ""}`);
}
console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
process.exit(failed ? 1 : 0);
