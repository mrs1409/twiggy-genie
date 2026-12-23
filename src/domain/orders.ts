import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  carts,
  confirmations,
  orderItems,
  orders,
  restaurants,
  type Order,
  type OrderItem,
  type User,
} from "@/db/schema";
import { cartEta, cartProblems, cartTotal, describeCart, lockCart, rememberLimits, type FullCart } from "./cart";
import type { Ctx } from "./context";
import { DomainError, refuseIf } from "./errors";
import { placeOrderInput, previewInput, type PreviewInput } from "./inputs";
import { CANCEL_WINDOW_SECONDS, canCancel, orderStatus, timeline } from "./order-status";

export const SECOND_CONFIRMATION_ABOVE = 2000;
export const CONFIRMATION_MINUTES = 10;

// Why this total needs a second yes from the user, or null if it does not.
function secondConfirmationReason(user: User, total: number): string | null {
  const reasons = [
    total > SECOND_CONFIRMATION_ABOVE && `above ₹${SECOND_CONFIRMATION_ABOVE}`,
    user.budget !== null && total > user.budget && `above the user's budget of ₹${user.budget}`,
  ].filter(Boolean);
  return reasons.length > 0 ? `₹${total} is ${reasons.join(" and ")}` : null;
}

// A fingerprint of exactly what the user was shown. If the dishes, prices or
// address change, the fingerprint changes and the confirmation stops working.
// The cart id is included because it is new after every order, so an old
// confirmation cannot order the same dishes again.
function fingerprint(user: User, { cart, lines }: FullCart): string {
  const shown = [cart.id, user.address, user.lat, user.lng, lines.map((l) => [l.dish.id, l.dish.price, l.quantity])];
  return createHash("sha256").update(JSON.stringify(shown)).digest("hex");
}

async function issueConfirmation(tx: Db, user: User, cartHash: string, step: 1 | 2, now: Date) {
  const id = `conf_${randomBytes(18).toString("base64url")}`;
  const expiresAt = new Date(now.getTime() + CONFIRMATION_MINUTES * 60 * 1000);
  await tx.insert(confirmations).values({ id, userId: user.id, cartHash, step, createdAt: now, expiresAt });
  return { confirmation_id: id, expires_at: expiresAt.toISOString() };
}

// True if the user already gave the first yes for exactly this cart, and the second
// confirmation from it is still unused and valid.
async function firstYesGiven(tx: Db, user: User, cartHash: string, now: Date): Promise<boolean> {
  const [open] = await tx
    .select({ id: confirmations.id })
    .from(confirmations)
    .where(
      and(
        eq(confirmations.userId, user.id),
        eq(confirmations.cartHash, cartHash),
        eq(confirmations.step, 2),
        isNull(confirmations.usedAt),
        gt(confirmations.expiresAt, now),
      ),
    )
    .limit(1);
  return open !== undefined;
}

export async function previewOrder(ctx: Ctx, user: User, input: PreviewInput = {}) {
  await rememberLimits(ctx, user, previewInput.parse(input));
  return ctx.db.transaction(async (tx) => {
    const full = await lockCart(tx, user.id);
    refuseIf(cartProblems(user, full, ctx.now)[0]);
    const cartHash = fingerprint(user, full);
    // Previewing again, for example to answer a question, does not lose the first yes.
    const step = (await firstYesGiven(tx, user, cartHash, ctx.now)) ? 2 : 1;
    const confirmation = await issueConfirmation(tx, user, cartHash, step, ctx.now);
    const { problems: _none, ...cart } = describeCart(user, full, ctx.now);
    return {
      ...confirmation,
      ...cart,
      delivery_address: user.address,
      needs_second_confirmation: step === 1 && secondConfirmationReason(user, cart.total) !== null,
    };
  });
}

// Marks the confirmation used and returns it. The WHERE clause does all the
// checks in one statement, so of two simultaneous requests only one can win.
async function useConfirmation(tx: Db, id: string, user: User, now: Date) {
  const mine = and(eq(confirmations.id, id), eq(confirmations.userId, user.id));
  const [used] = await tx
    .update(confirmations)
    .set({ usedAt: now })
    .where(and(mine, isNull(confirmations.usedAt), gt(confirmations.expiresAt, now)))
    .returning();
  if (used) return used;

  // Another user's id gets the same answer as one that does not exist.
  const [existing] = await tx.select().from(confirmations).where(mine);
  if (!existing) {
    throw new DomainError("CONFIRMATION_NOT_FOUND", "Unknown confirmation id. Call preview_order to get one.");
  }
  if (existing.usedAt) {
    throw new DomainError("CONFIRMATION_USED", "This confirmation was already used. Preview the order again.");
  }
  throw new DomainError("CONFIRMATION_EXPIRED", "This confirmation has expired. Preview the order again.");
}

export async function placeOrder(ctx: Ctx, user: User, input: { confirmation_id: string }) {
  const { confirmation_id } = placeOrderInput.parse(input);

  // Any error below undoes the whole transaction, including "used".
  return ctx.db.transaction(async (tx) => {
    const confirmation = await useConfirmation(tx, confirmation_id, user, ctx.now);
    const full = await lockCart(tx, user.id);
    const { cart, restaurant, lines } = full;
    if (confirmation.cartHash !== fingerprint(user, full)) {
      throw new DomainError("CART_CHANGED", "The cart or address changed after the preview. Preview the order again.");
    }
    // Checked again: the restaurant may have closed, or the profile changed.
    refuseIf(cartProblems(user, full, ctx.now)[0]);

    const total = cartTotal(lines);
    const reason = secondConfirmationReason(user, total);
    if (reason && confirmation.step === 1) {
      const second = await issueConfirmation(tx, user, confirmation.cartHash, 2, ctx.now);
      return {
        result: "second_confirmation_required" as const,
        ...second,
        total,
        message: `Not ordered yet. ${reason}, so ask the user to confirm once more, then call place_order with this new confirmation id.`,
      };
    }

    const [order] = await tx
      .insert(orders)
      .values({
        id: `ORD-${randomBytes(6).toString("hex").toUpperCase()}`,
        userId: user.id,
        restaurantId: restaurant!.id, // cartProblems refused a cart without one
        confirmationId: confirmation.id,
        total,
        etaMinutes: cartEta(user, restaurant!, lines),
        address: user.address,
        placedAt: ctx.now,
      })
      .returning();
    const items = await tx
      .insert(orderItems)
      .values(
        lines.map((l) => ({
          orderId: order.id,
          dishId: l.dish.id,
          name: l.dish.name,
          price: l.dish.price,
          quantity: l.quantity,
        })),
      )
      .returning();
    await tx.delete(carts).where(eq(carts.id, cart.id));
    return { result: "placed" as const, order: describeOrder(order, restaurant!.name, items, ctx.now) };
  });
}

function describeOrder(order: Order, restaurantName: string, items: OrderItem[], now: Date) {
  return {
    order_id: order.id,
    status: orderStatus(order, now),
    restaurant: { id: order.restaurantId, name: restaurantName },
    items: items.map((i) => ({ dish_id: i.dishId, name: i.name, quantity: i.quantity, unit_price: i.price })),
    total: order.total,
    eta_minutes: order.etaMinutes,
    delivery_address: order.address,
    placed_at: order.placedAt.toISOString(),
    can_cancel: canCancel(order, now),
    timeline: timeline(order, now),
  };
}

export async function trackOrder(ctx: Ctx, user: User, orderId: string) {
  const [row] = await ctx.db
    .select({ order: orders, restaurantName: restaurants.name })
    .from(orders)
    .innerJoin(restaurants, eq(restaurants.id, orders.restaurantId))
    .where(and(eq(orders.id, orderId), eq(orders.userId, user.id)));
  if (!row) throw new DomainError("ORDER_NOT_FOUND", `You have no order ${orderId}.`);
  const items = await ctx.db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  return describeOrder(row.order, row.restaurantName, items, ctx.now);
}

export async function listOrders(ctx: Ctx, user: User) {
  const rows = await ctx.db
    .select({ order: orders, restaurantName: restaurants.name })
    .from(orders)
    .innerJoin(restaurants, eq(restaurants.id, orders.restaurantId))
    .where(eq(orders.userId, user.id))
    .orderBy(desc(orders.placedAt))
    .limit(20);
  return rows.map(({ order, restaurantName }) => ({
    order_id: order.id,
    status: orderStatus(order, ctx.now),
    restaurant: { id: order.restaurantId, name: restaurantName },
    total: order.total,
    placed_at: order.placedAt.toISOString(),
  }));
}

export async function cancelOrder(ctx: Ctx, user: User, orderId: string) {
  // The time check is part of the update, so it cannot be raced.
  const kitchenStarted = new Date(ctx.now.getTime() - CANCEL_WINDOW_SECONDS * 1000);
  const [cancelled] = await ctx.db
    .update(orders)
    .set({ cancelledAt: ctx.now })
    .where(
      and(
        eq(orders.id, orderId),
        eq(orders.userId, user.id),
        isNull(orders.cancelledAt),
        gt(orders.placedAt, kitchenStarted),
      ),
    )
    .returning();
  const order = await trackOrder(ctx, user, orderId); // also reports an unknown order
  if (!cancelled) {
    const why = order.status === "CANCELLED" ? "it is already cancelled" : `it is already ${order.status}`;
    throw new DomainError("CANNOT_CANCEL", `Order ${orderId} cannot be cancelled: ${why}.`);
  }
  return order;
}
