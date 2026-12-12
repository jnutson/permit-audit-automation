# Permit Audit Automation

Hackathon project: automate auditing of building/construction permits — gather permit and code requirements from the web (Tavily) and use Claude (Anthropic) to check permits against them and flag issues.

> Status: just initialized. Architecture TBD.

## Setup

Requires Node 20.12+.

```bash
npm install
cp .env.example .env   # then fill in your keys
npm run smoke          # verifies both API keys work
```

| Variable            | Required | Where to get it                              |
| ------------------- | -------- | -------------------------------------------- |
| `ANTHROPIC_API_KEY` | yes      | https://console.anthropic.com/settings/keys  |
| `TAVILY_API_KEY`    | yes      | https://app.tavily.com                       |
| `ANTHROPIC_MODEL`   | no       | Defaults to `claude-opus-5-5`                |

`.env` is gitignored. This repo is **public** — never commit real keys. If a key is ever pushed, revoke it immediately and generate a new one.

## Scripts

| Command             | What it does                                   |
| ------------------- | ---------------------------------------------- |
| `npm run smoke`     | Tiny Claude call + one Tavily search to confirm keys work |
| `npm run typecheck` | Type-check the project (`tsc --noEmit`)        |

Run any file with `npx tsx src/<file>.ts`.

## Layout

```
src/
  config.ts    # loads .env, validates required keys (fails fast)
  clients.ts   # createClients() → Anthropic + Tavily clients
  smoke.ts     # key check
```

## License

MIT — see [LICENSE](LICENSE).
