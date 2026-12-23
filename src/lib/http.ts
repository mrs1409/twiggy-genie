import { ZodError } from "zod";
import { getDb } from "@/db/client";
import type { User } from "@/db/schema";
import type { Ctx } from "@/domain/context";
import { DomainError } from "@/domain/errors";
import { userFromToken } from "@/domain/users";

type PublicArgs<P> = { ctx: Ctx; request: Request; params: P };
type Args<P> = PublicArgs<P> & { user: User };

export const makeCtx = (): Ctx => ({ db: getDb(), now: new Date() });

export function bearerToken(request: Request): string | null {
  return request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? null;
}

export async function authenticate(ctx: Ctx, request: Request): Promise<User> {
  const token = bearerToken(request);
  const user = token ? await userFromToken(ctx, token) : null;
  if (!user) throw new DomainError("UNAUTHORIZED", "Send a valid token: Authorization: Bearer <token>");
  return user;
}

const errorJson = (status: number, code: string, message: string, headers?: HeadersInit) =>
  Response.json({ error: { code, message } }, { status, headers });

export function errorResponse(error: unknown): Response {
  if (error instanceof DomainError) {
    const headers = error.code === "UNAUTHORIZED" ? { "WWW-Authenticate": "Bearer" } : undefined;
    return errorJson(error.status, error.code, error.message, headers);
  }
  if (error instanceof ZodError) {
    const message = error.issues.map((i) => [i.path.join("."), i.message].filter(Boolean).join(": ")).join("; ");
    return errorJson(400, "INVALID_INPUT", message);
  }
  // Details go to the server log only.
  console.error(error);
  return errorJson(500, "INTERNAL", "Something went wrong.");
}

// Wraps a route: sets the clock and turns errors into JSON. Routes hold no business rules.
export function publicRoute<P = object>(run: (args: PublicArgs<P>) => Promise<unknown>) {
  return async (request: Request, context: { params: Promise<P> }): Promise<Response> => {
    try {
      return Response.json(await run({ ctx: makeCtx(), request, params: await context.params }));
    } catch (error) {
      return errorResponse(error);
    }
  };
}

// The same, for routes that need to know who is calling.
export function route<P = object>(run: (args: Args<P>) => Promise<unknown>) {
  return publicRoute<P>(async (args) => run({ ...args, user: await authenticate(args.ctx, args.request) }));
}

// The body as JSON. The domain functions check its shape.
export async function readBody(request: Request): Promise<never> {
  const text = await request.text();
  try {
    return (text ? JSON.parse(text) : {}) as never;
  } catch {
    throw new DomainError("INVALID_INPUT", "The request body is not valid JSON.");
  }
}

const NUMBERS = ["max_price", "min_rating", "max_eta_minutes", "min_spice", "max_spice", "limit"];

// Query strings are all text, so convert the fields that are not. A bad value is
// passed on as it is, for the schema to reject.
export function readSearchQuery(url: string): Record<string, unknown> {
  const query = Object.fromEntries(new URL(url).searchParams);
  return Object.fromEntries(
    Object.entries(query).map(([key, value]) => {
      if (NUMBERS.includes(key)) return [key, value.trim() === "" ? value : Number(value)];
      if (key === "veg_only") return [key, value === "true" ? true : value === "false" ? false : value];
      if (key === "exclude_allergens") return [key, value.split(",").filter(Boolean)];
      return [key, value];
    }),
  );
}
