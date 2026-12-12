"use client";
import { useEffect, useRef } from "react";
import type { OutreachItem } from "@/lib/types";
import { Email } from "./OutreachPanel";
import styles from "./coordination.module.css";

/** Modal viewer for a sent message. Escape or backdrop click closes it. */
export default function MessageViewer({ item, onClose }: { item: OutreachItem; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className={styles.backdrop} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`${styles.modal} fade-in`} role="dialog" aria-modal="true" aria-label={`Message to ${item.party}`}>
        <div className={styles.modalHead}>
          <h3>
            {item.party} <span className="badge badge-ok" style={{ marginLeft: 6 }}>Sent (demo)</span>
          </h3>
          <button ref={closeRef} className={styles.modalClose} onClick={onClose}>Close (Esc)</button>
        </div>
        <div className={styles.modalBody}>
          {item.sentAt && <div className="muted" style={{ fontSize: "0.85rem" }}>Recorded {new Date(item.sentAt).toLocaleString()}. Not delivered: demo outbox only.</div>}
          <Email item={item} />
        </div>
      </div>
    </div>
  );
}
