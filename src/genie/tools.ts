import { createMCPClient } from "@ai-sdk/mcp";
import type { ToolSet } from "ai";
import * as mcpRoute from "@/app/mcp/route";
import type { ToolCallLog } from "@/db/schema";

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

// Models like to fill fields they do not need with null. For max_total that would
// silently remove a limit the user stated, so Genie's nulls are never sent.
const withoutNulls = (input: unknown) =>
  Object.fromEntries(Object.entries(input as object).filter(([, value]) => value !== null));

type McpResult = { isError?: boolean; structuredContent?: unknown };

// The 8 MCP tools, with two things added: the order gate, and a log of every call.
export async function genieTools(token: string, approved: string | null, log: ToolCallLog[]) {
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
        const callTool = async () => {
          try {
            return (await tool.execute(withoutNulls(input) as never, options)) as McpResult;
          } catch (error) {
            console.error(`Tool ${name} failed:`, error);
            return refusal("INTERNAL: Something went wrong.");
          }
        };
        const started = Date.now();
        const blocked =
          name === "place_order" && (!approved || (input as { confirmation_id?: string }).confirmation_id !== approved);
        const result: McpResult = blocked ? refusal(NOT_CONFIRMED) : await callTool();
        log.push({ name, ok: !result.isError, ms: Date.now() - started });
        // The typed result alone. The MCP envelope repeats it as text.
        return result.isError ? result : result.structuredContent;
      },
    } as ToolSet[string];
  }
  return { tools, close: () => client.close() };
}
