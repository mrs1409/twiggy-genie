import { useLimit } from "@/domain/rate-limit";
import { describeUser, issueToken, signUp } from "@/domain/users";
import { clientIp, publicRoute, readBody, sessionResponse } from "@/lib/http";

export const POST = publicRoute(async ({ ctx, request }) => {
  await useLimit(ctx, "signUpPerIp", clientIp(request));
  const user = await signUp(ctx, await readBody(request));
  const token = await issueToken(ctx, user.id);
  return sessionResponse(token, { token, user: describeUser(user) });
});
