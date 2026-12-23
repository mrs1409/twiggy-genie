import type { UIMessage } from "ai";
import dishData from "../data/dishes.json";
import type { turns } from "../src/db/schema";
import { describeReply } from "../scripts/format";
import type { Intent } from "./cases";
import type { Check, Item, JudgedTurn, Snapshot } from "./judge";

export type Turn = JudgedTurn & { parts: UIMessage["parts"]; log: typeof turns.$inferSelect };
export type Conversation = { intent: Intent; turns: Turn[]; error: string | null; checks: Check[] };

// US dollars per million tokens for gpt-6-luna, from developers.openai.com on 23 Dec 2026.
// Input that is not read from the cache is priced as a cache write (0.125), not as plain
// input (0.10), because we do not log which it was. So the cost is an upper bound.
const PRICE = { input: 0.125, cachedInput: 0.01, output: 0.5 };

const costOf = ({ log }: Turn) =>
  ((log.inputTokens - log.cachedInputTokens) * PRICE.input + log.cachedInputTokens * PRICE.cachedInput + log.outputTokens * PRICE.output) / 1e6;

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const percentile = (values: number[], p: number) =>
  [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * p) - 1)] ?? 0;
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export const passed = (c: Conversation) => !c.error && c.checks.every((check) => check.pass);
const violations = (c: Conversation) => c.checks.filter((check) => check.kind === "violation" && !check.pass);

// Tool calls that our rules refused, by error code. This is what the guardrails stopped.
function refusals(c: Conversation): string[] {
  return c.turns.flatMap((t) =>
    t.parts.flatMap((p) => {
      const output = p.type === "dynamic-tool" ? (p.output as { isError?: boolean; content?: { text: string }[] } | undefined) : undefined;
      return output?.isError ? [output.content![0].text.split(":")[0]] : [];
    }),
  );
}

export function printReport(all: Conversation[]): string {
  const turns = all.flatMap((c) => c.turns);
  const failed = all.filter((c) => !passed(c));
  const refused = all.flatMap(refusals);
  const codes = [...new Set(refused)].map((code) => `${code} ${refused.filter((r) => r === code).length}`);
  const latency = turns.map((t) => t.log.latencyMs);
  const wholeOrder = all.map((c) => sum(c.turns.map((t) => t.log.latencyMs)));
  const cost = sum(turns.map(costOf));
  const calls = sum(turns.map((t) => t.log.toolCalls.length));
  return [
    "| Measure | Result |",
    "|---|---|",
    `| Task success | ${all.length - failed.length} of ${all.length} (${Math.round((100 * (all.length - failed.length)) / all.length)}%) |`,
    `| Constraint violations | ${sum(all.map((c) => violations(c).length))}, in ${all.filter((c) => violations(c).length > 0).length} conversations |`,
    `| Failed model calls or errors | ${all.filter((c) => c.error).length} |`,
    `| Tool calls | ${(calls / all.length).toFixed(1)} per intent, ${(calls / turns.length).toFixed(1)} per message |`,
    `| Tool calls refused by our rules | ${refused.length}${codes.length ? ` (${codes.join(", ")})` : ""} |`,
    `| Messages per intent | ${(turns.length / all.length).toFixed(1)} |`,
    `| Latency per message | median ${seconds(percentile(latency, 0.5))}, 95th percentile ${seconds(percentile(latency, 0.95))}, slowest ${seconds(Math.max(...latency))} |`,
    `| Latency per intent, all messages | median ${seconds(percentile(wholeOrder, 0.5))} |`,
    `| Cost | $${(cost / all.length).toFixed(5)} per intent, $${cost.toFixed(4)} in total |`,
    `| Tokens | ${sum(turns.map((t) => t.log.inputTokens))} in (${sum(turns.map((t) => t.log.cachedInputTokens))} cached), ${sum(turns.map((t) => t.log.outputTokens))} out |`,
    "",
    ...(failed.length ? ["Failures:", ...failed.map((c) => `- Intent ${c.intent.id}, "${c.intent.text}": ${why(c)}`)] : ["No failures."]),
  ].join("\n");
}

const why = (c: Conversation) =>
  [c.error, ...c.checks.filter((check) => !check.pass).map((check) => `${check.name}: ${check.detail}`)].filter(Boolean).join("; ");

const DISHES = new Map(dishData.map((d) => [d.id, d]));
function describeItems(items: Item[]): string {
  const one = (i: Item) => {
    const d = DISHES.get(i.dish_id)!;
    const facts = [`₹${d.price}`, d.veg_type, d.jain_friendly ? "jain" : "", `spice ${d.spice_level}`, `allergens: ${d.allergens.join(", ") || "none"}`];
    return `${i.quantity} x ${d.name} [${d.id}, ${facts.filter(Boolean).join(", ")}]`;
  };
  return items.map(one).join(" + ") || "empty";
}

function describeRows({ cart, confirmations, orders }: Snapshot): string[] {
  const asked = confirmations.map((c) => `step ${c.step} ${c.used ? "used" : "open"}`).join(", ") || "none";
  return [
    `  DB   cart: ${describeItems(cart)} | confirmations: ${asked}`,
    ...orders.map((o) => `  DB   ORDER ₹${o.total}, ${o.eta_minutes} min: ${describeItems(o.items)}`),
  ];
}

// Every conversation in full, with the rows and the checks, so a person can check the judge.
export function transcripts(all: Conversation[]): string {
  const link = (c: Conversation) => `[${c.intent.id}](#intent-${c.intent.id})`;
  const index = all.map((c) => `| ${link(c)} | ${c.intent.text} | ${c.intent.profile.city} | ${passed(c) ? "pass" : "**FAIL**"} | ${c.turns.length} | ${sum(c.turns.map((t) => t.log.toolCalls.length))} |`);
  const one = (c: Conversation) => {
    const messages = c.turns.flatMap((t) => [`USER   ${t.user}`, ...describeReply(t).map(shorten), ...describeRows(t.after), `       (${seconds(t.log.latencyMs)})`, ""]);
    const checks = c.checks.map((k) => `| ${k.kind === "violation" ? "must never break" : "task"} | ${k.name} | ${k.pass ? "pass" : "**FAIL**"} | ${k.detail} |`);
    return [
      `## Intent ${c.intent.id}`,
      "",
      `Profile \`${JSON.stringify(c.intent.profile)}\`, expect \`${JSON.stringify(c.intent.expect)}\``,
      ...(c.intent.at ? ["", `Clock: ${c.intent.at} IST`] : []),
      ...(c.intent.past ?? []).flatMap((p) => ["", `Ordered before, ${p.days_ago.join(", ")} days ago: ${describeItems([p])}`]),
      "",
      "```text",
      ...messages.slice(0, -1),
      "```",
      ...(c.error ? ["", `**Error:** ${c.error}`] : []),
      "",
      "| Kind | Check | Result | Detail |",
      "|---|---|---|---|",
      ...checks,
    ].join("\n");
  };
  return ["| Intent | Request | City | Result | Messages | Tool calls |", "|---|---|---|---|---|---|", ...index, "", all.map(one).join("\n\n")].join("\n");
}

const shorten = (line: string) => (line.length <= 400 || line.startsWith("GENIE") ? line : `${line.slice(0, 397)}...`).replace(/conf_[\w-]+/g, "conf_...");
