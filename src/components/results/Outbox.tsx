"use client";
import type { OutreachItem } from "@/lib/types";
import styles from "./coordination.module.css";

export default function Outbox({ items, onOpen }: { items: OutreachItem[]; onOpen: (item: OutreachItem) => void }) {
  const sent = items
    .filter((o) => o.status === "sent")
    .sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""));
  return (
    <section className={styles.outbox} aria-labelledby="outbox-h">
      <h2 id="outbox-h">Outbox {sent.length > 0 && <span className="badge badge-ok">{sent.length}</span>}</h2>
      {sent.length === 0 ? (
        <div className={`card ${styles.emptyBox}`}>No messages sent yet</div>
      ) : (
        <ul className={`card ${styles.mailList}`} style={{ padding: 0 }}>
          {sent.map((o) => (
            <li key={o.id} className="fade-in">
              <button className={styles.mailRow} onClick={() => onOpen(o)}>
                <span className={styles.mailParty}>{o.party}</span>
                <span className={styles.mailSubj}>{o.subject}</span>
                <span className={styles.mailTime}>{o.sentAt ? new Date(o.sentAt).toLocaleTimeString() : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
