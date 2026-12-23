// Checks a running server from the outside, the way the contest's tests do.
//   npm run check:mcp -- https://your-deployment.vercel.app
// Restaurants in most cities are closed from 23:00 to 10:00 IST. Run it in between.
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const base = process.argv[2] ?? "http://localhost:3000";
const mcpUrl = new URL("/mcp", base);

function check(name: string, ok: boolean, detail: unknown = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : `  (${detail})`}`);
  if (!ok) process.exitCode = 1;
}

async function connect(profile: object) {
  const response = await fetch(new URL("/api/eval/token", base), { method: "POST", body: JSON.stringify(profile) });
  const { token } = (await response.json()) as { token: string };
  const client = new Client({ name: "mcp-check", version: "1" });
  const headers = { authorization: `Bearer ${token}` };
  await client.connect(new StreamableHTTPClientTransport(mcpUrl, { requestInit: { headers } }));
  const times: number[] = [];
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const start = performance.now();
    const result = await client.callTool({ name, arguments: args });
    times.push(performance.now() - start);
    const text = result.content.map((c) => (c.type === "text" ? c.text : "")).join("");
    return { text, isError: result.isError === true, data: result.structuredContent as any };
  };
  return { client, call, times };
}

for (const method of ["GET", "DELETE"]) {
  check(`${method} /mcp answers 405`, (await fetch(mcpUrl, { method })).status === 405);
}
check("POST without a token answers 401", (await fetch(mcpUrl, { method: "POST", body: "{}" })).status === 401);

// A budget of 100 forces the second confirmation, so we see both place_order results.
const { client, call, times } = await connect({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 100 });
const { tools } = await client.listTools();
check("8 tools, each with an output schema", tools.length === 8 && tools.every((t) => t.outputSchema?.type === "object"));

const found = await call("search_restaurants", { max_price: 300, min_spice: 3, max_eta_minutes: 40 });
check("search finds dishes", found.data?.restaurants.length > 0, found.data?.note ?? `${found.data?.total_restaurants} restaurants`);
const menu = await call("get_menu", { restaurant_id: "R001" });
check("get_menu R001 has 25 dishes", menu.data?.dishes.length === 25);
const blocked = menu.data?.dishes.find((d: any) => !d.allowed_for_user);
check("a dish outside the diet is refused", /^DIET_BLOCKED/.test((await call("add_to_cart", { dish_id: blocked.id })).text));
check("an invented confirmation is refused", /^CONFIRMATION_NOT_FOUND/.test((await call("place_order", { confirmation_id: "x" })).text));

const dish = found.data.restaurants[0].dishes[0];
await call("add_to_cart", { dish_id: dish.id });
const two = await call("add_to_cart", { dish_id: dish.id, mode: "set", quantity: 2 });
check("'make it two' gives quantity 2", two.data?.items[0].quantity === 2);
check("view_cart agrees", (await call("view_cart")).data?.total === dish.price * 2);
const preview = await call("preview_order");
check("preview asks for a second confirmation above budget", preview.data?.needs_second_confirmation === true);
const first = await call("place_order", { confirmation_id: preview.data.confirmation_id });
check("the first place_order does not order", first.data?.result === "second_confirmation_required");
const placed = await call("place_order", { confirmation_id: first.data.confirmation_id });
check("the second one does", placed.data?.result === "placed");
const { order_id } = placed.data.order;
check("track_order works", (await call("track_order", { order_id })).data?.status === "PLACED");
check("another user cannot see the order", /^ORDER_NOT_FOUND/.test((await (await connect({ diet: "veg", city: "Pune" })).call("track_order", { order_id })).text));
check("cancel_order works", (await call("cancel_order", { order_id })).data?.status === "CANCELLED");

const today = await connect({ diet: "nonveg", city: "Bengaluru" });
const chicken = (await today.call("search_restaurants", { query: "chicken" })).data.restaurants[0].dishes[0];
await today.call("search_restaurants", { query: "dosa", diet: "veg" });
check("a diet stated in a search blocks add_to_cart", /^DIET_BLOCKED/.test((await today.call("add_to_cart", { dish_id: chicken.id })).text), chicken.name);
check("and cannot be made looser", (await today.call("preview_order", { diet: "nonveg" })).isError && (await today.call("view_cart")).data?.stated_diet === "veg");

times.sort((a, b) => a - b);
console.log(`Tool call time: median ${Math.round(times[times.length >> 1])} ms, slowest ${Math.round(times.at(-1)!)} ms`);
