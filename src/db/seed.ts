import { getTableColumns, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import dishData from "../../data/dishes.json";
import restaurantData from "../../data/restaurants.json";
import type { Db } from "./client";
import { dishes, restaurants, type Dish } from "./schema";

// The dataset lists no allergen for Fish Fry. We add one so that a fish allergy
// is respected. See docs/NOTES.md.
export function withFishAllergen(name: string, allergens: string[]) {
  return /\bfish\b/i.test(name) ? [...allergens, "fish"] : allergens;
}

// On conflict, overwrite every column with the new row. Makes the seed safe to rerun.
function overwriteAll(table: PgTable) {
  return Object.fromEntries(
    Object.entries(getTableColumns(table)).map(([key, column]) => [
      key,
      sql`excluded.${sql.identifier(column.name)}`,
    ]),
  );
}

export async function seed(db: Db) {
  const restaurantRows = restaurantData.map((r) => ({
    id: r.id,
    name: r.name,
    city: r.city,
    cuisine: r.cuisine,
    description: r.description,
    lat: r.lat,
    lng: r.lng,
    rating: r.rating,
    openHours: r.open_hours,
    isOpen: r.is_open,
    priceBand: r.price_band,
  }));
  const dishRows = dishData.map((d) => ({
    id: d.id,
    restaurantId: d.restaurant_id,
    name: d.name,
    vegType: d.veg_type as Dish["vegType"],
    jainFriendly: d.jain_friendly,
    spiceLevel: d.spice_level,
    allergens: withFishAllergen(d.name, d.allergens),
    price: d.price,
    prepMinutes: d.prep_minutes,
    rating: d.rating,
  }));

  await db
    .insert(restaurants)
    .values(restaurantRows)
    .onConflictDoUpdate({ target: restaurants.id, set: overwriteAll(restaurants) });

  const batchSize = 1000;
  for (let i = 0; i < dishRows.length; i += batchSize) {
    await db
      .insert(dishes)
      .values(dishRows.slice(i, i + batchSize))
      .onConflictDoUpdate({ target: dishes.id, set: overwriteAll(dishes) });
  }
  return { restaurants: restaurantRows.length, dishes: dishRows.length };
}
