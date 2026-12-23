"use client";
import { useEffect, useState } from "react";
import type { Order } from "./types";

const STAGES = [
  ["PLACED", "Placed"],
  ["ACCEPTED", "Accepted"],
  ["PREPARING", "Preparing"],
  ["OUT_FOR_DELIVERY", "On the way"],
  ["DELIVERED", "Delivered"],
] as const;

const finished = (order: Order) => order.status === "DELIVERED" || order.status === "CANCELLED";

// Follows one order over server-sent events. The browser reconnects by itself.
export function useLiveOrder(orderId: string | null): Order | null {
  const [order, setOrder] = useState<Order | null>(null);
  useEffect(() => {
    if (!orderId) return;
    const events = new EventSource(`/api/orders/${orderId}/events`);
    events.onmessage = (event) => {
      const latest = JSON.parse(event.data) as Order;
      setOrder(latest);
      if (finished(latest)) events.close();
    };
    return () => events.close();
  }, [orderId]);
  return order?.order_id === orderId ? order : null;
}

export function OrderStatus({ order }: { order: Order }) {
  const reached = STAGES.findIndex(([status]) => status === order.status);
  return (
    <div className="order">
      <div className="row">
        <strong>{order.restaurant.name}</strong>
        <span>₹{order.total}</span>
      </div>
      <p className="muted">{order.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</p>
      {order.status === "CANCELLED" ? (
        <p className="cancelled">Cancelled</p>
      ) : (
        <ol className="stages" aria-label="Order progress">
          {STAGES.map(([status, label], i) => (
            <li key={status} className={i <= reached ? "reached" : ""} aria-current={i === reached ? "step" : undefined}>
              {label}
            </li>
          ))}
        </ol>
      )}
      <p className="muted">
        {order.order_id}
        {order.can_cancel && " · can still be cancelled, just ask"}
      </p>
    </div>
  );
}
