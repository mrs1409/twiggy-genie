// Talk to Genie from the terminal, as the user of one sample intent.
//   npm run chat -- 1          starts intent 1 with its own text, as a new user
//   npm run chat -- 1 "yes"    the next message in the same conversation
// CHAT_URL picks the server (default http://localhost:3000).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseJsonEventStream, readUIMessageStream, uiMessageChunkSchema, type UIMessage } from "ai";
import intents from "../data/intents.json";

const url = process.env.CHAT_URL ?? "http://localhost:3000";
const [id, reply] = process.argv.slice(2);
const intent = intents.find((i) => i.id === Number(id));
if (!intent) throw new Error("Usage: npm run chat -- <intent id> [message]");

const folder = "node_modules/.cache/genie-chat";
async function post(path: string, body: unknown, token = "") {
  const headers = { authorization: `Bearer ${token}` };
  const response = await fetch(url + path, { method: "POST", headers, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`${path} answered ${response.status}: ${await response.text()}`);
  return response;
}

mkdirSync(folder, { recursive: true });
if (!reply) {
  const { token } = await (await post("/api/eval/token", intent.profile)).json();
  writeFileSync(`${folder}/${id}`, token);
}

const text = reply ?? intent.text;
const started = Date.now();
const response = await post("/api/chat", { text }, readFileSync(`${folder}/${id}`, "utf8"));

const chunks = parseJsonEventStream({ stream: response.body!, schema: uiMessageChunkSchema }).pipeThrough(
  new TransformStream({ transform: (chunk, out) => (chunk.success ? out.enqueue(chunk.value) : out.error(chunk.error)) }),
);
let message: UIMessage | undefined;
for await (const latest of readUIMessageStream({ stream: chunks })) message = latest;

console.log(`\nUSER   ${text}`);
for (const part of message?.parts ?? []) {
  if (part.type === "text") console.log(`GENIE  ${part.text}`);
  if (part.type === "dynamic-tool") console.log(`  ${part.toolName} ${JSON.stringify(part.input)}\n    -> ${summary(part.output)}`);
}
console.log(`       (${((Date.now() - started) / 1000).toFixed(1)} s)`);

function summary(output: any): string {
  if (!output) return "no result";
  if (output.isError) return output.content[0].text;
  if (output.restaurants) {
    const found = output.restaurants.map((r: any) => `${r.name}: ${r.dishes.map((d: any) => `${d.name} ₹${d.price}`).join(", ")}`);
    return output.note ?? found.join(" | ");
  }
  if (output.dishes) return `${output.dishes.length} dishes at ${output.restaurant.name}`;
  if (output.result === "second_confirmation_required") return `NOT ORDERED, second confirmation: ${output.message}`;
  const order = output.order ?? output;
  const items = order.items.map((i: any) => `${i.quantity} x ${i.name}`).join(", ") || "empty";
  const notes = order.items.map((i: any) => (i.note ? ` [${i.note}]` : "")).join("");
  return `${order.status ?? (output.confirmation_id ? "preview" : "cart")}: ${items}, ₹${order.total}, ${order.eta_minutes ?? "-"} min${notes}`;
}
