import { and, desc, eq, isNull } from "drizzle-orm";
import { dishes, orderItems, orders, restaurants, type Dish, type Restaurant, type User } from "@/db/schema";
import { mealProblems, type Line } from "./cart";
import type { Ctx } from "./context";

// What a user had before, and whether they could order it again right now.
export type PastMeal = {
  restaurant: string;
  items: { dish_id: string; name: string; quantity: number }[];
  problems: string[]; // empty if it can be ordered now
};

type Row = { orderId: string; quantity: number; dish: Dish; restaurant: Restaurant };

const ROWS = 300; // enough history to know a habit

// Menus list the same dish more than once, so a dish is its name at one restaurant.
const dishKey = ({ dish, restaurant }: Row) => `${restaurant.id} ${dish.name}`;

// The value that occurs most often. Of equal ones, the first.
function mostCommon<T>(values: T[]): { value: T; times: number } | null {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const [first] = [...counts].sort((a, b) => b[1] - a[1]); // the sort keeps the order of equal ones
  return first ? { value: first[0], times: first[1] } : null;
}

// The usual is the dish in most of their orders, if there are at least two, with
// everything they had together with it more than half of the time.
function usualOf(newestFirst: Row[][]): Row[] | null {
  const dishesPerOrder = newestFirst.map((rows) => [...new Set(rows.map(dishKey))]);
  const top = mostCommon(dishesPerOrder.flat());
  if (!top || top.times < 2) return null;

  const withTop = newestFirst.filter((rows) => rows.some((r) => dishKey(r) === top.value));
  const rows = withTop.flat();
  return [...new Set(rows.map(dishKey))]
    .map((key) => rows.filter((r) => dishKey(r) === key))
    .filter((same) => new Set(same.map((r) => r.orderId)).size > withTop.length / 2)
    .map((same) => ({ ...same[0], quantity: mostCommon(same.map((r) => r.quantity))!.value }));
}

// Only this user's own orders, and not the ones they cancelled. Today's menu, prices,
// diet, allergens and opening hours decide if a meal can be ordered again.
export async function pastMeals(ctx: Ctx, user: User): Promise<{ last: PastMeal | null; usual: PastMeal | null }> {
  const rows: Row[] = await ctx.db
    .select({ orderId: orders.id, quantity: orderItems.quantity, dish: dishes, restaurant: restaurants })
    .from(orders)
    .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
    .innerJoin(dishes, eq(dishes.id, orderItems.dishId))
    .innerJoin(restaurants, eq(restaurants.id, orders.restaurantId))
    .where(and(eq(orders.userId, user.id), isNull(orders.cancelledAt)))
    .orderBy(desc(orders.placedAt), orders.id, dishes.id)
    .limit(ROWS);

  const newestFirst = [...Map.groupBy(rows, (r) => r.orderId).values()];
  const describe = async (meal: Row[] | null | undefined): Promise<PastMeal | null> => {
    if (!meal) return null;
    const lines: Line[] = meal.map(({ dish, quantity }) => ({ dish, quantity }));
    const problems = await mealProblems(ctx, user, meal[0].restaurant, lines);
    return {
      restaurant: meal[0].restaurant.name,
      items: lines.map(({ dish, quantity }) => ({ dish_id: dish.id, name: dish.name, quantity })),
      problems: problems.map((p) => p.message),
    };
  };
  return { last: await describe(newestFirst[0]), usual: await describe(usualOf(newestFirst)) };
}
