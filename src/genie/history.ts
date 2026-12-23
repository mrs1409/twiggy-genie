import type { UIMessage } from "ai";
import { desc, eq } from "drizzle-orm";
import { chatMessages, type User } from "@/db/schema";
import type { Ctx } from "@/domain/context";

type Message = Pick<UIMessage, "role" | "parts">;

// The newest messages, oldest first.
export async function loadHistory({ db }: Ctx, user: User, limit: number): Promise<UIMessage[]> {
  const rows = await db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.userId, user.id))
    .orderBy(desc(chatMessages.id))
    .limit(limit);
  return rows.reverse().map((m) => ({ id: String(m.id), role: m.role, parts: m.parts as UIMessage["parts"] }));
}

export async function saveMessage({ db, now }: Ctx, user: User, { role, parts }: Message) {
  await db.insert(chatMessages).values({ userId: user.id, role: role as "user" | "assistant", parts, createdAt: now });
}

export async function clearHistory({ db }: Ctx, user: User) {
  await db.delete(chatMessages).where(eq(chatMessages.userId, user.id));
}
