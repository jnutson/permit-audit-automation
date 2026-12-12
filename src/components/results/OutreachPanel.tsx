"use client";
import type { InternalTask, OutreachItem } from "@/lib/types";
import styles from "./coordination.module.css";

export function Email({ item }: { item: OutreachItem }) {
  return (
    <div className={styles.mail}>
      <dl className={styles.hdrs}>
        <dt>From</dt><dd>{item.from}</dd>
        <dt>To</dt>
        <dd>
          {item.to ? item.to : (
            <>
              <em>No official address found</em>
              {item.contactSource && <> · <a href={item.contactSource} target="_blank" rel="noopener">contact source ↗</a></>}
            </>
          )}
          {item.to && item.contactSource && <> · <a href={item.contactSource} target="_blank" rel="noopener">source ↗</a>{item.contactCached ? " (cached official page)" : ""}</>}
        </dd>
        <dt>Subject</dt><dd className={styles.subject}>{item.subject}</dd>
      </dl>
      <pre className={styles.body}>{item.body}</pre>
    </div>
  );
}

type Props = {
  item: OutreachItem;
  sending: boolean;
  error?: string;
  onSend: () => void;
  onView: () => void;
};

export function OutreachPanel({ item, sending, error, onSend, onView }: Props) {
  const sent = item.status === "sent";
  return (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        <span className={styles.panelTitle}>
          Outreach
          {sent ? <span className="badge badge-ok">Sent</span> : <span className="badge badge-low">Draft</span>}
          {sent && item.sentAt && <span className={styles.sentOk}>{new Date(item.sentAt).toLocaleTimeString()}</span>}
        </span>
        {sent ? (
          <button className="btn" onClick={onView}>View in outbox</button>
        ) : (
          <button className={`btn btn-primary ${styles.sendBtn}`} onClick={onSend} disabled={sending}>
            {sending ? <><span className="spinner" aria-hidden /> Sending…</> : "Send (demo)"}
          </button>
        )}
      </div>
      <Email item={item} />
      {error && <div className={styles.err} role="alert">{error}</div>}
    </div>
  );
}

export function TaskPanel({ tasks, tribal }: { tasks: InternalTask[]; tribal: boolean }) {
  return (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        <span className={styles.panelTitle}>Task for the City lead-agency reviewer</span>
      </div>
      {tasks.map((t) => (
        <div key={t.id} className={styles.task}>
          <h4>{t.title}</h4>
          <p>{t.detail}</p>
        </div>
      ))}
      <div className={styles.note}>
        {tribal
          ? "This tool never contacts tribes. Consultation outreach and confidentiality remain with the City lead agency."
          : "This party is the City lead agency itself, so no outreach email is drafted."}
      </div>
    </div>
  );
}
