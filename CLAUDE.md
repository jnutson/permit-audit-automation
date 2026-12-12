# CEQA Permit Review Copilot

Hackathon demo: reviews a residential project's CEQA documents (Mikasa Luxury Villas, Riverside) with Claude, researches official sources with Tavily, identifies who must sign off, and drafts/"sends" outreach (demo outbox only). See README.md for the flow and PLAN.md for the original scope.

## Stack

Next.js 16 (App Router) + React 19, TypeScript (strict), run scripts with `tsx`. SDKs: `@anthropic-ai/sdk` (streaming + `zodOutputFormat` structured output), `@tavily/core`, `unpdf`, `zod`. No database: runs are JSON in `data/runs/<id>/run.json`.

- `npm run typecheck` and `npm run build` must pass before committing.
- `npm run e2e` runs the real pipeline and asserts traceability and safeguards; `scripts/e2e.ts --http <url>` drives a running server.
- Imports are extensionless; `@/` maps to `src/`. Client code may only import `src/lib/types.ts` (types) and `src/lib/labels.ts`; everything else in `src/lib` uses `node:` APIs.

## Conventions and safeguards (do not weaken)

- Secrets live in `.env` (gitignored); `.env.example` documents every variable. Add new env vars to `.env.example`, `src/lib/config.ts`, and the README table.
- Public repo: never commit keys, PDFs, or anything under `data/`. Don't name individual City staff in committed files.
- Traceability: every finding needs verbatim `{doc,page,quote}` citations checked by `src/lib/verify.ts`; regulatory claims cite a researched source id. Findings with no verifiable evidence are dropped. Never invent requirements.
- Tribal consultation (AB 52): the tool never contacts tribes and never discloses tribal consultation details to outside parties. `src/lib/outreach.ts` enforces this (forbidden-term check, no outreach to the tribal party). The Soboba letter (Appendix G Part 2 p. 8) is redacted from model input in `src/lib/projects.ts` (`REDACTIONS`).
- Outreach is demo-only: "send" records the email in the run outbox; nothing is delivered.
- Tavily results are only accepted from the allow-listed official domains in `src/lib/research.ts`. Source kinds (statute, regulation, municipal code, agency guidance) stay separate. The AEP 2026 CEQA compilation is an unofficial copy and is labelled as such.
- Default model `claude-opus-5-5` (override with `ANTHROPIC_MODEL`). Opus 5.5 can't disable thinking; effort is set per call. Refusals and truncation surface as errors in `src/lib/claude.ts`; server-side refusal fallbacks are not enabled in this demo.
