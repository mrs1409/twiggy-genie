import { z } from "zod";
import { useLimit } from "@/domain/rate-limit";
import { clearHistory, loadHistory } from "@/genie/history";
import { runTurn } from "@/genie/turn";
import { clientIp, readBody, requestToken, route } from "@/lib/http";

export const maxDuration = 120;

// Only the new text is accepted. The rest of the conversation is read from the
// database, so a client cannot invent a preview or a tool result.
const chatInput = z.strictObject({ text: z.string().trim().min(1).max(500) });

export const POST = route(async ({ ctx, user, request }) => {
  const { text } = chatInput.parse(await readBody(request));
  await useLimit(ctx, "chatPerUserMinute", user.id);
  await useLimit(ctx, "chatPerUserDay", user.id);
  await useLimit(ctx, "chatPerIpDay", clientIp(request));
  await useLimit(ctx, "chatAllUsersDay", "everyone");
  return runTurn(ctx, user, requestToken(request)!, text);
});

export const GET = route(async ({ ctx, user }) => ({ messages: await loadHistory(ctx, user, 50) }));

// "New chat". The cart, orders and message limits stay.
export const DELETE = route(async ({ ctx, user }) => {
  await clearHistory(ctx, user);
  return { cleared: true };
});
