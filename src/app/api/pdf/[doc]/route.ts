import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { MIKASA, projectDir } from "@/lib/projects";

export const dynamic = "force-dynamic";

/** Serve a project PDF inline. Open with #page=N to jump to a page. Only registered project documents are served. */
export async function GET(_req: Request, ctx: { params: Promise<{ doc: string }> }) {
  const { doc } = await ctx.params;
  const entry = MIKASA.documents.find((d) => d.id === doc && d.file);
  if (!entry?.file) return NextResponse.json({ error: "Document not found" }, { status: 404 });
  const file = path.join(projectDir(MIKASA.id), entry.file);
  if (!existsSync(file)) return NextResponse.json({ error: "File missing; run npm run ingest" }, { status: 404 });
  const buf = await readFile(file);
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${entry.file}"` },
  });
}
