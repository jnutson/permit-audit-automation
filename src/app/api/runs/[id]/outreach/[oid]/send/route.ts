import { NextResponse } from "next/server";
import { sendOutreach } from "@/lib/outreach";

export const dynamic = "force-dynamic";

/** Demo send: records the email as sent in the run outbox. Nothing is delivered anywhere. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string; oid: string }> }) {
  const { id, oid } = await ctx.params;
  try {
    const item = await sendOutreach(id, oid);
    return NextResponse.json(item);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
