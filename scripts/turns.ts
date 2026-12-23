// Prints the latest rows of the turn log:  npm run turns -- 10
import { desc } from "drizzle-orm";
import { connect } from "../src/db/client";
import { turns } from "../src/db/schema";

const { db, close } = connect(process.env.DATABASE_URL);
const rows = await db.select().from(turns).orderBy(desc(turns.id)).limit(Number(process.argv[2]) || 10);
for (const t of rows.reverse()) {
  const tools = t.toolCalls.map((c) => `${c.name}${c.ok ? "" : " (refused)"} ${c.ms}ms`).join(", ");
  const tokens = `${t.inputTokens} in (${t.cachedInputTokens} cached), ${t.outputTokens} out`;
  console.log(`#${t.id} ${t.ok ? "ok" : "FAILED"} ${t.latencyMs}ms, ${t.steps} steps, ${tokens} | ${tools || "no tools"}`);
}
await close();
