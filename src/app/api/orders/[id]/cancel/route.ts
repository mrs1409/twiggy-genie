import { cancelOrder } from "@/domain/orders";
import { route } from "@/lib/http";

export const POST = route<{ id: string }>(({ ctx, user, params }) => cancelOrder(ctx, user, params.id));
