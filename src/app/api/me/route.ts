import { describeUser, updateProfile } from "@/domain/users";
import { readBody, route } from "@/lib/http";

export const GET = route(async ({ user }) => describeUser(user));

export const PATCH = route(async ({ ctx, user, request }) =>
  describeUser(await updateProfile(ctx, user, await readBody(request))),
);
