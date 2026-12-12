import type { PagesByDoc } from "./pdf";
import type {
  Citation,
  RegCitation,
  ResearchSource,
  VerifiedCitation,
  VerifiedRegCitation,
} from "./types";

/** Lowercase, unify quote marks, and drop everything but letters/digits, so line breaks and hyphenation don't matter. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^a-z0-9]+/g, "");
}

const MIN_QUOTE = 10; // normalised chars; anything shorter proves nothing

/** Check a document quote against the cited page; if it's on a different page, correct the page. */
export function verifyCitation(c: Citation, pages: PagesByDoc): VerifiedCitation {
  const docPages = pages[c.doc] ?? [];
  const q = norm(c.quote);
  if (q.length < MIN_QUOTE) return { ...c, verification: "unverified" };

  const here = docPages[c.page - 1];
  if (here && norm(here).includes(q)) return { ...c, verification: "exact" };

  const idx = docPages.findIndex((p) => norm(p).includes(q));
  if (idx >= 0) return { ...c, page: idx + 1, verification: "corrected" };
  return { ...c, verification: "unverified" };
}

/** Check a regulatory quote against the excerpt the model was actually shown for that source. */
export function verifyReg(c: RegCitation, sources: ResearchSource[]): VerifiedRegCitation {
  const src = sources.find((s) => s.id === c.sourceId);
  if (!src) return { ...c, verification: "unknown_source" };
  const ok = norm(c.quote).length >= MIN_QUOTE && norm(src.excerpt).includes(norm(c.quote));
  return { ...c, url: src.url, verification: ok ? "exact" : "unverified" };
}

export const isVerified = (c: { verification: string }) => c.verification === "exact" || c.verification === "corrected";
