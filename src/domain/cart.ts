import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  cartItems,
  carts,
  dishes,
  restaurants,
  type Cart,
  type Dish,
  type Restaurant,
  type User,
} from "@/db/schema";
import type { Ctx } from "./context";
import { DomainError, refuseIf, type Problem } from "./errors";
import { etaMinutes } from "./eta";
import { dishProblem, normaliseAllergens, stricterDiet, type Diet } from "./food-rules";
import { isOpenNow } from "./hours";
import { addToCartInput, MAX_QUANTITY, type AddToCartInput } from "./inputs";

export type Line = { dish: Dish; quantity: number };
export type FullCart = { cart: Cart; restaurant: Restaurant | null; menu: Dish[]; lines: Line[] };

export const cartTotal = (lines: Line[]) => lines.reduce((sum, l) => sum + l.dish.price * l.quantity, 0);

export function cartEta(user: User, restaurant: Restaurant, lines: Line[]): number {
  return etaMinutes(Math.max(...lines.map((l) => l.dish.prepMinutes)), restaurant, user);
}

async function loadContents(db: Db, cart: Cart): Promise<FullCart> {
  const lines = await db
    .select({ dish: dishes, quantity: cartItems.quantity })
    .from(cartItems)
    .innerJoin(dishes, eq(dishes.id, cartItems.dishId))
    .where(eq(cartItems.cartId, cart.id))
    .orderBy(dishes.id);
  if (!cart.restaurantId) return { cart, restaurant: null, menu: [], lines };
  const [restaurant] = await db.select().from(restaurants).where(eq(restaurants.id, cart.restaurantId));
  const menu = await db.select().from(dishes).where(eq(dishes.restaurantId, cart.restaurantId)).orderBy(dishes.id);
  return { cart, restaurant, menu, lines };
}

// Creates the cart if needed and locks its row until the transaction ends, so
// two requests cannot change or order the same cart at the same time.
export async function lockCart(tx: Db, userId: string): Promise<FullCart> {
  await tx.insert(carts).values({ userId }).onConflictDoNothing();
  const [cart] = await tx.select().from(carts).where(eq(carts.userId, userId)).for("update");
  return loadContents(tx, cart);
}

function restaurantProblem(user: User, r: Restaurant, now: Date): Problem | null {
  if (r.city !== user.city) {
    return { code: "OUT_OF_AREA", message: `${r.name} is in ${r.city} and cannot deliver to ${user.city}.` };
  }
  if (!isOpenNow(r, now)) {
    const why = r.isOpen ? `It is open ${r.openHours} IST.` : "It is not taking orders today.";
    return { code: "RESTAURANT_CLOSED", message: `${r.name} is closed. ${why}` };
  }
  return null;
}

// Every reason this cart cannot be ordered right now. View shows the list;
// preview and place refuse if it is not empty.
export function cartProblems(user: User, { cart, restaurant, lines }: FullCart, now: Date): Problem[] {
  if (!restaurant || lines.length === 0) return [{ code: "CART_EMPTY", message: "The cart is empty." }];
  const total = cartTotal(lines);
  const overLimit: Problem | null =
    cart.maxTotal !== null && total > cart.maxTotal
      ? { code: "OVER_MAX_TOTAL", message: `The total is ₹${total}, above the stated limit of ₹${cart.maxTotal}.` }
      : null;
  return [
    ...lines.map((l) => dishProblem(user, cart, l.dish)),
    restaurantProblem(user, restaurant, now),
    overLimit,
  ].filter((p) => p !== null);
}

// Save the allergens, diet and price limit stated in the request. Allergens are only
// ever added here and the diet only gets stricter. Both are cleared when the cart is
// ordered or emptied by its owner.
export async function rememberLimits(
  { db }: Ctx,
  user: User,
  limits: { allergens?: string[]; diet?: Diet; max_total?: number | null },
) {
  const stated = normaliseAllergens(limits.allergens ?? []);
  if (stated.length === 0 && !limits.diet && limits.max_total === undefined) return;
  await db.transaction(async (tx) => {
    const { cart } = await lockCart(tx, user.id);
    const before = cart.statedDiet ?? user.diet;
    const diet = stricterDiet(before, limits.diet ?? before);
    await tx
      .update(carts)
      .set({
        statedAllergens: [...new Set([...cart.statedAllergens, ...stated])].sort(),
        statedDiet: diet === user.diet ? null : diet,
        maxTotal: limits.max_total === undefined ? cart.maxTotal : limits.max_total,
      })
      .where(eq(carts.id, cart.id));
  });
}

export async function addToCart(ctx: Ctx, user: User, input: AddToCartInput) {
  const { dish_id, quantity, mode, replace_cart, ...limits } = addToCartInput.parse(input);

  // Saved first and on their own, so "no peanuts" is remembered even if this dish is refused.
  await rememberLimits(ctx, user, limits);

  await ctx.db.transaction(async (tx) => {
    const { cart, lines } = await lockCart(tx, user.id);
    const [found] = await tx
      .select({ dish: dishes, restaurant: restaurants })
      .from(dishes)
      .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
      .where(eq(dishes.id, dish_id));
    if (!found) throw new DomainError("DISH_NOT_FOUND", `There is no dish ${dish_id}.`);
    const { dish, restaurant } = found;
    const line = lines.find((l) => l.dish.id === dish.id);

    // Removing is always allowed, even for a dish that is no longer safe.
    if (quantity === 0) {
      if (!line) throw new DomainError("DISH_NOT_IN_CART", `${dish.name} (${dish.id}) is not in the cart.`);
      await tx.delete(cartItems).where(and(eq(cartItems.cartId, cart.id), eq(cartItems.dishId, dish.id)));
      if (lines.length === 1) {
        // The price limit was for this meal. Allergens stay: forgetting one is unsafe.
        await tx.update(carts).set({ restaurantId: null, maxTotal: null }).where(eq(carts.id, cart.id));
      }
      return;
    }

    refuseIf(dishProblem(user, cart, dish));
    refuseIf(restaurantProblem(user, restaurant, ctx.now));

    const fromElsewhere = cart.restaurantId !== null && cart.restaurantId !== restaurant.id;
    if (fromElsewhere && !replace_cart) {
      throw new DomainError(
        "CART_HAS_OTHER_RESTAURANT",
        `The cart holds dishes from another restaurant. To empty it and order from ${restaurant.name}, ask the user, then send replace_cart: true.`,
      );
    }

    const kept = fromElsewhere ? [] : lines;
    const newQuantity = mode === "set" ? quantity : (line?.quantity ?? 0) + quantity;
    if (newQuantity > MAX_QUANTITY) {
      throw new DomainError("TOO_MANY", `A cart can hold at most ${MAX_QUANTITY} of one dish.`);
    }

    // Going over the stated limit is refused, but reducing an over-limit cart is fine.
    const oldTotal = cartTotal(kept);
    const newTotal = cartTotal([
      ...kept.filter((l) => l.dish.id !== dish.id),
      { dish, quantity: newQuantity },
    ]);
    if (cart.maxTotal !== null && newTotal > cart.maxTotal && newTotal > oldTotal) {
      throw new DomainError(
        "OVER_MAX_TOTAL",
        `That would make the total ₹${newTotal}, above the stated limit of ₹${cart.maxTotal}.`,
      );
    }

    if (fromElsewhere) await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    await tx
      .insert(cartItems)
      .values({ cartId: cart.id, dishId: dish.id, quantity: newQuantity })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.dishId],
        set: { quantity: newQuantity },
      });
    await tx.update(carts).set({ restaurantId: restaurant.id }).where(eq(carts.id, cart.id));
  });

  return viewCart(ctx, user);
}

// Many menus list the same name more than once. This says which one is in the cart,
// or null if the name alone is clear. Only dishes this user may have are compared.
function sameNameNote(user: User, { cart, menu }: FullCart, dish: Dish): string | null {
  const facts = (d: Dish) => `₹${d.price}, spice level ${d.spiceLevel} of 5`;
  const others = menu.filter(
    (d) => d.name === dish.name && facts(d) !== facts(dish) && !dishProblem(user, cart, d),
  );
  if (others.length === 0) return null;
  const list = [...new Set(others.map(facts))].join("; ");
  return `This one is ${facts(dish)}. Also called ${dish.name} here: ${list}.`;
}

export function describeCart(user: User, full: FullCart, now: Date) {
  const { cart, restaurant, lines } = full;
  const total = cartTotal(lines);
  return {
    restaurant: restaurant ? { id: restaurant.id, name: restaurant.name } : null,
    items: lines.map((l) => ({
      dish_id: l.dish.id,
      name: l.dish.name,
      quantity: l.quantity,
      unit_price: l.dish.price,
      line_total: l.dish.price * l.quantity,
      note: sameNameNote(user, full, l.dish),
    })),
    total,
    eta_minutes: restaurant && lines.length > 0 ? cartEta(user, restaurant, lines) : null,
    budget: user.budget,
    over_budget: user.budget !== null && total > user.budget,
    stated_allergens: cart.statedAllergens,
    stated_diet: cart.statedDiet,
    max_total: cart.maxTotal,
    problems: lines.length > 0 ? cartProblems(user, full, now) : [],
  };
}

// The user's cart row, or an empty one that is not saved.
async function readCart({ db }: Ctx, user: User): Promise<Cart> {
  const [cart] = await db.select().from(carts).where(eq(carts.userId, user.id));
  return cart ?? { id: "", userId: user.id, restaurantId: null, statedAllergens: [], statedDiet: null, maxTotal: null };
}

export async function viewCart(ctx: Ctx, user: User) {
  const cart = await readCart(ctx, user);
  const full = cart.id ? await loadContents(ctx.db, cart) : { cart, restaurant: null, menu: [], lines: [] };
  return describeCart(user, full, ctx.now);
}

// Why these dishes could not be ordered now: the same rules as for a cart that holds
// them, with what the user stated for this order. Changes nothing.
export async function mealProblems(ctx: Ctx, user: User, restaurant: Restaurant, lines: Line[]): Promise<Problem[]> {
  return cartProblems(user, { cart: await readCart(ctx, user), restaurant, menu: [], lines }, ctx.now);
}

// Also forgets the stated allergens and limit: this starts a new order.
export async function clearCart(ctx: Ctx, user: User) {
  await ctx.db.delete(carts).where(eq(carts.userId, user.id));
  return viewCart(ctx, user);
}
