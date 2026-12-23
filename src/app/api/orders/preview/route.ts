import { previewOrder } from "@/domain/orders";
import { readBody, route } from "@/lib/http";

export const POST = route(async ({ ctx, user, request }) => previewOrder(ctx, user, await readBody(request)));
