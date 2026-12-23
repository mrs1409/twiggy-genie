// Talk to Genie from the terminal, as the user of one sample intent.
//   npm run chat -- 1          starts intent 1 with its own text, as a new user
//   npm run chat -- 1 "yes"    the next message in the same conversation
// CHAT_URL picks the server (default http://localhost:3000).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseJsonEventStream, readUIMessageStream, uiMessageChunkSchema, type UIMessage } from "ai";
import intents from "../data/intents.json";
import { describeReply } from "./format";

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
for (const line of describeReply(message)) console.log(line);
console.log(`       (${((Date.now() - started) / 1000).toFixed(1)} s)`);
