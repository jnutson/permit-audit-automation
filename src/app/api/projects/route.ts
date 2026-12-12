import { existsSync } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { PROJECTS, projectDir } from "@/lib/projects";
import { listRuns } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const out = [];
  for (const p of Object.values(PROJECTS)) {
    const runs = await listRuns(p.id);
    const last = runs[0];
    out.push({
      id: p.id,
      name: p.name,
      caseNumber: p.caseNumber,
      location: p.location,
      documents: p.documents.map((d) => ({
        id: d.id,
        title: d.title,
        role: d.role,
        present: !!d.file && existsSync(path.join(projectDir(p.id), d.file)),
      })),
      lastRun: last ? { id: last.id, status: last.status, createdAt: last.createdAt } : null,
    });
  }
  return NextResponse.json(out);
}
