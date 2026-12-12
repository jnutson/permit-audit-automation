"use client";
import type { Finding, Run, SourceKind } from "@/lib/types";
import { KIND_LABELS } from "@/lib/labels";
import { EvidenceList, SectionHeading } from "./shared";
import type { TabProps } from "./types";
import styles from "./findings.module.css";

const CHECK_LABELS: Record<Finding["check"], string> = {
  document_consistency: "Document consistency",
  regulatory_alignment: "Regulatory alignment",
  environmental_evidence: "Environmental evidence",
  agency_coordination: "Agency coordination",
};
const ORDER = { high: 0, medium: 1, low: 2 } as const;
const KINDS: SourceKind[] = ["statute", "regulation", "municipal_code", "agency_guidance"];

function SourcesResearched({ run }: { run: Run }) {
  const research = run.research ?? [];
  if (!research.length) return null;
  return (
    <details className={`card ${styles.sources}`}>
      <summary>Sources researched ({research.length})</summary>
      <div className={styles.srcBody}>
        {KINDS.map((k) => {
          const items = research.filter((s) => s.kind === k);
          if (!items.length) return null;
          return (
            <section key={k} className={styles.srcGroup}>
              <h3>{KIND_LABELS[k]}</h3>
              <ul>
                {items.map((s) => (
                  <li key={s.id}>
                    <a href={s.url} target="_blank" rel="noopener">{s.title}</a>
                    <span className="muted">{s.agency}</span>
                    <span className="muted">retrieved {new Date(s.retrievedAt).toLocaleDateString()}</span>
                    {s.origin === "fallback" && <span className="badge badge-warn">offline copy, unofficial</span>}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </details>
  );
}

export default function FindingsTab({ run }: TabProps) {
  const findings = [...(run.findings ?? [])].sort((a, b) => ORDER[a.priority] - ORDER[b.priority]);
  const limitations = run.limitations ?? [];
  return (
    <div className="fade-in">
      {findings.length === 0 ? (
        <div className={`card ${styles.empty}`}>No findings were produced for this run.</div>
      ) : (
        <div className={styles.list}>
          {findings.map((f) => (
            <article key={f.id} className={`card ${styles.card} ${styles[f.priority]}`}>
              <div>
                <div className={styles.head}>
                  <span className={styles.id}>{f.id}</span>
                  <span className={`badge badge-${f.priority}`}>{f.priority.charAt(0).toUpperCase() + f.priority.slice(1)} priority</span>
                  <span className="badge badge-accent">{CHECK_LABELS[f.check]}</span>
                  <span className={styles.meta}>Confidence: {f.confidence}</span>
                </div>
                <h3 className={styles.title}>{f.title}</h3>
              </div>
              <p className={styles.desc}>{f.description}</p>
              <div className={styles.rec}>
                <div className={styles.recLabel}>Recommended action</div>
                <p>{f.recommendation}</p>
              </div>
              {(f.evidence?.length || f.regulatory?.length) ? (
                <div>
                  <SectionHeading>Evidence</SectionHeading>
                  <EvidenceList run={run} evidence={f.evidence} regulatory={f.regulatory} />
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
      {limitations.length > 0 && (
        <div className={`card ${styles.limits}`}>
          <h3>Limitations</h3>
          <ul>{limitations.map((l, i) => <li key={i}>{l}</li>)}</ul>
        </div>
      )}
      <SourcesResearched run={run} />
    </div>
  );
}
