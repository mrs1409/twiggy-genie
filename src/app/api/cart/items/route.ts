import { addToCart } from "@/domain/cart";
import { readBody, route } from "@/lib/http";

// Adds, sets an exact quantity (0 removes), or replaces the cart. See addToCartInput.
export const POST = route(async ({ ctx, user, request }) => addToCart(ctx, user, await readBody(request)));
