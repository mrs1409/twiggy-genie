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
