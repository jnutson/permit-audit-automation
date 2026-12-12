# CEQA Permit Review Copilot

Hackathon demo: one click turns a residential project's CEQA documents into an **evidence-backed review**, a **map of who must sign off**, and **drafted outreach** to those parties, with Tavily doing all outside research against government sources and Claude doing the analysis.

Demo project: Mikasa Luxury Villas, Riverside, CA (Case PR-2021-001114).

The two features this demo proves:

1. **Live analysis**: documents are extracted, official sources are researched, and Claude audits the project. Every finding carries page citations whose quotes are verified against the source pages.
2. **Identify relevant parties and contact them**: a coordination matrix (City Planning, Public Works, Fire, tribal consultation under AB 52, CDFW, Santa Ana Water Board) with a reasoned status for each, plus drafted review-request emails you can "send" live. Sends are **demo-only**: they are recorded in an outbox you can open and read; no email is delivered. Tribes are never contacted by the tool.

## Setup

Requires Node 20.12+.

```bash
npm install
cp .env.example .env     # then add ANTHROPIC_API_KEY and TAVILY_API_KEY
npm run ingest           # copies the PDFs from ~/Downloads into data/mikasa/ and builds the page cache
npm run dev              # http://localhost:3000
```

Documents (gitignored, in `~/Downloads` or `data/mikasa/`): `CEQA.pdf` (Initial Study/MND, the permit under review), `Appendix-A-AQ-GHG-Report.pdf`, `Appendix-G-Tribal-Consultation_Part1.pdf`, `Appendix-G-Tribal-Consultation_Part2.pdf`, and `CEQA Statute Guidelines_2026.pdf` (query-tuning reference and offline fallback).

| Variable            | Required | Where to get it                              |
| ------------------- | -------- | -------------------------------------------- |
| `ANTHROPIC_API_KEY` | yes      | https://console.anthropic.com/settings/keys  |
| `TAVILY_API_KEY`    | yes      | https://app.tavily.com                       |
| `ANTHROPIC_MODEL`   | no       | Defaults to `claude-opus-5-5`                |
| `AUDIT_EFFORT`      | no       | `low`, `medium` (default) or `high` for the audit call |

`.env` is gitignored. This repo is **public**: never commit real keys.

## How a review works

`Run next review` starts five stages, streamed to the UI over SSE:

1. **Extract** (`unpdf`): per-page text with page numbers.
2. **Profile** (Claude): project facts with citations.
3. **Research** (Tavily): ~15 searches scoped by domain to government sites (leginfo, NAHC/OPR, riversideca.gov, CDFW, Water Boards, SCAQMD). Sources are kept as separate types: statute, regulation, municipal code, agency guidance.
4. **Audit** (Claude): four checks (document consistency, regulatory alignment, environmental evidence, agency coordination). Every quote is verified against the cited page; findings with no verifiable evidence are dropped.
5. **Comments** (Claude): numbered applicant comments, internal tasks for the City reviewer, and outreach email drafts.

Safeguards: a letter in Appendix G marked confidential is withheld from the model; outbound email is blocked if it mentions tribes, AB 52 or Appendix G; the tribal row only ever produces an internal task.

## Commands

| Command                    | What it does                                                          |
| -------------------------- | --------------------------------------------------------------------- |
| `npm run dev` / `build` / `start` | Next.js app                                                    |
| `npm run ingest`           | Copy PDFs, build page cache and offline CEQA fallback                 |
| `npm run research`         | Run just the Tavily stage and print sources (for query tuning)        |
| `npm run review`           | Run the full pipeline from the CLI                                    |
| `npm run e2e`              | End-to-end test: real pipeline + assertions (`-- --run <id>` re-asserts a saved run for free) |
| `npx tsx scripts/e2e.ts --http http://localhost:3000` | Drives the running app: pages, SSE, reviewer actions, outbox, exports |
| `npm run smoke`            | Verify both API keys                                                  |
| `npm run typecheck`        | `tsc --noEmit`                                                        |

## Layout

```
src/lib/       pipeline.ts (orchestrator) · research.ts (Tavily) · prompts.ts · claude.ts · verify.ts
               outreach.ts (guardrails + demo outbox) · report.ts · store.ts · types.ts · pdf.ts
src/app/       / (queue) · /run/[id] (live analysis + results) · api/*
src/components LiveAnalysis · useRun · results/{FindingsTab,CoordinationTab,CommentsTab,...}
scripts/       ingest · research · review · e2e · smoke
data/          (gitignored) PDFs, page cache, runs/<id>/run.json
```

See [PLAN.md](PLAN.md) for the original scoped plan.

## License

MIT, see [LICENSE](LICENSE).
