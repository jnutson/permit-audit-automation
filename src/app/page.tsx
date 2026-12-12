"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "./page.module.css";

type ProjectSummary = {
  id: string;
  name: string;
  caseNumber: string;
  location: string;
  documents: { id: string; title: string; role: "primary" | "appendix"; present: boolean }[];
  lastRun: { id: string; status: "running" | "complete" | "error"; createdAt: string } | null;
};

type StatusInfo = { label: string; cls: string };
const STATUS: Record<string, StatusInfo> & { none: StatusInfo } = {
  none: { label: "Not reviewed", cls: "badge" },
  running: { label: "Running", cls: "badge badge-accent" },
  complete: { label: "Complete", cls: "badge badge-ok" },
  error: { label: "Failed", cls: "badge badge-high" },
};

export default function ProjectQueue() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/projects", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Request failed (${r.status})`))))
      .then(setProjects)
      .catch((e: Error) => setError(e.message));
  }, []);

  async function start(projectId: string) {
    setStarting(projectId);
    setError(null);
    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId }),
      });
      const data = (await res.json()) as { runId?: string; error?: string };
      if (!res.ok || !data.runId) throw new Error(data.error ?? "Could not start the review");
      router.push(`/run/${data.runId}`);
    } catch (e) {
      setError((e as Error).message);
      setStarting(null);
    }
  }

  return (
    <main className="container">
      <header className={styles.header}>
        <p className={styles.eyebrow}>Project queue</p>
        <h1 className={styles.title}>CEQA Permit Review Copilot</h1>
        <p className={styles.tagline}>
          One click turns a project&apos;s environmental documents into an evidence-backed review, agency
          coordination, and draft comments.
        </p>
      </header>

      {error && (
        <div className={styles.alert} role="alert">
          {error}
        </div>
      )}
      {!projects && !error && (
        <div className={`${styles.loading} muted`}>
          <span className="spinner" /> Loading projects…
        </div>
      )}

      <div className={styles.list}>
        {projects?.map((p) => {
          const st = STATUS[p.lastRun?.status ?? "none"] ?? STATUS.none;
          const missing = p.documents.filter((d) => !d.present).length;
          return (
            <article key={p.id} className={`card ${styles.project} fade-in`}>
              <div className={styles.top}>
                <div>
                  <h2 className={styles.name}>{p.name}</h2>
                  <p className={`${styles.meta} muted`}>
                    <span className="mono">{p.caseNumber}</span> · {p.location}
                  </p>
                </div>
                <span className={st.cls}>{st.label}</span>
              </div>

              <div>
                <p className={styles.sectionLabel}>
                  Document inventory{missing > 0 ? ` · ${missing} not in document set` : ""}
                </p>
                <ul className={styles.docs}>
                  {p.documents.map((d) => (
                    <li key={d.id} className={d.present ? styles.docOk : styles.docMissing}>
                      <span aria-hidden="true">{d.present ? "✓" : "–"}</span>
                      <span>{d.title}</span>
                      {!d.present && <span className={styles.docNote}>not in document set</span>}
                    </li>
                  ))}
                </ul>
              </div>

              <div className={styles.actions}>
                <button className="btn btn-primary" onClick={() => start(p.id)} disabled={starting !== null}>
                  {starting === p.id && <span className="spinner" style={{ borderTopColor: "#fff" }} />}
                  {starting === p.id ? "Starting…" : "Run next review"}
                </button>
                {p.lastRun && (
                  <Link className="btn" href={`/run/${p.lastRun.id}`}>
                    View last review
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </main>
  );
}
