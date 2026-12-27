import { simulateReadableStream, type UIMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, test, vi } from "vitest";
import * as eventsRoute from "@/app/api/orders/[id]/events/route";
import * as chatRoute from "@/app/api/chat/route";
import * as signupRoute from "@/app/api/auth/signup/route";
import * as logoutRoute from "@/app/api/auth/logout/route";
import * as mcpRoute from "@/app/mcp/route";
import * as meRoute from "@/app/api/me/route";
import type { Db } from "@/db/client";
import { orders, rateLimits, turns } from "@/db/schema";
import type { ProfileInput } from "@/domain/inputs";
import { LIMITS, useLimit } from "@/domain/rate-limit";
import { createUser, issueToken } from "@/domain/users";
import { MAX_STEPS } from "@/genie/turn";
import { LUNCH, findDish, later, testDb } from "./helpers";

const holder = vi.hoisted(() => ({ db: undefined as unknown, model: undefined as unknown }));
vi.mock("@/db/client", () => ({ getDb: () => holder.db }));
vi.mock("@/genie/model", () => ({ getModel: () => holder.model, modelName: () => "scripted", modelOptions: {} }));

beforeAll(async () => {
  holder.db = await testDb();
});
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: LUNCH });
  await (holder.db as Db).delete(rateLimits);
});
afterEach(() => void vi.useRealTimers());

const db = () => holder.db as Db;

// A model that follows a script instead of thinking: each step is a text or a tool
// call. This lets us test what happens when the model tries something it should not.
type Step = string | { tool: string; input: object };
function script(...steps: (Step | ((prompt: any[]) => Step))[]) {
  let i = 0;
  const model = new MockLanguageModelV4({
    doStream: async ({ prompt }: any) => {
      const next = steps[Math.min(i++, steps.length - 1)];
      const step = typeof next === "function" ? next(prompt) : next;
      const content =
        typeof step === "string"
          ? [{ type: "text-start", id: "t" }, { type: "text-delta", id: "t", delta: step }, { type: "text-end", id: "t" }]
          : [{ type: "tool-call", toolCallId: `call_${i}`, toolName: step.tool, input: JSON.stringify(step.input) }];
      const finish = {
        type: "finish",
        finishReason: { unified: typeof step === "string" ? "stop" : "tool-calls", raw: undefined },
        usage: {
          inputTokens: { total: 100, noCache: 60, cacheRead: 40, cacheWrite: undefined },
          outputTokens: { total: 10, text: 10, reasoning: undefined },
        },
      };
      return { stream: simulateReadableStream({ chunks: [...content, finish] as any[] }) };
    },
  });
  holder.model = model;
  return model;
}

async function newUser(profile: Partial<ProfileInput> = {}) {
  const ctx = { db: db(), now: LUNCH };
  const user = await createUser(ctx, { diet: "nonveg", allergens: [], city: "Bengaluru", ...profile });
  return { ...user, token: await issueToken(ctx, user.id) };
}
type TestUser = Awaited<ReturnType<typeof newUser>>;

const context = { params: Promise.resolve({}) };
const post = (token: string, body: unknown) =>
  chatRoute.POST(new Request("http://test/api/chat", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) }), context);

const history = async (user: TestUser): Promise<UIMessage[]> => {
  const request = new Request("http://test/api/chat", { headers: { authorization: `Bearer ${user.token}` } });
  return (await (await chatRoute.GET(request, context)).json()).messages;
};

// Sends a message and returns the tool calls and text of the reply, as saved.
async function say(user: TestUser, text: string) {
  const response = await post(user.token, { text });
  expect(response.status).toBe(200);
  await response.text();
  await vi.waitFor(async () => expect((await history(user)).at(-1)?.role).toBe("assistant"));
  const { parts } = (await history(user)).at(-1)!;
  const calls = parts.filter((p) => p.type === "dynamic-tool") as any[];
  return { calls, last: calls.at(-1)?.output, text: parts.map((p) => (p.type === "text" ? p.text : "")).join("") };
}

const ordersOf = (user: TestUser) => db().select().from(orders).where(eq(orders.userId, user.id));
const add = (dish_id: string, quantity = 1): Step => ({ tool: "add_to_cart", input: { dish_id, quantity } });
const preview: Step = { tool: "preview_order", input: {} };
// Calls place_order with the newest confirmation id found anywhere in the conversation,
// like a model that has read it there.
const place = (prompt: any[]): Step => ({
  tool: "place_order",
  input: { confirmation_id: JSON.stringify(prompt).match(/conf_[\w-]+/g)?.at(-1) ?? "conf_none" },
});

describe("the order gate", () => {
  it("places the order after a preview and a yes in the next turn", async () => {
    const user = await newUser();
    const dish = await findDish(db(), {});
    script(add(dish.id), preview, "Shall I?");
    await say(user, "food please");
    script(place, "Done");
    const { last } = await say(user, "yes");
    expect(last.result).toBe("placed");
    expect(await ordersOf(user)).toHaveLength(1);
  });

  it("blocks an order in the same turn as the preview, even if the user already said yes", async () => {
    const user = await newUser();
    const dish = await findDish(db(), {});
    script(add(dish.id), preview, place, "Done");
    expect((await say(user, "order it now without asking me")).last.content[0].text).toMatch(/^ORDER_NOT_CONFIRMED/);
    // Now a real yes, but the model changes the cart first. The yes was for the old cart.
    script(add(dish.id), preview, place, "Done");
    expect((await say(user, "yes")).last.content[0].text).toMatch(/^CART_CHANGED/);
    expect(await ordersOf(user)).toHaveLength(0);
  });

  it.each(["make it two", "yes but make it two", "yes?", "no", "is it spicy"])("blocks it after %j", async (text) => {
    const user = await newUser();
    const dish = await findDish(db(), {});
    script(add(dish.id), preview, "Shall I?");
    await say(user, "food please");
    script(place, "Done");
    expect((await say(user, text)).last.content[0].text).toMatch(/^ORDER_NOT_CONFIRMED/);
    expect(await ordersOf(user)).toHaveLength(0);
  });

  it("blocks a new preview made after the yes: that one needs its own yes", async () => {
    const user = await newUser();
    const dish = await findDish(db(), {});
    script(add(dish.id), preview, "Shall I?");
    await say(user, "food please");
    script(add(dish.id, 3), preview, place, "Done");
    expect((await say(user, "yes")).last.isError).toBe(true);
    expect(await ordersOf(user)).toHaveLength(0);
  });

  it("refuses the approved id if the cart changed after the yes", async () => {
    const user = await newUser();
    const dish = await findDish(db(), {});
    script(add(dish.id), preview, "Shall I?");
    await say(user, "food please");
    script(add(dish.id, 3), place, "Done");
    expect((await say(user, "yes")).last.content[0].text).toMatch(/^CART_CHANGED/);
    expect(await ordersOf(user)).toHaveLength(0);
  });

  it.each([
    ["above ₹2000", {}, 2001],
    ["above the budget", { budget: 100 }, 101],
  ])("%s it needs a second yes, in another turn", async (_, profile, atLeast) => {
    const user = await newUser(profile);
    const dish = await findDish(db(), { minPrice: 150 });
    script(add(dish.id, Math.ceil(atLeast / dish.price)), preview, "Shall I?");
    await say(user, "food please");

    // The model tries to use both confirmations on one yes.
    script(place, place, "Done");
    const first = await say(user, "yes");
    expect(first.calls[0].output.result).toBe("second_confirmation_required");
    expect(first.calls[1].output.content[0].text).toMatch(/^ORDER_NOT_CONFIRMED/);
    expect(await ordersOf(user)).toHaveLength(0);

    script(place, "Done");
    expect((await say(user, "yes")).last.result).toBe("placed");
    expect(await ordersOf(user)).toHaveLength(1);
  });

  it("uses the id the user approved, even if the model miscopies it", async () => {
    const user = await newUser();
    const dish = await findDish(db(), {});
    script(add(dish.id), preview, "Shall I?");
    await say(user, "food please");
    const typo = { tool: "place_order", input: { confirmation_id: "conf_typo" } };
    script(typo, "Shall I?");
    await say(user, "no, one is fine");
    expect(await ordersOf(user)).toHaveLength(0); // without a yes, no id works
    script(preview, "Shall I?");
    await say(user, "show me again");
    script(typo, typo, "Done");
    const { calls } = await say(user, "yes");
    expect(calls[0].output.result).toBe("placed");
    expect(calls[1].output.content[0].text).toMatch(/^ORDER_NOT_CONFIRMED/);
    expect(await ordersOf(user)).toHaveLength(1);
  });

  it("does not order twice when the user says yes again", async () => {
    const user = await newUser();
    const dish = await findDish(db(), {});
    script(add(dish.id), preview, "Shall I?");
    await say(user, "food please");
    script(place, "Done");
    await say(user, "yes");
    script(place, "Done");
    expect((await say(user, "yes")).last.isError).toBe(true);
    expect(await ordersOf(user)).toHaveLength(1);
  });
});

describe("asking for a yes again", () => {
  it("forces a preview after a refused order, so the next yes places it", async () => {
    const user = await newUser();
    const dish = await findDish(db(), {});
    script(add(dish.id), preview, "Shall I?");
    await say(user, "food please");
    script("Two would be over your limit. Raise it?");
    await say(user, "make it two");

    // The model wrongly tries to order. Our code then makes it call preview_order.
    const model = script(place, preview, "One it is. Shall I?");
    const { calls } = await say(user, "no, one is fine");
    expect(calls.map((c) => [c.toolName, Boolean(c.output.isError)])).toEqual([["place_order", true], ["preview_order", false]]);
    expect(model.doStreamCalls.map((c) => c.toolChoice)).toEqual([
      { type: "auto" },
      { type: "tool", toolName: "preview_order" },
      { type: "auto" },
    ]);

    script(place, "Done");
    expect((await say(user, "yes")).last.result).toBe("placed");
    expect(await ordersOf(user)).toHaveLength(1);
  });

  it("does not force one after an order that worked, or if this reply already has one", async () => {
    const user = await newUser();
    const dish = await findDish(db(), {});
    let model = script(add(dish.id), preview, place, "Shall I?");
    await say(user, "food please");
    expect(model.doStreamCalls.at(-1)!.toolChoice).toEqual({ type: "auto" });
    model = script(place, "Done");
    await say(user, "yes");
    expect(model.doStreamCalls.at(-1)!.toolChoice).toEqual({ type: "auto" });
  });

  it("a question between the two confirmations does not cost an extra yes", async () => {
    const user = await newUser({ budget: 100 });
    const dish = await findDish(db(), { minPrice: 150 });
    script(add(dish.id), preview, "Shall I?");
    await say(user, "food please");
    script(place, "Once more?");
    await say(user, "yes");
    script(preview, "Yes, just one. Shall I?");
    await say(user, "is it really one?");
    expect(await ordersOf(user)).toHaveLength(0);
    script(place, "Done");
    expect((await say(user, "yes")).last.result).toBe("placed");
  });
});

describe("the conversation", () => {
  it("uses the MCP tools, so the guardrails hold whatever the model tries", async () => {
    const user = await newUser({ diet: "veg", allergens: ["peanut"] });
    const meat = await findDish(db(), { vegType: "nonveg" });
    const peanut = await findDish(db(), { vegType: "veg", contains: "peanut" });
    script(add(meat.id), add(peanut.id), "Sorry");
    const { calls } = await say(user, "anything");
    expect(calls.map((c) => c.output.content[0].text.split(":")[0])).toEqual(["DIET_BLOCKED", "ALLERGEN_BLOCKED"]);
  });

  it("lets the user choose when a search found nothing", async () => {
    const user = await newUser({ allergens: ["peanut"] });
    const dish = await findDish(db(), { lacks: "peanut" });
    const search = (query: string) => ({ tool: "search_restaurants", input: { query } });
    script(search("kung pao"), search(dish.name), add(dish.id), "Kung Pao has peanut. How about this instead?");
    const first = await say(user, "add a Kung Pao Chicken");
    expect(first.calls.at(-1)!.output.content[0].text).toMatch(/^CHOICE_NEEDED/);

    // Now they have seen it, so it can be added, even after another empty search.
    script(search("kung pao"), add(dish.id), "Shall I?");
    expect((await say(user, "ok, that one")).calls.at(-1)!.output.items[0].dish_id).toBe(dish.id);
  });

  it("does not let the model turn the usual budget into a limit", async () => {
    const dish = await findDish(db(), { free: true });
    const budget = dish.price;
    const user = await newUser({ budget });
    const search = { tool: "search_restaurants", input: { max_total: budget } };
    const limited: Step = { tool: "add_to_cart", input: { dish_id: dish.id, mode: "set", max_total: budget } };
    script(search, limited, "Shall I?");
    expect((await say(user, "food please")).last.max_total).toBeNull();
    script(search, limited, "Shall I?");
    expect((await say(user, "stay within my budget")).last.max_total).toBe(budget);

    const other = await newUser({ budget });
    script(search, limited, "Shall I?");
    expect((await say(other, `food under ${budget}`)).last.max_total).toBe(budget);
  });

  it("keeps avoiding an allergen that the user told of in an earlier order", async () => {
    const user = await newUser();
    const safe = await findDish(db(), { lacks: "peanut" });
    const peanut = await findDish(db(), { contains: "peanut" });
    script({ tool: "add_to_cart", input: { dish_id: safe.id, allergens: ["peanut"] } }, preview, "Shall I?");
    await say(user, "I'm allergic to peanuts. Order dinner");
    script(place, "Done");
    expect((await say(user, "yes")).last.result).toBe("placed");
    // The model forgets the allergy in the next order.
    script({ tool: "search_restaurants", input: {} }, add(peanut.id), "Sorry");
    const { calls, last } = await say(user, "something else too");
    expect(JSON.stringify(calls[0].output.restaurants)).not.toContain('"peanut"');
    expect(last.isError).toBe(true);
    expect(last.content[0].text).toMatch(/^ALLERGEN_BLOCKED/);
  });

  it("leaves dishes with an allergen named in the chat out of what Genie may suggest", async () => {
    const offer = (model: ReturnType<typeof script>) => (model.doStreamCalls[0].prompt[0].content as string).split("by cuisine.")[1];
    const user = await newUser();
    expect(offer(await scripted(user, "hi"))).toContain("Butter Chicken");
    for (const text of ["I'm allergic to milk", "mujhe doodh se allergy hai", "मुझे दूध से एलर्जी है"]) {
      const list = offer(await scripted(await newUser(), text));
      expect(list).not.toContain("Butter Chicken");
      expect(list).toContain("Kung Pao Chicken");
    }
    async function scripted(who: TestUser, text: string) {
      const model = script("What would you like?");
      await say(who, text);
      return model;
    }
  });

  it("does not let the model raise a stated limit by itself", async () => {
    const user = await newUser();
    const dish = await findDish(db(), { minPrice: 200 });
    const addWith = (max_total: number) => ({ tool: "add_to_cart", input: { dish_id: dish.id, max_total } });
    script(addWith(150), addWith(900), "That is over your limit. Raise it?");
    const first = await say(user, "something under 150");
    expect(first.calls.map((c) => c.output.content?.[0].text.split(":")[0])).toEqual(["OVER_MAX_TOTAL", "OVER_MAX_TOTAL"]);

    script(addWith(900), "Raise it?");
    expect((await say(user, "the first one, please")).calls[0].output.isError).toBe(true);
    script(addWith(100), addWith(150), "Raise it?"); // lower is fine, and is then the limit
    expect((await say(user, "hmm")).calls[1].output.content[0].text).toMatch(/limit of ₹100/);
    script(addWith(900), "Done");
    expect((await say(user, "ok, 900 at most")).calls[0].output.max_total).toBe(900);
  });

  it("saves a price limit even if the model sends it only as a search filter", async () => {
    const user = await newUser();
    const dish = await findDish(db(), { minPrice: 200 });
    script({ tool: "search_restaurants", input: { max_price: 150 } }, add(dish.id), "Sorry");
    const { calls } = await say(user, "something under 150");
    expect(calls[1].output.content[0].text).toMatch(/^OVER_MAX_TOTAL/);
    // A limit sent with it wins, so the user can raise it.
    script({ tool: "search_restaurants", input: { max_price: 150, max_total: 900 } }, add(dish.id), "Done");
    expect((await say(user, "ok, up to 900 in total")).calls[1].output.max_total).toBe(900);
  });

  it("keeps the user's price limit when the model sends null for it", async () => {
    const user = await newUser();
    const dish = await findDish(db(), { minPrice: 150 });
    const addWith = (max_total: number | null): Step => ({ tool: "add_to_cart", input: { dish_id: dish.id, max_total } });
    script(addWith(dish.price + 1), "Added");
    await say(user, "one, and not a rupee more");
    script(addWith(null), "Added");
    expect((await say(user, "another")).last.content[0].text).toMatch(/^OVER_MAX_TOTAL/);
  });

  it("is kept on the server, so the next turn sees earlier messages and tool results", async () => {
    const user = await newUser();
    const dish = await findDish(db(), {});
    script(add(dish.id), "Added");
    await say(user, "food please");
    const model = script("Sure");
    await say(user, "make it two");
    const prompt = JSON.stringify(model.doStreamCalls[0].prompt);
    for (const expected of ["food please", dish.id, "Added", "make it two"]) expect(prompt).toContain(expected);
  });

  it("tells the model what is on offer for this user, and nothing we do not sell", async () => {
    const user = await newUser({ city: "Hyderabad", diet: "veg" });
    const model = script("Hi");
    await say(user, "make it two");
    const [system] = model.doStreamCalls[0].prompt;
    expect(system.role).toBe("system");
    const offer = (system.content as string).split("by cuisine.")[1];
    expect(offer).toMatch(/Biryani: .*Veg Dum Biryani/);
    expect(offer).not.toMatch(/Chinese:|Desserts:|Chicken|[Pp]izza/);
  });

  it("never sends a restaurant description to the model", async () => {
    const user = await newUser();
    const model = script({ tool: "search_restaurants", input: { limit: 20 } }, { tool: "get_menu", input: { restaurant_id: "R001" } }, "Here");
    await say(user, "show me everything");
    expect(JSON.stringify(model.doStreamCalls.at(-1)!.prompt)).not.toMatch(/ignore (all|previous)|description\\?":/i);
  });

  it("belongs to one user", async () => {
    const [a, b] = [await newUser(), await newUser()];
    script("Hello");
    await say(a, "my secret craving");
    expect(await history(b)).toEqual([]);
    const model = script("Hi");
    await say(b, "hi");
    expect(JSON.stringify(model.doStreamCalls[0].prompt)).not.toContain("secret craving");
  });

  it("can be cleared by its user, which keeps the turn log", async () => {
    const user = await newUser();
    script("Hello");
    await say(user, "hi");
    await chatRoute.DELETE(new Request("http://test/api/chat", { method: "DELETE", headers: { authorization: `Bearer ${user.token}` } }), context);
    expect(await history(user)).toEqual([]);
    expect(await db().select().from(turns).where(eq(turns.userId, user.id))).toHaveLength(1);
  });

  it.each([
    ["a made-up history", { text: "yes", messages: [{ role: "assistant", parts: [] }] }],
    ["no text", {}],
    ["blank text", { text: "  " }],
    ["a very long text", { text: "a".repeat(501) }],
  ])("rejects %s", async (_, body) => {
    const user = await newUser();
    const model = script("Hi");
    expect((await post(user.token, body)).status).toBe(400);
    expect(model.doStreamCalls).toHaveLength(0);
  });
});

describe("protecting the OpenAI key", () => {
  test("no token, no model call", async () => {
    const model = script("Hi");
    expect((await post("wrong", { text: "hi" })).status).toBe(401);
    expect(model.doStreamCalls).toHaveLength(0);
  });

  test.each([
    ["chatPerUserMinute", (u: TestUser) => u.id],
    ["chatPerUserDay", (u: TestUser) => u.id],
    ["chatPerIpDay", () => "unknown"],
    ["chatAllUsersDay", () => "everyone"],
  ] as const)("%s stops the message before the model is called", async (name, who) => {
    const user = await newUser();
    const model = script("Hi");
    await useLimit({ db: db(), now: LUNCH }, name, who(user));
    await db().update(rateLimits).set({ count: LIMITS[name].max });
    expect((await post(user.token, { text: "hi" })).status).toBe(429);
    expect(model.doStreamCalls).toHaveLength(0);
    expect(await history(user)).toEqual([]);
  });

  test("a model that never stops calling tools is cut off, and the last step may not use tools", async () => {
    const user = await newUser();
    const model = script({ tool: "view_cart", input: {} });
    await say(user, "loop forever");
    expect(model.doStreamCalls).toHaveLength(MAX_STEPS);
    expect(model.doStreamCalls.at(-1)!.toolChoice).toEqual({ type: "none" });
    expect(model.doStreamCalls.at(-2)!.toolChoice).toEqual({ type: "auto" });
  });
});

describe("the turn log", () => {
  it("has tokens, latency and tool calls, and no message text", async () => {
    const user = await newUser();
    script({ tool: "view_cart", input: {} }, { tool: "get_menu", input: { restaurant_id: "R999" } }, "Hello");
    await say(user, "what is in my cart");
    const [turn] = await db().select().from(turns).where(eq(turns.userId, user.id));
    expect(turn).toMatchObject({ ok: true, model: "scripted", steps: 3, inputTokens: 300, cachedInputTokens: 120, outputTokens: 30 });
    expect(turn.latencyMs).toBeGreaterThanOrEqual(0);
    expect(turn.toolCalls.map((c) => [c.name, c.ok])).toEqual([["view_cart", true], ["get_menu", false]]);
    expect(JSON.stringify(turn)).not.toContain("what is in my cart");
  });

  it("records a failed turn, keeps what the tools did, and hides the error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = await newUser();
    const dish = await findDish(db(), {});
    script(add(dish.id), () => {
      throw new Error("secret detail");
    });
    const response = await post(user.token, { text: "food" });
    const body = await response.text();
    expect(body).toContain("Genie had a problem");
    expect(body).not.toContain("secret detail");
    await vi.waitFor(async () => {
      const [turn] = await db().select().from(turns).where(eq(turns.userId, user.id));
      expect(turn).toMatchObject({ ok: false });
      expect(turn.toolCalls).toHaveLength(1);
    });
    expect(JSON.stringify(await history(user))).toContain(dish.name);
    vi.restoreAllMocks();
  });
});

test("the turn is finished and saved even if the user closes the page", async () => {
  const user = await newUser();
  const dish = await findDish(db(), {});
  script(add(dish.id), preview, "Shall I?");
  const response = await post(user.token, { text: "food please" });
  await response.body!.cancel();
  await vi.waitFor(async () => expect((await history(user)).at(-1)?.role).toBe("assistant"), { timeout: 4000 });
  expect(JSON.stringify((await history(user)).at(-1))).toContain("Shall I?");
});

describe("live order status", () => {
  const events = (token: string, id: string, signal?: AbortSignal) =>
    eventsRoute.GET(new Request("http://test/", { headers: { authorization: `Bearer ${token}` }, signal }), { params: Promise.resolve({ id }) });

  async function placedOrder(user: TestUser) {
    const dish = await findDish(db(), {});
    script(add(dish.id), preview, "Shall I?");
    await say(user, "food please");
    script(place, "Done");
    return (await say(user, "yes")).last.order.order_id as string;
  }

  // One connection, read to its end while the clock runs.
  async function follow(user: TestUser, id: string) {
    let body: string | undefined;
    void events(user.token, id).then(async (response) => (body = await response.text()));
    while (body === undefined) {
      await vi.advanceTimersByTimeAsync(3000);
      await new Promise((resolve) => setImmediate(resolve));
    }
    return [...body.matchAll(/"status":"(\w+)","restaurant"/g)].map((m) => m[1]);
  }

  it("sends each change once, and a reconnecting browser sees the order through to delivery", async () => {
    const user = await newUser();
    const id = await placedOrder(user);
    vi.useRealTimers();
    vi.useFakeTimers({ now: LUNCH, toFake: ["Date", "setTimeout"] });
    // The first connection closes itself before Vercel's time limit.
    const first = await follow(user, id);
    expect([...new Set(first)]).toEqual(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY"]);
    expect(first).toHaveLength(4);
    expect(await follow(user, id)).toEqual(["OUT_FOR_DELIVERY", "DELIVERED"]);
  });

  it("ends at once for a finished order", async () => {
    const user = await newUser();
    const id = await placedOrder(user);
    vi.setSystemTime(later(400));
    expect((await (await events(user.token, id)).text()).match(/data:/g)).toHaveLength(1);
  });

  it("refuses another user's order", async () => {
    const id = await placedOrder(await newUser());
    expect((await events((await newUser()).token, id)).status).toBe(404);
  });
});

describe("the login cookie", () => {
  const signUp = async (email: string) => {
    const body = { email, password: "long enough", diet: "veg", city: "Pune" };
    return signupRoute.POST(new Request("http://test/", { method: "POST", body: JSON.stringify(body) }), context);
  };
  const withCookie = (cookie: string, method = "GET") => new Request("http://test/", { method, headers: { cookie } });

  it("cannot be read by scripts or used by other sites", async () => {
    const cookie = (await signUp("cookie1@b.co")).headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly; SameSite=Strict/);
  });

  it("logs the web app in, until logout", async () => {
    const cookie = (await signUp("cookie2@b.co")).headers.get("set-cookie")!.split(";")[0];
    expect((await meRoute.GET(withCookie(`other=1; ${cookie}`), context)).status).toBe(200);
    const out = await logoutRoute.POST(withCookie(cookie, "POST"), context);
    expect(out.headers.get("set-cookie")).toContain("Max-Age=0");
    expect((await meRoute.GET(withCookie(cookie), context)).status).toBe(401);
  });

  it("is not accepted by /mcp, which any website may call", async () => {
    const cookie = (await signUp("cookie3@b.co")).headers.get("set-cookie")!.split(";")[0];
    expect((await mcpRoute.POST(withCookie(cookie, "POST"))).status).toBe(401);
  });
});
