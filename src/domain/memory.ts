import { and, desc, eq, isNull } from "drizzle-orm";
import { dishes, orderItems, orders, restaurants, type Dish, type Restaurant, type User } from "@/db/schema";
import { cartProblems, readCart, type Line } from "./cart";
import type { Ctx } from "./context";

// What a user had before, and whether they could order it again right now.
export type PastMeal = {
  restaurant: string;
  items: { dish_id: string; name: string; quantity: number }[];
  times: number; // how many of their orders had it
  problems: string[]; // empty if it can be ordered now
};

export type PastMeals = {
  last: PastMeal | null;
  usual: PastMeal | null; // from all their orders
  usualAt: PastMeal[]; // per restaurant, the one they ordered from most recently first
};

type Row = { orderId: string; quantity: number; dish: Dish; restaurant: Restaurant };

const ROWS = 300; // enough history to know a habit
const RESTAURANTS = 15; // how many Genie is told about

// Menus list the same dish more than once, so a dish is its name at one restaurant.
const dishKey = ({ dish, restaurant }: Row) => `${restaurant.id} ${dish.name}`;

// The value that occurs most often. Of equal ones, the first.
function mostCommon<T>(values: T[]): { value: T; times: number } | null {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const [first] = [...counts].sort((a, b) => b[1] - a[1]); // the sort keeps the order of equal ones
  return first ? { value: first[0], times: first[1] } : null;
}

type Habit = { rows: Row[]; times: number };

// The dish in most of these orders, if in at least `minTimes`, with everything they had
// together with it more than half of the time.
function habitOf(newestFirst: Row[][], minTimes: number): Habit | null {
  const dishesPerOrder = newestFirst.map((rows) => [...new Set(rows.map(dishKey))]);
  const top = mostCommon(dishesPerOrder.flat());
  if (!top || top.times < minTimes) return null;

  const withTop = newestFirst.filter((rows) => rows.some((r) => dishKey(r) === top.value));
  const together = withTop.flat();
  const rows = [...new Set(together.map(dishKey))]
    .map((key) => together.filter((r) => dishKey(r) === key))
    .filter((same) => new Set(same.map((r) => r.orderId)).size > withTop.length / 2)
    .map((same) => ({ ...same[0], quantity: mostCommon(same.map((r) => r.quantity))!.value }));
  return { rows, times: top.times };
}

// Only this user's own orders, and not the ones they cancelled. Today's menu, prices,
// diet, allergens and opening hours decide if a meal can be ordered again.
export async function pastMeals(ctx: Ctx, user: User): Promise<PastMeals> {
  const rows: Row[] = await ctx.db
    .select({ orderId: orders.id, quantity: orderItems.quantity, dish: dishes, restaurant: restaurants })
    .from(orders)
    .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
    .innerJoin(dishes, eq(dishes.id, orderItems.dishId))
    .innerJoin(restaurants, eq(restaurants.id, orders.restaurantId))
    .where(and(eq(orders.userId, user.id), isNull(orders.cancelledAt)))
    .orderBy(desc(orders.placedAt), orders.id, dishes.id)
    .limit(ROWS);
  const cart = await readCart(ctx, user); // what they stated for this order counts too

  const describe = ({ rows, times }: Habit): PastMeal => {
    const { restaurant } = rows[0];
    const lines: Line[] = rows.map(({ dish, quantity }) => ({ dish, quantity }));
    return {
      restaurant: restaurant.name,
      items: lines.map(({ dish, quantity }) => ({ dish_id: dish.id, name: dish.name, quantity })),
      times,
      // The same rules as for a cart that holds these dishes.
      problems: cartProblems(user, { cart, restaurant, menu: [], lines }, ctx.now).map((p) => p.message),
    };
  };

  const newestFirst = [...Map.groupBy(rows, (r) => r.orderId).values()];
  const usual = habitOf(newestFirst, 2);
  // An order is from one restaurant. Someone who names it means what they had there, so
  // one order is enough here, and Genie can say that it was only once.
  const perRestaurant = [...Map.groupBy(newestFirst, (rows) => rows[0].restaurant.id).values()];
  return {
    last: newestFirst.length > 0 ? describe({ rows: newestFirst[0], times: 1 }) : null,
    usual: usual && describe(usual),
    usualAt: perRestaurant.slice(0, RESTAURANTS).map((theirs) => describe(habitOf(theirs, 1)!)),
  };
}
