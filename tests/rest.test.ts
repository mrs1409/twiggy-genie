import { afterEach, beforeAll, beforeEach, describe, expect, it, test, vi } from "vitest";
import * as cart from "@/app/api/cart/route";
import * as cartItems from "@/app/api/cart/items/route";
import * as orders from "@/app/api/orders/route";
import * as order from "@/app/api/orders/[id]/route";
import * as cancel from "@/app/api/orders/[id]/cancel/route";
import * as preview from "@/app/api/orders/preview/route";
import * as menu from "@/app/api/restaurants/[id]/menu/route";
import * as search from "@/app/api/restaurants/route";
import type { Db } from "@/db/client";
import { issueToken } from "@/domain/users";
import { LUNCH, makeUser, testDb } from "./helpers";

const holder = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({ getDb: () => holder.db }));

let token: string;
beforeAll(async () => {
  holder.db = await testDb();
});
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: LUNCH });
  const ctx = { db: holder.db as Db, now: LUNCH };
  token = await issueToken(ctx, (await makeUser(ctx)).id);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type Handler = (request: Request, context: { params: Promise<never> }) => Promise<Response>;

async function call(handler: unknown, options: { url?: string; body?: unknown; id?: string; auth?: string | null } = {}) {
  const auth = options.auth === undefined ? `Bearer ${token}` : options.auth;
  const request = new Request(`http://test${options.url ?? "/"}`, {
    method: options.body === undefined ? "GET" : "POST",
    body: typeof options.body === "string" ? options.body : JSON.stringify(options.body),
    headers: auth ? { authorization: auth } : {},
  });
  const response = await (handler as Handler)(request, { params: Promise.resolve({ id: options.id } as never) });
  return { status: response.status, json: await response.json() };
}

describe("authentication", () => {
  const routes = {
    search: search.GET,
    menu: menu.GET,
    "view cart": cart.GET,
    "clear cart": cart.DELETE,
    "add to cart": cartItems.POST,
    preview: preview.POST,
    place: orders.POST,
    "list orders": orders.GET,
    track: order.GET,
    cancel: cancel.POST,
  };
  test.each(Object.entries(routes))("%s needs a valid token", async (_name, handler) => {
    for (const auth of [null, "Bearer wrong", "Bearer", `Basic ${token}`]) {
      expect(await call(handler, { auth, id: "R001" })).toMatchObject({
        status: 401,
        json: { error: { code: "UNAUTHORIZED" } },
      });
    }
  });
});

it("orders a meal from search to cancel", async () => {
  const found = await call(search.GET, {
    url: "/?query=dosa&max_price=400&veg_only=true&min_spice=1&exclude_allergens=peanuts,soy&limit=3",
  });
  expect(found.status).toBe(200);
  const restaurant = found.json.restaurants[0];
  expect((await call(menu.GET, { id: restaurant.id })).json.dishes).toHaveLength(25);

  const added = await call(cartItems.POST, { body: { dish_id: restaurant.dishes[0].id, quantity: 2 } });
  expect(added.json.items[0].quantity).toBe(2);
  expect((await call(cart.GET)).json).toEqual(added.json);

  const { confirmation_id } = (await call(preview.POST, { body: {} })).json;
  const placed = await call(orders.POST, { body: { confirmation_id } });
  expect(placed.json.result).toBe("placed");
  const id = placed.json.order.order_id;
  expect((await call(order.GET, { id })).json.status).toBe("PLACED");
  expect((await call(orders.GET)).json).toHaveLength(1);
  expect((await call(cancel.POST, { id, body: {} })).json.status).toBe("CANCELLED");
});

describe("errors", () => {
  test.each([
    ["a bad number", search.GET, { url: "/?max_price=cheap" }],
    ["an empty number", search.GET, { url: "/?max_price=" }],
    ["a misspelt filter", search.GET, { url: "/?exclude_alergens=peanut" }],
    ["broken JSON", cartItems.POST, { body: "{oops" }],
    ["JSON that is not an object", cartItems.POST, { body: "[]" }],
    ["a client trying to set the clock", preview.POST, { body: { now: "2026-12-23T13:00:00Z" } }],
    ["a missing confirmation id", orders.POST, { body: {} }],
  ])("%s is a 400", async (_name, handler, options) => {
    expect(await call(handler, options)).toMatchObject({ status: 400, json: { error: { code: "INVALID_INPUT" } } });
  });

  it("uses a clear status and code for a refusal", async () => {
    expect(await call(menu.GET, { id: "R999" })).toMatchObject({ status: 404 });
    expect(await call(preview.POST, { body: {} })).toMatchObject({ status: 409, json: { error: { code: "CART_EMPTY" } } });
    expect(await call(cartItems.POST, { body: { dish_id: "D0001", allergens: ["xyz"] } })).toMatchObject({ status: 400 });
  });

  it("does not reveal details of an unexpected error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const db = holder.db;
    holder.db = { select: () => { throw new Error("secret connection string"); } };
    const result = await call(cart.GET);
    holder.db = db;
    expect(result).toEqual({ status: 500, json: { error: { code: "INTERNAL", message: "Something went wrong." } } });
    expect(log).toHaveBeenCalled();
  });
});
