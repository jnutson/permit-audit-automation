"use client";
import { useCallback, useState } from "react";
import type { OutreachItem, StoredCoordination } from "@/lib/types";
import { NO_OUTREACH_PARTIES, STATUS_LABELS } from "@/lib/labels";
import { DocChips, SectionHeading, SourceChip } from "./shared";
import { OutreachPanel, TaskPanel } from "./OutreachPanel";
import Outbox from "./Outbox";
import MessageViewer from "./MessageViewer";
import TribalPathway from "./TribalPathway";
import type { TabProps } from "./types";
import styles from "./coordination.module.css";

const STATUS_BADGE: Record<string, string> = {
  required: "badge-accent",
  conditional: "badge-warn",
  potentially_required: "badge-warn",
  unverified: "badge-low",
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function CoordinationTab({ run, refresh }: TabProps) {
  const [sentLocal, setSentLocal] = useState<Record<string, OutreachItem>>({});
  const [sending, setSending] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [viewing, setViewing] = useState<OutreachItem | null>(null);
  const [sendingAll, setSendingAll] = useState(false);

  const outreach = (run.outreach ?? []).map((o) => sentLocal[o.id] ?? o);
  const unsent = outreach.filter((o) => o.status !== "sent");
  const closeViewer = useCallback(() => setViewing(null), []);

  async function send(oid: string): Promise<boolean> {
    setSending((s) => new Set(s).add(oid));
    setErrors((e) => ({ ...e, [oid]: "" }));
    try {
      const [res] = await Promise.all([fetch(`/api/runs/${run.id}/outreach/${oid}/send`, { method: "POST" }), sleep(700)]);
      const data = (await res.json().catch(() => null)) as (OutreachItem & { error?: string }) | null;
      if (!res.ok || !data) throw new Error(data?.error ?? `Send failed (HTTP ${res.status})`);
      setSentLocal((m) => ({ ...m, [oid]: data }));
      await refresh();
      return true;
    } catch (e) {
      setErrors((er) => ({ ...er, [oid]: e instanceof Error ? e.message : "Send failed" }));
      return false;
    } finally {
      setSending((s) => { const n = new Set(s); n.delete(oid); return n; });
    }
  }

  async function sendAll() {
    setSendingAll(true);
    for (const o of unsent) {
      await send(o.id);
      await sleep(450);
    }
    setSendingAll(false);
  }

  const toggle = (party: string) =>
    setOpen((s) => { const n = new Set(s); if (n.has(party)) n.delete(party); else n.add(party); return n; });

  function renderRow(row: StoredCoordination) {
    const isOpen = open.has(row.party);
    const items = outreach.filter((o) => o.party === row.party);
    const tasks = (run.internalTasks ?? []).filter((t) => t.party === row.party);
    const noOutreach = NO_OUTREACH_PARTIES.includes(row.party);
    const detailsId = `coord-${row.party.replace(/\W+/g, "-")}`;
    return (
      <article key={row.party} className={`card ${styles.row} ${isOpen ? styles.open : ""}`}>
        <div className={styles.rowMain}>
          <div>
            <div className={styles.party}>{row.party}</div>
            <div className={styles.statusLine}>
              <span className={`badge ${STATUS_BADGE[row.status] ?? ""}`}>{STATUS_LABELS[row.status] ?? row.status}</span>
            </div>
          </div>
          <div>
            <div className={styles.label}>Next action</div>
            <p className={styles.next}>{row.nextAction}</p>
          </div>
          <button className={styles.toggle} aria-expanded={isOpen} aria-controls={detailsId} onClick={() => toggle(row.party)}>
            {isOpen ? "Hide details" : "Why / evidence"}
          </button>
        </div>
        {isOpen && (
          <div id={detailsId} className={`${styles.details} fade-in`}>
            <div>
              <SectionHeading>Why this party</SectionHeading>
              <p className={styles.reason}>{row.reason}</p>
            </div>
            {row.evidence?.length > 0 && (
              <div><SectionHeading>Project evidence</SectionHeading><DocChips items={row.evidence} /></div>
            )}
            {row.authority?.length > 0 && (
              <div>
                <SectionHeading>Authority</SectionHeading>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {row.authority.map((a, i) => <SourceChip key={i} run={run} c={a} />)}
                </div>
              </div>
            )}
          </div>
        )}
        {!noOutreach && items.map((o) => (
          <OutreachPanel
            key={o.id}
            item={o}
            sending={sending.has(o.id)}
            error={errors[o.id]}
            onSend={() => send(o.id)}
            onView={() => setViewing(o)}
          />
        ))}
        {noOutreach && tasks.length > 0 && (
          <TaskPanel tasks={tasks} tribal={row.party === "Tribal consultation (AB 52)"} />
        )}
      </article>
    );
  }

  const rows = run.coordination ?? [];
  return (
    <div className="fade-in">
      <TribalPathway run={run} />
      <div className={styles.banner} role="note">
        <strong>Demo mode:</strong> emails are recorded in the outbox below; none are actually delivered.
      </div>
      <div className={styles.toolbar}>
        <h2>Agency coordination</h2>
        {unsent.length > 0 && (
          <button className="btn btn-primary" onClick={sendAll} disabled={sendingAll || sending.size > 0}>
            {sendingAll ? <><span className="spinner" aria-hidden style={{ borderTopColor: "#fff" }} /> Sending…</> : `Send all drafts (${unsent.length})`}
          </button>
        )}
      </div>
      {rows.length === 0 ? (
        <div className="card muted" style={{ textAlign: "center", padding: 40 }}>No coordination rows for this run.</div>
      ) : (
        <div className={styles.rows}>
          {rows.map(renderRow)}
        </div>
      )}
      <Outbox items={outreach} onOpen={setViewing} />
      {viewing && <MessageViewer item={sentLocal[viewing.id] ?? viewing} onClose={closeViewer} />}
    </div>
  );
}
