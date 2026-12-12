import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { createClients } from "./clients";
import type { Contact, Party, Profile, ResearchSource, SourceKind } from "./types";

type Tavily = ReturnType<typeof createClients>["tavily"];

/** Only these domains may feed the model. Everything else is dropped. */
const AGENCY_BY_DOMAIN: Array<[string, string]> = [
  ["leginfo.legislature.ca.gov", "California Legislative Counsel (official code)"],
  ["nahc.ca.gov", "Native American Heritage Commission"],
  ["lci.ca.gov", "Governor's Office of Land Use and Climate Innovation (formerly OPR)"],
  ["opr.ca.gov", "Governor's Office of Planning and Research"],
  ["resources.ca.gov", "California Natural Resources Agency"],
  ["aquarius.riversideca.gov", "City of Riverside (City Clerk / Planning records)"],
  ["riversideca.gov", "City of Riverside"],
  ["waterboards.ca.gov", "State/Regional Water Boards"],
  ["wildlife.ca.gov", "California Department of Fish and Wildlife"],
  ["aqmd.gov", "South Coast Air Quality Management District"],
];

/** Source type is separated per the project spec: statute, regulation, municipal code, agency guidance. */
function kindFor(topic: string, domain: string): SourceKind {
  if (domain === "leginfo.legislature.ca.gov") return "statute";
  if (topic.startsWith("CEQA Guidelines") || topic.startsWith("Offline fallback: Guidelines")) return "regulation";
  if (topic.startsWith("Riverside Municipal Code")) return "municipal_code";
  return "agency_guidance";
}

export function agencyFor(url: string): { domain: string; agency: string } | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  for (const [d, agency] of AGENCY_BY_DOMAIN) {
    if (host === d || host.endsWith(`.${d}`)) return { domain: d, agency };
  }
  return null;
}

type Query = {
  topic: string;
  query: string;
  domains: string[];
  maxResults?: number;
  depth?: "basic" | "advanced";
};

/** Query templates filled from the project profile. Section numbers come from the 2026 AEP CEQA compilation. */
export function buildQueries(p: Pick<Profile, "acres" | "units">): Query[] {
  const acres = p.acres ? `${p.acres}-acre` : "multi-acre";
  const units = p.units ? `${p.units}-unit` : "multifamily";
  return [
    {
      topic: "AB 52 statute: lead agency notice and consultation",
      query:
        "Public Resources Code 21080.3.1 lead agency provide formal notice California Native American tribe traditionally and culturally affiliated 14 days consultation",
      domains: ["leginfo.legislature.ca.gov"],
    },
    {
      topic: "AB 52 statute: tribal cultural resource mitigation and confidentiality",
      query: "Public Resources Code 21082.3 tribal cultural resource mitigation measures confidentiality consultation concluded",
      domains: ["leginfo.legislature.ca.gov"],
    },
    {
      topic: "AB 52 guidance",
      query: "AB 52 tribal cultural resources CEQA technical advisory lead agency consultation notice timing",
      domains: ["nahc.ca.gov", "lci.ca.gov", "opr.ca.gov"],
    },
    {
      topic: "CEQA Guidelines: initial study and mitigated negative declaration",
      query:
        "CEQA Guidelines 15070 15071 15073 mitigated negative declaration contents public review 30 days responsible agencies trustee agencies",
      domains: ["resources.ca.gov", "lci.ca.gov", "opr.ca.gov"],
    },
    {
      topic: "Riverside Municipal Code: zoning (Title 19, Residential Zones)",
      query: `Riverside Municipal Code Title 19 Chapter 19.100 Residential Zones Table 19.100.040 R-3-1500 multiple-family development standards ${units} density height setbacks`,
      domains: ["riversideca.gov"],
    },
    {
      topic: "Riverside Municipal Code: grading (Title 17)",
      query: `Riverside Municipal Code Title 17 Grading Code grading permit requirements erosion control ${acres}`,
      domains: ["riversideca.gov"],
    },
    {
      topic: "Riverside Municipal Code: cultural resources (Title 20)",
      query: "Riverside Municipal Code Title 20 Cultural Resources ordinance archaeological resources cultural heritage",
      domains: ["riversideca.gov"],
    },
    {
      topic: "Riverside Public Works grading and stormwater (WQMP)",
      query: `City of Riverside Public Works grading permit plan check water quality management plan WQMP new development ${acres}`,
      domains: ["riversideca.gov"],
    },
    {
      topic: "Riverside Fire access and plan review",
      query: "Riverside Fire Department fire apparatus access roads multifamily new construction plan review requirements",
      domains: ["riversideca.gov"],
    },
    {
      topic: "Construction General Permit (Santa Ana Water Board)",
      query: `Santa Ana Regional Water Quality Control Board Construction General Permit one acre or more SWPPP ${acres} residential`,
      domains: ["waterboards.ca.gov"],
    },
    {
      topic: "CDFW CEQA review and MSHCP",
      query: "CDFW CEQA environmental review lead agency special-status species Western Riverside County MSHCP biological resources",
      domains: ["wildlife.ca.gov"],
    },
    {
      topic: "CDFW burrowing owl",
      query: "CDFW burrowing owl staff report mitigation survey protocol",
      domains: ["wildlife.ca.gov"],
    },
    {
      topic: "SCAQMD localized significance thresholds",
      query: `SCAQMD localized significance threshold construction emissions ${acres} site sensitive receptors CalEEMod`,
      domains: ["aqmd.gov"],
    },
  ];
}

const CONTACT_QUERIES: Array<{ party: Party; query: string; domains: string[]; urlHint: RegExp }> = [
  {
    party: "City Public Works",
    query: "City of Riverside Public Works Land Development Engineering contact email grading plan check",
    domains: ["riversideca.gov"],
    urlHint: /publicworks|pworks/i,
  },
  {
    party: "City Fire",
    query: "City of Riverside Fire Prevention Division about us contact information",
    domains: ["riversideca.gov"],
    urlHint: /\/fire\//i,
  },
  {
    party: "Santa Ana Regional Water Board",
    query: "Santa Ana Regional Water Quality Control Board stormwater construction contact email",
    domains: ["waterboards.ca.gov"],
    urlHint: /santaana/i,
  },
  {
    party: "CDFW",
    query: "CDFW Environmental Review and Permitting CEQA contact EPIMS email",
    domains: ["wildlife.ca.gov"],
    urlHint: /Environmental-Review/i,
  },
];

/** Individual staff addresses (first.last@) are never used as outreach targets. */
function isRoleAddress(email: string): boolean {
  const local = email.split("@")[0] ?? "";
  return !/^[a-z]+[._][a-z]+$/.test(local);
}

function cleanEmail(raw: string): string {
  // Phone numbers and punctuation are often glued to the front of an address in scraped text.
  return raw.replace(/^[^A-Za-z]+/, "").toLowerCase();
}

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

/** Collapse URL variants (http/https, www, trailing dots, param order) of the same page. */
function canonicalKey(url: string): string {
  try {
    const u = new URL(url);
    const law = u.searchParams.get("lawCode");
    const sec = u.searchParams.get("sectionNum");
    if (law && sec) return `leginfo:${law}:${sec.replace(/\.$/, "")}`;
    return `${u.hostname.replace(/^www\./, "")}${u.pathname}`.toLowerCase();
  } catch {
    return url;
  }
}

function trimExcerpt(s: string, max = 1800): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max)}...` : t;
}

/** Hard per-call deadline: a stalled Tavily request must never stall the whole review. */
function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/**
 * Official contact addresses found earlier on the departments' own pages via Tavily. Used only when the
 * live contact lookup fails or finds nothing, and labelled "(cached)" so the reviewer can see that.
 */
const CACHED_CONTACTS: Partial<Record<Party, { email: string; sourceUrl: string }>> = {
  "City Public Works": {
    email: "landdev@riversideca.gov",
    sourceUrl: "https://riversideca.gov/publicworks/sites/riversideca.gov.publicworks/files/pdf/2026/Grading-Permit-Application-Checklist-2026.pdf",
  },
  "City Fire": { email: "prev@riversideca.gov", sourceUrl: "https://riversideca.gov/fire/divisions/prevention/about" },
  "Santa Ana Regional Water Board": {
    email: "filereview8@waterboards.ca.gov",
    sourceUrl: "https://www.waterboards.ca.gov/santaana/water_issues/programs/stormwater",
  },
};

export type ResearchResult = { sources: ResearchSource[]; contacts: Contact[]; warnings: string[] };

export async function runResearch(
  tavily: Tavily,
  profile: Pick<Profile, "acres" | "units">,
  onProgress?: (msg: string) => void,
): Promise<ResearchResult> {
  const queries = buildQueries(profile);
  const warnings: string[] = [];
  const seen = new Set<string>();
  const sources: ResearchSource[] = [];
  let done = 0;

  const searched = await Promise.allSettled(
    queries.map(async (q) => {
      const r = await withTimeout(
        tavily.search(q.query, {
          maxResults: q.maxResults ?? 4,
          includeDomains: q.domains,
          searchDepth: q.depth ?? "advanced",
          chunksPerSource: 3,
        }),
        30_000,
        q.topic,
      );
      done += 1;
      onProgress?.(`${done}/${queries.length + CONTACT_QUERIES.length} searches: ${q.topic}`);
      return { q, r };
    }),
  );

  for (const s of searched) {
    if (s.status === "rejected") {
      warnings.push(`Tavily search failed: ${(s.reason as Error).message}`);
      continue;
    }
    const { q, r } = s.value;
    let kept = 0;
    for (const x of r.results) {
      const a = agencyFor(x.url);
      if (!a) continue;
      // Old CEQA Guidelines compilations (2004-2019) are superseded; skip them.
      if (q.topic.startsWith("CEQA Guidelines") && /(?:^|[^0-9])(20[01][0-9])(?:[^0-9]|$)/.test(x.url)) continue;
      const key = canonicalKey(x.url);
      if (seen.has(key)) continue;
      seen.add(key);
      kept += 1;
      sources.push({
        id: "", // assigned below
        kind: kindFor(q.topic, a.domain),
        topic: q.topic,
        url: x.url,
        domain: a.domain,
        agency: a.agency,
        title: x.title.replace(/\s+/g, " ").slice(0, 160),
        retrievedAt: new Date().toISOString(),
        publishedDate: x.publishedDate || undefined,
        excerpt: trimExcerpt(x.content),
        origin: "tavily",
      });
    }
    if (kept === 0 && !q.topic.startsWith("CEQA Guidelines")) warnings.push(`No official-domain results for: ${q.topic}`);
  }

  // Contacts: official-domain pages only; addresses must literally appear in the page text.
  const contacts: Contact[] = [];
  const contactRuns = await Promise.allSettled(
    CONTACT_QUERIES.map(async (c) => {
      const r = await withTimeout(
        tavily.search(c.query, {
          maxResults: 4,
          includeDomains: c.domains,
          searchDepth: "basic",
          includeRawContent: "text",
        }),
        30_000,
        `contact for ${c.party}`,
      );
      done += 1;
      onProgress?.(`${done}/${queries.length + CONTACT_QUERIES.length} searches: contact for ${c.party}`);
      return { c, r };
    }),
  );
  for (const run of contactRuns) {
    if (run.status === "rejected") {
      warnings.push(`Contact search failed: ${(run.reason as Error).message}`);
      continue;
    }
    const { c, r } = run.value;
    const ranked = [...r.results].sort((x, y) => Number(c.urlHint.test(y.url)) - Number(c.urlHint.test(x.url)));
    let found: Contact = { party: c.party, email: null, sourceUrl: ranked[0]?.url ?? null };
    outer: for (const x of ranked) {
      if (!agencyFor(x.url) || !c.urlHint.test(x.url)) continue;
      const text = `${x.content ?? ""}\n${x.rawContent ?? ""}`;
      for (const m of text.match(EMAIL_RE) ?? []) {
        const email = cleanEmail(m);
        if (agencyFor(`https://${email.split("@")[1]}`) && isRoleAddress(email)) {
          found = { party: c.party, email, sourceUrl: x.url };
          break outer;
        }
      }
    }
    contacts.push(found);
  }

  // Offline fallback if the live statute/guideline searches came back empty.
  for (const [party, c] of Object.entries(CACHED_CONTACTS) as Array<[Party, { email: string; sourceUrl: string }]>) {
    const have = contacts.find((x) => x.party === party);
    if (have?.email) continue;
    warnings.push(`No live contact found for ${party}; using the cached official address.`);
    const entry: Contact = { party, email: c.email, sourceUrl: c.sourceUrl, cached: true };
    if (have) Object.assign(have, entry);
    else contacts.push(entry);
  }

  // The CEQA Guidelines (14 CCR) are not on leginfo and live agency copies are old editions, so the
  // 2026 AEP compilation is always included for them (labelled unofficial). Statutes use it only if leginfo fails.
  const hasStatute = sources.some((s) => s.domain === "leginfo.legislature.ca.gov");
  const fb = path.join(process.cwd(), "data", "fallback", "ceqa-sections.json");
  if (existsSync(fb)) {
    if (!hasStatute) warnings.push("leginfo returned nothing; using the offline AEP copy of CEQA statutes (unofficial).");
    const items = JSON.parse(await readFile(fb, "utf8")) as Array<{ section: string; topic: string; text: string }>;
    for (const it of items.filter((i) => i.topic === "ceqa" || !hasStatute)) {
      sources.push({
        id: "",
        kind: it.topic === "ceqa" ? "regulation" : "statute",
        topic: `Offline fallback: ${it.section}`,
        url: "file://data/fallback/ceqa-sections.json",
        domain: "local",
        agency: "AEP 2026 CEQA compilation (unofficial copy, current as of Jan 1, 2026)",
        title: it.section,
        retrievedAt: new Date().toISOString(),
        excerpt: trimExcerpt(it.text, 2500),
        origin: "fallback",
      });
    }
  }

  sources.forEach((s, i) => (s.id = `S${i + 1}`));
  return { sources, contacts, warnings };
}
