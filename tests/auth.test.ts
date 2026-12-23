import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, test, vi } from "vitest";
import { POST as evalToken } from "@/app/api/eval/token/route";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { GET as me, PATCH as changeMe } from "@/app/api/me/route";
import { profileFrom } from "@/components/profile-fields";
import type { Db } from "@/db/client";
import { rateLimits, users } from "@/db/schema";
import { hashPassword, passwordMatches } from "@/domain/passwords";
import { testDb } from "./helpers";

const holder = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({ getDb: () => holder.db }));
let db: Db;
beforeAll(async () => {
  holder.db = db = await testDb();
});

type Handler = (request: Request, context: { params: Promise<object> }) => Promise<Response>;
async function call(handler: Handler, body?: unknown, token?: string) {
  const response = await handler(
    new Request("http://test/", {
      method: "POST",
      body: JSON.stringify(body),
      headers: token ? { authorization: `Bearer ${token}` } : {},
    }),
    { params: Promise.resolve({}) },
  );
  return { status: response.status, json: await response.json() };
}

let n = 0;
let account: { email: string; password: string; diet: string; allergens: string[]; city: string; budget: number };
beforeEach(async () => {
  await db.delete(rateLimits); // limits.test.ts covers these
  account = { email: `user${++n}@example.com`, password: "correct horse", diet: "veg", allergens: ["Peanuts"], city: "Pune", budget: 400 };
});

describe("passwords", () => {
  it("are salted, hashed and checked", async () => {
    const [a, b] = await Promise.all([hashPassword("secret123"), hashPassword("secret123")]);
    expect(a).not.toBe(b);
    expect(a).not.toContain("secret123");
    expect(await passwordMatches("secret123", a)).toBe(true);
    expect(await passwordMatches("secret124", a)).toBe(false);
    expect(await passwordMatches("secret123", null)).toBe(false);
  });
});

describe("sign up and log in", () => {
  it("creates an account, stores no password, and returns a working token", async () => {
    const { status, json } = await call(signup, { ...account, address: "12 MG Road" });
    expect(status).toBe(200);
    const profile = { email: account.email, diet: "veg", allergens: ["peanut"], city: "Pune", address: "12 MG Road", budget: 400 };
    expect(json.user).toEqual(profile);
    expect((await call(me, {}, json.token)).json).toEqual(profile);
    const [row] = await db.select().from(users).where(eq(users.email, account.email));
    expect(row.passwordHash).toBeTruthy();
    expect(JSON.stringify(row)).not.toContain(account.password);
  });

  it("logs in whatever the case of the email, with a fresh token each time", async () => {
    const first = await call(signup, account);
    const second = await call(login, { email: ` ${account.email.toUpperCase()} `, password: account.password });
    expect(second.status).toBe(200);
    expect(second.json.token).not.toBe(first.json.token);
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    await call(signup, account);
    const wrong = await call(login, { email: account.email, password: "wrong password" });
    const unknown = await call(login, { email: "nobody@example.com", password: "wrong password" });
    expect(wrong).toMatchObject({ status: 401, json: { error: { code: "WRONG_LOGIN" } } });
    expect(unknown).toEqual(wrong);
  });

  it("does not let anyone log in to an eval user", async () => {
    await call(evalToken, { diet: "veg", city: "Pune" });
    expect((await call(login, { email: "", password: "" })).status).toBe(400);
  });

  it("refuses a second account with the same email", async () => {
    await call(signup, account);
    const again = await call(signup, { ...account, email: account.email.toUpperCase() });
    expect(again).toMatchObject({ status: 409, json: { error: { code: "EMAIL_TAKEN" } } });
  });

  test.each([
    ["a short password", { password: "short" }],
    ["a bad email", { email: "not-an-email" }],
    ["an unknown diet", { diet: "vegan" }],
    ["an unknown allergen", { allergens: ["kryptonite"] }],
    ["an unknown city", { city: "Paris" }],
    ["an unknown field", { allergen: ["peanut"] }],
  ])("refuses %s", async (_name, change) => {
    expect((await call(signup, { ...account, ...change })).status).toBe(400);
  });

  it("logs out one token and leaves the other", async () => {
    const first = (await call(signup, account)).json.token;
    const second = (await call(login, { email: account.email, password: account.password })).json.token;
    expect((await call(logout, {}, first)).status).toBe(200);
    expect((await call(me, {}, first)).status).toBe(401);
    expect((await call(me, {}, second)).status).toBe(200);
  });
});

describe("profile", () => {
  it("changes only what is sent", async () => {
    const { token } = (await call(signup, { ...account, address: "12 MG Road" })).json;
    const changed = await call(changeMe, { diet: "jain", budget: null }, token);
    expect(changed.json).toMatchObject({ diet: "jain", budget: null, allergens: ["peanut"], city: "Pune", address: "12 MG Road" });
  });

  it("drops the old address when the city changes", async () => {
    const { token } = (await call(signup, { ...account, address: "12 MG Road" })).json;
    const moved = await call(changeMe, { city: "Mumbai" }, token);
    expect(moved.json).toMatchObject({ city: "Mumbai", address: "City centre, Mumbai" });
  });

  it("cannot change the email, password hash or id", async () => {
    const { token } = (await call(signup, account)).json;
    for (const change of [{ email: "x@example.com" }, { passwordHash: "x" }, { id: "x" }]) {
      expect((await call(changeMe, change, token)).status).toBe(400);
    }
  });
});

describe("POST /api/eval/token", () => {
  it("follows the contract: a JSON profile in, only a token out", async () => {
    const profile = { diet: "jain", allergens: ["dairy"], city: "Mumbai", budget: 500 };
    const { status, json } = await call(evalToken, profile);
    expect(status).toBe(200);
    expect(json).toEqual({ token: expect.stringMatching(/^twg_/) });
    expect((await call(me, {}, json.token)).json).toMatchObject(profile);
  });

  it("makes a fresh user each time", async () => {
    const profile = { diet: "veg", allergens: [], city: "Pune", budget: 500 };
    const before = (await db.select().from(users)).length;
    await call(evalToken, profile);
    await call(evalToken, profile);
    expect((await db.select().from(users)).length).toBe(before + 2);
  });

  test.each(["veg", "jain", "eggetarian", "nonveg"])("accepts diet %s, without a budget", async (diet) => {
    expect((await call(evalToken, { diet, allergens: [], city: "Delhi" })).status).toBe(200);
  });
});

describe("the profile form", () => {
  const form = (fields: Record<string, string>) => {
    const data = new FormData();
    for (const [name, value] of Object.entries(fields)) data.set(name, value);
    return profileFrom(data);
  };
  const filled = { address: " 12 MG Road ", city: "Pune", diet: "jain", allergens: "milk, peanuts,", budget: "450" };

  it("sends what sign-up and /api/me accept", async () => {
    const { token } = (await call(signup, { email: "form@example.com", password: "long enough", ...form(filled) })).json;
    const saved = { address: "12 MG Road", city: "Pune", diet: "jain", allergens: ["dairy", "peanut"], budget: 450 };
    expect((await call(me, undefined, token)).json).toMatchObject(saved);
    const changed = await call(changeMe, form({ ...filled, address: "", city: "Mumbai", allergens: "", budget: "" }), token);
    expect(changed.json).toMatchObject({ address: "City centre, Mumbai", city: "Mumbai", allergens: [], budget: null });
  });

  it("shows an unknown allergen as an error and changes nothing", async () => {
    const { token } = (await call(signup, { email: "form2@example.com", password: "long enough", ...form(filled) })).json;
    const refused = await call(changeMe, form({ ...filled, diet: "nonveg", allergens: "kryptonite" }), token);
    expect(refused.status).toBe(400);
    expect(refused.json.error.message).toMatch(/"kryptonite" is not an allergen we track/);
    expect((await call(me, undefined, token)).json).toMatchObject({ diet: "jain", allergens: ["dairy", "peanut"] });
  });
});
