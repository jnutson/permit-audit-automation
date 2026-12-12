# Permit Audit Automation

Hackathon project: automated permit auditing using Claude (Anthropic API) for analysis and Tavily for web search/extraction of permit and code requirements.

## Stack

TypeScript (ESM, Node 20.12+), run with `tsx`. SDKs: `@anthropic-ai/sdk`, `@tavily/core`.

- `npm run typecheck` — must pass before committing.
- `npm run smoke` — verifies both API keys (needs real keys in `.env`).
- Relative imports use the `.js` extension (NodeNext resolution), e.g. `import { loadConfig } from "./config.js"`.

## Conventions

- Secrets live in `.env` (gitignored); `.env.example` documents every variable. When adding a new env var, add it to `.env.example`, `src/config.ts`, and the README table.
- Required env vars: `ANTHROPIC_API_KEY`, `TAVILY_API_KEY`. `loadConfig()` fails fast with a clear message if either is missing. Get clients via `createClients()` in `src/clients.ts` rather than constructing them ad hoc.
- This repo is **public**: never commit keys, real permit documents containing personal data, or anything under `data/` / `output/` (both gitignored).
- Default model is `claude-opus-5-5` (override with `ANTHROPIC_MODEL`). Opus 5.5 can't disable thinking and defaults to `medium` effort, so set `output_config.effort` explicitly. For real audit calls (not the smoke test), add the server-side refusal `fallbacks` parameter; see the `claude-api` skill.
