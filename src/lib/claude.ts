import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";

export type Usage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; calls: number };
export const emptyUsage = (): Usage => ({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, calls: 0 });

type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export type AskOptions<S extends z.ZodType> = {
  client: Anthropic;
  model: string;
  system: string;
  /** Large, stable material first (cached); volatile material last. */
  stableContext?: string;
  prompt: string;
  schema: S;
  effort: Effort;
  maxTokens?: number;
  usage: Usage;
  label: string;
  /** Called with the accumulated output text as it streams (for live progress). */
  onText?: (snapshot: string) => void;
};

/**
 * One structured Claude call. Streams (so large max_tokens never times out), then validates the JSON
 * against the zod schema. Retries once if the JSON is invalid. Surfaces refusals and truncation as errors.
 */
export async function ask<S extends z.ZodType>(o: AskOptions<S>): Promise<z.infer<S>> {
  const content: Anthropic.TextBlockParam[] = [];
  if (o.stableContext) {
    content.push({ type: "text", text: o.stableContext, cache_control: { type: "ephemeral" } });
  }
  content.push({ type: "text", text: o.prompt });

  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const stream = o.client.messages
      .stream({
        model: o.model,
        max_tokens: o.maxTokens ?? 32000,
        system: o.system,
        messages: [{ role: "user", content }],
        output_config: { effort: o.effort, format: zodOutputFormat(o.schema) },
      });
    if (o.onText) stream.on("text", (_delta, snapshot) => o.onText!(snapshot));
    const message = await stream.finalMessage();

    o.usage.calls += 1;
    o.usage.inputTokens += message.usage.input_tokens;
    o.usage.outputTokens += message.usage.output_tokens;
    o.usage.cacheReadTokens += message.usage.cache_read_input_tokens ?? 0;

    if (message.stop_reason === "refusal") {
      throw new Error(`${o.label}: the model declined this request (stop_reason=refusal).`);
    }
    if (message.stop_reason === "max_tokens") {
      throw new Error(`${o.label}: output hit max_tokens (${o.maxTokens ?? 32000}); raise the limit or lower effort.`);
    }
    const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    try {
      return o.schema.parse(JSON.parse(text)) as z.infer<S>;
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(`${o.label}: model output failed schema validation twice: ${(lastError as Error).message}`);
}
