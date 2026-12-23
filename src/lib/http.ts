import { ZodError } from "zod";
import { getDb } from "@/db/client";
import type { User } from "@/db/schema";
import type { Ctx } from "@/domain/context";
import { DomainError } from "@/domain/errors";
import { userFromToken } from "@/domain/users";

type Args<P> = { ctx: Ctx; user: User; request: Request; params: P };

const errorResponse = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status });

// Wraps a route: finds the user from the bearer token, sets the clock, and turns
// errors into JSON. Routes hold no business rules.
export function route<P = object>(run: (args: Args<P>) => Promise<unknown>) {
  return async (request: Request, context: { params: Promise<P> }): Promise<Response> => {
    try {
      const ctx: Ctx = { db: getDb(), now: new Date() };
      const token = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
      const user = token ? await userFromToken(ctx, token) : null;
      if (!user) throw new DomainError("UNAUTHORIZED", "Send a valid token: Authorization: Bearer <token>");
      return Response.json(await run({ ctx, user, request, params: await context.params }));
    } catch (error) {
      if (error instanceof DomainError) return errorResponse(error.status, error.code, error.message);
      if (error instanceof ZodError) {
        const message = error.issues.map((i) => [i.path.join("."), i.message].filter(Boolean).join(": ")).join("; ");
        return errorResponse(400, "INVALID_INPUT", message);
      }
      // Details go to the server log only.
      console.error(error);
      return errorResponse(500, "INTERNAL", "Something went wrong.");
    }
  };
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
