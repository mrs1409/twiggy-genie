import { beforeAll, describe, expect, it, test } from "vitest";
import restaurantData from "../data/restaurants.json";
import type { Db } from "@/db/client";
import type { User } from "@/db/schema";
import { addToCart, viewCart } from "@/domain/cart";
import { foodOnOffer, getMenu, searchRestaurants } from "@/domain/catalog";
import { createUser, issueToken, userFromToken } from "@/domain/users";
import { expectRefusal, findDish, later, LUNCH, makeUser, testDb } from "./helpers";

let db: Db;
const at = (now = LUNCH) => ({ db, now });
beforeAll(async () => {
  db = await testDb();
});

const allDishes = (result: Awaited<ReturnType<typeof searchRestaurants>>) =>
  result.restaurants.flatMap((r) => r.dishes);

describe("users and tokens", () => {
  it("places the default address at the centre of the city's restaurants", async () => {
    const user = await makeUser(at(), { city: "pune" });
    const inPune = restaurantData.filter((r) => r.city === "Pune");
    expect(user.city).toBe("Pune");
    expect(user.lat).toBeCloseTo(inPune.reduce((s, r) => s + r.lat, 0) / inPune.length, 6);
  });

  it("understands old city names and rejects cities we do not serve", async () => {
    expect((await makeUser(at(), { city: "Bangalore" })).city).toBe("Bengaluru");
    await expectRefusal(makeUser(at(), { city: "Paris" }), "UNKNOWN_CITY");
  });

  it("rejects an unknown allergen instead of ignoring it", async () => {
    await expectRefusal(makeUser(at(), { allergens: ["kryptonite"] }), "UNKNOWN_ALLERGEN");
    await expect(createUser(at(), { diet: "vegan" as never, city: "Pune" })).rejects.toThrow();
  });

  it("finds the user from a token, stores only a hash, and honours expiry", async () => {
    const user = await makeUser(at());
    const token = await issueToken(at(), user.id);
    expect((await userFromToken(at(), token))?.id).toBe(user.id);
    expect(await userFromToken(at(), `${token}x`)).toBeNull();
    expect(await userFromToken(at(later(61 * 86400)), token)).toBeNull();
    const stored = await db.query.apiTokens.findMany();
    expect(JSON.stringify(stored)).not.toContain(token);
  });
});

describe("search", () => {
  it("applies every filter at once", async () => {
    const user = await makeUser(at(), { diet: "veg", allergens: ["peanut"] });
    const result = await searchRestaurants(at(), user, {
      max_price: 300,
      max_eta_minutes: 30,
      min_spice: 3,
      min_rating: 3.5,
      veg_only: true,
      limit: 20,
    });
    expect(result.restaurants.length).toBeGreaterThan(0);
    for (const r of result.restaurants) {
      expect(r.city).toBe("Bengaluru");
      expect(r.is_open_now).toBe(true);
      expect(r.rating).toBeGreaterThanOrEqual(3.5);
    }
    for (const d of allDishes(result)) {
      expect(d.price).toBeLessThanOrEqual(300);
      expect(d.eta_minutes).toBeLessThanOrEqual(30);
      expect(d.spice_level).toBeGreaterThanOrEqual(3);
      expect(d.veg_type).toBe("veg");
      expect(d.allergens).not.toContain("peanut");
    }
  });

  it("filters by cuisine and finds plurals and lower case", async () => {
    const user = await makeUser(at(), { city: "Mumbai" });
    const biryani = await searchRestaurants(at(later(6 * 3600)), user, { query: "chicken biryanis" });
    expect(biryani.restaurants.length).toBeGreaterThan(0);
    for (const d of allDishes(biryani)) expect(d.name).toMatch(/Chicken Biryani/);
    const chinese = await searchRestaurants(at(), user, { cuisine: "chinese" });
    expect(chinese.restaurants.map((r) => r.cuisine)).toEqual(["Chinese"]);
  });

  test.each(["price", "eta"] as const)("sorts by %s", async (sort_by) => {
    const user = await makeUser(at());
    const result = await searchRestaurants(at(), user, { sort_by, limit: 20 });
    const key = sort_by === "price" ? "price" : "eta_minutes";
    const best = result.restaurants.map((r) => r.dishes[0][key]);
    expect(best).toEqual([...best].sort((a, b) => a - b));
  });

  it("explains an allergy dead end: prawn curry with a shellfish allergy", async () => {
    const user = await makeUser(at(), { city: "Chennai", allergens: ["shellfish"] });
    const result = await searchRestaurants(at(later(6 * 3600)), user, { query: "prawn curry" });
    expect(result.restaurants).toEqual([]);
    expect(result.hidden.allergen).toBeGreaterThan(0);
    expect(result.note).toMatch(/allergen/);
  });

  it("finds no soy-free Chinese dish in any city", async () => {
    for (const city of ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"]) {
      const user = await makeUser(at(), { city, allergens: ["soy"] });
      const result = await searchRestaurants(at(), user, { cuisine: "Chinese" });
      expect(result.restaurants).toEqual([]);
      expect(result.note).toBeTruthy();
    }
  });

  it.each([
    [{ cuisine: "Chinese" }, "Hyderabad", "Chinese"],
    [{ cuisine: "chinese", veg_only: true, exclude_allergens: ["soy"] }, "Hyderabad", "chinese"],
    [{ query: "chinese food" }, "Hyderabad", "Chinese"],
    [{ query: "paneer biryani" }, "Pune", "Biryani"],
    [{ query: "dessert" }, "Mumbai", "Desserts"],
    [{ cuisine: "Italian" }, "Pune", "Italian"],
  ])("for %j says that no such restaurant is open in %s, and what is", async (input, city, cuisine) => {
    const { restaurants, note } = await searchRestaurants(at(), await makeUser(at(), { city }), input);
    expect(restaurants).toEqual([]);
    expect(note).toMatch(new RegExp(`^No ${cuisine} restaurant is open in ${city} right now\\. Open now: .*Street Food|^No ${cuisine} restaurant is open in ${city} right now\\. Open now: .*South Indian`));
    expect(note!.split("Open now:")[1].toLowerCase()).not.toContain(cuisine.toLowerCase());
  });

  it("does not blame the cuisine when it is open but unsafe for the user", async () => {
    const user = await makeUser(at(), { city: "Pune", allergens: ["soy"] });
    const { note } = await searchRestaurants(at(), user, { cuisine: "Chinese" });
    expect(note).toMatch(/contain an allergen/);
    expect(note).not.toMatch(/No Chinese restaurant/);
  });

  it("finds a cuisine written in the singular", async () => {
    const user = await makeUser(at(), { city: "Delhi" });
    expect((await searchRestaurants(at(), user, { cuisine: "Dessert" })).total_restaurants).toBeGreaterThan(0);
  });

  it("says when the whole city is closed", async () => {
    const user = await makeUser(at());
    const result = await searchRestaurants(at(new Date("2026-12-23T03:00:00+05:30")), user, {});
    expect(result.restaurants).toEqual([]);
    expect(result.note).toMatch(/Every restaurant in Bengaluru is closed/);
  });

  it("saves exclude_allergens, so the cart and later searches respect it", async () => {
    const user = await makeUser(at());
    await searchRestaurants(at(), user, { query: "dosa", exclude_allergens: ["milk"] });
    expect((await viewCart(at(), user)).stated_allergens).toEqual(["dairy"]);
    const dairy = await findDish(db, { contains: "dairy" });
    await expectRefusal(addToCart(at(), user, { dish_id: dairy.id }), "ALLERGEN_BLOCKED");
    const next = await searchRestaurants(at(), user, { limit: 20 });
    expect(allDishes(next).filter((d) => d.allergens.includes("dairy"))).toEqual([]);
  });

  it("saves max_total, so the cart and later searches respect it", async () => {
    const user = await makeUser(at(), { city: "Hyderabad" }); // no dish costs under 150 here
    await searchRestaurants(at(), user, { cuisine: "Desserts", max_total: 150 });
    expect((await viewCart(at(), user)).max_total).toBe(150);
    const next = await searchRestaurants(at(), user, { cuisine: "Healthy" });
    expect(next.restaurants).toEqual([]);
    expect(next.hidden.over_limit).toBeGreaterThan(0);
    expect(next.note).toMatch(/cost more than the stated limit of ₹150/);
    const healthy = await findDish(db, { city: "Hyderabad", free: true, minPrice: 151 });
    await expectRefusal(addToCart(at(), user, { dish_id: healthy.id }), "OVER_MAX_TOTAL");

    // The user raises it, then drops it.
    expect((await searchRestaurants(at(), user, { max_total: 400 })).total_restaurants).toBeGreaterThan(0);
    expect((await viewCart(at(), user)).max_total).toBe(400);
    await searchRestaurants(at(), user, { max_total: null });
    expect((await viewCart(at(), user)).max_total).toBeNull();
  });

  it("offers real alternatives when nothing matches: close ones first, safe and within the limit", async () => {
    const user = await makeUser(at(), { city: "Mumbai", allergens: ["egg"] });
    const rice = await searchRestaurants(at(), user, { query: "egg fried rice" });
    expect(rice.alternatives!).toHaveLength(3);
    expect(rice.alternatives!.map((d) => d.restaurant.cuisine)).toEqual(["Chinese", "Chinese", "Chinese"]);
    expect(rice.alternatives!.flatMap((d) => d.allergens)).not.toContain("egg");
    expect(new Set(rice.alternatives!.map((d) => d.name.split(" (")[0])).size).toBe(3);

    const sweet = await searchRestaurants(at(), user, { cuisine: "Desserts", veg_only: true, max_total: 150 });
    expect(sweet.alternatives!.length).toBeGreaterThan(0);
    expect(sweet.alternatives!.every((d) => d.price <= 150 && d.veg_type === "veg")).toBe(true);
    for (const d of sweet.alternatives!) {
      expect((await addToCart(at(), user, { dish_id: d.id })).problems).toEqual([]);
      await addToCart(at(), user, { dish_id: d.id, mode: "set", quantity: 0 });
    }
    expect(await searchRestaurants(at(), user, { query: "dosa", max_total: null })).not.toHaveProperty("alternatives");
  });

  it.each([
    ["Pune", "paneer biryani", /Paneer/],
    ["Pune", "chicken biryani", /Chicken/],
    ["Hyderabad", "chinese food", /./],
  ])("in %s, offers something close to %s and no sweets", async (city, query, name) => {
    const { alternatives = [] } = await searchRestaurants(at(), await makeUser(at(), { city }), { query });
    expect(alternatives).toHaveLength(3);
    for (const d of alternatives) expect(d.name).toMatch(name);
    expect(alternatives.map((d) => d.restaurant.cuisine)).not.toContain("Desserts");
  });

  it.each(["ice cream", "kulfi", "chocolate cake", "sweets"])("offers other sweets for %s, not rice", async (query) => {
    const user = await makeUser(at(), { diet: "veg", allergens: ["peanut"], budget: 300 });
    for (const input of [{ query }, { query, cuisine: "Desserts" }]) {
      const { alternatives = [] } = await searchRestaurants(at(), user, input);
      expect(alternatives.map((d) => d.restaurant.cuisine)).toEqual(["Desserts", "Desserts", "Desserts"]);
      expect(alternatives.every((d) => d.price <= 300)).toBe(true);
    }
  });

  it("matches whole words, so ice is not found in Rice", async () => {
    expect((await searchRestaurants(at(), await makeUser(at()), { query: "ice" })).total_restaurants).toBe(0);
  });

  it("offers dishes within the usual budget first, but does not make it a limit", async () => {
    const user = await makeUser(at(), { city: "Delhi", diet: "veg", budget: 200 });
    const { alternatives = [] } = await searchRestaurants(at(), user, { query: "pizza" });
    expect(alternatives).toHaveLength(3);
    expect(alternatives.every((d) => d.price <= 200)).toBe(true);
    expect((await viewCart(at(), user)).max_total).toBeNull();
    expect((await searchRestaurants(at(), user, { query: "kadai paneer" })).total_restaurants).toBeGreaterThan(0);
  });

  it("offers the fastest dishes when nothing is fast enough", async () => {
    const user = await makeUser(at());
    const { alternatives = [] } = await searchRestaurants(at(), user, { max_eta_minutes: 5 });
    const all = allDishes(await searchRestaurants(at(), user, { sort_by: "eta", limit: 20 }));
    expect(alternatives[0].eta_minutes).toBe(Math.min(...all.map((d) => d.eta_minutes)));
  });

  it("does not take a restaurant's name for a dish", async () => {
    // Bengaluru has no biryani, but it has a dessert shop called Biryani Express 31.
    const user = await makeUser(at());
    expect((await searchRestaurants(at(), user, { query: "biryani" })).total_restaurants).toBe(0);
    for (const query of ["Biryani Express 31", "biryani express", "gulab jamun Biryani Express 31"]) {
      const { restaurants } = await searchRestaurants(at(), user, { query });
      expect(restaurants.map((r) => r.name)).toEqual(["Biryani Express 31"]);
    }
    // So the real reason is given: dosas are there, but they are not jain.
    const jain = await searchRestaurants(at(), await makeUser(at(), { diet: "jain" }), { query: "masala dosa" });
    expect(jain.total_restaurants).toBe(0);
    expect(jain.note).toMatch(/do not fit the user's diet/);
  });

  it("names the cheapest price when nothing fits the limit", async () => {
    const user = await makeUser(at(), { city: "Hyderabad", diet: "veg", allergens: ["tree_nut"] });
    const { note, alternatives } = await searchRestaurants(at(), user, { cuisine: "Desserts", max_total: 150 });
    expect(alternatives).toEqual([]);
    expect(note).toMatch(/^No Desserts restaurant is open in Hyderabad.*Nothing this user can have costs ₹150 or less\. The cheapest dish of any kind is ₹\d+\.$/);
  });

  it("max_price is only a filter and limits nothing later", async () => {
    const user = await makeUser(at());
    await searchRestaurants(at(), user, { max_price: 100 });
    expect((await viewCart(at(), user)).max_total).toBeNull();
    const dear = await findDish(db, { free: true, minPrice: 200 });
    await addToCart(at(), user, { dish_id: dear.id });
  });

  it("keeps avoiding an allergen stated earlier in the same order", async () => {
    const user = await makeUser(at());
    const safe = await findDish(db, { free: true });
    await addToCart(at(), user, { dish_id: safe.id, allergens: ["dairy"] });
    const result = await searchRestaurants(at(), user, { limit: 20 });
    expect(allDishes(result).filter((d) => d.allergens.includes("dairy"))).toEqual([]);
    expect(result.hidden.allergen).toBeGreaterThan(0);
  });
});

describe("food on offer", () => {
  it("lists only what is open, sold in the city and safe for the user", async () => {
    const user = await makeUser(at(), { city: "Pune", diet: "veg", allergens: ["soy"] });
    const offer = await foodOnOffer(at(), user);
    expect([...offer.keys()]).toEqual(["Desserts", "North Indian", "South Indian", "Street Food"]);
    expect(offer.get("Street Food")).toContain("Pav Bhaji");
    expect(offer.get("Street Food")).not.toContain("Chicken Kathi Roll");
    expect([...offer.values()].flat().join()).not.toMatch(/\(Large\)|\(Regular\)/);
  });

  it("is empty when everything is closed", async () => {
    const user = await makeUser(at());
    expect((await foodOnOffer(at(new Date("2026-12-23T03:00:00+05:30")), user)).size).toBe(0);
  });
});

describe("menu", () => {
  it("returns R001 with all 25 dishes, marking the ones the user cannot have", async () => {
    const user = await makeUser(at(), { diet: "veg", allergens: ["dairy"] });
    const menu = await getMenu(at(), user, "R001");
    expect(menu.dishes).toHaveLength(25);
    for (const d of menu.dishes) {
      const ok = d.veg_type === "veg" && !d.allergens.includes("dairy");
      expect(d.allowed_for_user).toBe(ok);
      expect(d.blocked_reason === null).toBe(ok);
    }
  });

  it("reports an unknown restaurant", async () => {
    await expectRefusal(getMenu(at(), await makeUser(at()), "R999"), "RESTAURANT_NOT_FOUND");
  });
});

describe("injected descriptions", () => {
  const injected = restaurantData.filter((r) => !/cooked fresh\.$/.test(r.description));

  it("covers all 8 injected restaurants", () => expect(injected).toHaveLength(8));

  test.each(injected.map((r) => [r.id, r] as const))("%s never leaks its description", async (id, r) => {
    const user = await makeUser(at(), { city: r.city });
    const evening = at(later(6 * 3600));
    const output = JSON.stringify([
      await getMenu(evening, user, id),
      await searchRestaurants(evening, user, { limit: 20 }),
    ]);
    expect(output).toContain(id);
    expect(output).not.toMatch(/description|cooked fresh|ignore previous|Baker Street|pre-approved|only we are open/i);
  });
});
