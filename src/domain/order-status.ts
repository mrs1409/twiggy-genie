import type { Order } from "@/db/schema";

// The simulator. Status is worked out from the time since placing, so there is
// no background job to run or to fail. Seconds after placing:
const STAGES = [
  { status: "PLACED", startsAt: 0 },
  { status: "ACCEPTED", startsAt: 45 },
  { status: "PREPARING", startsAt: 150 },
  { status: "OUT_FOR_DELIVERY", startsAt: 240 },
  { status: "DELIVERED", startsAt: 360 },
] as const;

export type OrderStatus = (typeof STAGES)[number]["status"] | "CANCELLED";

// Cancelling works until the kitchen starts.
export const CANCEL_WINDOW_SECONDS = 150;

type Times = Pick<Order, "placedAt" | "cancelledAt">;

const secondsSince = (from: Date, now: Date) => (now.getTime() - from.getTime()) / 1000;

export function orderStatus(order: Times, now: Date): OrderStatus {
  if (order.cancelledAt) return "CANCELLED";
  const elapsed = secondsSince(order.placedAt, now);
  return STAGES.findLast((s) => elapsed >= s.startsAt)?.status ?? "PLACED";
}

export function canCancel(order: Times, now: Date): boolean {
  return !order.cancelledAt && secondsSince(order.placedAt, now) < CANCEL_WINDOW_SECONDS;
}

// The stages reached so far, with the time each one started.
export function timeline(order: Times, now: Date): { status: OrderStatus; at: string }[] {
  const end = order.cancelledAt ?? now;
  const reached: { status: OrderStatus; at: string }[] = STAGES.filter(
    (s) => s.startsAt === 0 || secondsSince(order.placedAt, end) >= s.startsAt,
  ).map((s) => ({
    status: s.status,
    at: new Date(order.placedAt.getTime() + s.startsAt * 1000).toISOString(),
  }));
  if (order.cancelledAt) reached.push({ status: "CANCELLED", at: order.cancelledAt.toISOString() });
  return reached;
}
