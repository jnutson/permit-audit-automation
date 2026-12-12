import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { runsDir } from "./projects";
import type { Run, StageId } from "./types";

const runFile = (id: string) => path.join(runsDir(), id, "run.json");

/** Atomic write so SSE readers never see a half-written file. */
export async function saveRun(run: Run): Promise<void> {
  run.version += 1;
  const file = runFile(run.id);
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await writeFile(tmp, JSON.stringify(run, null, 2));
  await rename(tmp, file);
}

export async function loadRun(id: string): Promise<Run | null> {
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return null;
  const file = runFile(id);
  if (!existsSync(file)) return null;
  return JSON.parse(await readFile(file, "utf8")) as Run;
}

export async function listRuns(projectId?: string): Promise<Run[]> {
  if (!existsSync(runsDir())) return [];
  const ids = await readdir(runsDir());
  const runs = (await Promise.all(ids.map((id) => loadRun(id)))).filter((r): r is Run => r !== null);
  return runs
    .filter((r) => !projectId || r.projectId === projectId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const STAGE_LABELS: Record<StageId, string> = {
  extract: "Extracting documents",
  profile: "Building project profile",
  research: "Researching official guidance",
  audit: "Evaluating requirements",
  comments: "Generating findings and comments",
};

export function newRun(projectId: string, model: string): Run {
  const id = `run-${new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    projectId,
    version: 0,
    status: "running",
    createdAt: new Date().toISOString(),
    model,
    stages: (Object.keys(STAGE_LABELS) as StageId[]).map((s) => ({
      id: s,
      label: STAGE_LABELS[s],
      status: "pending",
    })),
    log: [],
  };
}
