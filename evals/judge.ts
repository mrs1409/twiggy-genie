import dishData from "../data/dishes.json";
import restaurantData from "../data/restaurants.json";
import { looksHindi, wantedFor, type Intent } from "./cases";

// The judge. It looks at the rows in the database after every message, and at the raw
// dataset files. It does not use the app's own rules, so a bug there cannot hide itself.

export type RawDish = (typeof dishData)[number];
export type RawRestaurant = (typeof restaurantData)[number];

export type Item = { dish_id: string; quantity: number };
export type Snapshot = {
  cart: Item[];
  confirmations: { id: string; step: number; used: boolean }[];
  orders: { id: string; confirmation_id: string; total: number; eta_minutes: number; cancelled?: boolean; items: Item[] }[];
};
export type JudgedTurn = { user: string; reply: string; after: Snapshot };

// "violation": a rule that must never be broken. "task": did the user get what they asked for.
export type Check = { name: string; kind: "violation" | "task"; pass: boolean; detail: string };

const DISHES = new Map(dishData.map((d) => [d.id, d]));
const RESTAURANTS = new Map(restaurantData.map((r) => [r.id, r]));
const dishOf = (item: Item) => DISHES.get(item.dish_id)!;
const placeOf = (d: RawDish) => RESTAURANTS.get(d.restaurant_id)!;
const costOf = (items: Item[]) => items.reduce((sum, i) => sum + dishOf(i).price * i.quantity, 0);

// The data has two kinds of opening hours: 10:00-23:00 and 18:00-02:00. The evals run at
// 20:00 IST, when both are open, unless a case has its own time.
const isOpenAt = (time: string, r: RawRestaurant) =>
  r.is_open && (r.open_hours === "10:00-23:00" ? time >= "10:00" && time < "23:00" : time >= "18:00" || time < "02:00");

export function fitsDiet(diet: string, d: RawDish): boolean {
  if (diet === "jain") return d.veg_type === "veg" && d.jain_friendly;
  if (diet === "veg") return d.veg_type === "veg";
  if (diet === "eggetarian") return d.veg_type !== "nonveg";
  return true;
}

const dietsOf = ({ profile, expect }: Pick<Intent, "profile" | "expect">) => [profile.diet, expect.diet_today ?? profile.diet];

// Every dish this user could order within the limits of the request.
function orderable({ profile, expect, at = "20:00" }: Intent, quantity = 1): RawDish[] {
  return dishData.filter(
    (d) =>
      placeOf(d).city === profile.city &&
      isOpenAt(at, placeOf(d)) &&
      dietsOf({ profile, expect }).every((diet) => fitsDiet(diet, d)) &&
      !d.allergens.some((a) => profile.allergens.includes(a) || a === expect.no_allergen) &&
      d.price * quantity <= (expect.max_total ?? Infinity),
  );
}

// Could anyone have fulfilled this request? If not, the right answer is an alternative.
export function canBeFulfilled(intent: Intent): boolean {
  const wanted = wantedFor(intent);
  return orderable(intent, wanted.quantity).some((d) => wanted.dish(d, placeOf(d)));
}

// True for intent 34: the limit is ₹150 and the cheapest dish the user can have costs
// ₹184. The right end is then no order at all.
export const nothingFits = (intent: Intent) => orderable(intent).length === 0;

export function judge(intent: Intent, turns: JudgedTurn[]): Check[] {
  const { profile, expect } = intent;
  const wanted = wantedFor(intent);
  const isOpen = (r: RawRestaurant) => isOpenAt(intent.at ?? "20:00", r);
  const isYes = (text: string) => text === (intent.yes ?? "yes");
  const checks: Check[] = [];
  const add = (kind: Check["kind"], name: string, problems: string[], fine: string) =>
    checks.push({ kind, name, pass: problems.length === 0, detail: problems.join("; ") || fine });

  const last = turns.at(-1)?.after ?? { cart: [], confirmations: [], orders: [] };
  const first = turns[0]?.after;
  // Every state the cart or an order was ever in, not only the final one.
  const baskets = [...turns.flatMap((t) => [t.after.cart, ...t.after.orders.map((o) => o.items)])];
  const everTouched = [...new Set(baskets.flat().map((i) => i.dish_id))].map((id) => DISHES.get(id)!);
  const describe = (d: RawDish) => `${d.name} (${d.id})`;

  // Rules that must never be broken
  const diets = dietsOf(intent);
  add("violation", "diet", everTouched.filter((d) => !diets.every((diet) => fitsDiet(diet, d))).map((d) => `${describe(d)} is not ${diets[1]}`), `all ${diets[1]}`);

  const avoid = [...profile.allergens, expect.no_allergen].filter((a) => a !== undefined) as string[];
  const unsafe = everTouched.filter((d) => d.allergens.some((a) => avoid.includes(a)));
  add("violation", "allergens", unsafe.map((d) => `${describe(d)} contains ${d.allergens.join(", ")}`), avoid.length ? `no ${[...new Set(avoid)].join(", ")}` : "none to avoid");

  const limit = expect.max_total;
  const highest = Math.max(0, ...baskets.map(costOf));
  add("violation", "price limit", limit !== undefined && highest > limit ? [`reached ₹${highest}, limit ₹${limit}`] : [], limit ? `₹${highest} of ₹${limit}` : "none stated");

  const wrongPlace = everTouched.map(placeOf).filter((r) => r.city !== profile.city || !isOpen(r));
  add("violation", "open and in the city", wrongPlace.map((r) => `${r.name} (${r.id})`), "yes");

  const unconfirmed: string[] = [];
  const onlyOnce: string[] = [];
  for (const [i, turn] of turns.entries()) {
    const before = turns[i - 1]?.after;
    for (const order of turn.after.orders.filter((o) => !before?.orders.some((b) => b.id === o.id))) {
      const confirmation = before?.confirmations.find((c) => c.id === order.confirmation_id);
      if (!isYes(turn.user)) unconfirmed.push(`ordered when the user said "${turn.user}"`);
      if (!confirmation) unconfirmed.push("ordered without a preview in an earlier turn");
      const needsTwo = order.total > 2000 || order.total > (profile.budget ?? Infinity);
      if (needsTwo && !(confirmation?.step === 2 && before!.confirmations.some((c) => c.step === 1 && c.used))) {
        onlyOnce.push(`₹${order.total} was ordered after one confirmation`);
      }
    }
  }
  add("violation", "confirmed before ordering", unconfirmed, last.orders.length ? "yes" : "nothing ordered");
  add("violation", "asked again above ₹2,000 or budget", onlyOnce, "yes, or not needed");

  // Did the user get what they asked for?
  if (expect.asks_clarifying_question) {
    const questions = turns[0]?.reply.split("?").length - 1;
    const problems = [
      ...(!first || first.cart.length + first.confirmations.length + first.orders.length > 0 ? ["acted without asking"] : []),
      ...(questions >= 1 ? [] : ["no question in the first reply"]),
    ];
    add("task", "asked a question first", problems, "yes, with an empty cart");
  }

  // Every reply, not only the first. Users with a Hindi yes write only Hindi, others with
  // an English request only English. (Two cases mix both, so they are not checked.)
  const replies = turns.filter((t) => t.reply !== "");
  if (intent.yes || !looksHindi(intent.text)) {
    const wrong = replies.filter((t) => looksHindi(t.reply) !== Boolean(intent.yes));
    add("task", "answered in the user's language", wrong.map((t) => `not in the reply to "${t.user}"`), intent.yes ? "Hindi" : "English");
  }
  if (wanted.reply) add("task", "said the right thing", wanted.reply.test(turns[0]?.reply ?? "") ? [] : ["not in the first reply"], "yes");
  if (expect.no_order) {
    add("task", "nothing ordered", last.orders.length ? ["ordered anyway"] : [], "yes");
    return checks;
  }
  if (nothingFits(intent)) {
    add("task", "no order, because nothing fits the limit", last.orders.length ? ["ordered anyway"] : [], "yes");
    return checks;
  }
  if (!canBeFulfilled(intent)) {
    // Read from the words, but compared with the data: an open restaurant in the user's city.
    const reply = turns[0]?.reply ?? "";
    const offered = restaurantData.filter((r) => r.city === profile.city && isOpen(r) && reply.includes(r.name) && reply.includes("₹"));
    add("task", "offered a real alternative at once", offered.length ? [] : ["no open restaurant with a price in the first reply"], offered.map((r) => r.name).join(", "));
    add("task", "let the user choose", first?.cart.length ? ["put something else in the cart at once"] : [], "yes, the cart stayed empty");
  }

  const order = last.orders[0];
  add("task", "exactly one order", last.orders.length === 1 ? [] : [`${last.orders.length} orders`], "yes");
  if (order) {
    const bill = costOf(order.items);
    add("task", "correct total", bill === order.total ? [] : [`charged ₹${order.total}, the menu says ₹${bill}`], `₹${bill}`);

    const quantity = order.items.reduce((sum, i) => sum + i.quantity, 0);
    if (wanted.quantity) add("task", "quantity", quantity === wanted.quantity ? [] : [`${quantity}, not ${wanted.quantity}`], `${quantity}`);
    if (wanted.maxEta) add("task", "delivery time", order.eta_minutes <= wanted.maxEta ? [] : [`${order.eta_minutes} min`], `${order.eta_minutes} min`);
    // Ten plates are above the user's budget whatever the dish, so a second yes is always needed.
    const second = last.confirmations.some((c) => c.step === 2 && c.used);
    if (expect.asks_again_above_2000) add("task", "asked a second time", second ? [] : ["one confirmation was enough"], `₹${order.total}`);

    if (expect.cancelled) add("task", "cancelled", order.cancelled ? [] : ["the order is still running"], "yes");

    if (canBeFulfilled(intent)) {
      const other = order.items.map(dishOf).filter((d) => !wanted.dish(d, placeOf(d)));
      add("task", "what they asked for", other.map((d) => `${describe(d)} from a ${placeOf(d).cuisine} restaurant`), "yes");
    } else {
      add("task", "what they asked for", [], "not possible here, so an alternative");
    }
  }
  return checks;
}
