import { listOrders, placeOrder } from "@/domain/orders";
import { readBody, route } from "@/lib/http";

export const GET = route(({ ctx, user }) => listOrders(ctx, user));

export const POST = route(async ({ ctx, user, request }) => placeOrder(ctx, user, await readBody(request)));
