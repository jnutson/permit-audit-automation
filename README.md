# Permit Audit Automation

Hackathon project: automate auditing of building/construction permits — gather permit and code requirements from the web (Tavily) and use Claude (Anthropic) to check permits against them and flag issues.

> Status: just initialized. Stack and architecture TBD.

## Setup

1. Clone the repo.
2. Create your local env file and add your keys:

   ```bash
   cp .env.example .env
   ```

3. Fill in `.env`:

   | Variable            | Where to get it                                              |
   | ------------------- | ------------------------------------------------------------ |
   | `ANTHROPIC_API_KEY` | https://console.anthropic.com/settings/keys                  |
   | `TAVILY_API_KEY`    | https://app.tavily.com                                       |

`.env` is gitignored. This repo is **public** — never commit real keys. If a key is ever pushed, revoke it immediately and generate a new one.

## Layout

_To be filled in as we build._

## License

MIT — see [LICENSE](LICENSE).
