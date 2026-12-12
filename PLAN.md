# Demo Plan: CEQA Permit Review Copilot (narrow cut)

> **Status: built.** Where this plan and the code differ, the README is current. Changes made while building: two screens (queue and a combined live-analysis/results page), email is a demo outbox with no provider or extra env vars, Appendix G was added as an input, and Riverside municipal code is covered via riversideca.gov-hosted excerpts.

**One-line narrative:** one click turns the Mikasa Luxury Villas Initial Study/MND into an evidence-cited review, a map of who must sign off, and drafted outreach to those parties, with Tavily doing all outside research against government sources.

Subject: Mikasa Luxury Villas Residential Development, City of Riverside, Case PR-2021-001114 (GPA + Rezone + Design Review), 117 multifamily units on 4.54 acres, 3 parcels.

## 1. What changed from the long spec

The long spec is a platform. This is a single-path demo, so most of it goes.

| Long spec | This plan | Why |
| --- | --- | --- |
| Python + FastAPI | **TypeScript only** (repo already scaffolded) | One language, one process |
| LanceDB, embeddings, chunking by legal section | **Dropped.** Tavily is the only search layer | IS + Appendix A ≈ 115k tokens fits in one Claude call; statutes come from Tavily |
| SQLite (8 tables) | **JSON files** in `data/runs/<id>/` | Nothing to migrate, easy to inspect live |
| PyMuPDF | `unpdf` (per-page text) | TS-native; PDFs are text-based, no OCR needed |
| Python PDF export | Markdown + CSV download, print-to-PDF page | Hours saved |
| Next.js frontend, 3 screens | **Kept** (same Next.js app serves the API, SSE for live stages) | |
| 4 audit checks, coordination matrix | **Kept** | This is the demo |
| Tribal safeguard | **Kept, stricter**: tool never contacts tribes | See section 5 |
| "No email automation" | **Reversed by you**: tool contacts non-tribal parties (demo-safe) | See section 5 |

## 2. Inputs (all in `~/Downloads`, copied to gitignored `data/mikasa/`)

| File | Role | Notes |
| --- | --- | --- |
| `CEQA.pdf` | **The permit under review.** Mikasa IS/MND, 59 pp | Text-based. Lists Appendices A–G |
| `Appendix-A-AQ-GHG-Report.pdf` | Cross-check source, 89 pp | Air quality/GHG. Only 1 of 7 appendices we have |
| `CEQA Statute Guidelines_2026.pdf` | **Query-tuning reference, not a runtime corpus.** AEP unofficial copy of PRC 21000–21189 + Guidelines 15000–15387, 526 pp | Gives exact section numbers/phrases for queries and an offline fallback |
| leginfo.legislature.ca.gov | Official statute text, reached **through Tavily search** | See section 3 |

Missing appendices (B bio, C cultural, D WQMP, E noise, F traffic, **G tribal consultation record**) are a feature: anything that depends on them is reported as `unverified`, not guessed.

## 3. Tavily strategy (tested)

Probed with `includeDomains` scoping on 2026-12-12:

| Party / topic | Domain scope | Result |
| --- | --- | --- |
| State statute (PRC 21080.3.1 etc.) | `leginfo.legislature.ca.gov` | **Works**: exact section page returned (score 0.69) |
| AB 52 guidance | `nahc.ca.gov`, `lci.ca.gov`, `opr.ca.gov` | **Works**: OPR Technical Advisory (0.79) |
| Riverside zoning / dev standards | `riversideca.gov` | **Works**: Residential Zones handout (R-3 standards). Municode (the full code) returned nothing, so use riversideca.gov PDFs |
| Fire access | `riversideca.gov` (fire) | **Works**: access requirements (CFC §503) |
| Water board | `waterboards.ca.gov` | **Works**: Santa Ana Construction General Permit, applies at ≥1 acre (site is 4.54) |
| Air district | `aqmd.gov` | **Works**: SCAQMD LST methodology |
| CDFW | `wildlife.ca.gov` | **Weak**: returned news items. Needs query tuning (MSHCP, burrowing owl guidance) |

Gotchas found:
- `extract` on leginfo fails (the site also 403s plain requests). Use `search` and read result content.
- Basic `usage.credits` isn't returned; budget about 15-20 searches per run.

Query building: a template per party, filled from the project profile (acres, units, city, topics) plus section numbers taken from the AEP PDF so queries are exact, not vague:

- AB 52 / TCR: PRC 21080.3.1, 21080.3.2, 21082.3, 21074 (PDF pp. 76, 37, 130, 69)
- MND procedure: Guidelines 15063, 15070–15074 (PDF pp. 278, 290–293); cultural: 15064.5 (p. 285)
- Fallback: if Tavily or leginfo misbehaves on stage day, slice those sections out of the PDF into `data/fallback/*.json` and label them "unofficial AEP copy".

Every research record keeps `{url, domain, agency, title, retrievedAt, excerpt}`. Only allow-listed domains reach Claude.

## 4. Pipeline (one button, five visible stages)

All steps in one Next.js route streaming stage events (SSE). Four Claude calls max, structured JSON via the SDK, default `claude-opus-5-5` (override with `ANTHROPIC_MODEL`).

1. **Extract**: `unpdf` → `pages.json` (`{doc, page, text}`). No LLM.
2. **Profile**: Claude reads IS pp. 1–3 + Appendix A intro → project facts with page cites.
3. **Research**: deterministic Tavily queries (section 3) → `research.json`. No LLM.
4. **Audit + coordination**: one call with full IS + Appendix A text (page-tagged) + research excerpts → findings (4 checks) and coordination matrix.
5. **Comments**: findings → numbered applicant comments + internal tasks + outreach drafts.

**Traceability rule (the demo's credibility):** every finding must carry `{doc, page, quote}` citations. A server-side verifier checks each quote actually appears on that page and drops/flags any that don't. Regulatory claims must cite a research URL. No citation, no finding.

Cost: IS + Appendix A ≈ 115k tokens, so roughly $0.5–1 per full run on Opus 5.5 (my estimate). Cache the extraction and research between runs while iterating, and use `ANTHROPIC_MODEL=claude-haiku-5-5` for plumbing work.

## 5. Agency coordination and the "contact them" step

Matrix rows (status = `required | conditional | potentially required | unverified`):

| Party | Evidence already in the IS | Likely status |
| --- | --- | --- |
| City Planning (lead agency) | GPA + rezone + design review | required |
| City Public Works | storm drain/WQMP, grading (App D) | conditional |
| City Fire | access, 15 buildings | conditional |
| Tribal consultation (AB 52) | IS pp. 8, 25 | **unverified** (see finding) |
| CDFW | Bio assessment (App B, Sept 2023), MSHCP mentions | potentially required |
| Santa Ana Water Board | 4.54 ac ≥ 1 ac, SWPPP/NPDES mentions | conditional |

**Contact step, with guardrails:**
- Non-tribal parties get a drafted review-request email: project summary, why they're involved, the cited trigger, the specific ask, and links to sources.
- **Demo mode is the default:** all sends are redirected to one inbox you control (`DEMO_RECIPIENT`), each marked `[DEMO: would send to X]`. A real send needs `DEMO_MODE=false` plus per-message approval.
- Recipient addresses come from official-domain contact pages found via Tavily and shown to the reviewer; the model never invents an address.
- **Tribes are never contacted by the tool.** AB 52 produces an internal task for the City lead reviewer only: verify Appendix G, confirm who was notified. No tribe selection, no outreach, no "consultation complete" claims without Appendix G.
- New env vars for this step: `RESEND_API_KEY` (or SMTP), `DEMO_RECIPIENT`, `DEMO_MODE` (default `true`).

## 6. The headline finding (already confirmed in the PDFs)

AB 52 consultation facts disagree inside the IS, and the record that would settle it is missing:
- **IS p. 8:** City sent notices to **19** tribal contacts; as of **Oct 18, 2023** three had responded; government-to-government meeting held May 2024.
- **IS p. 25:** initial letters of inquiry sent **Jan 12, 2024** to **four** tribal contacts (Appendix G, Jan–May 2024).
- Appendix G isn't in our set, so the demo flags it `unverified` and drafts the internal task. A reviewer can't tell from these documents who was actually notified or when.

Secondary (lower priority): both the IS (pp. 7, 18) and Appendix A (p. 38) model construction starting mid-2024 and operations in 2025, while the IS hearing is Dec 18, 2025. The documents acknowledge a later start is possible, so treat it as "baseline may be stale", not an error.

## 7. UI (Next.js, 3 screens)

1. **Queue**: Mikasa row: case number, document inventory (3 present, 4 missing appendices greyed), status, **Run next review**.
2. **Live analysis**: five stages from real SSE events, with counts ("59 pages extracted", "9 official sources retrieved").
3. **Results**, three tabs: **Findings** (click-through to page + quote) · **Agency coordination** (matrix + outreach drafts, Send button) · **Draft comments** (accept / edit / dismiss). Export Markdown, CSV, and a print-to-PDF report.

## 8. Build order (vertical slice first)

| Phase | Deliverable | Done when |
| --- | --- | --- |
| 0 | Copy PDFs, `unpdf` ingest → `pages.json`; Next.js shell added to repo | Page 8 text contains "19 tribal contacts" |
| 1 | Tavily research module + tuned queries + CDFW fix | Every matrix party has ≥1 official-domain source; PRC 21080.3.1 text returned |
| 2 | Claude profile + audit + citation verifier | AB 52 finding appears with p. 8 and p. 25 quotes verified |
| 3 | Coordination matrix + comments + outreach drafts + demo-mode send | A draft lands in `DEMO_RECIPIENT` for Public Works/Fire/Water Board |
| 4 | 3-screen UI with SSE | Full click-through works on the real run |
| 5 | Export + rehearsal + fallback cache | Dry run end-to-end twice with wifi flaky |

Not building: LanceDB, embeddings, SQLite, Python, multiple agents, GIS, user accounts, permitting integrations, a generic permit system.

## 9. Open decisions and risks

- **Contact mode: DECIDED (demo mode).** Sends are redirected to `DEMO_RECIPIENT` and labeled with the intended recipient. Real sends stay off unless `DEMO_MODE=false` is set later and each message is approved.
- **Email provider**: Resend free tier typically only delivers to your own address until a domain is verified, which suits demo mode.
- **Municipal code coverage**: only riversideca.gov handouts are reachable via Tavily. The IS cites Title 19 Ch. 19.100 (Residential Zones) and the Grading chapter; if Tavily can't surface them, cite the handouts and flag the code text as unverified.
- **AEP PDF is unofficial**: never present it as official; official = leginfo via Tavily.
- **Public repo**: PDFs and extracted text stay under gitignored `data/`; don't name individual City staff in committed files.
