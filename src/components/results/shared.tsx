"use client";
import type { ReactNode } from "react";
import type { Run, VerifiedCitation, VerifiedRegCitation, ResearchSource } from "@/lib/types";
import { DOC_LABELS, KIND_LABELS, pdfHref } from "@/lib/labels";
import styles from "./shared.module.css";

export function VerifyBadge({ v }: { v: VerifiedCitation["verification"] | VerifiedRegCitation["verification"] }) {
  if (v === "exact") return <span className="badge badge-ok">Quote verified</span>;
  if (v === "corrected") return <span className="badge badge-ok">Verified (page corrected)</span>;
  return <span className="badge badge-warn">Not verified</span>;
}

/** Link chip to a page of a project PDF, e.g. "Initial Study / MND, p. 8". */
export function DocChip({ c }: { c: Pick<VerifiedCitation, "doc" | "page"> }) {
  return (
    <a className={styles.chip} href={pdfHref(c.doc, c.page)} target="_blank" rel="noopener">
      {DOC_LABELS[c.doc]}, p. {c.page} <span className={styles.ext} aria-hidden>↗</span>
    </a>
  );
}

/** Compact, de-duplicated list of page chips. */
export function DocChips({ items }: { items: Pick<VerifiedCitation, "doc" | "page">[] }) {
  const seen = new Set<string>();
  const uniq = items.filter((c) => {
    const k = `${c.doc}:${c.page}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (!uniq.length) return null;
  return (
    <div className={styles.chips}>
      {uniq.map((c) => <DocChip key={`${c.doc}:${c.page}`} c={c} />)}
    </div>
  );
}

export function findSource(run: Run, id: string): ResearchSource | undefined {
  return run.research?.find((s) => s.id === id);
}

export function SourceChip({ run, c }: { run: Run; c: VerifiedRegCitation }) {
  const src = findSource(run, c.sourceId);
  const url = src?.url ?? c.url;
  const label = src ? `${src.agency || src.domain}` : c.sourceId;
  const inner = (
    <>
      {label}
      {src && <span className={styles.kind}>· {KIND_LABELS[src.kind] ?? src.kind}</span>}
      {url && <span className={styles.ext} aria-hidden>↗</span>}
    </>
  );
  return url ? (
    <a className={styles.chip} href={url} target="_blank" rel="noopener" title={src?.title}>{inner}</a>
  ) : (
    <span className={styles.chip}>{inner}</span>
  );
}

export function EvidenceList({ run, evidence, regulatory }: { run: Run; evidence?: VerifiedCitation[]; regulatory?: VerifiedRegCitation[] }) {
  return (
    <ul className={styles.evList}>
      {(evidence ?? []).map((c, i) => (
        <li key={`d${i}`} className={`${styles.ev} ${c.verification === "unverified" ? styles.unverified : styles.exact}`}>
          <blockquote className={styles.quote}>“{c.quote}”</blockquote>
          <div className={styles.evMeta}><DocChip c={c} /><VerifyBadge v={c.verification} /></div>
        </li>
      ))}
      {(regulatory ?? []).map((c, i) => {
        const src = findSource(run, c.sourceId);
        return (
          <li key={`r${i}`} className={`${styles.ev} ${c.verification === "exact" ? styles.exact : styles.unverified}`}>
            <blockquote className={styles.quote}>“{c.quote}”</blockquote>
            <div className={styles.evMeta}>
              <SourceChip run={run} c={c} />
              {src && <span className="muted" style={{ fontSize: "0.8rem" }}>{src.title}</span>}
              <VerifyBadge v={c.verification} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function SectionHeading({ children }: { children: ReactNode }) {
  return <h4 className={styles.heading}>{children}</h4>;
}
