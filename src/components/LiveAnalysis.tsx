"use client";
import { useEffect, useRef, useState } from "react";
import type { Run, Stage } from "@/lib/types";
import styles from "./LiveAnalysis.module.css";

const fmt = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  return s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`;
};
const fmtOffset = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function StageIcon({ status }: { status: Stage["status"] }) {
  if (status === "running") return <span className="spinner" aria-label="Running" />;
  if (status === "done")
    return (
      <span className={`${styles.icon} ${styles.iconDone}`} aria-label="Done">
        ✓
      </span>
    );
  if (status === "error")
    return (
      <span className={`${styles.icon} ${styles.iconError}`} aria-label="Failed">
        ✕
      </span>
    );
  return <span className={`${styles.icon} ${styles.iconPending}`} aria-label="Pending" />;
}

export function totalElapsed(run: Run, now: number): number {
  const start = new Date(run.createdAt).getTime();
  const ends = run.stages.map((s) => (s.endedAt ? new Date(s.endedAt).getTime() : 0));
  const end = run.status === "running" ? now : Math.max(start, ...ends);
  return (end - start) / 1000;
}

export default function LiveAnalysis({ run }: { run: Run }) {
  const [now, setNow] = useState(() => Date.now());
  const logRef = useRef<HTMLDivElement>(null);
  const running = run.status === "running";

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [run.log.length]);

  const start = new Date(run.createdAt).getTime();
  const elapsed = (s: Stage) => {
    if (!s.startedAt) return null;
    const a = new Date(s.startedAt).getTime();
    const b = s.endedAt ? new Date(s.endedAt).getTime() : now;
    return (b - a) / 1000;
  };

  return (
    <section className={`card ${styles.panel}`} aria-label="Live analysis">
      <div className={styles.grid}>
        <ol className={styles.stepper}>
          {run.stages.map((s) => {
            const sec = elapsed(s);
            return (
              <li key={s.id} className={`${styles.step} ${styles[s.status]}`}>
                <StageIcon status={s.status} />
                <div className={styles.stepBody}>
                  <div className={styles.stepHead}>
                    <span className={styles.stepLabel}>{s.label}</span>
                    {sec !== null && <span className={`${styles.time} mono`}>{fmt(sec)}</span>}
                  </div>
                  {s.status === "done" && s.detail && <div className={`${styles.detail} fade-in`}>{s.detail}</div>}
                </div>
              </li>
            );
          })}
        </ol>

        <div className={styles.logWrap}>
          <div className={styles.logTitle}>Activity</div>
          <div ref={logRef} className={styles.log} role="log" aria-live="off">
            {run.log.length === 0 && <div className={styles.logEmpty}>Waiting for the first update…</div>}
            {run.log.map((l, i) => (
              <div key={i} className={`${styles.line} fade-in`}>
                <span className={styles.ts}>{fmtOffset((new Date(l.t).getTime() - start) / 1000)}</span>
                <span className={styles.tag}>{l.stage}</span>
                <span className={styles.msg}>{l.message}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {run.status === "complete" && (
        <p className={styles.summary}>
          Review finished in <strong>{fmt(totalElapsed(run, now))}</strong>
          {run.usage && (
            <>
              {" · "}
              {run.usage.calls} Claude calls · {(run.usage.inputTokens + run.usage.outputTokens).toLocaleString()} tokens
            </>
          )}
        </p>
      )}
      {run.status === "error" && (
        <div className={styles.alert} role="alert">
          <strong>Review failed.</strong> {run.error ?? "An unknown error occurred."}
        </div>
      )}
    </section>
  );
}
