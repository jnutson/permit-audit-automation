// Query-tuning harness: runs the real research stage and prints what came back.
import { createClients } from "../src/lib/clients";
import { runResearch } from "../src/lib/research";

const { tavily } = createClients();
const t0 = Date.now();
const { sources, contacts, warnings } = await runResearch(tavily, { acres: 4.54, units: 117 }, (m) => console.error(m));
console.log(`\n${sources.length} sources in ${((Date.now() - t0) / 1000).toFixed(1)}s\n`);

const byTopic = new Map<string, typeof sources>();
for (const s of sources) byTopic.set(s.topic, [...(byTopic.get(s.topic) ?? []), s]);
for (const [topic, list] of byTopic) {
  console.log(`## ${topic}`);
  for (const s of list) console.log(`  ${s.id} [${s.domain}] ${s.title.slice(0, 70)}\n     ${s.url}\n     ${s.excerpt.slice(0, 140)}`);
}
console.log("\n## Contacts");
for (const c of contacts) console.log(`  ${c.party}: ${c.email ?? "(no email found)"}  <- ${c.sourceUrl}`);
console.log("\n## Warnings");
for (const w of warnings) console.log(`  - ${w}`);
