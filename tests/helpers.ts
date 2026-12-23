import { PGlite } from "@electric-sql/pglite";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect } from "vitest";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { seed } from "@/db/seed";
import type { Ctx } from "@/domain/context";
import type { ErrorCode } from "@/domain/errors";
import type { ProfileInput } from "@/domain/inputs";
import { createUser } from "@/domain/users";

// Real Postgres running inside the test process, with the real migration and data.
export async function testDb(): Promise<Db> {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  await seed(db as unknown as Db);
  return db as unknown as Db;
}

// 1 pm in India on a day when 10:00-23:00 restaurants are open.
export const LUNCH = new Date("2026-12-23T13:00:00+05:30");
export const later = (seconds: number, from = LUNCH) => new Date(from.getTime() + seconds * 1000);

export const makeUser = (ctx: Ctx, profile: Partial<ProfileInput> = {}) =>
  createUser(ctx, { diet: "nonveg", allergens: [], city: "Bengaluru", ...profile });

export async function expectRefusal(promise: Promise<unknown>, code: ErrorCode) {
  await expect(promise).rejects.toMatchObject({ code });
}

// Finds a real dish by condition, so tests do not depend on hand-picked ids.
export async function findDish(
  db: Db,
  where: { city?: string; restaurantId?: string; notRestaurantId?: string; isOpen?: boolean; hours?: string } & Partial<
    Pick<schema.Dish, "vegType" | "jainFriendly">
  > & { contains?: string; lacks?: string; free?: boolean; minPrice?: number },
) {
  const { dishes: d, restaurants: r } = schema;
  const rows = await db
    .select({ dish: d, restaurant: r })
    .from(d)
    .innerJoin(r, eq(r.id, d.restaurantId))
    .where(
      and(
        eq(r.isOpen, where.isOpen ?? true),
        eq(r.city, where.city ?? "Bengaluru"),
        where.hours ? eq(r.openHours, where.hours) : undefined,
        where.restaurantId ? eq(r.id, where.restaurantId) : undefined,
        where.notRestaurantId ? sql`${r.id} <> ${where.notRestaurantId}` : undefined,
        where.vegType ? eq(d.vegType, where.vegType) : undefined,
        where.jainFriendly !== undefined ? eq(d.jainFriendly, where.jainFriendly) : undefined,
        where.contains ? sql`${where.contains} = any(${d.allergens})` : undefined,
        where.lacks ? sql`not (${where.lacks} = any(${d.allergens}))` : undefined,
        where.free ? sql`cardinality(${d.allergens}) = 0` : undefined,
        where.minPrice ? sql`${d.price} >= ${where.minPrice}` : undefined,
      ),
    )
    .orderBy(d.id)
    .limit(1);
  if (!rows[0]) throw new Error(`No dish matches ${JSON.stringify(where)}`);
  return rows[0].dish;
}
