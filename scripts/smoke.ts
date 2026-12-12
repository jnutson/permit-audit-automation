// Smoke test: confirms both API keys work. Run with `npm run smoke`.
// Costs a fraction of a cent: one tiny Claude call and one Tavily search credit.
import Anthropic from "@anthropic-ai/sdk";
import { createClients } from "../src/lib/clients";

async function checkAnthropic(client: Anthropic, model: string): Promise<string> {
  const response = await client.messages.create({
    model,
    max_tokens: 1024,
    output_config: { effort: "low" },
    messages: [{ role: "user", content: "Reply with the single word: ok" }],
  });

  if (response.stop_reason === "refusal") {
    throw new Error("Request was refused by the model's safety classifiers");
  }
  const text = response.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("")
    .trim();
  return `${model} replied "${text}"`;
}

async function checkTavily(client: ReturnType<typeof createClients>["tavily"]): Promise<string> {
  const response = await client.search("building permit requirements", { maxResults: 1 });
  const first = response.results[0];
  if (!first) throw new Error("Search returned no results");
  return `top result: ${first.title}`;
}

function describeError(err: unknown): string {
  if (err instanceof Anthropic.APIError) return `HTTP ${err.status ?? "?"}: ${err.message}`;
  return err instanceof Error ? err.message : String(err);
}

async function main() {
  const { anthropic, tavily, model } = createClients();

  const checks: Array<[string, () => Promise<string>]> = [
    ["Anthropic", () => checkAnthropic(anthropic, model)],
    ["Tavily", () => checkTavily(tavily)],
  ];

  let failed = false;
  for (const [name, run] of checks) {
    try {
      console.log(`✓ ${name}: ${await run()}`);
    } catch (err) {
      failed = true;
      console.error(`✗ ${name}: ${describeError(err)}`);
    }
  }
  if (failed) process.exit(1);
}

main().catch((err) => {
  console.error(describeError(err));
  process.exit(1);
});
