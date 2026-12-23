import { sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, test, vi } from "vitest";
import * as evalRoute from "@/app/api/eval/token/route";
import * as loginRoute from "@/app/api/auth/login/route";
import * as signupRoute from "@/app/api/auth/signup/route";
import type { Db } from "@/db/client";
import { rateLimits } from "@/db/schema";
import { LIMITS, useLimit } from "@/domain/rate-limit";
import { LUNCH, expectRefusal, later, testDb } from "./helpers";

const holder = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({ getDb: () => holder.db }));

beforeAll(async () => {
  holder.db = await testDb();
});
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: LUNCH });
  await (holder.db as Db).delete(rateLimits);
});
afterEach(() => void vi.useRealTimers());

const at = (seconds = 0) => ({ db: holder.db as Db, now: later(seconds) });

describe("useLimit", () => {
  it("allows up to the limit, then refuses until the next window", async () => {
    const { max } = LIMITS.chatPerUserMinute;
    for (let i = 0; i < max; i++) await useLimit(at(), "chatPerUserMinute", "a");
    await expectRefusal(useLimit(at(59), "chatPerUserMinute", "a"), "RATE_LIMITED");
    await useLimit(at(60), "chatPerUserMinute", "a");
  });

  it("counts each user and each limit separately", async () => {
    for (let i = 0; i < LIMITS.chatPerUserMinute.max; i++) await useLimit(at(), "chatPerUserMinute", "a");
    await useLimit(at(), "chatPerUserMinute", "b");
    await useLimit(at(), "chatPerUserDay", "a");
  });

  it("lets exactly the limit through when requests arrive at once", async () => {
    const { max } = LIMITS.chatPerUserMinute;
    const results = await Promise.allSettled(
      Array.from({ length: max + 5 }, () => useLimit(at(), "chatPerUserMinute", "a")),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(max);
  });

  it("stores no readable IP address or email", async () => {
    await useLimit(at(), "loginPerEmail", "someone@example.com");
    const { rows } = (await (holder.db as Db).execute(sql`select key from rate_limits`)) as unknown as { rows: { key: string }[] };
    expect(rows[0].key).toMatch(/^loginPerEmail:[0-9a-f]{64}$/);
  });
});

const profile = { diet: "veg", allergens: [], city: "Pune" };
const post = (route: { POST: Function }, body: object, ip = "1.1.1.1"): Promise<Response> =>
  route.POST(new Request("http://test/", { method: "POST", headers: { "x-real-ip": ip }, body: JSON.stringify(body) }), { params: Promise.resolve({}) });

// Puts a counter just at its limit, so the test does not have to make 300 requests.
async function useUp(name: keyof typeof LIMITS, who: string) {
  await useLimit(at(), name, who);
  await (holder.db as Db).update(rateLimits).set({ count: LIMITS[name].max });
}

describe("on the routes", () => {
  test("eval tokens: 429 with Retry-After above the limit, and other addresses still work", async () => {
    await useUp("evalTokenPerIp", "1.1.1.1");
    const refused = await post(evalRoute, profile);
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await refused.json()).error.code).toBe("RATE_LIMITED");
    expect((await post(evalRoute, profile, "2.2.2.2")).status).toBe(200);
  });

  test("eval tokens: the limit leaves room for graders", () => {
    // 15 hidden tasks, or our 40 intents several times over, within an hour.
    expect(LIMITS.evalTokenPerIp.max).toBeGreaterThanOrEqual(200);
  });

  test("sign-up", async () => {
    await useUp("signUpPerIp", "1.1.1.1");
    expect((await post(signupRoute, { ...profile, email: "a@b.co", password: "long enough" })).status).toBe(429);
  });

  test("login, by address", async () => {
    await useUp("loginPerIp", "1.1.1.1");
    expect((await post(loginRoute, { email: "a@b.co", password: "x" })).status).toBe(429);
  });

  test("login, by email, even from another address and with the right password", async () => {
    const login = { email: "target@b.co", password: "the right one" };
    await post(signupRoute, { ...profile, ...login });
    expect((await post(loginRoute, login, "3.3.3.3")).status).toBe(200);
    await useUp("loginPerEmail", login.email);
    expect((await post(loginRoute, login, "4.4.4.4")).status).toBe(429);
  });
});
