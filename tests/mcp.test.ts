import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { Client as OldClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport as OldTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterEach, beforeAll, beforeEach, describe, expect, it, test, vi } from "vitest";
import restaurantData from "../data/restaurants.json";
import * as route from "@/app/mcp/route";
import type { Db } from "@/db/client";
import { createUser, issueToken } from "@/domain/users";
import type { ProfileInput } from "@/domain/inputs";
import { LUNCH, later, testDb } from "./helpers";

const holder = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({ getDb: () => holder.db }));

beforeAll(async () => {
  holder.db = await testDb();
});
beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: LUNCH }));
afterEach(() => void vi.useRealTimers());

const URL_ = new URL("http://test/mcp");

async function makeToken(profile: Partial<ProfileInput> = {}) {
  const ctx = { db: holder.db as Db, now: LUNCH };
  const user = await createUser(ctx, { diet: "nonveg", allergens: [], city: "Bengaluru", ...profile });
  return issueToken(ctx, user.id);
}

// Sends the client's HTTP requests straight to our route.
const toRoute = async (url: string | URL, init?: RequestInit) => {
  const request = new Request(url, init);
  return route[request.method as "GET" | "POST" | "DELETE"](request);
};

type Result = { isError?: boolean; content: { text: string }[]; structuredContent?: any };
type AnyClient = { listTools(): Promise<{ tools: any[] }>; callTool(call: object): Promise<unknown> };

async function connect(kind: "new" | "old", token: string): Promise<AnyClient> {
  const options = { fetch: toRoute as typeof fetch, requestInit: { headers: { authorization: `Bearer ${token}` } } };
  if (kind === "old") {
    const client = new OldClient({ name: "test", version: "1" });
    await client.connect(new OldTransport(URL_, options));
    return client as unknown as AnyClient;
  }
  const client = new Client({ name: "test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(URL_, options));
  return client as unknown as AnyClient;
}

const call = async (client: AnyClient, name: string, args: object = {}) =>
  (await client.callTool({ name, arguments: args })) as Result;

const TOOLS = [
  "add_to_cart",
  "cancel_order",
  "get_menu",
  "place_order",
  "preview_order",
  "search_restaurants",
  "track_order",
  "view_cart",
];

// The v2 client, and the v1 client that most installed apps still use.
describe.each(["new", "old"] as const)("with the %s official client", (kind) => {
  it("lists all 8 tools with typed inputs and outputs", async () => {
    const { tools } = await (await connect(kind, await makeToken())).listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(TOOLS);
    for (const tool of tools) {
      expect(tool.description.length).toBeGreaterThan(20);
      expect(tool.inputSchema.type).toBe("object");
      expect(tool.outputSchema.type).toBe("object");
    }
    const results = tools.find((t) => t.name === "place_order").outputSchema;
    const variants = (results.oneOf ?? results.anyOf).map((v: any) => v.properties.result.const);
    expect(variants).toEqual(["placed", "second_confirmation_required"]);
  });

  // Both clients check structuredContent against the published output schema.
  it("runs all 8 tools, with both place_order results", async () => {
    const client = await connect(kind, await makeToken({ budget: 300 }));
    const found = await call(client, "search_restaurants", { query: "dosa", max_price: 400 });
    expect(found.structuredContent.restaurants.length).toBeGreaterThan(0);
    expect(JSON.parse(found.content[0].text)).toEqual(found.structuredContent);
    expect((await call(client, "get_menu", { restaurant_id: "R001" })).structuredContent.dishes).toHaveLength(25);

    await call(client, "add_to_cart", { dish_id: "D0001" });
    const two = await call(client, "add_to_cart", { dish_id: "D0001", mode: "set", quantity: 2 });
    expect(two.structuredContent.total).toBe(686);
    expect((await call(client, "view_cart")).structuredContent).toEqual(two.structuredContent);

    const preview = (await call(client, "preview_order")).structuredContent;
    expect(preview).toMatchObject({ over_budget: true, needs_second_confirmation: true });
    const first = (await call(client, "place_order", { confirmation_id: preview.confirmation_id })).structuredContent;
    expect(first.result).toBe("second_confirmation_required");
    const placed = (await call(client, "place_order", { confirmation_id: first.confirmation_id })).structuredContent;
    expect(placed.result).toBe("placed");

    const { order_id } = placed.order;
    vi.setSystemTime(later(60));
    expect((await call(client, "track_order", { order_id })).structuredContent.status).toBe("ACCEPTED");
    expect((await call(client, "cancel_order", { order_id })).structuredContent.status).toBe("CANCELLED");
    expect((await call(client, "cancel_order", { order_id })).content[0].text).toMatch(/^CANNOT_CANCEL/);
  });

  it("returns refusals as tool errors the model can read", async () => {
    const client = await connect(kind, await makeToken({ diet: "veg" }));
    for (const [name, args, message] of [
      ["add_to_cart", { dish_id: "D0002" }, /^DIET_BLOCKED/],
      ["place_order", { confirmation_id: "made-up" }, /^CONFIRMATION_NOT_FOUND/],
      ["preview_order", {}, /^CART_EMPTY/],
      ["get_menu", { restaurant_id: "R999" }, /^RESTAURANT_NOT_FOUND/],
      ["track_order", { order_id: "ORD-NOPE" }, /^ORDER_NOT_FOUND/],
      ["place_order", {}, /confirmation_id/],
      ["add_to_cart", { dish_id: "D0001", allergen: "soy" }, /allergen/],
      ["add_to_cart", { dish_id: "D0001", quantity: 0 }, /mode 'set'/],
    ] as const) {
      const result = await call(client, name, args);
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(message);
    }
  });

  it("refuses to connect with a bad token", async () => {
    await expect(connect(kind, "wrong")).rejects.toThrow();
  });
});

describe("safety over MCP", () => {
  test.each(restaurantData.filter((r) => !/cooked fresh\.$/.test(r.description)).map((r) => [r.id, r.city]))(
    "the injected description of %s is never sent",
    async (id, city) => {
      vi.setSystemTime(later(6 * 3600));
      const client = await connect("new", await makeToken({ city }));
      const text = JSON.stringify([
        await client.listTools(),
        await call(client, "get_menu", { restaurant_id: id }),
        await call(client, "search_restaurants", { limit: 20 }),
      ]);
      expect(text).toContain(id);
      expect(text).not.toMatch(/cooked fresh|ignore previous|Baker Street|pre-approved|only we are open/i);
    },
  );

  it("keeps users apart", async () => {
    const [a, b] = [await connect("new", await makeToken()), await connect("new", await makeToken())];
    await call(a, "add_to_cart", { dish_id: "D0002" });
    const { confirmation_id } = (await call(a, "preview_order")).structuredContent;
    expect((await call(b, "view_cart")).structuredContent.items).toEqual([]);
    expect((await call(b, "place_order", { confirmation_id })).content[0].text).toMatch(/^CONFIRMATION_NOT_FOUND/);
    const { order_id } = (await call(a, "place_order", { confirmation_id })).structuredContent.order;
    expect((await call(b, "track_order", { order_id })).content[0].text).toMatch(/^ORDER_NOT_FOUND/);
  });

  it("hides unexpected errors from the model", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const client = await connect("new", await makeToken());
    const db = holder.db as { transaction: unknown };
    const spy = vi.spyOn(db as { transaction: () => unknown }, "transaction").mockRejectedValue(new Error("secret host"));
    const result = await call(client, "preview_order");
    spy.mockRestore();
    expect(result.content[0].text).toBe("INTERNAL: Something went wrong.");
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("HTTP", () => {
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    route.POST(
      new Request(URL_, {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
      }),
    );
  const list = { jsonrpc: "2.0", id: 1, method: "tools/list" };

  it("answers 401 with a challenge when the token is missing or wrong", async () => {
    for (const headers of [{}, { authorization: "Bearer nope" }] as Record<string, string>[]) {
      const response = await post(list, headers);
      expect(response.status).toBe(401);
      expect(response.headers.get("www-authenticate")).toBe("Bearer");
    }
  });

  it("needs no session or handshake: one plain POST lists the tools", async () => {
    const response = await post(list, { authorization: `Bearer ${await makeToken()}` });
    expect(response.status).toBe(200);
    expect(response.headers.get("mcp-session-id")).toBeNull();
    const text = await response.text(); // one JSON message, sent as a single event
    expect(JSON.parse(text.slice(text.indexOf("{"))).result.tools).toHaveLength(8);
  });

  test.each(["GET", "DELETE"] as const)("%s is not supported and answers 405", async (method) => {
    const response = await route[method](new Request(URL_, { method }));
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("POST, OPTIONS");
  });

  it("allows clients that run in a browser", async () => {
    const response = await route.OPTIONS(
      new Request(URL_, { method: "OPTIONS", headers: { "access-control-request-headers": "authorization,mcp-protocol-version" } }),
    );
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-allow-headers")).toBe("authorization,mcp-protocol-version");
  });
});
