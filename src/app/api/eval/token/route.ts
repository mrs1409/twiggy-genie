import { createUser, issueToken } from "@/domain/users";
import { publicRoute, readBody } from "@/lib/http";

// Required by the contest: a fresh user with the given profile, and a token for /mcp.
export const POST = publicRoute(async ({ ctx, request }) => {
  const user = await createUser(ctx, await readBody(request));
  return { token: await issueToken(ctx, user.id) };
});
