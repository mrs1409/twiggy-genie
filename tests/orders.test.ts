import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, test } from "vitest";
import type { Db } from "@/db/client";
import { dishes, orders, restaurants, users, type User } from "@/db/schema";
import { addToCart, viewCart } from "@/domain/cart";
import { cancelOrder, listOrders, placeOrder, previewOrder, trackOrder } from "@/domain/orders";
import { expectRefusal, findDish, later, LUNCH, makeUser, testDb } from "./helpers";

let db: Db;
let user: User;
const at = (now = LUNCH) => ({ db, now });

beforeAll(async () => {
  db = await testDb();
});
beforeEach(async () => {
  user = await makeUser(at());
});

const orderCount = async (u = user) => (await db.select().from(orders).where(eq(orders.userId, u.id))).length;

// Fills the cart so that it costs exactly `total`, by pricing one dish for the test.
async function cartCosting(total: number, u = user) {
  const dish = await findDish(db, { city: u.city, free: true });
  await db.update(dishes).set({ price: total }).where(eq(dishes.id, dish.id));
  await addToCart(at(), u, { dish_id: dish.id });
  return dish;
}

// Sends only the id, as a real client does.
const confirm = (c: { confirmation_id: string }, now = LUNCH) =>
  placeOrder(at(now), user, { confirmation_id: c.confirmation_id });

async function placed(u = user) {
  await addToCart(at(), u, { dish_id: "D0002" });
  const { confirmation_id } = await previewOrder(at(), u);
  const result = await placeOrder(at(), u, { confirmation_id });
  if (result.result !== "placed") throw new Error("expected the order to be placed");
  return result.order;
}

describe("preview and place", () => {
  it("places an order that matches the preview, and empties the cart", async () => {
    await addToCart(at(), user, { dish_id: "D0002", quantity: 2, allergens: ["soy"], max_total: 600 });
    const preview = await previewOrder(at(), user);
    expect(preview).toMatchObject({ total: 572, needs_second_confirmation: false, over_budget: false });
    expect(await orderCount()).toBe(0); // a preview alone orders nothing

    const result = await placeOrder(at(), user, { confirmation_id: preview.confirmation_id });
    expect(result).toMatchObject({
      result: "placed",
      order: {
        status: "PLACED",
        total: 572,
        eta_minutes: preview.eta_minutes,
        delivery_address: preview.delivery_address,
        items: [{ dish_id: "D0002", quantity: 2, unit_price: 286 }],
        can_cancel: true,
      },
    });
    expect(await orderCount()).toBe(1);
    expect(await viewCart(at(), user)).toMatchObject({ items: [], stated_allergens: [], max_total: null });
  });

  it("refuses to preview an empty cart", async () => {
    await expectRefusal(previewOrder(at(), user), "CART_EMPTY");
  });

});

describe("above the profile budget", () => {
  // The dish costs Rs 286.
  test.each([
    [287, false],
    [286, false],
    [285, true],
  ])("with a budget of %i, a second confirmation is needed: %s", async (budget, needed) => {
    user = await makeUser(at(), { budget });
    await addToCart(at(), user, { dish_id: "D0002" });
    const preview = await previewOrder(at(), user);
    expect(preview).toMatchObject({ over_budget: needed, needs_second_confirmation: needed });

    const first = await confirm(preview);
    if (first.result === "placed") return expect(needed).toBe(false);
    expect(needed).toBe(true);
    expect(first.message).toMatch(/above the user's budget of ₹285/);
    expect(await orderCount()).toBe(0);
    await expectRefusal(confirm(preview), "CONFIRMATION_USED");
    expect((await confirm(first)).result).toBe("placed");
    expect(await orderCount()).toBe(1);
  });

  it("asks once, not twice, when the total is also above Rs 2,000", async () => {
    user = await makeUser(at(), { budget: 500 });
    await cartCosting(2001);
    const first = await confirm(await previewOrder(at(), user));
    if (first.result !== "second_confirmation_required") throw new Error("expected a second confirmation");
    expect(first.message).toMatch(/above ₹2000 and above the user's budget of ₹500/);
    expect((await confirm(first)).result).toBe("placed");
  });
});

describe("a confirmation id does not work when it is", () => {
  let id: string;
  beforeEach(async () => {
    await addToCart(at(), user, { dish_id: "D0002" });
    id = (await previewOrder(at(), user)).confirmation_id;
  });
  const place = (now = LUNCH, u = user, confirmation_id = id) => placeOrder(at(now), u, { confirmation_id });

  it("made up", async () => {
    await expectRefusal(place(LUNCH, user, "conf_made_up"), "CONFIRMATION_NOT_FOUND");
    await expect(place(LUNCH, user, "")).rejects.toThrow();
    expect(await orderCount()).toBe(0);
  });

  it("expired, to the second", async () => {
    await expectRefusal(place(later(600)), "CONFIRMATION_EXPIRED");
    expect(await orderCount()).toBe(0);
    expect((await place(later(599))).result).toBe("placed");
  });

  it("already used", async () => {
    await place();
    await expectRefusal(place(), "CONFIRMATION_USED");
    expect(await orderCount()).toBe(1);
  });

  it("someone else's, even with an identical cart", async () => {
    const thief = await makeUser(at());
    await addToCart(at(), thief, { dish_id: "D0002" });
    await expectRefusal(place(LUNCH, thief), "CONFIRMATION_NOT_FOUND");
    expect(await orderCount(thief)).toBe(0);
    expect((await place()).result).toBe("placed"); // the owner can still use it
  });

  it("for a cart that changed", async () => {
    await addToCart(at(), user, { dish_id: "D0002" });
    await expectRefusal(place(), "CART_CHANGED");
    expect(await orderCount()).toBe(0);
  });

  it("for a price that changed", async () => {
    const dish = await findDish(db, { restaurantId: "R002", city: "Mumbai" });
    user = await makeUser(at(), { city: "Mumbai" });
    await addToCart(at(), user, { dish_id: dish.id });
    id = (await previewOrder(at(), user)).confirmation_id;
    await db.update(dishes).set({ price: dish.price + 1 }).where(eq(dishes.id, dish.id));
    await expectRefusal(place(), "CART_CHANGED");
  });

  it("for an address that changed", async () => {
    const [moved] = await db.update(users).set({ address: "221B Baker Street" }).where(eq(users.id, user.id)).returning();
    await expectRefusal(place(LUNCH, moved), "CART_CHANGED");
  });

  it("left over from before the same dishes were ordered", async () => {
    const spare = (await previewOrder(at(), user)).confirmation_id;
    await place();
    await addToCart(at(), user, { dish_id: "D0002" });
    await expectRefusal(place(LUNCH, user, spare), "CART_CHANGED");
    expect(await orderCount()).toBe(1);
  });
});

describe("rules are checked again at preview and at place", () => {
  it("an allergen added to the profile", async () => {
    const dairy = await findDish(db, { contains: "dairy" });
    await addToCart(at(), user, { dish_id: dairy.id });
    const { confirmation_id } = await previewOrder(at(), user);
    const [changed] = await db.update(users).set({ allergens: ["dairy"] }).where(eq(users.id, user.id)).returning();
    await expectRefusal(previewOrder(at(), changed), "ALLERGEN_BLOCKED");
    await expectRefusal(placeOrder(at(), changed, { confirmation_id }), "ALLERGEN_BLOCKED");
    expect(await orderCount()).toBe(0);
  });

  it("a diet that became stricter", async () => {
    await addToCart(at(), user, { dish_id: "D0002" }); // chicken
    const { confirmation_id } = await previewOrder(at(), user);
    const [changed] = await db.update(users).set({ diet: "veg" }).where(eq(users.id, user.id)).returning();
    await expectRefusal(previewOrder(at(), changed), "DIET_BLOCKED");
    await expectRefusal(placeOrder(at(), changed, { confirmation_id }), "DIET_BLOCKED");
  });

  it("an allergen or limit stated only at preview", async () => {
    const dairy = await findDish(db, { contains: "dairy" });
    await addToCart(at(), user, { dish_id: dairy.id });
    await expectRefusal(previewOrder(at(), user, { max_total: 10 }), "OVER_MAX_TOTAL");
    await expectRefusal(previewOrder(at(), user, { allergens: ["milk"], max_total: null }), "ALLERGEN_BLOCKED");
    await expectRefusal(previewOrder(at(), user), "ALLERGEN_BLOCKED"); // remembered
  });

  it("a restaurant that closed since", async () => {
    const lastMinute = new Date("2026-12-23T22:55:00+05:30");
    await addToCart(at(lastMinute), user, { dish_id: "D0002" });
    const { confirmation_id } = await previewOrder(at(lastMinute), user);
    const afterClosing = new Date("2026-12-23T23:01:00+05:30");
    await expectRefusal(previewOrder(at(afterClosing), user), "RESTAURANT_CLOSED");
    await expectRefusal(placeOrder(at(afterClosing), user, { confirmation_id }), "RESTAURANT_CLOSED");

    await db.update(restaurants).set({ isOpen: false }).where(eq(restaurants.id, "R001"));
    await expectRefusal(placeOrder(at(lastMinute), user, { confirmation_id }), "RESTAURANT_CLOSED");
    await db.update(restaurants).set({ isOpen: true }).where(eq(restaurants.id, "R001"));
    expect((await placeOrder(at(lastMinute), user, { confirmation_id })).result).toBe("placed");
  });
});

describe("above Rs 2,000", () => {
  test.each([
    [1999, false],
    [2000, false],
    [2001, true],
  ])("a total of %i needs a second confirmation: %s", async (total, needed) => {
    await cartCosting(total);
    const preview = await previewOrder(at(), user);
    expect(preview).toMatchObject({ total, needs_second_confirmation: needed });

    const first = await confirm(preview);
    if (!needed) return expect(first.result).toBe("placed");

    expect(first.result).toBe("second_confirmation_required");
    expect(await orderCount()).toBe(0);
    if (first.result !== "second_confirmation_required") return;
    expect(first.confirmation_id).not.toBe(preview.confirmation_id);
    await expectRefusal(confirm(preview), "CONFIRMATION_USED"); // repeating the first id fails
    expect((await confirm(first)).result).toBe("placed");
    expect(await orderCount()).toBe(1);
  });

  it("the second confirmation also expires, and dies if the cart changes", async () => {
    const dish = await cartCosting(2500);
    const first = await confirm(await previewOrder(at(), user));
    if (first.result !== "second_confirmation_required") throw new Error("expected a second confirmation");
    await expectRefusal(confirm(first, later(600)), "CONFIRMATION_EXPIRED");
    await addToCart(at(), user, { dish_id: dish.id });
    await expectRefusal(confirm(first), "CART_CHANGED");
    expect(await orderCount()).toBe(0);
  });
});

describe("previewing again after the first yes", () => {
  async function firstYes() {
    const dish = await cartCosting(2500);
    const first = await confirm(await previewOrder(at(), user));
    if (first.result !== "second_confirmation_required") throw new Error("expected a second confirmation");
    return { dish, first };
  }

  it("keeps the first yes, so one more places the order", async () => {
    const { first } = await firstYes();
    const again = await previewOrder(at(), user);
    expect(again.needs_second_confirmation).toBe(false);
    expect(again.confirmation_id).not.toBe(first.confirmation_id);
    expect((await confirm(again)).result).toBe("placed");
    expect(await orderCount()).toBe(1);
    await expectRefusal(confirm(first), "CART_CHANGED"); // the other id cannot order again
    expect(await orderCount()).toBe(1);
  });

  it("starts over if the first yes was never given", async () => {
    await cartCosting(2500);
    await previewOrder(at(), user);
    const again = await previewOrder(at(), user);
    expect(again.needs_second_confirmation).toBe(true);
    expect((await confirm(again)).result).toBe("second_confirmation_required");
  });

  it("starts over if the cart changed", async () => {
    const { dish } = await firstYes();
    await addToCart(at(), user, { dish_id: dish.id });
    const again = await previewOrder(at(), user);
    expect(again.needs_second_confirmation).toBe(true);
    expect((await confirm(again)).result).toBe("second_confirmation_required");
    expect(await orderCount()).toBe(0);
  });

  it("starts over if the second confirmation has expired", async () => {
    await firstYes();
    expect((await previewOrder(at(later(599)), user)).needs_second_confirmation).toBe(false);
    user = await makeUser(at());
    await firstYes();
    expect((await previewOrder(at(later(600)), user)).needs_second_confirmation).toBe(true);
  });

  it("starts over for the next order of the same dishes, and for another user", async () => {
    const { dish, first } = await firstYes();
    const other = await makeUser(at());
    await addToCart(at(), other, { dish_id: dish.id });
    expect((await previewOrder(at(), other)).needs_second_confirmation).toBe(true);
    await confirm(first);
    await addToCart(at(), user, { dish_id: dish.id });
    expect((await previewOrder(at(), user)).needs_second_confirmation).toBe(true);
  });
});

describe("track and cancel", () => {
  it("moves through the stages", async () => {
    const { order_id } = await placed();
    const status = async (s: number) => (await trackOrder(at(later(s)), user, order_id)).status;
    expect([await status(0), await status(60), await status(200), await status(300), await status(360)]).toEqual([
      "PLACED",
      "ACCEPTED",
      "PREPARING",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
    ]);
  });

  it("cancels two minutes in, once", async () => {
    const { order_id } = await placed();
    expect(await cancelOrder(at(later(120)), user, order_id)).toMatchObject({ status: "CANCELLED", can_cancel: false });
    await expectRefusal(cancelOrder(at(later(121)), user, order_id), "CANNOT_CANCEL");
    expect((await trackOrder(at(later(9999)), user, order_id)).status).toBe("CANCELLED");
  });

  it("does not cancel once the kitchen has started", async () => {
    const { order_id } = await placed();
    await expectRefusal(cancelOrder(at(later(150)), user, order_id), "CANNOT_CANCEL");
    expect((await trackOrder(at(later(150)), user, order_id)).status).toBe("PREPARING");
  });

  it("hides one user's orders from another", async () => {
    const { order_id } = await placed();
    const stranger = await makeUser(at());
    await expectRefusal(trackOrder(at(), stranger, order_id), "ORDER_NOT_FOUND");
    await expectRefusal(cancelOrder(at(), stranger, order_id), "ORDER_NOT_FOUND");
    expect(await listOrders(at(), stranger)).toEqual([]);
    expect((await listOrders(at(), user)).map((o) => o.order_id)).toEqual([order_id]);
    expect((await trackOrder(at(), user, order_id)).status).toBe("PLACED");
  });

  it("keeps the old price on an order after the menu changes", async () => {
    const { order_id, total } = await placed();
    await db.update(dishes).set({ price: 1 }).where(eq(dishes.id, "D0002"));
    const order = await trackOrder(at(), user, order_id);
    expect([order.total, order.items[0].unit_price]).toEqual([total, total]);
    await db.update(dishes).set({ price: 286 }).where(eq(dishes.id, "D0002"));
  });
});
