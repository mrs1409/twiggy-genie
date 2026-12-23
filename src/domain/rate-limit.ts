import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { rateLimits } from "@/db/schema";
import type { Ctx } from "./context";
import { DomainError } from "./errors";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Every limit in the app. The chat limits protect the OpenAI key. Anyone can create
// users, so the limit for all users together is the one that caps the bill, and the
// one per address stops a single visitor from using it all up.
export const LIMITS = {
  chatPerUserMinute: { max: 10, seconds: MINUTE },
  chatPerUserDay: { max: 100, seconds: DAY },
  chatPerIpDay: { max: 300, seconds: DAY },
  chatAllUsersDay: { max: Number(process.env.GENIE_DAILY_MESSAGES) || 1000, seconds: DAY },
  signUpPerIp: { max: 10, seconds: HOUR },
  loginPerIp: { max: 20, seconds: 15 * MINUTE },
  loginPerEmail: { max: 10, seconds: 15 * MINUTE },
  // Generous: graders may create a user per task, many at once, from one address.
  evalTokenPerIp: { max: 300, seconds: HOUR },
} as const;

// Counts one use and refuses if that is over the limit. The count goes up and is read
// in a single statement, so simultaneous requests cannot slip past it.
export async function useLimit({ db, now }: Ctx, name: keyof typeof LIMITS, who: string) {
  const { max, seconds } = LIMITS[name];
  const window = seconds * 1000;
  const windowStart = new Date(Math.floor(now.getTime() / window) * window);
  // Hashed, so that the table does not list IP addresses and emails.
  const key = `${name}:${createHash("sha256").update(who).digest("hex")}`;

  const [{ count }] = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.windowStart} = excluded.window_start then ${rateLimits.count} + 1 else 1 end`,
        windowStart: sql`excluded.window_start`,
      },
    })
    .returning({ count: rateLimits.count });

  if (count > max) {
    const wait = Math.ceil((windowStart.getTime() + window - now.getTime()) / 1000);
    const text = wait < 2 * MINUTE ? `${wait} seconds` : wait < 2 * HOUR ? `${Math.ceil(wait / MINUTE)} minutes` : `${Math.ceil(wait / HOUR)} hours`;
    throw new DomainError("RATE_LIMITED", `Too many requests. Try again in ${text}.`, wait);
  }
}
