import { NextResponse } from "next/server";
import { loadRun, saveRun } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Reviewer decision on a draft comment: { reviewerStatus?: "pending"|"accepted"|"dismissed", editedText?: string } */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string; cid: string }> }) {
  const { id, cid } = await ctx.params;
  const run = await loadRun(id);
  const comment = run?.comments?.find((c) => c.id === cid);
  if (!run || !comment) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as { reviewerStatus?: string; editedText?: string };
  if (body.reviewerStatus) {
    if (!["pending", "accepted", "dismissed"].includes(body.reviewerStatus)) {
      return NextResponse.json({ error: "Invalid reviewerStatus" }, { status: 400 });
    }
    comment.reviewerStatus = body.reviewerStatus as typeof comment.reviewerStatus;
  }
  if (typeof body.editedText === "string") comment.editedText = body.editedText;
  await saveRun(run);
  return NextResponse.json(comment);
}
