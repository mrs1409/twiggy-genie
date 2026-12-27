import { eq } from "drizzle-orm";
import { carts, dishes, restaurants, type Dish, type Restaurant, type User } from "@/db/schema";
import { rememberLimits } from "./cart";
import type { Ctx } from "./context";
import { DomainError } from "./errors";
import { distanceKm, etaMinutes } from "./eta";
import { dishProblem, type Stated } from "./food-rules";
import { isOpenNow } from "./hours";
import { searchInput, type SearchInput } from "./inputs";

const DISHES_PER_RESTAURANT = 5;
const ALTERNATIVES = 3;

// "Masala Dosa (Large)" and "Masala Dosa (Special)" are the same kind of dish.
const kindOf = (d: Dish) => d.name.replace(/( \((Regular|Large|Combo|Special)\))+$/, "");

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

// Allergens, a diet and a price limit stated earlier in this order are kept on the cart.
async function statedLimits({ db }: Ctx, user: User): Promise<Stated & { maxTotal: number | null }> {
  const [cart] = await db.select().from(carts).where(eq(carts.userId, user.id));
  return cart ?? { statedAllergens: [], statedDiet: null, maxTotal: null };
}

type Row = { dish: Dish; restaurant: Restaurant };
type Item = ReturnType<typeof describeDish>;

const ORDER = {
  rating: (a: Item, b: Item) => b.rating - a.rating,
  price: (a: Item, b: Item) => a.price - b.price,
  eta: (a: Item, b: Item) => a.eta_minutes - b.eta_minutes,
};

// What to offer when a search finds nothing: dishes this user can order now, within
// their limit, each of a different kind. Closest to the request first, then those within
// the user's usual budget, then in the order asked for.
function pickAlternatives(orderable: Row[], query: string, closeCuisines: Set<string>, user: User, order: keyof typeof ORDER) {
  const closeness = ({ dish, restaurant }: Row) => {
    const name = wordsOf(dish.name);
    const sharedWords = wordsOf(query).filter((w) => name.includes(w)).length;
    if (closeCuisines.has(restaurant.cuisine)) return sharedWords + 1;
    return restaurant.cuisine === "Desserts" ? -1 : sharedWords; // a sweet does not replace a meal
  };
  const overBudget = ({ dish }: Row) => Number(dish.price > (user.budget ?? Infinity));
  const best = [...orderable].sort(
    (a, b) =>
      closeness(b) - closeness(a) ||
      overBudget(a) - overBudget(b) ||
      ORDER[order](describeDish(a.dish, a.restaurant, user), describeDish(b.dish, b.restaurant, user)),
  );
  const firstOfKind = best.filter((row, i) => best.findIndex((other) => kindOf(other.dish) === kindOf(row.dish)) === i);
  return firstOfKind.slice(0, ALTERNATIVES).map(({ dish, restaurant }) => ({
    ...describeDish(dish, restaurant, user),
    restaurant: { id: restaurant.id, name: restaurant.name, cuisine: restaurant.cuisine },
  }));
}

// "biryanis" should find "Biryani", so a trailing s is dropped from longer words.
const wordsOf = (text: string) =>
  text.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).map((w) => (w.length > 3 ? w.replace(/s$/, "") : w));
const simplified = (text: string) => wordsOf(text).join(" ");

// Whole words only: "ice" is not in "Rice". A restaurant's name counts only if the query
// has all of it, with or without its number: "biryani" is not a match for the sweets of
// "Biryani Express 31".
function matchesQuery(query: string | undefined, d: Dish, r: Restaurant): boolean {
  const asked = wordsOf(query ?? "");
  const name = simplified(r.name);
  const named = ` ${asked.join(" ")} `.includes(` ${name.replace(/ \d+$/, "")} `);
  const words = wordsOf(`${d.name} ${r.cuisine} ${named ? r.name : ""}`);
  return asked.every((w) => words.includes(w));
}

// Sweets people ask for that no restaurant sells. Other sweets are the closest to them.
const SWEET = /\b(ice ?creams?|gelato|sundae|kulfi|cakes?|cupcakes?|pastry|pastries|donuts?|cookies?|pudding|halwa|kheer|jalebi|lad+oo?s?|laddus?|barfi|rasgulla|mithai)\b|^\s*sweets?\s*$/i;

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
  const stated = await statedLimits(ctx, user);
  const offer = new Map<string, Set<string>>();
  for (const { dish, restaurant } of await cityDishes(ctx, user)) {
    if (!isOpenNow(restaurant, ctx.now) || dishProblem(user, stated, dish)) continue;
    const kinds = offer.get(restaurant.cuisine) ?? new Set();
    offer.set(restaurant.cuisine, kinds.add(kindOf(dish)));
  }
  return new Map([...offer].sort().map(([cuisine, kinds]) => [cuisine, [...kinds].sort()]));
}

export async function searchRestaurants(ctx: Ctx, user: User, input: SearchInput) {
  const filters = searchInput.parse(input);
  // Saved on the cart, so "no peanuts, under 300" said while searching still holds when ordering.
  await rememberLimits(ctx, user, {
    allergens: filters.exclude_allergens,
    diet: filters.diet,
    max_total: filters.max_total,
  });
  const stated = await statedLimits(ctx, user);
  const { maxTotal } = stated;

  const rows = await cityDishes(ctx, user);

  // Matching dishes we leave out, counted so the caller can say why.
  const hidden = { allergen: 0, diet: 0, closed: 0, over_limit: 0 };
  const closeCuisines = new Set<string>(); // of dishes that matched but were left out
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

    closeCuisines.add(restaurant.cuisine);
    const problem = dishProblem(user, stated, dish);
    if (problem) {
      hidden[problem.code === "ALLERGEN_BLOCKED" ? "allergen" : "diet"]++;
      continue;
    }
    if (!isOpenNow(restaurant, ctx.now)) {
      hidden.closed++;
      continue;
    }
    if (maxTotal !== null && dish.price > maxTotal) {
      hidden.over_limit++;
      continue;
    }
    const entry = found.get(restaurant.id) ?? { restaurant, dishes: [] };
    entry.dishes.push(item);
    found.set(restaurant.id, entry);
  }

  const byDish = ORDER[filters.sort_by];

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
    filters.cuisine?.trim() ||
    (SWEET.test(filters.query ?? "") ? "Desserts" : undefined) ||
    allCuisines.find((c) => simplified(filters.query ?? "").includes(simplified(c.name)))?.name;
  const known = allCuisines.find((c) => simplified(c.name) === simplified(cuisine ?? ""));
  if (known) closeCuisines.add(known.name);
  // Everything this user can have now, whatever they searched for.
  const safe = rows.filter(
    ({ dish, restaurant }) =>
      isOpenNow(restaurant, ctx.now) && !dishProblem(user, stated, dish) && (!filters.veg_only || dish.vegType === "veg"),
  );
  const limit = Math.min(maxTotal ?? Infinity, filters.max_price ?? Infinity);
  const affordable = safe.filter((r) => r.dish.price <= limit);
  const nothing = results.length === 0;
  let note = nothing ? emptyNote(user.city, openCuisines, cuisine, hidden, maxTotal) : null;
  if (nothing && affordable.length === 0 && safe.length > 0) {
    note += ` Nothing this user can have costs ₹${limit} or less. The cheapest dish of any kind is ₹${Math.min(...safe.map((r) => r.dish.price))}.`;
  }

  return {
    restaurants: results.slice(0, filters.limit).map((e) => ({
      ...describeRestaurant(e.restaurant, user, ctx.now),
      matching_dishes: e.dishes.length,
      dishes: e.dishes.slice(0, DISHES_PER_RESTAURANT),
    })),
    total_restaurants: results.length,
    hidden,
    note,
    // Left out when something was found: models read an empty list as "nothing is safe for you".
    ...(nothing && {
      alternatives: pickAlternatives(affordable, filters.query ?? "", closeCuisines, user, filters.max_eta_minutes ? "eta" : filters.sort_by),
    }),
  };
}

function emptyNote(
  city: string,
  openCuisines: string[],
  cuisine: string | undefined,
  hidden: Record<"allergen" | "diet" | "closed" | "over_limit", number>,
  maxTotal: number | null,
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
    hidden.over_limit && `${hidden.over_limit} cost more than the stated limit of ₹${maxTotal}`,
  ].filter(Boolean);
  if (reasons.length === 0) return `Nothing in ${city} matches these filters. Try a different dish or looser filters. ${open}`;
  return `No dish can be ordered. Of the matching dishes, ${reasons.join(", ")}. Offer an alternative.`;
}

// The full menu. Unlike search, it keeps dishes the user cannot have, marked as
// blocked, so that "why can't I order this?" has an answer.
export async function getMenu(ctx: Ctx, user: User, restaurantId: string) {
  const [restaurant] = await ctx.db.select().from(restaurants).where(eq(restaurants.id, restaurantId));
  if (!restaurant) throw new DomainError("RESTAURANT_NOT_FOUND", `There is no restaurant ${restaurantId}.`);

  const stated = await statedLimits(ctx, user);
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
      const problem = dishProblem(user, stated, d);
      return {
        ...describeDish(d, restaurant, user),
        allowed_for_user: !problem,
        blocked_reason: problem?.message ?? null,
      };
    }),
  };
}
