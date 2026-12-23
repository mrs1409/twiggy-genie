import { z } from "zod";
import { DIETS } from "./food-rules";

// Input shapes shared by REST and MCP. Unknown fields are rejected, so a typo in
// a safety field such as "allergen" is an error rather than being ignored.

const allergenList = z
  .array(z.string().max(40))
  .max(20)
  .describe(
    "Allergens the user mentioned for this order, e.g. ['peanut']. Remembered until the order is placed. Allergens in the profile always apply and need not be repeated.",
  );

const statedDiet = z
  .enum(DIETS)
  .describe(
    "Set it when the user states a diet for this order, e.g. 'I am vegetarian today'. It can only make the profile diet stricter. Remembered until the order is placed.",
  );

const maxTotal = z
  .number()
  .int()
  .positive()
  .nullable()
  .describe("Hard limit in rupees the user stated for this order. null removes the limit.");

export const profileInput = z.strictObject({
  diet: z.enum(DIETS),
  allergens: z.array(z.string().max(40)).max(20).default([]),
  city: z.string().min(1).max(60),
  budget: z.number().int().positive().nullish(),
});

const email = z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(254));
const address = z.string().trim().min(1).max(200);

export const signUpInput = profileInput.extend({
  email,
  password: z.string().min(8).max(200),
  address: address.optional(),
});

export const loginInput = z.strictObject({ email, password: z.string().max(200) });

// Every field is optional: only what is sent changes.
export const profileChanges = z.strictObject({
  diet: z.enum(DIETS).optional(),
  allergens: z.array(z.string().max(40)).max(20).optional(),
  city: z.string().min(1).max(60).optional(),
  address: address.optional(),
  budget: z.number().int().positive().nullable().optional(),
});

export const searchInput = z.strictObject({
  query: z.string().max(100).optional().describe("Words from the dish, restaurant or cuisine name"),
  cuisine: z.string().max(40).optional().describe("Only if the user names a cuisine, such as Chinese or South Indian. Something sweet is Desserts. Never a guess"),
  veg_only: z.boolean().optional().describe("Only a filter for this search. For a diet the user stated, use diet"),
  diet: statedDiet.optional(),
  max_price: z.number().positive().optional().describe("Only a filter: highest price of one dish, in rupees. For a limit the user stated, use max_total"),
  max_total: maxTotal.optional(),
  min_rating: z.number().min(0).max(5).optional().describe("Lowest restaurant rating"),
  max_eta_minutes: z.number().positive().optional(),
  min_spice: z.number().int().min(0).max(5).optional(),
  max_spice: z.number().int().min(0).max(5).optional(),
  exclude_allergens: allergenList.optional(),
  sort_by: z.enum(["rating", "price", "eta"]).default("rating"),
  limit: z.number().int().min(1).max(20).default(10).describe("How many restaurants to return"),
});

export const menuInput = z.strictObject({
  restaurant_id: z.string().max(20).describe("For example R001"),
});

export const orderInput = z.strictObject({
  order_id: z.string().max(40).describe("For example ORD-1A2B3C4D5E6F"),
});

export const MAX_QUANTITY = 50;

export const addToCartInput = z
  .strictObject({
    dish_id: z.string().max(20).describe("For example D0001"),
    quantity: z.number().int().min(0).max(MAX_QUANTITY).default(1),
    mode: z
      .enum(["add", "set"])
      .default("add")
      .describe("add: add to what is there. set: make it exactly this quantity; 0 removes the dish."),
    replace_cart: z
      .boolean()
      .default(false)
      .describe("Empty a cart from another restaurant first. Only when the user agreed to it."),
    allergens: allergenList.optional(),
    diet: statedDiet.optional(),
    max_total: maxTotal.optional(),
  })
  .refine((v) => v.mode === "set" || v.quantity > 0, {
    path: ["quantity"],
    message: "To remove a dish, use mode 'set' with quantity 0",
  });

export const previewInput = z.strictObject({
  allergens: allergenList.optional(),
  diet: statedDiet.optional(),
  max_total: maxTotal.optional(),
});

export const placeOrderInput = z.strictObject({
  confirmation_id: z.string().min(1).max(100).describe("From preview_order, or from a second_confirmation_required result"),
});

export type SearchInput = z.input<typeof searchInput>;
export type AddToCartInput = z.input<typeof addToCartInput>;
export type PreviewInput = z.input<typeof previewInput>;
export type ProfileInput = z.input<typeof profileInput>;
export type SignUpInput = z.input<typeof signUpInput>;
export type LoginInput = z.input<typeof loginInput>;
export type ProfileChanges = z.input<typeof profileChanges>;
