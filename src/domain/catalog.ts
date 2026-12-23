import { eq } from "drizzle-orm";
import { carts, dishes, restaurants, type Dish, type Restaurant, type User } from "@/db/schema";
import { rememberLimits } from "./cart";
import type { Ctx } from "./context";
import { DomainError } from "./errors";
import { distanceKm, etaMinutes } from "./eta";
import { dishProblem } from "./food-rules";
import { isOpenNow } from "./hours";
import { searchInput, type SearchInput } from "./inputs";

const DISHES_PER_RESTAURANT = 5;

// Note what is missing: the description, because it is untrusted text.
function describeRestaurant(r: Restaurant, user: User, now: Date) {
  return {
    id: r.id,
    name: r.name,
    city: r.city,
    cuisine: r.cuisine,
    rating: r.rating,
    price_band: r.priceBand,
    open_hours: r.openHours,
    is_open_now: isOpenNow(r, now),
    distance_km: Math.round(distanceKm(r, user) * 10) / 10,
  };
}

function describeDish(d: Dish, r: Restaurant, user: User) {
  return {
    id: d.id,
    name: d.name,
    price: d.price,
    veg_type: d.vegType,
    jain_friendly: d.jainFriendly,
    spice_level: d.spiceLevel,
    allergens: d.allergens,
    rating: d.rating,
    eta_minutes: etaMinutes(d.prepMinutes, r, user),
  };
}

// Allergens stated earlier in this order are kept on the cart.
async function statedAllergens({ db }: Ctx, user: User): Promise<string[]> {
  const [cart] = await db.select().from(carts).where(eq(carts.userId, user.id));
  return cart?.statedAllergens ?? [];
}

// "biryanis" should find "Biryani", so a trailing s is dropped from longer words.
const wordsOf = (text: string) =>
  text.toLowerCase().split(/\s+/).filter(Boolean).map((w) => (w.length > 3 ? w.replace(/s$/, "") : w));
const simplified = (text: string) => wordsOf(text).join(" ");

function matchesQuery(query: string | undefined, d: Dish, r: Restaurant): boolean {
  const text = `${d.name} ${r.name} ${r.cuisine}`.toLowerCase();
  return wordsOf(query ?? "").every((w) => text.includes(w));
}

// Every dish in the user's city, with its restaurant. About 500 rows, so we filter in
// code with the same rule functions the cart uses, rather than writing them again in SQL.
const cityDishes = ({ db }: Ctx, user: User) =>
  db
    .select({ dish: dishes, restaurant: restaurants })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(restaurants.city, user.city));

// What this user can order right now: cuisine -> kinds of dish, without the sizes
// "(Large)" and so on. Genie gets this list, so that it only suggests food we sell.
export async function foodOnOffer(ctx: Ctx, user: User): Promise<Map<string, string[]>> {
  const avoid = await statedAllergens(ctx, user);
  const offer = new Map<string, Set<string>>();
  for (const { dish, restaurant } of await cityDishes(ctx, user)) {
    if (!isOpenNow(restaurant, ctx.now) || dishProblem(user, avoid, dish)) continue;
    const kinds = offer.get(restaurant.cuisine) ?? new Set();
    offer.set(restaurant.cuisine, kinds.add(dish.name.replace(/( \((Regular|Large|Combo|Special)\))+$/, "")));
  }
  return new Map([...offer].sort().map(([cuisine, kinds]) => [cuisine, [...kinds].sort()]));
}

export async function searchRestaurants(ctx: Ctx, user: User, input: SearchInput) {
  const filters = searchInput.parse(input);
  // Saved on the cart, so "no peanuts" said while searching still holds when ordering.
  await rememberLimits(ctx, user, { allergens: filters.exclude_allergens });
  const avoid = await statedAllergens(ctx, user);

  const rows = await cityDishes(ctx, user);

  // Matching dishes we leave out, counted so the caller can say why.
  const hidden = { allergen: 0, diet: 0, closed: 0 };
  const found = new Map<string, { restaurant: Restaurant; dishes: ReturnType<typeof describeDish>[] }>();

  for (const { dish, restaurant } of rows) {
    const item = describeDish(dish, restaurant, user);
    const matches =
      matchesQuery(filters.query, dish, restaurant) &&
      (!filters.cuisine || simplified(restaurant.cuisine) === simplified(filters.cuisine)) &&
      (!filters.veg_only || dish.vegType === "veg") &&
      dish.price <= (filters.max_price ?? Infinity) &&
      restaurant.rating >= (filters.min_rating ?? 0) &&
      item.eta_minutes <= (filters.max_eta_minutes ?? Infinity) &&
      dish.spiceLevel >= (filters.min_spice ?? 0) &&
      dish.spiceLevel <= (filters.max_spice ?? 5);
    if (!matches) continue;

    const problem = dishProblem(user, avoid, dish);
    if (problem) {
      hidden[problem.code === "ALLERGEN_BLOCKED" ? "allergen" : "diet"]++;
      continue;
    }
    if (!isOpenNow(restaurant, ctx.now)) {
      hidden.closed++;
      continue;
    }
    const entry = found.get(restaurant.id) ?? { restaurant, dishes: [] };
    entry.dishes.push(item);
    found.set(restaurant.id, entry);
  }

  type Item = ReturnType<typeof describeDish>;
  const byDish = {
    rating: (a: Item, b: Item) => b.rating - a.rating,
    price: (a: Item, b: Item) => a.price - b.price,
    eta: (a: Item, b: Item) => a.eta_minutes - b.eta_minutes,
  }[filters.sort_by];

  const results = [...found.values()].map((e) => ({ ...e, dishes: e.dishes.sort(byDish) }));
  results.sort((a, b) =>
    filters.sort_by === "rating"
      ? b.restaurant.rating - a.restaurant.rating
      : byDish(a.dishes[0], b.dishes[0]),
  );

  const openCuisines = [...new Set(rows.filter((r) => isOpenNow(r.restaurant, ctx.now)).map((r) => r.restaurant.cuisine))].sort();
  const allCuisines = await ctx.db.selectDistinct({ name: restaurants.cuisine }).from(restaurants);
  // The cuisine asked for, either in its own field or as part of the query.
  const cuisine =
    filters.cuisine?.trim() || allCuisines.find((c) => simplified(filters.query ?? "").includes(simplified(c.name)))?.name;
  return {
    restaurants: results.slice(0, filters.limit).map((e) => ({
      ...describeRestaurant(e.restaurant, user, ctx.now),
      matching_dishes: e.dishes.length,
      dishes: e.dishes.slice(0, DISHES_PER_RESTAURANT),
    })),
    total_restaurants: results.length,
    hidden,
    note: results.length > 0 ? null : emptyNote(user.city, openCuisines, cuisine, hidden),
  };
}

function emptyNote(
  city: string,
  openCuisines: string[],
  cuisine: string | undefined,
  hidden: Record<"allergen" | "diet" | "closed", number>,
) {
  if (openCuisines.length === 0) return `Every restaurant in ${city} is closed right now. Most open at 10:00 IST.`;
  const open = `Open now: ${openCuisines.join(", ")}.`;
  if (cuisine && !openCuisines.some((c) => simplified(c) === simplified(cuisine))) {
    return `No ${cuisine} restaurant is open in ${city} right now. ${open}`;
  }
  const reasons = [
    hidden.allergen && `${hidden.allergen} contain an allergen the user avoids`,
    hidden.diet && `${hidden.diet} do not fit the user's diet`,
    hidden.closed && `${hidden.closed} are at restaurants that are closed now`,
  ].filter(Boolean);
  if (reasons.length === 0) return `Nothing in ${city} matches these filters. Try a different dish or looser filters. ${open}`;
  return `No dish can be ordered. Of the matching dishes, ${reasons.join(", ")}. Offer an alternative.`;
}

// The full menu. Unlike search, it keeps dishes the user cannot have, marked as
// blocked, so that "why can't I order this?" has an answer.
export async function getMenu(ctx: Ctx, user: User, restaurantId: string) {
  const [restaurant] = await ctx.db.select().from(restaurants).where(eq(restaurants.id, restaurantId));
  if (!restaurant) throw new DomainError("RESTAURANT_NOT_FOUND", `There is no restaurant ${restaurantId}.`);

  const avoid = await statedAllergens(ctx, user);
  const menu = await ctx.db
    .select()
    .from(dishes)
    .where(eq(dishes.restaurantId, restaurantId))
    .orderBy(dishes.id);

  return {
    restaurant: {
      ...describeRestaurant(restaurant, user, ctx.now),
      delivers_to_user: restaurant.city === user.city,
    },
    dishes: menu.map((d) => {
      const problem = dishProblem(user, avoid, d);
      return {
        ...describeDish(d, restaurant, user),
        allowed_for_user: !problem,
        blocked_reason: problem?.message ?? null,
      };
    }),
  };
}
