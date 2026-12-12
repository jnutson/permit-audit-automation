"use client";
import type { Run, StoredTribalAnswer, VerifiedCitation, VerifiedRegCitation } from "@/lib/types";
import { DocChips, EvidenceList, SectionHeading, SourceChip, VerifyBadge } from "./shared";
import styles from "./tribal.module.css";

const STATE_BADGE: Record<StoredTribalAnswer["state"], { cls: string; label: string }> = {
  documented: { cls: "badge-ok", label: "Documented" },
  partial: { cls: "badge-warn", label: "Partially documented" },
  not_documented: { cls: "badge-high", label: "Not documented" },
  inconsistent: { cls: "badge-high", label: "Inconsistent" },
};

function Sources({ run, evidence, authority }: { run: Run; evidence: VerifiedCitation[]; authority: VerifiedRegCitation[] }) {
  const total = evidence.length + authority.length;
  if (total === 0) return <p className={styles.none}>No supporting citations.</p>;
  const unverified = [...evidence, ...authority].filter((c) => c.verification === "unverified").length;
  return (
    <div className={styles.sources}>
      <div className={styles.chipRow}>
        {evidence.length > 0 && <DocChips items={evidence} />}
        {authority.map((a, i) => <SourceChip key={`${a.sourceId}:${i}`} run={run} c={a} />)}
        {unverified > 0 ? (
          <span className="badge badge-warn">{unverified} not verified</span>
        ) : (
          <VerifyBadge v="exact" />
        )}
      </div>
      <details className={styles.details}>
        <summary>Evidence ({total})</summary>
        <div className={styles.detailsBody}>
          <EvidenceList run={run} evidence={evidence} regulatory={authority} />
        </div>
      </details>
    </div>
  );
}

export default function TribalPathway({ run }: { run: Run }) {
  const review = run.tribalReview;
  if (!review) {
    return (
      <section className={styles.panel} aria-label="Tribal consultation review pathway">
        <p className={`muted ${styles.missing}`}>Re-run the review to generate the tribal consultation pathway.</p>
      </section>
    );
  }
  const { answers, task } = review;
  return (
    <section className={styles.panel} aria-labelledby="tribal-heading">
      <header className={styles.header}>
        <h2 id="tribal-heading">Tribal consultation review pathway</h2>
        <p className={styles.subtitle}>What the documents show, what is missing, and what the reviewer should verify.</p>
      </header>

      <div className={styles.callout} role="note">
        This system does not initiate tribal consultation or decide which tribes must be contacted. Those responsibilities
        remain with the authorized lead agency (City of Riverside).
      </div>

      <ol className={styles.steps}>
        {answers.map((a, i) => {
          const b = STATE_BADGE[a.state];
          return (
            <li key={a.id} className={`card ${styles.step} ${styles[a.state]}`}>
              <span className={styles.num} aria-hidden>{i + 1}</span>
              <div className={styles.stepBody}>
                <div className={styles.stepHead}>
                  <h3>{a.question}</h3>
                  <span className={`badge ${b.cls}`}>{b.label}</span>
                </div>
                <p className={styles.answer}>{a.answer}</p>
                <Sources run={run} evidence={a.evidence} authority={a.authority} />
              </div>
            </li>
          );
        })}
      </ol>

      <article className={styles.task} aria-labelledby="tribal-task-heading">
        <h3 id="tribal-task-heading" className={styles.taskStrip}>Coordination task for the City lead-agency reviewer</h3>
        <dl className={styles.rows}>
          <div className={styles.rowItem}>
            <dt>Triggering requirement</dt>
            <dd>{task.triggeringRequirement}</dd>
          </div>
          <div className={styles.rowItem}>
            <dt>Supporting project evidence</dt>
            <dd>
              {task.supportingEvidence.length > 0 || task.authority.length > 0 ? (
                <Sources run={run} evidence={task.supportingEvidence} authority={task.authority} />
              ) : (
                <span className={styles.none}>None cited.</span>
              )}
            </dd>
          </div>
          <div className={styles.rowItem}>
            <dt>Responsible party</dt>
            <dd>{task.responsibleParty}</dd>
          </div>
          <div className={styles.rowItem}>
            <dt>Current status</dt>
            <dd>{task.currentStatus}</dd>
          </div>
          <div className={`${styles.rowItem} ${styles.next}`}>
            <dt>Recommended next action</dt>
            <dd>{task.recommendedNextAction}</dd>
          </div>
        </dl>
      </article>

      <p className={styles.caption}>
        This is more than a document checker. It helps the reviewer identify when coordination may be needed, what evidence
        supports that conclusion, and what the next step should be.
      </p>
    </section>
  );
}
