import { getMenu } from "@/domain/catalog";
import { route } from "@/lib/http";

export const GET = route<{ id: string }>(({ ctx, user, params }) => getMenu(ctx, user, params.id));
