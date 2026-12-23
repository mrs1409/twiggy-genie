import { searchRestaurants } from "@/domain/catalog";
import { readSearchQuery, route } from "@/lib/http";

export const GET = route(({ ctx, user, request }) => searchRestaurants(ctx, user, readSearchQuery(request.url)));
