import Anthropic from "@anthropic-ai/sdk";
import { tavily } from "@tavily/core";
import { loadConfig } from "./config";

/** Build the Anthropic + Tavily clients from validated env config. */
export function createClients() {
  const config = loadConfig();
  return {
    model: config.model,
    anthropic: new Anthropic({ apiKey: config.ANTHROPIC_API_KEY, streamIdleTimeout: 15 * 60 * 1000 }),
    tavily: tavily({ apiKey: config.TAVILY_API_KEY }),
  };
}
