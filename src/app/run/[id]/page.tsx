"use client";
import Link from "next/link";
import { use, useState } from "react";
import LiveAnalysis, { totalElapsed } from "@/components/LiveAnalysis";
import CommentsTab from "@/components/results/CommentsTab";
import CoordinationTab from "@/components/results/CoordinationTab";
import FindingsTab from "@/components/results/FindingsTab";
import { useRun } from "@/components/useRun";
import styles from "./run.module.css";

type TabId = "findings" | "coordination" | "comments";

const STATUS = {
  running: { label: "Running", cls: "badge badge-accent" },
  complete: { label: "Complete", cls: "badge badge-ok" },
  error: { label: "Failed", cls: "badge badge-high" },
} as const;

export default function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { run, error, refresh } = useRun(id);
  const [userTab, setUserTab] = useState<TabId | null>(null);
  const [panelOpen, setPanelOpen] = useState<boolean | null>(null);

  if (!run) {
    return (
      <main className="container">
        <Link href="/" className={styles.back}>
          ← All projects
        </Link>
        {error ? (
          <div className={styles.alert} role="alert">
            {error}
          </div>
        ) : (
          <p className="muted">
            <span className="spinner" /> Loading review…
          </p>
        )}
      </main>
    );
  }

  const st = STATUS[run.status];
  const done = run.status === "complete";
  const expanded = panelOpen ?? !done;
  const tabs: { id: TabId; label: string; ready: boolean; count?: number; sub?: number }[] = [
    { id: "findings", label: "Findings", ready: !!run.findings, count: run.findings?.length },
    {
      id: "coordination",
      label: "Agency coordination",
      ready: !!run.coordination,
      count: run.coordination?.length,
      sub: run.outreach?.length,
    },
    { id: "comments", label: "Draft comments", ready: !!run.comments, count: run.comments?.length },
  ];
  const active = userTab && tabs.find((t) => t.id === userTab)?.ready ? userTab : (tabs.find((t) => t.ready)?.id ?? null);
  const p = run.profile;
  const facts: [string, string][] = p
    ? [
        ["Units", p.units?.toString() ?? "—"],
        ["Acres", p.acres?.toString() ?? "—"],
        ["Case number", p.caseNumber],
        ["Entitlements", p.entitlements.join(", ") || "—"],
        ["Lead agency", p.leadAgency],
      ]
    : [];

  return (
    <main className="container">
      <div className={styles.noPrint}>
        <Link href="/" className={styles.back}>
          ← All projects
        </Link>
      </div>

      <header className={styles.top}>
        <div>
          <h1 className={styles.title}>{p?.projectName ?? run.projectId}</h1>
          <p className={`${styles.sub} muted`}>
            {p ? <span className="mono">{p.caseNumber}</span> : "Preparing review"} <span className={st.cls}>{st.label}</span>
          </p>
        </div>
        {done && (
          <div className={`${styles.exports} ${styles.noPrint}`}>
            <a className="btn" href={`/api/runs/${id}/export?format=md`} download>
              Download report (.md)
            </a>
            <a className="btn" href={`/api/runs/${id}/export?format=csv`} download>
              Comment sheet (.csv)
            </a>
            <button className="btn" onClick={() => window.print()}>
              Print / save PDF
            </button>
          </div>
        )}
      </header>

      {expanded ? (
        <div className={styles.analysis}>
          <LiveAnalysis run={run} />
          {done && (
            <button className={`${styles.link} ${styles.noPrint}`} onClick={() => setPanelOpen(false)}>
              Collapse analysis
            </button>
          )}
        </div>
      ) : (
        <button className={`card ${styles.bar} ${styles.noPrint}`} onClick={() => setPanelOpen(true)} aria-expanded="false">
          <span className={styles.barCheck}>✓</span>
          <span>
            Analysis complete in <strong>{Math.round(totalElapsed(run, 0))}s</strong>
            {run.usage && ` · ${run.usage.calls} Claude calls · ${(run.usage.inputTokens + run.usage.outputTokens).toLocaleString()} tokens`}
          </span>
          <span className={styles.barAction}>Show details</span>
        </button>
      )}

      {p && (
        <dl className={`${styles.facts} fade-in`}>
          {facts.map(([k, v]) => (
            <div key={k} className={styles.fact}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className={`${styles.tabs} ${styles.noPrint}`} role="tablist" aria-label="Review results">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`panel-${t.id}`}
            disabled={!t.ready}
            className={`${styles.tab} ${active === t.id ? styles.tabActive : ""}`}
            onClick={() => setUserTab(t.id)}
          >
            {t.label}
            {t.ready ? (
              <span className={styles.count}>{t.count}</span>
            ) : (
              run.status === "running" && <span className="spinner" />
            )}
            {t.ready && t.sub ? <span className={styles.sub2}>{t.sub} emails</span> : null}
          </button>
        ))}
      </div>

      {tabs.map(
        (t) =>
          t.ready && (
            <section
              key={t.id}
              role="tabpanel"
              id={`panel-${t.id}`}
              aria-labelledby={`tab-${t.id}`}
              className={`${styles.panel} ${active === t.id ? "" : styles.panelHidden} fade-in`}
            >
              <h2 className={styles.printHeading}>{t.label}</h2>
              {t.id === "findings" && <FindingsTab run={run} refresh={refresh} />}
              {t.id === "coordination" && <CoordinationTab run={run} refresh={refresh} />}
              {t.id === "comments" && <CommentsTab run={run} refresh={refresh} />}
            </section>
          ),
      )}
      {!active && run.status === "running" && (
        <p className={`${styles.waiting} muted`}>Results will appear here as the analysis completes each stage.</p>
      )}
    </main>
  );
}
