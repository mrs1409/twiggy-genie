import { trackOrder } from "@/domain/orders";
import { route } from "@/lib/http";

export const GET = route<{ id: string }>(({ ctx, user, params }) => trackOrder(ctx, user, params.id));
