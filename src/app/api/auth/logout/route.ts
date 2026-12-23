import { revokeToken } from "@/domain/users";
import { bearerToken, route } from "@/lib/http";

// Ends only the token that was sent. Other devices stay logged in.
export const POST = route(async ({ ctx, request }) => {
  await revokeToken(ctx, bearerToken(request)!);
  return { logged_out: true };
});
