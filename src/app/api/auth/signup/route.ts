import { describeUser, issueToken, signUp } from "@/domain/users";
import { publicRoute, readBody } from "@/lib/http";

export const POST = publicRoute(async ({ ctx, request }) => {
  const user = await signUp(ctx, await readBody(request));
  return { token: await issueToken(ctx, user.id), user: describeUser(user) };
});
