import { createHash, randomBytes } from "node:crypto";
import { and, avg, eq, gt, sql } from "drizzle-orm";
import { apiTokens, restaurants, users, type User } from "@/db/schema";
import type { Ctx } from "./context";
import { DomainError } from "./errors";
import { normaliseAllergens } from "./food-rules";
import { profileInput, type ProfileInput } from "./inputs";

const CITY_ALIASES: Record<string, string> = {
  bangalore: "bengaluru",
  bombay: "mumbai",
  madras: "chennai",
  "new delhi": "delhi",
};

// The default delivery address: the average position of the city's restaurants.
async function cityCentre({ db }: Ctx, name: string) {
  const wanted = name.trim().toLowerCase();
  const [centre] = await db
    .select({
      city: restaurants.city,
      lat: avg(restaurants.lat).mapWith(Number),
      lng: avg(restaurants.lng).mapWith(Number),
    })
    .from(restaurants)
    .where(eq(sql`lower(${restaurants.city})`, CITY_ALIASES[wanted] ?? wanted))
    .groupBy(restaurants.city);
  if (!centre) {
    throw new DomainError(
      "UNKNOWN_CITY",
      `We do not deliver in "${name}". Cities: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune.`,
    );
  }
  return centre;
}

export async function createUser(ctx: Ctx, input: ProfileInput): Promise<User> {
  const profile = profileInput.parse(input);
  const allergens = normaliseAllergens(profile.allergens);
  const centre = await cityCentre(ctx, profile.city);
  const [user] = await ctx.db
    .insert(users)
    .values({
      diet: profile.diet,
      allergens,
      city: centre.city,
      address: `City centre, ${centre.city}`,
      lat: centre.lat,
      lng: centre.lng,
      budget: profile.budget ?? null,
    })
    .returning();
  return user;
}

// A token is 32 random bytes, so a plain fast hash is enough. Passwords, which
// people choose, need a slow one (phase 2).
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const TOKEN_DAYS = 60;

// The token itself is returned once and never stored.
export async function issueToken(ctx: Ctx, userId: string): Promise<string> {
  const token = `twg_${randomBytes(32).toString("base64url")}`;
  const expiresAt = new Date(ctx.now.getTime() + TOKEN_DAYS * 24 * 60 * 60 * 1000);
  await ctx.db.insert(apiTokens).values({ tokenHash: hashToken(token), userId, expiresAt });
  return token;
}

export async function userFromToken(ctx: Ctx, token: string): Promise<User | null> {
  const [row] = await ctx.db
    .select({ user: users })
    .from(apiTokens)
    .innerJoin(users, eq(users.id, apiTokens.userId))
    .where(and(eq(apiTokens.tokenHash, hashToken(token)), gt(apiTokens.expiresAt, ctx.now)));
  return row?.user ?? null;
}
