"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Run } from "@/lib/types";

/** Live run state: streams via SSE, falls back to fetch on stream errors. */
export function useRun(runId: string) {
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const finished = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/runs/${runId}`, { cache: "no-store" });
      if (!res.ok) throw new Error(res.status === 404 ? "Run not found" : `Request failed (${res.status})`);
      const data = (await res.json()) as Run;
      if (data.status !== "running") finished.current = true;
      if (alive.current) {
        setRun(data);
        setError(null);
      }
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    }
  }, [runId]);

  useEffect(() => {
    alive.current = true;
    let es: EventSource | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;

    const startPolling = () => {
      if (poll) return;
      const tick = async () => {
        await refresh();
        if (finished.current && poll) {
          clearInterval(poll);
          poll = null;
        }
      };
      void tick();
      poll = setInterval(() => void tick(), 1500);
    };

    finished.current = false;
    es = new EventSource(`/api/runs/${runId}/events`);
    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data) as Run | { error: string };
        if ("error" in data && !("id" in data)) {
          setError(data.error);
          es?.close();
          return;
        }
        const next = data as Run;
        setRun(next);
        setError(null);
        if (next.status !== "running") {
          finished.current = true;
          es?.close();
        }
      } catch {
        /* ignore malformed frame */
      }
    };
    es.onerror = () => {
      // Stream ended or dropped: close it and fetch the current state once (poll while still running).
      es?.close();
      es = null;
      if (finished.current) return;
      startPolling();
    };

    return () => {
      alive.current = false;
      es?.close();
      if (poll) clearInterval(poll);
    };
  }, [runId, refresh]);

  return { run, error, refresh };
}
