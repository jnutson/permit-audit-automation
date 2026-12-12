// Run the full review from the CLI and print a compact summary. Usage: npm run review
import { runReview } from "../src/lib/pipeline";
import { isVerified } from "../src/lib/verify";

const t0 = Date.now();
const run = await runReview("mikasa");
console.log(`\nRun ${run.id}: ${run.status} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
if (run.error) console.log("ERROR:", run.error);

for (const f of run.findings ?? []) {
  console.log(`\n[${f.id}] (${f.priority}/${f.check}/${f.confidence}) ${f.title}`);
  console.log(`   ${f.description.slice(0, 400)}`);
  for (const e of f.evidence) console.log(`   - ${e.verification.padEnd(10)} ${e.doc} p${e.page}: "${e.quote.slice(0, 110)}"`);
  for (const r of f.regulatory) console.log(`   - reg ${r.verification.padEnd(10)} ${r.sourceId} ${r.url?.slice(0, 70)}`);
}
console.log("\nCOORDINATION");
for (const c of run.coordination ?? []) {
  console.log(`  ${c.party.padEnd(32)} ${c.status.padEnd(20)} evid ${c.evidence.filter(isVerified).length}/${c.evidence.length}  auth ${c.authority.filter((a) => a.verification === "exact").length}/${c.authority.length}`);
}
console.log(`\ncomments=${run.comments?.length} tasks=${run.internalTasks?.length} outreach=${run.outreach?.length}`);
console.log("usage", run.usage);
