import { trackOrder } from "@/domain/orders";
import { makeCtx, route } from "@/lib/http";

export const maxDuration = 300;
const CHECK_EVERY_MS = 3000;
const CLOSE_AFTER_MS = 280_000; // before Vercel would; the browser then reconnects by itself

const finished = (status: string) => status === "DELIVERED" || status === "CANCELLED";

// Live order status as server-sent events: one event now, then one per change.
export const GET = route<{ id: string }>(async ({ ctx, user, params, request }) => {
  let order = await trackOrder(ctx, user, params.id); // refuses an order of another user
  const encoder = new TextEncoder();
  const event = () => encoder.encode(`retry: 1000\ndata: ${JSON.stringify(order)}\n\n`);
  const closeAt = Date.now() + CLOSE_AFTER_MS;

  const stream = new ReadableStream({
    async start(controller) {
      try {
        controller.enqueue(event());
        while (!finished(order.status) && Date.now() < closeAt && !request.signal.aborted) {
          await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY_MS));
          const latest = await trackOrder(makeCtx(), user, params.id);
          const changed = latest.status !== order.status || latest.can_cancel !== order.can_cancel;
          order = latest;
          if (changed) controller.enqueue(event());
        }
        controller.close();
      } catch {
        // The browser left, or the database was briefly away. It reconnects if it is still there.
        try {
          controller.close();
        } catch {}
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" } });
});
