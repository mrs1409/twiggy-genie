import { z } from "zod";
import { DIETS } from "./food-rules";

// What each tool returns. The MCP server checks every result against these before
// sending it. The objects are strict, so a field we did not mean to expose (such
// as a restaurant description) is an error rather than a leak.

const rupees = z.number().int().describe("Rupees");
const time = z.string().describe("ISO 8601 time");
const allergens = z.array(z.string());

const restaurantRef = z.strictObject({ id: z.string(), name: z.string() });

const restaurant = restaurantRef.extend({
  city: z.string(),
  cuisine: z.string(),
  rating: z.number(),
  price_band: z.number().int(),
  open_hours: z.string().describe("IST"),
  is_open_now: z.boolean(),
  distance_km: z.number(),
});

const dish = z.strictObject({
  id: z.string(),
  name: z.string(),
  price: rupees,
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.number().int().describe("0 (none) to 5 (hottest)"),
  allergens,
  rating: z.number(),
  eta_minutes: z.number().int(),
});

export const searchOutput = z.strictObject({
  restaurants: z.array(
    restaurant.extend({
      matching_dishes: z.number().int().describe("All matches here; at most 5 are listed"),
      dishes: z.array(dish),
    }),
  ),
  total_restaurants: z.number().int(),
  hidden: z
    .strictObject({ allergen: z.number().int(), diet: z.number().int(), closed: z.number().int(), over_limit: z.number().int() })
    .describe("Matching dishes left out, by reason. The dishes that are listed are all safe for the user"),
  note: z.string().nullable().describe("Why nothing was found"),
  alternatives: z
    .array(dish.extend({ restaurant: z.strictObject({ id: z.string(), name: z.string(), cuisine: z.string() }) }))
    .optional()
    .describe("Only if nothing was found: other dishes that are open, safe for the user and within the stated limit"),
});

export const menuOutput = z.strictObject({
  restaurant: restaurant.extend({ delivers_to_user: z.boolean() }),
  dishes: z.array(
    dish.extend({ allowed_for_user: z.boolean(), blocked_reason: z.string().nullable() }),
  ),
});

const cartFields = {
  items: z.array(
    z.strictObject({
      dish_id: z.string(),
      name: z.string(),
      quantity: z.number().int(),
      unit_price: rupees,
      line_total: rupees,
      note: z.string().nullable().describe("Set if the restaurant has other dishes with the same name: what differs. Tell the user."),
    }),
  ),
  total: rupees,
  eta_minutes: z.number().int().nullable(),
  budget: rupees.nullable().describe("The user's usual budget"),
  over_budget: z.boolean(),
  stated_allergens: allergens.describe("Allergens stated for this order, on top of the profile"),
  stated_diet: z.enum(DIETS).nullable().describe("Diet stated for this order, if stricter than the profile"),
  max_total: rupees.nullable().describe("Hard limit the user stated for this order"),
};

export const cartOutput = z.strictObject({
  restaurant: restaurantRef.nullable(),
  ...cartFields,
  problems: z
    .array(z.strictObject({ code: z.string(), message: z.string() }))
    .describe("Reasons this cart cannot be ordered yet"),
});

const confirmation = { confirmation_id: z.string(), expires_at: time };

export const previewOutput = z.strictObject({
  ...confirmation,
  restaurant: restaurantRef.nullable(),
  ...cartFields,
  delivery_address: z.string(),
  needs_second_confirmation: z
    .boolean()
    .describe("place_order will ask the user once more before ordering. False if they already gave the first yes for this same cart"),
});

export const orderOutput = z.strictObject({
  order_id: z.string(),
  status: z.enum(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]),
  restaurant: restaurantRef,
  items: z.array(
    z.strictObject({ dish_id: z.string(), name: z.string(), quantity: z.number().int(), unit_price: rupees }),
  ),
  total: rupees,
  eta_minutes: z.number().int(),
  delivery_address: z.string(),
  placed_at: time,
  can_cancel: z.boolean(),
  timeline: z.array(z.strictObject({ status: z.string(), at: time })),
});

// Two possible results, told apart by `result`. Older MCP clients only accept an
// output schema whose top level says "object", so we state that explicitly.
export const placeOrderOutput = z
  .discriminatedUnion("result", [
    z.strictObject({ result: z.literal("placed"), order: orderOutput }),
    z.strictObject({
      result: z.literal("second_confirmation_required").describe("Nothing was ordered yet"),
      ...confirmation,
      total: rupees,
      message: z.string(),
    }),
  ])
  .meta({ type: "object" });
