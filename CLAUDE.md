# Permit Audit Automation

Hackathon project: automated permit auditing using Claude (Anthropic API) for analysis and Tavily for web search/extraction of permit and code requirements.

## Conventions

- Secrets live in `.env` (gitignored); `.env.example` documents every variable. When adding a new env var, add it to `.env.example` and the README table.
- Required env vars: `ANTHROPIC_API_KEY`, `TAVILY_API_KEY`. Fail fast with a clear message if either is missing.
- This repo is **public**: never commit keys, real permit documents containing personal data, or anything under `data/` / `output/` (both gitignored).
- Default to the latest Claude models; check the `claude-api` skill for current model IDs.
