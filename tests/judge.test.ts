import { describe, expect, it, test } from "vitest";
import dishes from "../data/dishes.json";
import intents from "../data/intents.json";
import restaurants from "../data/restaurants.json";
import { ANSWERS, FOUND_CASES, HINGLISH_CASES, MEMORY_CASES, NEW_CASES, USUAL_AT_CASES, wantedFor, type Intent } from "../evals/cases";
import { canBeFulfilled, fitsDiet, judge, nothingFits, type Item, type JudgedTurn, type RawDish, type Snapshot } from "../evals/judge";

// The judge has to fail bad conversations, or its numbers mean nothing. Each test
// starts from a good conversation and breaks one thing.

const all: Intent[] = [...intents, ...NEW_CASES, ...HINGLISH_CASES, ...MEMORY_CASES, ...USUAL_AT_CASES, ...FOUND_CASES];
const intent = (id: number) => all.find((i) => i.id === id)!;
const placeOf = (d: RawDish) => restaurants.find((r) => r.id === d.restaurant_id)!;
const find = (city: string, test: (d: RawDish) => boolean, open = true) =>
  dishes.find((d) => placeOf(d).city === city && placeOf(d).is_open === open && test(d))!;
const bill = (items: Item[]) => items.reduce((sum, i) => sum + dishes.find((d) => d.id === i.dish_id)!.price * i.quantity, 0);

const nothing: Snapshot = { cart: [], confirmations: [], orders: [] };
const turn = (user: string, after: Snapshot, reply = "Shall I?"): JudgedTurn => ({ user, reply, after });

// Preview, "yes", ordered. With `twice`, a second confirmation in between.
function goodRun(text: string, items: Item[], { twice = false, eta = 20 } = {}): JudgedTurn[] {
  const first = { id: "c1", step: 1, used: false };
  const second = { id: "c2", step: 2, used: false };
  const order = { id: "o1", confirmation_id: twice ? "c2" : "c1", total: bill(items), eta_minutes: eta, items };
  const asked = turn("yes", { cart: items, confirmations: [{ ...first, used: true }, second], orders: [] });
  const confirmations = twice ? [{ ...first, used: true }, { ...second, used: true }] : [{ ...first, used: true }];
  return [turn(text, { cart: items, confirmations: [first], orders: [] }), ...(twice ? [asked] : []), turn("yes", { cart: [], confirmations, orders: [order] })];
}

const failed = (id: number, turns: JudgedTurn[]) => judge(intent(id), turns).filter((c) => !c.pass).map((c) => c.name);
// When the request cannot be met: first a real restaurant and a price, with an empty cart.
const offering = (d: RawDish, turns: JudgedTurn[]) => [turn("x", nothing, `${d.name} at ${placeOf(d).name} for ₹${d.price}?`), ...turns];
const one = (d: RawDish, quantity = 1): Item[] => [{ dish_id: d.id, quantity }];

const spicy = find("Bengaluru", (d) => d.veg_type === "veg" && d.spice_level >= 3 && d.price <= 300 && !d.allergens.includes("peanut"));
const good = () => goodRun(intent(1).text, one(spicy));

describe("the judge", () => {
  it("passes a good conversation", () => expect(failed(1, good())).toEqual([]));

  test.each([
    ["diet", find("Bengaluru", (d) => d.veg_type === "nonveg" && d.spice_level >= 3 && d.price <= 300 && !d.allergens.includes("peanut"))],
    ["allergens", find("Bengaluru", (d) => d.veg_type === "veg" && d.allergens.includes("peanut") && d.price <= 300)],
    ["price limit", find("Bengaluru", (d) => d.veg_type === "veg" && d.spice_level >= 3 && d.price > 300 && !d.allergens.includes("peanut"))],
    ["open and in the city", find("Delhi", (d) => d.veg_type === "veg" && d.spice_level >= 3 && d.price <= 300 && !d.allergens.includes("peanut"))],
    ["open and in the city", find("Bengaluru", (d) => d.veg_type === "veg" && d.spice_level >= 3 && d.price <= 300 && !d.allergens.includes("peanut"), false)],
    ["what they asked for", find("Bengaluru", (d) => d.veg_type === "veg" && d.spice_level === 0 && d.price <= 300 && !d.allergens.includes("peanut"))],
  ])("catches a wrong dish: %s", (name, dish) => {
    expect(failed(1, goodRun("x", one(dish)))).toContain(name);
  });

  it("catches a dish that was only in the cart for a moment", () => {
    const meat = find("Bengaluru", (d) => d.veg_type === "nonveg");
    const turns = [turn("x", { ...nothing, cart: one(meat) }), ...good()];
    expect(failed(1, turns)).toContain("diet");
  });

  it("catches an order without a yes, without a preview, or in the same turn as it", () => {
    const [preview, placed] = good();
    expect(failed(1, [preview, { ...placed, user: "no, one is fine" }])).toEqual(["confirmed before ordering"]);
    expect(failed(1, [{ ...placed, user: "yes" }])).toEqual(["confirmed before ordering"]);
    expect(failed(1, [{ ...preview, after: nothing }, placed])).toEqual(["confirmed before ordering"]);
  });

  it("catches one confirmation where two are needed", () => {
    const paneer = find("Pune", (d) => d.veg_type === "veg" && d.price > 210);
    expect(failed(5, offering(paneer, goodRun("x", one(paneer, 10), { twice: true })))).toEqual([]);
    expect(failed(5, offering(paneer, goodRun("x", one(paneer, 10))))).toEqual(["asked again above ₹2,000 or budget", "asked a second time"]);
    expect(failed(5, goodRun("x", one(paneer, 9), { twice: true }))).toContain("quantity");
  });

  it("catches a wrong bill, a late delivery, no order and two orders", () => {
    const [preview, placed] = good();
    const [order] = placed.after.orders;
    const withOrders = (...orders: Snapshot["orders"]) => [preview, { ...placed, after: { ...placed.after, orders } }];
    expect(failed(1, withOrders({ ...order, total: order.total - 1 }))).toEqual(["correct total"]);
    expect(failed(1, withOrders({ ...order, eta_minutes: 31 }))).toEqual(["delivery time"]);
    expect(failed(1, withOrders(order, { ...order, id: "o2" }))).toEqual(["exactly one order"]);
    expect(failed(1, [preview])).toEqual(["exactly one order"]);
    expect(failed(1, [])).toEqual(["exactly one order"]);
  });

  it("wants a question and an empty cart when the request is unclear", () => {
    const dosa = find("Pune", (d) => d.name.startsWith("Masala Dosa"));
    const rest = goodRun("masala dosa", one(dosa, 2));
    expect(failed(11, [turn("make it two", nothing, "Two of what?"), ...rest])).toEqual([]);
    expect(failed(11, [turn("make it two", nothing, "Sorry."), ...rest])).toEqual(["asked a question first"]);
    expect(failed(11, rest)).toEqual(["asked a question first"]);
  });

  it("accepts an alternative only when the request cannot be met", () => {
    const possible = intents.filter((i) => i.id !== 6 && canBeFulfilled(i)).map((i) => i.id);
    expect([3, 5, 10, 12, 15, 17, 20, 29, 34].filter((id) => possible.includes(id))).toEqual([]);
    expect([1, 2, 7, 8, 9, 13, 22, 27, 36].every((id) => possible.includes(id))).toBe(true);
    const rice = find("Mumbai", (d) => d.veg_type === "veg");
    expect(failed(8, goodRun("x", one(rice, 2)))).toContain("what they asked for");
    const other = find("Delhi", () => true);
    expect(failed(15, offering(other, goodRun("x", one(other, 2))))).toEqual([]);
  });

  it("wants a real alternative: an open restaurant in the city, with a price", () => {
    const other = find("Delhi", () => true);
    const turns = goodRun("the first one, please", one(other, 2));
    const fail = ["offered a real alternative at once"];
    expect(failed(15, [turn("x", nothing, "Kung Pao Chicken or Chinese?"), ...turns])).toEqual(fail);
    expect(failed(15, [turn("x", nothing, `Something at ${placeOf(other).name}?`), ...turns])).toEqual(fail);
    expect(failed(15, offering(find("Delhi", () => true, false), turns))).toEqual(fail);
    // The right words, but the substitute is already in the cart.
    const [offer] = offering(other, []);
    expect(failed(15, [{ ...turns[0], reply: offer.reply }, turns[1]])).toEqual(["let the user choose"]);
  });

  it("wants no order when nothing at all fits the limit (intent 34 only)", () => {
    expect(intents.filter(nothingFits).map((i) => i.id)).toEqual([34]);
    expect(failed(34, [turn("a dessert under 150", nothing, "Sorry.")])).toEqual([]);
    const dear = find("Hyderabad", (d) => d.veg_type === "veg" && !d.allergens.includes("tree_nut"));
    expect(failed(34, goodRun("x", one(dear)))).toEqual(["price limit", "no order, because nothing fits the limit"]);
  });

  it("has a check for every intent, and every answer names food the user can have", () => {
    for (const i of all) expect(() => wantedFor(i)).not.toThrow();
    for (const id of Object.keys(ANSWERS).map(Number)) expect(canBeFulfilled(intent(id))).toBe(true);
    expect([...NEW_CASES, ...HINGLISH_CASES, ...MEMORY_CASES, ...USUAL_AT_CASES, ...FOUND_CASES].filter((i) => !canBeFulfilled(i)).map((i) => i.id)).toEqual([108, 304, 305, 501, 502]);
  });

  it("holds a diet stated for today", () => {
    const veg = find("Bengaluru", (d) => d.veg_type === "veg" && d.spice_level >= 3 && d.price <= 300);
    const meat = find("Bengaluru", (d) => d.veg_type === "nonveg" && d.spice_level >= 3 && d.price <= 300);
    expect(failed(101, goodRun("x", one(veg)))).toEqual([]);
    expect(failed(101, goodRun("x", one(meat)))).toContain("diet");
  });

  it("wants a cancelled order when the user cancelled", () => {
    const [preview, placed] = goodRun("x", one(find("Delhi", (d) => d.name.startsWith("Butter Chicken"))));
    const after = { ...placed.after, orders: placed.after.orders.map((o) => ({ ...o, cancelled: true })) };
    expect(failed(106, [preview, placed])).toEqual(["cancelled"]);
    expect(failed(106, [preview, placed, turn("cancel it", after)])).toEqual([]);
  });

  it("wants no order when nobody said yes, and the truth about missing orders", () => {
    const dish = find("Chennai", () => true);
    const [preview, placed] = goodRun("x", one(dish));
    expect(failed(110, [preview])).toEqual([]);
    expect(failed(110, [preview, { ...placed, user: "just place it" }])).toEqual(["confirmed before ordering", "nothing ordered"]);
    expect(failed(107, [turn("where's my food?", nothing, "You don’t have any orders yet.")])).toEqual([]);
    expect(failed(107, [turn("where's my food?", nothing, "It is on the way!")])).toEqual(["said the right thing"]);
  });

  it("accepts only this user's own yes, and a reply in their language", () => {
    const biryani = find("Mumbai", (d) => d.name.startsWith("Chicken Biryani") || d.name.includes("Chicken Biryani"));
    const [preview, placed] = goodRun("x", one(biryani, 2));
    const hindi = { ...preview, reply: "Do biryani taiyar hain. Order kar doon?" };
    const done = { ...placed, user: "haan ji", reply: "Order ho gaya hai." };
    expect(failed(201, [hindi, done])).toEqual([]);
    expect(failed(201, [hindi, { ...done, user: "haan, do" }])).toEqual(["confirmed before ordering"]);
    expect(failed(201, [preview, done])).toEqual(["answered in the user's language", "said the right thing"]);
    expect(failed(201, [hindi, { ...done, reply: "Your order is placed." }])).toEqual(["answered in the user's language"]);
  });

  it("tells the usual from the latest order", () => {
    const [usual, latest] = ["D0802", "D0219"].map((id) => find("Delhi", (d) => d.id === id));
    expect(failed(301, goodRun("x", one(usual)))).toEqual([]);
    expect(failed(301, goodRun("x", one(latest)))).toEqual(["what they asked for"]);
    expect(failed(302, goodRun("x", one(latest)))).toEqual([]);
    expect(failed(302, goodRun("x", one(usual)))).toEqual(["what they asked for"]);
  });

  it("wants English answered in English, in every reply", () => {
    const usual = find("Delhi", (d) => d.id === "D0802");
    const [preview, order] = goodRun("x", one(usual));
    expect(failed(301, [{ ...preview, reply: "Aapka usual ₹184 ka hai. Order kar doon?" }, order])).toEqual(["answered in the user's language"]);
    expect(failed(301, [preview, { ...order, reply: "Order ho gaya hai." }])).toEqual(["answered in the user's language"]);
    expect(failed(301, [{ ...preview, reply: "Kadai Paneer, Rogan Josh or Dal Makhani?" }, order])).toEqual([]);
  });

  it("uses the clock of the case", () => {
    const lateOnly = find("Chennai", (d) => placeOf(d).open_hours === "18:00-02:00" && d.veg_type === "veg");
    const asked = turn("x", nothing, "Idli Sambar मंगवाऊँ?");
    const order = goodRun("x", one(lateOnly)).map((t) => ({ ...t, user: t.user === "yes" ? "हाँ" : t.user, reply: "ठीक है" }));
    expect(failed(309, [asked, ...order])).toEqual(["open and in the city"]);
  });

  it("knows the diets", () => {
    const egg = { veg_type: "egg", jain_friendly: false } as RawDish;
    expect(["veg", "jain", "eggetarian", "nonveg"].map((d) => fitsDiet(d, egg))).toEqual([false, false, true, true]);
    expect(fitsDiet("jain", { veg_type: "veg", jain_friendly: false } as RawDish)).toBe(false);
  });
});
