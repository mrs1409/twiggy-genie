import { z } from "zod";
import { DIETS } from "./food-rules";

// Input shapes shared by REST and MCP. Unknown fields are rejected, so a typo in
// a safety field such as "allergen" is an error rather than being ignored.

const allergenList = z
  .array(z.string().max(40))
  .max(20)
  .describe("Allergens the user mentioned in this request, e.g. ['peanut']");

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

export const searchInput = z.strictObject({
  query: z.string().max(100).optional().describe("Words from the dish, restaurant or cuisine name"),
  cuisine: z.string().max(40).optional(),
  veg_only: z.boolean().optional(),
  max_price: z.number().positive().optional().describe("Highest price of one dish, in rupees"),
  min_rating: z.number().min(0).max(5).optional().describe("Lowest restaurant rating"),
  max_eta_minutes: z.number().positive().optional(),
  min_spice: z.number().int().min(0).max(5).optional(),
  max_spice: z.number().int().min(0).max(5).optional(),
  exclude_allergens: allergenList.optional(),
  sort_by: z.enum(["rating", "price", "eta"]).default("rating"),
  limit: z.number().int().min(1).max(20).default(10).describe("How many restaurants to return"),
});

export const MAX_QUANTITY = 50;

export const addToCartInput = z
  .strictObject({
    dish_id: z.string().max(20),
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
    max_total: maxTotal.optional(),
  })
  .refine((v) => v.mode === "set" || v.quantity > 0, {
    path: ["quantity"],
    message: "To remove a dish, use mode 'set' with quantity 0",
  });

export const previewInput = z.strictObject({
  allergens: allergenList.optional(),
  max_total: maxTotal.optional(),
});

export const placeOrderInput = z.strictObject({
  confirmation_id: z.string().min(1).max(100),
});

export type SearchInput = z.input<typeof searchInput>;
export type AddToCartInput = z.input<typeof addToCartInput>;
export type PreviewInput = z.input<typeof previewInput>;
export type ProfileInput = z.input<typeof profileInput>;
