import { ipAddress } from "@vercel/functions";
import { ZodError } from "zod";
import { getDb } from "@/db/client";
import type { User } from "@/db/schema";
import type { Ctx } from "@/domain/context";
import { DomainError } from "@/domain/errors";
import { userFromToken } from "@/domain/users";

type PublicArgs<P> = { ctx: Ctx; request: Request; params: P };
type Args<P> = PublicArgs<P> & { user: User };

let fixedCtx: Ctx | undefined;

// For the eval script only: every request then uses this database and this clock.
// It is a function call, not part of a request, so no client can reach it.
export const fixCtx = (ctx: Ctx) => void (fixedCtx = ctx);

export const makeCtx = (): Ctx => fixedCtx ?? { db: getDb(), now: new Date() };

export function bearerToken(request: Request): string | null {
  return request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? null;
}

const COOKIE = "twiggy_token";
const COOKIE_SECONDS = 60 * 24 * 60 * 60; // as long as the token itself

// The web app keeps its token in a cookie that scripts cannot read (HttpOnly) and
// that other sites cannot use (SameSite=Strict). An empty token deletes the cookie.
export function sessionResponse(token: string, body: unknown): Response {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const age = token ? COOKIE_SECONDS : 0;
  const cookie = `${COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${age}${secure}`;
  return Response.json(body, { headers: { "Set-Cookie": cookie } });
}

// From the header, or for our own web app from the cookie. /mcp accepts only the header.
export function requestToken(request: Request): string | null {
  const cookie = request.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;\\s]+)`))?.[1];
  return bearerToken(request) ?? cookie ?? null;
}

// On Vercel this comes from a header that Vercel sets itself, so it cannot be faked.
export const clientIp = (request: Request) => ipAddress(request) ?? "unknown";

export async function authenticate(ctx: Ctx, token: string | null): Promise<User> {
  const user = token ? await userFromToken(ctx, token) : null;
  if (!user) throw new DomainError("UNAUTHORIZED", "Send a valid token: Authorization: Bearer <token>");
  return user;
}

const errorJson = (status: number, code: string, message: string, headers?: HeadersInit) =>
  Response.json({ error: { code, message } }, { status, headers });

export function errorResponse(error: unknown): Response {
  if (error instanceof DomainError) {
    const headers = new Headers();
    if (error.code === "UNAUTHORIZED") headers.set("WWW-Authenticate", "Bearer");
    if (error.retryAfterSeconds) headers.set("Retry-After", String(error.retryAfterSeconds));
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

// Wraps a route: sets the clock and turns results and errors into JSON. A route can
// also return its own Response. Routes hold no business rules.
export function publicRoute<P = object>(run: (args: PublicArgs<P>) => Promise<unknown>) {
  return async (request: Request, context: { params: Promise<P> }): Promise<Response> => {
    try {
      const result = await run({ ctx: makeCtx(), request, params: await context.params });
      return result instanceof Response ? result : Response.json(result);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

// The same, for routes that need to know who is calling.
export function route<P = object>(run: (args: Args<P>) => Promise<unknown>) {
  return publicRoute<P>(async (args) => run({ ...args, user: await authenticate(args.ctx, requestToken(args.request)) }));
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

const NUMBERS = ["max_price", "max_total", "min_rating", "max_eta_minutes", "min_spice", "max_spice", "limit"];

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
