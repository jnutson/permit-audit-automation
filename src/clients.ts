import Anthropic from "@anthropic-ai/sdk";
import { tavily } from "@tavily/core";
import { loadConfig } from "./config.js";

/** Build the Anthropic + Tavily clients from validated env config. */
export function createClients() {
  const config = loadConfig();
  return {
    model: config.model,
    anthropic: new Anthropic({ apiKey: config.ANTHROPIC_API_KEY }),
    tavily: tavily({ apiKey: config.TAVILY_API_KEY }),
  };
}
