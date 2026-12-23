import { createMcpHandler } from "@modelcontextprotocol/server";
import { authenticate, bearerToken, errorResponse, makeCtx } from "@/lib/http";
import { buildMcpServer } from "@/mcp/server";

// Lets MCP clients that run in a browser connect. This is safe with "*" because
// we use a bearer token, which browsers never attach on their own like a cookie.
function withCors(request: Request, response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", request.headers.get("access-control-request-headers") ?? "*");
  headers.set("Access-Control-Expose-Headers", "WWW-Authenticate");
  return new Response(response.body, { status: response.status, headers });
}

// Stateless Streamable HTTP: every POST carries the token and gets its own server
// for that user. There are no sessions or streams, so GET and DELETE answer 405.
export async function POST(request: Request): Promise<Response> {
  try {
    const ctx = makeCtx();
    const user = await authenticate(ctx, bearerToken(request));
    const handler = createMcpHandler(() => buildMcpServer(ctx, user));
    return withCors(request, await handler.fetch(request));
  } catch (error) {
    return withCors(request, errorResponse(error));
  }
}

const notAllowed = () =>
  Response.json(
    { error: { code: "METHOD_NOT_ALLOWED", message: "Send MCP messages to this address with POST." } },
    { status: 405, headers: { Allow: "POST, OPTIONS" } },
  );

export const GET = (request: Request) => withCors(request, notAllowed());
export const DELETE = GET;
export const OPTIONS = (request: Request) => withCors(request, new Response(null, { status: 204 }));
