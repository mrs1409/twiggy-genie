import { createHash, randomBytes } from "node:crypto";
import { and, avg, eq, gt, sql } from "drizzle-orm";
import { apiTokens, restaurants, users, type User } from "@/db/schema";
import type { Ctx } from "./context";
import { DomainError } from "./errors";
import { normaliseAllergens } from "./food-rules";
import {
  loginInput,
  profileChanges,
  profileInput,
  signUpInput,
  type LoginInput,
  type ProfileChanges,
  type ProfileInput,
  type SignUpInput,
} from "./inputs";
import { hashPassword, passwordMatches } from "./passwords";
import { useLimit } from "./rate-limit";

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

// Turns what the user typed into the columns we store.
async function profileColumns(ctx: Ctx, input: ProfileInput, address?: string) {
  const profile = profileInput.parse(input);
  const centre = await cityCentre(ctx, profile.city);
  return {
    diet: profile.diet,
    allergens: normaliseAllergens(profile.allergens),
    city: centre.city,
    address: address ?? `City centre, ${centre.city}`,
    // We have no map service, so distances are measured from the city centre.
    lat: centre.lat,
    lng: centre.lng,
    budget: profile.budget ?? null,
  };
}

// An eval user: a profile without an email or password.
export async function createUser(ctx: Ctx, input: ProfileInput): Promise<User> {
  const [user] = await ctx.db.insert(users).values(await profileColumns(ctx, input)).returning();
  return user;
}

export async function signUp(ctx: Ctx, input: SignUpInput): Promise<User> {
  const { email, password, address, ...profile } = signUpInput.parse(input);
  const columns = await profileColumns(ctx, profile, address);
  const [user] = await ctx.db
    .insert(users)
    .values({ ...columns, email, passwordHash: await hashPassword(password) })
    .onConflictDoNothing()
    .returning();
  if (!user) throw new DomainError("EMAIL_TAKEN", "There is already an account with this email. Log in instead.");
  return user;
}

export async function logIn(ctx: Ctx, input: LoginInput): Promise<User> {
  const { email, password } = loginInput.parse(input);
  await useLimit(ctx, "loginPerEmail", email);
  const [user] = await ctx.db.select().from(users).where(eq(users.email, email));
  // One message for both cases, so it does not reveal which emails exist.
  if (!(await passwordMatches(password, user?.passwordHash ?? null))) {
    throw new DomainError("WRONG_LOGIN", "Wrong email or password.");
  }
  return user;
}

export async function updateProfile(ctx: Ctx, user: User, input: ProfileChanges): Promise<User> {
  const { address, ...changes } = profileChanges.parse(input);
  const { diet, allergens, city, budget } = { ...user, ...changes };
  // Moving to another city drops the old address unless a new one is given.
  const sameCity = changes.city === undefined || changes.city === user.city;
  const columns = await profileColumns(
    ctx,
    { diet, allergens, city, budget },
    address ?? (sameCity ? user.address : undefined),
  );
  const [updated] = await ctx.db.update(users).set(columns).where(eq(users.id, user.id)).returning();
  return updated;
}

// What a user may see of their own row: never the password hash.
export function describeUser(user: User) {
  const { email, diet, allergens, city, address, budget } = user;
  return { email, diet, allergens, city, address, budget };
}

// A token is 32 random bytes, so nobody can guess it and a fast hash is enough.
// Passwords are chosen by people and need a slow one: see passwords.ts.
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

export async function revokeToken({ db }: Ctx, token: string) {
  await db.delete(apiTokens).where(eq(apiTokens.tokenHash, hashToken(token)));
}
