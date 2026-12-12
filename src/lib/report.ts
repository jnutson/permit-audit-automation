import { DOC_LABELS, KIND_LABELS, STATUS_LABELS } from "./labels";
import type { Run, VerifiedCitation } from "./types";

const cite = (c: VerifiedCitation) =>
  `${DOC_LABELS[c.doc]} p.${c.page}${c.verification === "unverified" ? " (quote NOT verified)" : ""}: "${c.quote}"`;

const finalText = (c: NonNullable<Run["comments"]>[number]) => c.editedText ?? c.draftText;

export function reportMarkdown(run: Run): string {
  const L: string[] = [];
  const p = run.profile;
  L.push(`# CEQA Review Report: ${p?.projectName ?? run.projectId}`);
  L.push(`Case ${p?.caseNumber ?? "?"} | ${p?.location ?? ""} | Run ${run.id} | ${run.createdAt} | model ${run.model}`);
  L.push(`\n> Draft prepared for human review. Findings are potential gaps, not determinations of non-compliance.\n`);

  L.push(`## Findings`);
  for (const f of run.findings ?? []) {
    L.push(`\n### ${f.id}. ${f.title}`);
    L.push(`Priority: ${f.priority} | Check: ${f.check} | Confidence: ${f.confidence}\n`);
    L.push(f.description);
    L.push(`\n**Evidence**`);
    for (const e of f.evidence) L.push(`- ${cite(e)}`);
    if (f.regulatory.length) {
      L.push(`\n**Regulatory sources**`);
      for (const r of f.regulatory) L.push(`- ${r.url ?? r.sourceId}${r.verification === "exact" ? "" : " (quote not verified)"}: "${r.quote}"`);
    }
    L.push(`\n**Recommendation:** ${f.recommendation}`);
  }

  L.push(`\n## Agency coordination matrix`);
  L.push(`| Party | Status | Why | Next action |\n|---|---|---|---|`);
  for (const c of run.coordination ?? []) {
    L.push(`| ${c.party} | ${STATUS_LABELS[c.status]} | ${c.reason.replace(/\|/g, "/")} | ${c.nextAction.replace(/\|/g, "/")} |`);
  }

  if (run.tribalReview) {
    const t = run.tribalReview;
    L.push(`\n## Tribal consultation review pathway`);
    L.push(`> This system does not initiate tribal consultation or decide which tribes must be contacted. Those responsibilities remain with the authorized lead agency (City of Riverside).\n`);
    for (const a of t.answers) {
      L.push(`**${a.question}** [${a.state.replace(/_/g, " ")}]\n${a.answer}`);
      for (const e of a.evidence) L.push(`- ${cite(e)}`);
      L.push("");
    }
    L.push(`**Coordination task (City lead-agency reviewer)**`);
    L.push(`- Triggering requirement: ${t.task.triggeringRequirement}`);
    L.push(`- Responsible party: ${t.task.responsibleParty}`);
    L.push(`- Current status: ${t.task.currentStatus}`);
    L.push(`- Recommended next action: ${t.task.recommendedNextAction}`);
    for (const e of t.task.supportingEvidence) L.push(`- Evidence: ${cite(e)}`);
  }

  L.push(`\n## Draft comments (reviewer status)`);
  for (const c of run.comments ?? []) {
    L.push(`\n**Comment ${c.number}** [${c.reviewerStatus}] (finding ${c.findingId})\n${finalText(c)}`);
  }

  L.push(`\n## Internal tasks for the City lead-agency reviewer`);
  for (const t of run.internalTasks ?? []) L.push(`- **${t.title}** (${t.party}): ${t.detail}`);

  L.push(`\n## Outreach outbox (demo: nothing was actually delivered)`);
  for (const o of run.outreach ?? []) {
    L.push(`\n**${o.party}** [${o.status}${o.sentAt ? ` ${o.sentAt}` : ""}] To: ${o.to ?? "(no official address found)"}\nSubject: ${o.subject}\n\n${o.body}`);
  }

  L.push(`\n## Limitations`);
  for (const l of run.limitations ?? []) L.push(`- ${l}`);

  L.push(`\n## Sources researched`);
  for (const s of run.research ?? []) L.push(`- [${KIND_LABELS[s.kind]}] ${s.agency}: ${s.title} ${s.url}`);
  return L.join("\n");
}

const csvCell = (s: string) => `"${s.replace(/"/g, '""').replace(/\s+/g, " ")}"`;

export function commentsCsv(run: Run): string {
  const rows = [["Comment #", "Finding", "Reviewer status", "Comment text", "Evidence"]];
  for (const c of run.comments ?? []) {
    const f = run.findings?.find((x) => x.id === c.findingId);
    rows.push([
      String(c.number),
      f ? `${f.id}: ${f.title}` : c.findingId,
      c.reviewerStatus,
      finalText(c),
      (f?.evidence ?? []).map((e) => `${e.doc} p.${e.page}`).join("; "),
    ]);
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\n");
}
