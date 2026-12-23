import { revokeToken } from "@/domain/users";
import { requestToken, route, sessionResponse } from "@/lib/http";

// Ends only the token that was sent. Other devices stay logged in.
export const POST = route(async ({ ctx, request }) => {
  await revokeToken(ctx, requestToken(request)!);
  return sessionResponse("", { logged_out: true });
});
