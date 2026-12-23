// Checks on real Postgres that simultaneous requests cannot double an order.
// The unit tests use a single connection, so they cannot show this.
import { eq } from "drizzle-orm";
import { connect } from "@/db/client";
import { orders, users } from "@/db/schema";
import { addToCart, viewCart } from "@/domain/cart";
import { placeOrder, previewOrder } from "@/domain/orders";
import { createUser } from "@/domain/users";

const { db, close } = connect(process.env.DATABASE_URL);
// A fixed lunchtime, so the check also works at night.
const ctx = { db, now: new Date("2026-12-23T13:00:00+05:30") };
const user = await createUser(ctx, { diet: "nonveg", city: "Bengaluru" });

function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${JSON.stringify(actual)}`);
  if (!ok) process.exitCode = 1;
}

try {
  const times = <T>(n: number, run: () => Promise<T>) => Promise.allSettled(Array.from({ length: n }, run));

  await times(10, () => addToCart(ctx, user, { dish_id: "D0002" }));
  check("10 adds at once give quantity 10", (await viewCart(ctx, user)).items.map((i) => i.quantity), [10]);

  await addToCart(ctx, user, { dish_id: "D0002", mode: "set", quantity: 1 });
  const { confirmation_id } = await previewOrder(ctx, user);
  const results = await times(10, () => placeOrder(ctx, user, { confirmation_id }));
  check("10 places with one confirmation succeed once", results.filter((r) => r.status === "fulfilled").length, 1);
  const refusals = results.flatMap((r) => (r.status === "rejected" ? [r.reason.code ?? r.reason.message] : []));
  check("the other 9 are refused as used", refusals, Array(9).fill("CONFIRMATION_USED"));

  // Two different confirmations for the same cart: only one order may result.
  await addToCart(ctx, user, { dish_id: "D0002" });
  const ids = [await previewOrder(ctx, user), await previewOrder(ctx, user)].map((p) => p.confirmation_id);
  const both = await Promise.allSettled(ids.map((id) => placeOrder(ctx, user, { confirmation_id: id })));
  check("2 confirmations for one cart succeed once", both.filter((r) => r.status === "fulfilled").length, 1);

  check("orders in the database", (await db.select().from(orders).where(eq(orders.userId, user.id))).length, 2);
} finally {
  await db.delete(users).where(eq(users.id, user.id)); // also deletes its cart and orders
  await close();
}
