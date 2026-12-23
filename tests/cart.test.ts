import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, test } from "vitest";
import type { Db } from "@/db/client";
import { dishes, users } from "@/db/schema";
import { addToCart, clearCart, viewCart } from "@/domain/cart";
import { searchRestaurants } from "@/domain/catalog";
import { placeOrder, previewOrder } from "@/domain/orders";
import { expectRefusal, findDish, LUNCH, makeUser, testDb } from "./helpers";

let db: Db;
const at = (now = LUNCH) => ({ db, now });
beforeAll(async () => {
  db = await testDb();
});

const quantities = (cart: Awaited<ReturnType<typeof viewCart>>) =>
  Object.fromEntries(cart.items.map((i) => [i.dish_id, i.quantity]));

describe("adding and editing", () => {
  it("adds one by default, adds up, sets an exact quantity, and removes with 0", async () => {
    const user = await makeUser(at());
    const add = (extra = {}) => addToCart(at(), user, { dish_id: "D0001", ...extra });
    expect(quantities(await add())).toEqual({ D0001: 1 });
    expect(quantities(await add({ quantity: 2 }))).toEqual({ D0001: 3 });
    expect(quantities(await add({ mode: "set", quantity: 2 }))).toEqual({ D0001: 2 });
    const empty = await add({ mode: "set", quantity: 0 });
    expect(empty).toMatchObject({ items: [], total: 0, restaurant: null, eta_minutes: null });
  });

  it("works out line totals, the total and an ETA from the slowest dish", async () => {
    const user = await makeUser(at());
    await addToCart(at(), user, { dish_id: "D0001", quantity: 2 }); // 343 each, 10 min prep
    const one = await viewCart(at(), user);
    const cart = await addToCart(at(), user, { dish_id: "D0002" }); // 286, 18 min prep
    expect(cart.total).toBe(343 * 2 + 286);
    expect(cart.eta_minutes).toBe(one.eta_minutes! + 8);
  });

  it("refuses bad quantities, unknown dishes and removing what is not there", async () => {
    const user = await makeUser(at());
    const add = (extra: object) => addToCart(at(), user, { dish_id: "D0001", ...extra });
    for (const quantity of [0, -1, 1.5, 51]) await expect(add({ quantity })).rejects.toThrow();
    await expect(add({ allergen: ["peanut"] })).rejects.toThrow(/allergen/); // typo in a safety field
    await expectRefusal(add({ dish_id: "D9999" }), "DISH_NOT_FOUND");
    await expectRefusal(add({ mode: "set", quantity: 0 }), "DISH_NOT_IN_CART");
    await add({ quantity: 50 });
    await expectRefusal(add({}), "TOO_MANY");
  });

  it("holds one restaurant, and replaces it only when asked", async () => {
    const user = await makeUser(at());
    const other = await findDish(db, { notRestaurantId: "R001" });
    await addToCart(at(), user, { dish_id: "D0001" });
    await expectRefusal(addToCart(at(), user, { dish_id: other.id }), "CART_HAS_OTHER_RESTAURANT");
    expect(quantities(await viewCart(at(), user))).toEqual({ D0001: 1 });
    const replaced = await addToCart(at(), user, { dish_id: other.id, replace_cart: true });
    expect(quantities(replaced)).toEqual({ [other.id]: 1 });
    expect(replaced.restaurant?.id).toBe(other.restaurantId);
  });

  it("does not empty the old cart when the replacement is refused", async () => {
    const user = await makeUser(at(), { allergens: ["dairy"] });
    const dairy = await findDish(db, { contains: "dairy", notRestaurantId: "R001" });
    await addToCart(at(), user, { dish_id: "D0001" });
    await expectRefusal(addToCart(at(), user, { dish_id: dairy.id, replace_cart: true }), "ALLERGEN_BLOCKED");
    expect(quantities(await viewCart(at(), user))).toEqual({ D0001: 1 });
  });

  it("keeps replace_cart harmless within the same restaurant", async () => {
    const user = await makeUser(at());
    await addToCart(at(), user, { dish_id: "D0001" });
    const cart = await addToCart(at(), user, { dish_id: "D0002", replace_cart: true });
    expect(quantities(cart)).toEqual({ D0001: 1, D0002: 1 });
  });
});

describe("allergens and diet", () => {
  test.each(["gluten", "dairy", "egg", "soy", "peanut", "tree_nut"])("blocks %s from the profile", async (a) => {
    const user = await makeUser(at(), { allergens: [a] });
    const dish = await findDish(db, { contains: a });
    await expectRefusal(addToCart(at(), user, { dish_id: dish.id }), "ALLERGEN_BLOCKED");
    await expectRefusal(addToCart(at(), user, { dish_id: dish.id, mode: "set", quantity: 1 }), "ALLERGEN_BLOCKED");
    expect((await viewCart(at(), user)).items).toEqual([]);
  });

  test.each(["shellfish", "fish"])("blocks %s, using a city that serves it", async (a) => {
    const user = await makeUser(at(), { city: "Delhi", allergens: [a] });
    const dish = await findDish(db, { city: "Delhi", contains: a });
    await expectRefusal(addToCart(at(), user, { dish_id: dish.id }), "ALLERGEN_BLOCKED");
  });

  it("remembers a stated allergen even when that very dish is refused", async () => {
    const user = await makeUser(at());
    const dairy = await findDish(db, { contains: "dairy" });
    await expectRefusal(addToCart(at(), user, { dish_id: dairy.id, allergens: ["milk"] }), "ALLERGEN_BLOCKED");
    await expectRefusal(addToCart(at(), user, { dish_id: dairy.id }), "ALLERGEN_BLOCKED");
    expect((await viewCart(at(), user)).stated_allergens).toEqual(["dairy"]);
  });

  it("flags a dish already in the cart when an allergen is stated later, and lets it be removed", async () => {
    const user = await makeUser(at());
    const dairy = await findDish(db, { contains: "dairy" });
    const safe = await findDish(db, { lacks: "dairy", restaurantId: dairy.restaurantId });
    await addToCart(at(), user, { dish_id: dairy.id });
    const cart = await addToCart(at(), user, { dish_id: safe.id, allergens: ["dairy"] });
    expect(cart.problems.map((p) => p.code)).toEqual(["ALLERGEN_BLOCKED"]);
    const fixed = await addToCart(at(), user, { dish_id: dairy.id, mode: "set", quantity: 0 });
    expect(fixed.problems).toEqual([]);
  });

  test.each([
    ["veg", { vegType: "nonveg" }],
    ["veg", { vegType: "egg" }],
    ["jain", { vegType: "veg", jainFriendly: false }],
    ["jain", { vegType: "nonveg" }],
    ["eggetarian", { vegType: "nonveg" }],
  ] as const)("a %s user cannot add %j", async (diet, kind) => {
    const user = await makeUser(at(), { diet, city: "Chennai" });
    const evening = at(new Date("2026-12-23T19:00:00+05:30"));
    const dish = await findDish(db, { city: "Chennai", free: false, ...kind });
    await expectRefusal(addToCart(evening, user, { dish_id: dish.id }), "DIET_BLOCKED");
  });
});

describe("restaurants", () => {
  it("refuses a closed restaurant, outside hours, and another city", async () => {
    const user = await makeUser(at());
    const closed = await findDish(db, { isOpen: false });
    const elsewhere = await findDish(db, { city: "Pune" });
    await expectRefusal(addToCart(at(), user, { dish_id: closed.id }), "RESTAURANT_CLOSED");
    await expectRefusal(addToCart(at(), user, { dish_id: elsewhere.id }), "OUT_OF_AREA");
    const night = at(new Date("2026-12-23T23:00:00+05:30"));
    await expectRefusal(addToCart(night, user, { dish_id: "D0001" }), "RESTAURANT_CLOSED");
  });

  it("serves past midnight where the hours say so", async () => {
    const user = await makeUser(at(), { city: "Mumbai" });
    const late = await findDish(db, { city: "Mumbai", hours: "18:00-02:00" });
    await expectRefusal(addToCart(at(), user, { dish_id: late.id }), "RESTAURANT_CLOSED");
    const oneAm = at(new Date("2026-12-24T01:00:00+05:30"));
    expect((await addToCart(oneAm, user, { dish_id: late.id })).items).toHaveLength(1);
  });
});

describe("budget", () => {
  it("blocks going above a limit stated in the request, but allows exactly the limit", async () => {
    const user = await makeUser(at());
    const add = (extra = {}) => addToCart(at(), user, { dish_id: "D0001", ...extra }); // Rs 343
    await expectRefusal(add({ max_total: 342 }), "OVER_MAX_TOTAL");
    expect((await add({ max_total: 343 })).total).toBe(343);
    await expectRefusal(add(), "OVER_MAX_TOTAL"); // the limit is remembered
    expect((await add({ max_total: null })).total).toBe(686); // the user lifts it
    const lowered = await add({ mode: "set", quantity: 1, max_total: 300 });
    expect(lowered.problems.map((p) => p.code)).toEqual(["OVER_MAX_TOTAL"]);
  });

  it("forgets the limit when the last item is removed, but keeps the allergens", async () => {
    const user = await makeUser(at());
    const add = (extra = {}) => addToCart(at(), user, { dish_id: "D0001", ...extra });
    await add({ max_total: 700, allergens: ["peanut"] });
    await addToCart(at(), user, { dish_id: "D0002" });
    const one = await addToCart(at(), user, { dish_id: "D0002", mode: "set", quantity: 0 });
    expect(one.max_total).toBe(700); // one dish is left, so the limit still applies
    const none = await add({ mode: "set", quantity: 0 });
    expect(none).toMatchObject({ items: [], max_total: null, stated_allergens: ["peanut"] });
  });

  it("allows a cart above the profile budget, with a flag", async () => {
    const user = await makeUser(at(), { budget: 300 });
    const cart = await addToCart(at(), user, { dish_id: "D0001" });
    expect(cart).toMatchObject({ over_budget: true, budget: 300, problems: [] });
  });
});

describe("isolation", () => {
  it("keeps carts apart, and clearing one starts it afresh", async () => {
    const [a, b] = [await makeUser(at()), await makeUser(at())];
    await addToCart(at(), a, { dish_id: "D0001", allergens: ["soy"], max_total: 900 });
    await addToCart(at(), b, { dish_id: "D0002" });
    expect(quantities(await viewCart(at(), b))).toEqual({ D0002: 1 });
    expect(await clearCart(at(), a)).toMatchObject({ items: [], stated_allergens: [], max_total: null });
    expect(quantities(await viewCart(at(), b))).toEqual({ D0002: 1 });
  });

  it("notices a profile change after the dish was added", async () => {
    const user = await makeUser(at());
    const dairy = await findDish(db, { contains: "dairy" });
    await addToCart(at(), user, { dish_id: dairy.id });
    const [changed] = await db.update(users).set({ allergens: ["dairy"] }).where(eq(users.id, user.id)).returning();
    expect((await viewCart(at(), changed)).problems.map((p) => p.code)).toEqual(["ALLERGEN_BLOCKED"]);
  });
});

describe("dishes that share a name", () => {
  // Gives two dishes of R001 the same name, and returns the note on the first one.
  async function noteWhen(second: Partial<typeof dishes.$inferInsert>, profile = {}) {
    const base = { name: "Twin Dosa", price: 200, spiceLevel: 1, vegType: "veg", jainFriendly: true, allergens: [] } as const;
    await db.update(dishes).set({ name: "Other" }).where(and(eq(dishes.restaurantId, "R001"), eq(dishes.name, "Twin Dosa")));
    await db.update(dishes).set({ ...base, allergens: [] }).where(eq(dishes.id, "D0010"));
    await db.update(dishes).set({ ...base, allergens: [], ...second }).where(eq(dishes.id, "D0011"));
    const cart = await addToCart(at(), await makeUser(at(), profile), { dish_id: "D0010" });
    return cart.items[0].note;
  }

  it("says what differs: spice level and price", async () => {
    expect(await noteWhen({ spiceLevel: 4, price: 240 })).toBe(
      "This one is ₹200, spice level 1 of 5. Also called Twin Dosa here: ₹240, spice level 4 of 5.",
    );
    expect(await noteWhen({ spiceLevel: 4 })).toMatch(/spice level 4/);
    expect(await noteWhen({ price: 240 })).toMatch(/₹240/);
  });

  it("says nothing if the name is unique or nothing differs", async () => {
    expect(await noteWhen({ name: "Single Dosa", price: 240 })).toBeNull();
    expect(await noteWhen({})).toBeNull();
  });

  it("does not mention a twin the user cannot have", async () => {
    expect(await noteWhen({ price: 240, allergens: ["peanut"] }, { allergens: ["peanut"] })).toBeNull();
    expect(await noteWhen({ price: 240, vegType: "nonveg" }, { diet: "veg" })).toBeNull();
  });
});

describe("a diet stated for this order", () => {
  const dietOf = async (user: Awaited<ReturnType<typeof makeUser>>) => (await viewCart(at(), user)).stated_diet;

  it("is saved by search, and then blocks add_to_cart and later searches", async () => {
    const user = await makeUser(at(), { diet: "nonveg" });
    await searchRestaurants(at(), user, { query: "dosa", diet: "veg" });
    expect(await dietOf(user)).toBe("veg");
    const chicken = await findDish(db, { vegType: "nonveg" });
    await expectRefusal(addToCart(at(), user, { dish_id: chicken.id }), "DIET_BLOCKED");
    const { restaurants, hidden } = await searchRestaurants(at(), user, { query: "chicken" });
    expect(restaurants.flatMap((r) => r.dishes).filter((d) => d.veg_type !== "veg")).toEqual([]);
    expect(hidden.diet).toBeGreaterThan(0);
  });

  it("can be stated with add_to_cart, and is kept even if that dish is refused", async () => {
    const user = await makeUser(at(), { diet: "nonveg" });
    const chicken = await findDish(db, { vegType: "nonveg" });
    await expectRefusal(addToCart(at(), user, { dish_id: chicken.id, diet: "veg" }), "DIET_BLOCKED");
    expect(await dietOf(user)).toBe("veg");
  });

  it("stops the preview and the order of what is already in the cart", async () => {
    const user = await makeUser(at(), { diet: "nonveg" });
    const chicken = await findDish(db, { vegType: "nonveg" });
    await addToCart(at(), user, { dish_id: chicken.id });
    const { confirmation_id } = await previewOrder(at(), user);
    await expectRefusal(previewOrder(at(), user, { diet: "veg" }), "DIET_BLOCKED");
    await expectRefusal(placeOrder(at(), user, { confirmation_id }), "DIET_BLOCKED");
    expect((await viewCart(at(), user)).problems.map((p) => p.code)).toEqual(["DIET_BLOCKED"]);
  });

  it("only ever gets stricter, and never looser than the profile", async () => {
    const user = await makeUser(at(), { diet: "eggetarian" });
    const state = async (diet: "veg" | "jain" | "eggetarian" | "nonveg") => {
      await searchRestaurants(at(), user, { diet });
      return dietOf(user);
    };
    expect(await state("nonveg")).toBeNull();
    expect(await state("eggetarian")).toBeNull();
    expect(await state("veg")).toBe("veg");
    expect(await state("nonveg")).toBe("veg");
    expect(await state("jain")).toBe("jain");
    expect(await state("veg")).toBe("jain");
    await expect(searchRestaurants(at(), user, { diet: "vegan" as never })).rejects.toThrow();
  });

  it("stays when the cart is emptied by hand, and ends with the order or a fresh start", async () => {
    const user = await makeUser(at(), { diet: "nonveg" });
    const dish = await findDish(db, { vegType: "veg", free: true });
    await addToCart(at(), user, { dish_id: dish.id, diet: "veg" });
    await addToCart(at(), user, { dish_id: dish.id, mode: "set", quantity: 0 });
    expect(await dietOf(user)).toBe("veg");
    await addToCart(at(), user, { dish_id: dish.id });
    const { confirmation_id } = await previewOrder(at(), user);
    expect((await placeOrder(at(), user, { confirmation_id })).result).toBe("placed");
    expect(await dietOf(user)).toBeNull();

    await searchRestaurants(at(), user, { diet: "jain" });
    expect((await clearCart(at(), user)).stated_diet).toBeNull();
  });
});
