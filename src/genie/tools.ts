import { createMCPClient } from "@ai-sdk/mcp";
import type { ToolSet, UIMessage } from "ai";
import * as mcpRoute from "@/app/mcp/route";
import type { ToolCallLog } from "@/db/schema";
import { mayRaiseLimit } from "./confirm";

// Genie is an ordinary MCP client of our own /mcp endpoint, with the user's token.
// The requests go straight to the route's handler instead of over the network. That
// is faster, and the token never leaves this process.
const toOurMcp = async (url: string | URL | Request, init?: RequestInit) => {
  const request = new Request(url, init);
  return request.method === "POST" ? mcpRoute.POST(request) : mcpRoute.GET(request);
};

const refusal = (text: string) => ({ isError: true, content: [{ type: "text", text }] });

const NOT_CONFIRMED =
  "ORDER_NOT_CONFIRMED: Nothing was ordered. The user's latest message is not a plain yes to a preview shown in your previous message. If you have not called preview_order in this reply, call it now: the user's yes only counts if your reply has a preview. Then ask the user to reply yes, and stop.";

const NOT_CHOSEN =
  "CHOICE_NEEDED: Nothing was added. A search in this reply found nothing, so the user has not chosen this dish. Offer two or three alternatives with dish, restaurant and price, ask which one they want, and stop.";

// The dishes that a tool showed in earlier turns, so the user may have chosen one.
const dishesShown = (history: UIMessage[]) => new Set(JSON.stringify(history).match(/\bD\d{4}\b/g));

// Models like to fill fields they do not need with null. For max_total that would
// silently remove a limit the user stated, so Genie's nulls are never sent.
const withoutNulls = (input: unknown) =>
  Object.fromEntries(Object.entries(input as object).filter(([, value]) => value !== null));

// max_price only filters one search. When Genie uses it, it is because the user stated
// a limit, so we also send it as max_total, which the server remembers and enforces.
function prepareInput(name: string, input: unknown) {
  const sent: Record<string, unknown> = withoutNulls(input);
  if (name === "search_restaurants" && sent.max_price) sent.max_total ??= sent.max_price;
  return sent;
}

type McpResult = { isError?: boolean; structuredContent?: unknown };

type Turn = {
  token: string;
  message: string; // what the user just wrote
  approved: string | null; // the confirmation id they just said yes to
  maxTotal: number | null; // the price limit on the cart
  history: UIMessage[]; // earlier turns
  log: ToolCallLog[];
};

// The 8 MCP tools, with four things added: the order gate, a guard on the user's price
// limit, the rule that the user chooses the alternative, and a log of every call.
export async function genieTools({ token, message, approved, maxTotal, history, log }: Turn) {
  const shown = dishesShown(history);
  let searchFailed = false;

  const client = await createMCPClient({
    transport: {
      type: "http",
      url: "http://twiggy.internal/mcp",
      headers: { Authorization: `Bearer ${token}` },
      fetch: toOurMcp,
    },
  });

  const tools: ToolSet = {};
  for (const [name, tool] of Object.entries(await client.tools())) {
    tools[name] = {
      ...tool,
      execute: async (input: unknown, options) => {
        const sent = prepareInput(name, input);
        const newLimit = sent.max_total as number | undefined;
        if (newLimit && maxTotal && newLimit > maxTotal && !mayRaiseLimit(message, newLimit)) delete sent.max_total;
        else if (newLimit) maxTotal = newLimit;

        let blocked: string | null = null;
        if (name === "place_order" && !approved) blocked = NOT_CONFIRMED;
        if (name === "add_to_cart" && searchFailed && !shown.has(String(sent.dish_id))) blocked = NOT_CHOSEN;
        if (name === "place_order") {
          // Models sometimes miscopy an id. We know which one the user approved, so we
          // send that one, and only once per turn.
          sent.confirmation_id = approved;
          approved = null;
        }
        const callTool = async () => {
          try {
            return (await tool.execute(sent as never, options)) as McpResult;
          } catch (error) {
            console.error(`Tool ${name} failed:`, error);
            return refusal("INTERNAL: Something went wrong.");
          }
        };
        const started = Date.now();
        const result: McpResult = blocked ? refusal(blocked) : await callTool();
        const found = result.structuredContent as { restaurants?: unknown[] } | undefined;
        if (name === "search_restaurants" && found?.restaurants?.length === 0) searchFailed = true;
        log.push({ name, ok: !result.isError, ms: Date.now() - started });
        // The typed result alone. The MCP envelope repeats it as text.
        return result.isError ? result : result.structuredContent;
      },
    } as ToolSet[string];
  }
  return { tools, close: () => client.close() };
}
