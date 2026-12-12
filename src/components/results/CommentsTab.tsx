"use client";
import { useState } from "react";
import type { StoredComment } from "@/lib/types";
import { DocChips, SectionHeading } from "./shared";
import type { TabProps } from "./types";
import styles from "./comments.module.css";

type Status = StoredComment["reviewerStatus"];
type Override = { reviewerStatus?: Status; editedText?: string };

const STATUS_BADGE: Record<Status, { cls: string; label: string }> = {
  pending: { cls: "badge-warn", label: "Pending" },
  accepted: { cls: "badge-ok", label: "Accepted" },
  dismissed: { cls: "badge-low", label: "Dismissed" },
};

export default function CommentsTab({ run, refresh }: TabProps) {
  const [over, setOver] = useState<Record<string, Override>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<Record<string, string>>({});

  const comments = (run.comments ?? []).map((c) => ({ ...c, ...over[c.id] }));
  const counts = { pending: 0, accepted: 0, dismissed: 0 };
  comments.forEach((c) => { counts[c.reviewerStatus]++; });
  const tasks = run.internalTasks ?? [];

  async function patch(c: StoredComment, body: Override): Promise<boolean> {
    const prev = over[c.id];
    setOver((o) => ({ ...o, [c.id]: { ...o[c.id], ...body } }));
    setBusy(c.id);
    setError((e) => ({ ...e, [c.id]: "" }));
    try {
      const res = await fetch(`/api/runs/${run.id}/comments/${c.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `HTTP ${res.status}`);
      await refresh();
      return true;
    } catch (e) {
      setOver((o) => ({ ...o, [c.id]: prev ?? {} }));
      setError((er) => ({ ...er, [c.id]: e instanceof Error ? e.message : "Update failed" }));
      return false;
    } finally {
      setBusy(null);
    }
  }

  const startEdit = (c: StoredComment) => { setEditing(c.id); setDraft(c.editedText ?? c.draftText); };
  async function save(c: StoredComment) {
    if (await patch(c, { editedText: draft, reviewerStatus: "accepted" })) setEditing(null);
  }

  return (
    <div className="fade-in">
      <div className={`card ${styles.summary}`}>
        <strong>{comments.length} draft comments</strong>
        <span className="badge badge-warn">{counts.pending} pending</span>
        <span className="badge badge-ok">{counts.accepted} accepted</span>
        <span className="badge badge-low">{counts.dismissed} dismissed</span>
        <span className={styles.spacer} />
        <span className="muted" style={{ fontSize: "0.85rem" }}>A human reviewer decides what goes to the applicant.</span>
      </div>
      <p className="muted" style={{ fontSize: "0.85rem", margin: "-6px 2px 16px" }}>
        The AI prepares the work. The city reviewer retains control over the actual review decision and final communication.
      </p>

      {comments.length === 0 ? (
        <div className={`card ${styles.empty}`}>No draft comments for this run.</div>
      ) : (
        <div className={styles.list}>
          {comments.map((c) => {
            const finding = run.findings?.find((f) => f.id === c.findingId);
            const b = STATUS_BADGE[c.reviewerStatus];
            const isEditing = editing === c.id;
            const disabled = busy === c.id;
            return (
              <article key={c.id} className={`card ${styles.card} ${styles[c.reviewerStatus]}`}>
                <div className={styles.head}>
                  <h3>Comment {c.number}</h3>
                  <span className={`badge ${b.cls}`}>{b.label}</span>
                  {disabled && <span className="spinner" aria-label="Saving" />}
                  <span className={styles.finding}>
                    {finding ? `${finding.id}: ${finding.title}` : c.findingId}
                  </span>
                </div>
                {isEditing ? (
                  <>
                    <textarea
                      className={styles.textarea}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Escape") setEditing(null); }}
                      aria-label={`Edit comment ${c.number}`}
                      autoFocus
                    />
                    <div className={styles.actions}>
                      <button className={`btn btn-primary ${styles.btnSm}`} disabled={disabled || !draft.trim()} onClick={() => save(c)}>Save and accept</button>
                      <button className={`btn ${styles.btnSm}`} onClick={() => setEditing(null)}>Cancel</button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className={styles.text}>{c.editedText ?? c.draftText}</p>
                    {c.editedText !== undefined && <span className={styles.edited}>Edited by reviewer</span>}
                    {finding && (finding.evidence?.length ?? 0) > 0 && (
                      <div>
                        <SectionHeading>Evidence pages</SectionHeading>
                        <DocChips items={finding.evidence} />
                      </div>
                    )}
                    <div className={styles.actions}>
                      {c.reviewerStatus === "pending" ? (
                        <>
                          <button className={`btn ${styles.btnSm} ${styles.btnOk}`} disabled={disabled} onClick={() => patch(c, { reviewerStatus: "accepted" })}>Accept</button>
                          <button className={`btn ${styles.btnSm}`} disabled={disabled} onClick={() => startEdit(c)}>Edit</button>
                          <button className={`btn ${styles.btnSm}`} disabled={disabled} onClick={() => patch(c, { reviewerStatus: "dismissed" })}>Dismiss</button>
                        </>
                      ) : (
                        <>
                          <button className={`btn ${styles.btnSm}`} disabled={disabled} onClick={() => patch(c, { reviewerStatus: "pending" })}>Undo</button>
                          {c.reviewerStatus === "accepted" && (
                            <button className={`btn ${styles.btnSm}`} disabled={disabled} onClick={() => startEdit(c)}>Edit</button>
                          )}
                        </>
                      )}
                    </div>
                  </>
                )}
                {error[c.id] && <div className={styles.err} role="alert">{error[c.id]}</div>}
              </article>
            );
          })}
        </div>
      )}

      {tasks.length > 0 && (
        <section className={styles.section}>
          <h2>Internal tasks for the City reviewer</h2>
          <ul className={styles.tasks}>
            {tasks.map((t) => (
              <li key={t.id} className={`card ${styles.task}`}>
                <div className={styles.taskHead}>
                  <span className="badge badge-accent">{t.party}</span>
                </div>
                <h4>{t.title}</h4>
                <p>{t.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className={styles.exportRow}>
        <a className="btn" href={`/api/runs/${run.id}/export?format=md`}>Download report (.md)</a>
        <a className="btn" href={`/api/runs/${run.id}/export?format=csv`}>Comment sheet (.csv)</a>
      </div>
    </div>
  );
}
