import { clearCart, viewCart } from "@/domain/cart";
import { route } from "@/lib/http";

export const GET = route(({ ctx, user }) => viewCart(ctx, user));

export const DELETE = route(({ ctx, user }) => clearCart(ctx, user));
