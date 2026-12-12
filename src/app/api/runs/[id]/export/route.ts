import { NextResponse } from "next/server";
import { commentsCsv, reportMarkdown } from "@/lib/report";
import { loadRun } from "@/lib/store";

export const dynamic = "force-dynamic";

/** ?format=md (audit report) or ?format=csv (comment sheet). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const run = await loadRun(id);
  if (!run) return NextResponse.json({ error: "Run not found" }, { status: 404 });
  const format = new URL(req.url).searchParams.get("format") ?? "md";
  if (format === "csv") {
    return new Response(commentsCsv(run), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${id}-comments.csv"` },
    });
  }
  return new Response(reportMarkdown(run), {
    headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${id}-report.md"` },
  });
}
