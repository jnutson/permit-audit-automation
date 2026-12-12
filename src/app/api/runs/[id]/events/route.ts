import { loadRun } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Server-sent events. Each event is the full Run JSON, sent whenever the run changes
 * (stage transitions, log lines, partial results). The stream ends when the run finishes.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const encoder = new TextEncoder();
  let lastVersion = -1;
  let closed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      req.signal.addEventListener("abort", () => {
        closed = true;
      });
      while (!closed) {
        const run = await loadRun(id).catch(() => null);
        if (!run) {
          send({ error: "Run not found" });
          break;
        }
        if (run.version !== lastVersion) {
          lastVersion = run.version;
          send(run);
        }
        if (run.status !== "running") break;
        await new Promise((r) => setTimeout(r, 500));
      }
      try {
        controller.close();
      } catch {
        /* already closed */
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
