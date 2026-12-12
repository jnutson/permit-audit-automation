// Load .env into process.env when present. Variables already set in the shell
// (or CI) win over the file, so exports/overrides behave as expected.
try {
  process.loadEnvFile();
} catch (err) {
  if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
}

const REQUIRED = ["ANTHROPIC_API_KEY", "TAVILY_API_KEY"] as const;

export type Config = {
  [K in (typeof REQUIRED)[number]]: string;
} & {
  /** Claude model used for audit calls. Override with ANTHROPIC_MODEL. */
  model: string;
};

const DEFAULT_MODEL = "claude-opus-5-5";

/** Read and validate configuration. Throws a clear error if a key is missing. */
export function loadConfig(): Config {
  const missing = REQUIRED.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}.\n` +
        `Copy .env.example to .env and fill in your keys.`,
    );
  }

  return {
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY!.trim(),
    TAVILY_API_KEY: process.env.TAVILY_API_KEY!.trim(),
    model: process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL,
  };
}
