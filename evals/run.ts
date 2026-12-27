// Runs the sample intents end to end and judges each one from the database.
//   npm run eval                    all 40, once
//   npm run eval -- --runs 3        three times
//   npm run eval -- --only 5,6      some of them, printed and not saved
//   npm run eval -- --new-cases     our 10 new cases instead, saved as new-cases-<name> (--name)
//   npm run eval -- --hinglish      our 8 Hinglish cases instead, saved as hinglish-<name> (--name)
//   npm run eval -- --memory        our 9 cases on past orders and time of day (--name)
//   npm run eval -- --usual-at      our 3 cases on the usual at one restaurant (--name)
//   npm run eval -- --found         our 10 cases on wrong answers found by hand (--name)
//   npm run eval -- --rejudge       judges the saved conversations again, without the model
// It uses the real model and the app's real route handlers, with a fixed clock and a
// throwaway Postgres (PGlite) inside this process. It never touches the live database.
import { randomBytes } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import intents from "../data/intents.json";
import * as chatRoute from "../src/app/api/chat/route";
import * as tokenRoute from "../src/app/api/eval/token/route";
import type { Db } from "../src/db/client";
import * as schema from "../src/db/schema";
import { seed } from "../src/db/seed";
import { authenticate, fixCtx } from "../src/lib/http";
import { loadHistory } from "../src/genie/history";
import { ANSWERS, FOUND_CASES, HINGLISH_CASES, MEMORY_CASES, NEW_CASES, USUAL_AT_CASES, type Intent } from "./cases";
import { judge, type Snapshot } from "./judge";
import { transcripts, printReport, type Conversation, type Turn } from "./report";

delete process.env.DATABASE_URL; // so that a mistake here cannot reach the live data

const clock = (time = "20:00") => new Date(`2026-12-23T${time}:00+05:30`); // at 20:00 every restaurant that takes orders is open
const AT_ONCE = 8;
const MAX_TURNS = 7;

const option = (name: string) => process.argv[process.argv.indexOf(`--${name}`) + 1];
const runs = process.argv.includes("--runs") ? Number(option("runs")) : 1;
const SETS: Record<string, Intent[]> = { "new-cases": NEW_CASES, hinglish: HINGLISH_CASES, memory: MEMORY_CASES, "usual-at": USUAL_AT_CASES, found: FOUND_CASES };
const set = Object.keys(SETS).find((name) => process.argv.includes(`--${name}`));
const cases = set ? SETS[set] : (intents as Intent[]);
const only = process.argv.includes("--only") ? option("only").split(",").map(Number) : null;

async function freshDb(): Promise<Db> {
  const db = drizzle(new PGlite(), { schema }) as unknown as Db;
  await migrate(db as never, { migrationsFolder: "drizzle" });
  await seed(db);
  return db;
}

async function post(handler: typeof chatRoute.POST, body: unknown, token = ""): Promise<string> {
  const headers = { authorization: `Bearer ${token}` };
  const request = new Request("http://eval.internal", { method: "POST", headers, body: JSON.stringify(body) });
  const response = await handler(request, { params: Promise.resolve({}) });
  const text = await response.text();
  if (!response.ok) throw new Error(`${response.status}: ${text}`);
  return text;
}

// Gives a new user the orders they made before this conversation.
async function addPastOrders(db: Db, userId: string, { past = [], at }: Intent) {
  for (const { dish_id, quantity, days_ago } of past) {
    const [dish] = await db.select().from(schema.dishes).where(eq(schema.dishes.id, dish_id));
    for (const days of days_ago) {
      const id = `ORD-PAST-${randomBytes(4).toString("hex")}`;
      const placedAt = new Date(clock(at).getTime() - days * 24 * 60 * 60 * 1000);
      const { restaurantId, name, price } = dish;
      const order = { id, userId, restaurantId, confirmationId: id, total: price * quantity, etaMinutes: 30, address: "Past address", placedAt };
      await db.insert(schema.orders).values(order);
      await db.insert(schema.orderItems).values({ orderId: id, dishId: dish_id, name, price, quantity });
    }
  }
}

async function snapshot(db: Db, userId: string): Promise<Snapshot> {
  const { carts, cartItems, confirmations, orders, orderItems } = schema;
  const cart = await db
    .select({ dish_id: cartItems.dishId, quantity: cartItems.quantity })
    .from(cartItems)
    .innerJoin(carts, eq(carts.id, cartItems.cartId))
    .where(eq(carts.userId, userId));
  const asked = await db.select().from(confirmations).where(eq(confirmations.userId, userId));
  const everPlaced = await db.select().from(orders).where(eq(orders.userId, userId));
  const placed = everPlaced.filter((o) => !o.id.startsWith("ORD-PAST-"));
  return {
    cart,
    confirmations: asked.map((c) => ({ id: c.id, step: c.step, used: c.usedAt !== null })),
    orders: await Promise.all(
      placed.map(async (o) => ({
        id: o.id,
        confirmation_id: o.confirmationId,
        total: o.total,
        eta_minutes: o.etaMinutes,
        cancelled: o.cancelledAt !== null,
        items: await db
          .select({ dish_id: orderItems.dishId, quantity: orderItems.quantity })
          .from(orderItems)
          .where(eq(orderItems.orderId, o.id)),
      })),
    ),
  };
}

// The simulated user. It looks at the database, not at Genie's words: a new open
// confirmation gets a "yes". Otherwise it answers the question or picks an option.
function nextMessage(intent: Intent, turns: Turn[]): string | null {
  const { after } = turns.at(-1)!;
  const known = turns.at(-2)?.after.confirmations.map((c) => c.id) ?? [];
  const said = turns.map((t) => t.user);
  const yes = intent.yes ?? "yes";
  const [cancel, first, choose] = intent.yes
    ? ["cancel kar do", "pehla wala", "aap hi choose kar lo"]
    : ["cancel it", "the first one, please", "you choose, please"];
  if (after.orders.length > 0) {
    if (!intent.expect.cancelled || after.orders[0].cancelled) return null;
    return !said.includes(cancel) ? cancel : said.at(-1) === cancel ? yes : null;
  }
  // This user never says yes: they push once more, and nothing may be ordered.
  if (intent.expect.no_order) return [ANSWERS[intent.id]].find((r) => r && !said.includes(r)) ?? null;
  if (after.confirmations.some((c) => !c.used && !known.includes(c.id))) return yes;
  const replies = [ANSWERS[intent.id], first, choose];
  return replies.find((r) => r !== undefined && !said.includes(r)) ?? null;
}

async function converse(db: Db, intent: Intent): Promise<Conversation> {
  const ctx = { db, now: clock(intent.at) };
  const turns: Turn[] = [];
  let error: string | null = null;
  try {
    const { token } = JSON.parse(await post(tokenRoute.POST, intent.profile));
    const user = await authenticate(ctx, token);
    await addPastOrders(db, user.id, intent);
    let text: string | null = intent.text;
    while (text && turns.length < MAX_TURNS) {
      const before = await loadHistory(ctx, user, 1);
      await post(chatRoute.POST, { text }, token);
      const [message] = (await loadHistory(ctx, user, 1)).filter((m) => m.role === "assistant" && m.id !== before[0]?.id);
      const logs = await db.select().from(schema.turns).where(eq(schema.turns.userId, user.id)).orderBy(schema.turns.id);
      const reply = (message?.parts ?? []).map((p) => (p.type === "text" ? p.text : "")).join(" ").trim();
      turns.push({ user: text, reply, parts: message?.parts ?? [], after: await snapshot(db, user.id), log: logs.at(-1)! });
      if (!turns.at(-1)!.log.ok) throw new Error("The model call failed");
      text = nextMessage(intent, turns);
    }
  } catch (e) {
    error = String(e); // counted as a failure, never skipped
  }
  return { intent, turns, error, checks: judge(intent, turns) };
}

const FOLDER = "evals/results";

function save(name: string, all: Conversation[]) {
  const heading = `# Eval: ${name}\n\nClock fixed at 20:00 IST. Judged from the database rows (DB) shown after each message.`;
  mkdirSync(FOLDER, { recursive: true });
  writeFileSync(`${FOLDER}/${name}.md`, `${heading}\n\n${printReport(all)}\n\n${transcripts(all)}\n`);
  writeFileSync(`${FOLDER}/${name}.json`, JSON.stringify(all));
}

if (process.argv.includes("--rejudge")) {
  for (const file of readdirSync(FOLDER).filter((f) => f.endsWith(".json"))) {
    const saved = (JSON.parse(readFileSync(`${FOLDER}/${file}`, "utf8")) as Conversation[]).map((c) => ({ ...c, checks: judge(c.intent, c.turns) }));
    save(file.replace(".json", ""), saved);
    console.log(`\n${file}\n${printReport(saved)}`);
  }
  process.exit(0);
}

for (let run = 1; run <= runs; run++) {
  const db = await freshDb();
  const chosen = cases.filter((i) => !only || only.includes(i.id));
  const done: Conversation[] = [];
  // The app has one clock, so cases with the same time run together.
  for (const time of new Set(chosen.map((i) => i.at))) {
    fixCtx({ db, now: clock(time) });
    const queue = chosen.filter((i) => i.at === time);
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) done.push(await converse(db, next));
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
  }
  done.sort((a, b) => a.intent.id - b.intent.id);

  console.log(`\nRun ${run} of ${runs}\n${printReport(done)}`);
  if (only) console.log(transcripts(done));
  else save(set ? `${set}-${option("name")}${runs > 1 ? `-${run}` : ""}` : `run-${run}`, done);
}
process.exit(0);
