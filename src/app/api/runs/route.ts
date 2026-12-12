import { NextResponse } from "next/server";
import { startReview } from "@/lib/pipeline";
import { getProject } from "@/lib/projects";

export const dynamic = "force-dynamic";

/** Start a review in the background. Returns the run id immediately; follow it via /api/runs/[id]/events. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { projectId?: string };
  if (!body.projectId || !getProject(body.projectId)) {
    return NextResponse.json({ error: "Unknown projectId" }, { status: 400 });
  }
  try {
    const runId = await startReview(body.projectId);
    return NextResponse.json({ runId });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
