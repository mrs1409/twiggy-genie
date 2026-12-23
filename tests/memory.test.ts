import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { dishes, restaurants, type User } from "@/db/schema";
import { addToCart, rememberLimits, viewCart } from "@/domain/cart";
import { foodOnOffer } from "@/domain/catalog";
import { MEAL_TIMES, suitedToTime } from "@/domain/meal-time";
import { pastMeals } from "@/domain/memory";
import { cancelOrder, placeOrder, previewOrder } from "@/domain/orders";
import { updateProfile } from "@/domain/users";
import { systemPrompt } from "@/genie/prompt";
import { findDish, later, LUNCH, makeUser, testDb } from "./helpers";

let db: Db;
let user: User;
const at = (now = LUNCH) => ({ db, now });
const DAY = 24 * 60 * 60;

beforeAll(async () => {
  db = await testDb();
});
beforeEach(async () => {
  user = await makeUser(at(), { city: "Delhi" });
});

// Really orders these dishes, some days before now.
async function ordered(daysAgo: number, items: Record<string, number>, u = user) {
  const ctx = at(later(-daysAgo * DAY));
  for (const [dish_id, quantity] of Object.entries(items)) await addToCart(ctx, u, { dish_id, quantity });
  const result = await placeOrder(ctx, u, await previewOrder(ctx, u).then(({ confirmation_id }) => ({ confirmation_id })));
  if (result.result !== "placed") throw new Error("expected the order to be placed");
  return { ctx, id: result.order.order_id };
}

// Tadka Express 33 in Delhi: Paneer Butter Masala twice on the menu, and Chole Bhature.
const [PANEER, SAME_PANEER, CHOLE] = ["D0802", "D0806", "D0804"];
const FROM_ELSEWHERE = "D0219"; // Chole Bhature (Regular), Dragon Express 9
const idsOf = (meal: { items: { dish_id: string; quantity: number }[] } | null) => meal?.items.map((i) => [i.dish_id, i.quantity]);

describe("the usual", () => {
  it("is what they order most, not what they ordered last", async () => {
    await ordered(9, { [PANEER]: 1 });
    await ordered(6, { [PANEER]: 1 });
    await ordered(1, { [FROM_ELSEWHERE]: 1 });
    const { last, usual } = await pastMeals(at(), user);
    expect(usual).toEqual({ restaurant: "Tadka Express 33", items: [{ dish_id: PANEER, name: "Paneer Butter Masala", quantity: 1 }], times: 2, problems: [] });
    expect(idsOf(last)).toEqual([[FROM_ELSEWHERE, 1]]);
  });

  it("needs at least two orders of the same dish", async () => {
    expect(await pastMeals(at(), user)).toEqual({ last: null, usual: null, usualAt: [] });
    await ordered(6, { [PANEER]: 3 });
    await ordered(1, { [FROM_ELSEWHERE]: 1 });
    expect((await pastMeals(at(), user)).usual).toBeNull();
  });

  it("includes what usually comes with it, in the usual quantity", async () => {
    await ordered(9, { [PANEER]: 2, [CHOLE]: 1 });
    await ordered(6, { [PANEER]: 2, [CHOLE]: 1 });
    await ordered(3, { [PANEER]: 1 });
    expect(idsOf((await pastMeals(at(), user)).usual)).toEqual([[PANEER, 2], [CHOLE, 1]]);
    await ordered(2, { [PANEER]: 2 });
    expect(idsOf((await pastMeals(at(), user)).usual)).toEqual([[PANEER, 2]]); // only half of the time now
  });

  it("counts the same dish under two ids as one", async () => {
    await ordered(9, { [PANEER]: 1 });
    await ordered(6, { [SAME_PANEER]: 1 });
    expect(idsOf((await pastMeals(at(), user)).usual)).toEqual([[SAME_PANEER, 1]]);
  });

  it("prefers the newer of two equal habits", async () => {
    await ordered(9, { [FROM_ELSEWHERE]: 1 });
    await ordered(8, { [FROM_ELSEWHERE]: 1 });
    await ordered(7, { [PANEER]: 1 });
    await ordered(6, { [PANEER]: 1 });
    expect(idsOf((await pastMeals(at(), user)).usual)).toEqual([[PANEER, 1]]);
  });

  it("ignores cancelled orders", async () => {
    await ordered(9, { [PANEER]: 1 });
    const { ctx, id } = await ordered(6, { [PANEER]: 1 });
    await cancelOrder(ctx, user, id);
    const { last, usual } = await pastMeals(at(), user);
    expect(usual).toBeNull();
    expect(idsOf(last)).toEqual([[PANEER, 1]]);
  });

  it("never comes from another user's orders", async () => {
    await ordered(9, { [PANEER]: 1 });
    await ordered(6, { [PANEER]: 1 });
    const other = await makeUser(at(), { city: "Delhi" });
    expect(await pastMeals(at(), other)).toEqual({ last: null, usual: null, usualAt: [] });
  });
});

describe("the usual at one restaurant", () => {
  const DRAGON = "D0210"; // Paneer Butter Masala (Combo), Dragon Express 9
  const usualAt = async (u = user, now = LUNCH) =>
    Object.fromEntries((await pastMeals(at(now), u)).usualAt.map((m) => [m.restaurant, { items: idsOf(m), times: m.times, problems: m.problems }]));

  it("is what they order most there, not overall and not the latest there", async () => {
    for (const day of [30, 20, 10]) await ordered(day, { [PANEER]: 1 });
    await ordered(25, { [DRAGON]: 2 });
    await ordered(15, { [DRAGON]: 2 });
    await ordered(2, { [FROM_ELSEWHERE]: 1 });
    expect(await usualAt()).toEqual({
      "Dragon Express 9": { items: [[DRAGON, 2]], times: 2, problems: [] },
      "Tadka Express 33": { items: [[PANEER, 1]], times: 3, problems: [] },
    });
    expect(idsOf((await pastMeals(at(), user)).usual)).toEqual([[PANEER, 1]]);
  });

  it("is known after one order, and lists only restaurants they ordered from", async () => {
    await ordered(3, { [DRAGON]: 1 });
    expect(await usualAt()).toEqual({ "Dragon Express 9": { items: [[DRAGON, 1]], times: 1, problems: [] } });
  });

  it("leaves out cancelled orders and other users' orders", async () => {
    const { ctx, id } = await ordered(3, { [DRAGON]: 1 });
    await cancelOrder(ctx, user, id);
    await ordered(2, { [PANEER]: 1 }, await makeUser(at(), { city: "Delhi" }));
    expect(await usualAt()).toEqual({});
  });

  it("is checked against today's allergens, limit and opening hours", async () => {
    await ordered(9, { [DRAGON]: 1 });
    await ordered(6, { [FROM_ELSEWHERE]: 1 });
    await ordered(3, { [DRAGON]: 1 });
    const allergic = await updateProfile(at(), user, { allergens: ["milk"] });
    expect((await usualAt(allergic))["Dragon Express 9"].problems).toEqual(["Paneer Butter Masala (Combo) contains dairy."]);
    const closed = new Date("2026-12-24T03:00:00+05:30");
    expect((await usualAt(user, closed))["Dragon Express 9"].problems[0]).toMatch(/^Dragon Express 9 is closed/);
    await rememberLimits(at(), user, { max_total: 100 });
    expect((await usualAt())["Dragon Express 9"].problems[0]).toMatch(/above the stated limit of ₹100/);
  });

  it("is told to Genie for each restaurant", async () => {
    await ordered(9, { [DRAGON]: 2 });
    await ordered(6, { [DRAGON]: 2 });
    await ordered(3, { [PANEER]: 1 });
    const prompt = systemPrompt({ user, now: LUNCH, message: "my usual from Dragon Express 9", onOffer: new Map(), meals: await pastMeals(at(), user) });
    expect(prompt).toContain("2 x Paneer Butter Masala (Combo) (D0210) from Dragon Express 9. Can be ordered now. Ordered there 2 times.");
    expect(prompt).toContain("1 x Paneer Butter Masala (D0802) from Tadka Express 33. Can be ordered now. Ordered there once.");
  });
});

describe("the usual is checked against today", () => {
  const problems = async (u = user, now = LUNCH) => (await pastMeals(at(now), u)).usual?.problems;
  beforeEach(async () => {
    await ordered(9, { [PANEER]: 1 });
    await ordered(6, { [PANEER]: 1 });
  });

  it("allergens added to the profile since", async () => {
    expect(await problems(await updateProfile(at(), user, { allergens: ["milk"] }))).toEqual(["Paneer Butter Masala contains dairy."]);
  });

  it("allergens and a price limit stated for this order", async () => {
    await rememberLimits(at(), user, { allergens: ["dairy"], max_total: 100 });
    expect(await problems()).toEqual(["Paneer Butter Masala contains dairy.", "The total is ₹184, above the stated limit of ₹100."]);
  });

  it("a stricter diet", async () => {
    const chicken = await findDish(db, { city: "Delhi", vegType: "nonveg" });
    const eater = await makeUser(at(), { city: "Delhi" });
    await ordered(3, { [chicken.id]: 1 }, eater);
    await ordered(2, { [chicken.id]: 1 }, eater);
    expect(await problems(eater)).toEqual([]);
    expect(await problems(await updateProfile(at(), eater, { diet: "veg" }))).toEqual([`${chicken.name} does not fit a veg diet.`]);
  });

  it("opening hours", async () => {
    expect((await problems(user, new Date("2026-12-24T03:00:00+05:30")))?.[0]).toMatch(/^Tadka Express 33 is closed/);
  });

  it("a restaurant that stopped taking orders", async () => {
    const [{ restaurantId }] = await db.select().from(dishes).where(eq(dishes.id, PANEER));
    const setOpen = (isOpen: boolean) => db.update(restaurants).set({ isOpen }).where(eq(restaurants.id, restaurantId));
    await setOpen(false);
    expect((await problems())?.[0]).toMatch(/not taking orders today/);
    await setOpen(true);
  });

  it("a move to another city", async () => {
    expect((await problems(await updateProfile(at(), user, { city: "Pune" })))?.[0]).toMatch(/cannot deliver to Pune/);
  });

  it("and looking changes nothing in the cart", async () => {
    const before = await viewCart(at(), user);
    await pastMeals(at(), user);
    expect(await viewCart(at(), user)).toEqual(before);
  });
});

describe("dishes for the time of day", () => {
  const clock = (time: string) => new Date(`2026-12-23T${time}:00+05:30`);

  it.each([
    ["10:00", "breakfast", "Idli Sambar"],
    ["11:59", "breakfast", "Masala Dosa"],
    ["12:00", "lunch", "Veg Thali"],
    ["16:00", "an evening snack", "Vada Pav"],
    ["19:00", "dinner", "Paneer Butter Masala"],
    ["23:00", "a late-night bite", "Pav Bhaji"],
    ["00:30", "a late-night bite", "Pav Bhaji"],
    ["05:00", "breakfast", "Idli Sambar"],
  ])("at %s it is time for %s, such as %s", (time, meal, dish) => {
    const result = suitedToTime(clock(time), new Map([["All", MEAL_TIMES.flatMap((m) => m.dishes)]]));
    expect(result.meal).toBe(meal);
    expect(result.dishes).toContain(dish);
  });

  it("knows only dishes that are in the dataset", async () => {
    const kinds = new Set((await db.select({ name: dishes.name }).from(dishes)).map((d) => d.name.replace(/( \(\w+\))+$/, "")));
    expect(MEAL_TIMES.flatMap((m) => m.dishes).filter((d) => !kinds.has(d))).toEqual([]);
  });

  it("suggests only what is open and safe for this user", async () => {
    const vegan = await makeUser(at(), { city: "Delhi", diet: "veg", allergens: ["dairy"] });
    const now = clock("20:00");
    const onOffer = await foodOnOffer(at(now), vegan);
    const { dishes: ideas } = suitedToTime(now, onOffer);
    const all = [...onOffer.values()].flat();
    expect(ideas.length).toBeGreaterThan(0);
    expect(ideas.every((d) => all.includes(d))).toBe(true);
    expect(ideas.join()).not.toMatch(/Paneer|Chicken|Mutton|Makhani/);
    expect(suitedToTime(clock("03:00"), await foodOnOffer(at(clock("03:00")), vegan)).dishes).toEqual([]);
  });
});

it("tells Genie the usual with ids and quantities, or why it cannot be ordered", async () => {
  await ordered(9, { [PANEER]: 2 });
  await ordered(6, { [PANEER]: 2 });
  const facts = { now: LUNCH, message: "my usual", onOffer: new Map() };
  const prompt = systemPrompt({ ...facts, user, meals: await pastMeals(at(), user) });
  expect(prompt).toContain("Their usual, from all their orders: 2 x Paneer Butter Masala (D0802) from Tadka Express 33. Can be ordered now.");
  const allergic = await updateProfile(at(), user, { allergens: ["dairy"] });
  expect(systemPrompt({ ...facts, user: allergic, meals: await pastMeals(at(), allergic) })).toContain("Cannot be ordered now: Paneer Butter Masala contains dairy.");
});
