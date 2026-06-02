export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const fetchCache = "force-no-store";

const REGISTRY_URL = process.env.REGISTRY_URL ?? "http://localhost:3000";

export async function GET(req: Request): Promise<Response> {
  const upstream = await fetch(`${REGISTRY_URL}/events/stream`, {
    headers: { accept: "text/event-stream" },
    signal: req.signal,
    cache: "no-store",
  });

  if (!upstream.ok || !upstream.body) {
    return Response.json(
      { error: `registry event stream failed: ${upstream.status}` },
      { status: 502 },
    );
  }

  // Manually pump upstream chunks into our own stream so Next flushes each SSE
  // frame immediately instead of buffering the (never-closing) proxied body.
  const reader = upstream.body.getReader();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
          return;
        }
        controller.enqueue(value);
      } catch {
        controller.close();
      }
    },
    cancel() {
      void reader.cancel();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
