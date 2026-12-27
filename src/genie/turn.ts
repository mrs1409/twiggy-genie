import { waitUntil } from "@vercel/functions";
import {
  consumeStream,
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { turns, type ToolCallLog, type User } from "@/db/schema";
import type { Ctx } from "@/domain/context";
import { viewCart } from "@/domain/cart";
import { foodOnOffer } from "@/domain/catalog";
import { pastMeals } from "@/domain/memory";
import { listOrders } from "@/domain/orders";
import { approvedConfirmation } from "./confirm";
import { loadHistory, saveMessage } from "./history";
import { getModel, modelName, modelOptions } from "./model";
import { systemPrompt } from "./prompt";
import { allergensToAvoid, genieTools } from "./tools";

export const MAX_STEPS = 10; // model calls per turn; the last one has to answer
const HISTORY_MESSAGES = 20;

// One chat turn: the user's text in, a stream of Genie's reply and tool calls out.
export async function runTurn(ctx: Ctx, user: User, token: string, text: string): Promise<Response> {
  const started = Date.now();
  const history = await loadHistory(ctx, user, HISTORY_MESSAGES);
  const message: UIMessage = { id: "new", role: "user", parts: [{ type: "text", text }] };
  const approved = approvedConfirmation(history, text);
  await saveMessage(ctx, user, message);

  const careful = { ...user, allergens: [...user.allergens, ...allergensToAvoid(history, text)] };
  const [[latestOrder], meals, onOffer] = await Promise.all([listOrders(ctx, user), pastMeals(ctx, careful), foodOnOffer(ctx, careful)]);
  const toolCalls: ToolCallLog[] = [];
  const { max_total: maxTotal } = await viewCart(ctx, user);
  const { tools, close } = await genieTools({ token, message: text, approved, maxTotal, budget: user.budget, history, log: toolCalls });
  const used = { steps: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
  let ok = true;

  const result = streamText({
    model: getModel(),
    providerOptions: modelOptions,
    instructions: systemPrompt({ user, now: ctx.now, message: text, onOffer, latestOrder, meals }),
    messages: await convertToModelMessages([...history, message], { tools, ignoreIncompleteToolCalls: true }),
    tools,
    maxOutputTokens: 2000,
    timeout: { totalMs: 90_000 },
    stopWhen: isStepCount(MAX_STEPS),
    prepareStep: ({ stepNumber }) => {
      if (stepNumber === MAX_STEPS - 1) return { toolChoice: "none" };
      // A refused order is always followed by a preview, so the user's next yes counts.
      if (needsPreview(toolCalls)) return { toolChoice: { type: "tool", toolName: "preview_order" } };
      return {};
    },
    onStepEnd: ({ usage }) => {
      used.steps += 1;
      used.inputTokens += usage.inputTokens ?? 0;
      used.cachedInputTokens += usage.inputTokenDetails.cacheReadTokens ?? 0;
      used.outputTokens += usage.outputTokens ?? 0;
    },
    onError: ({ error }) => {
      ok = false;
      console.error("Genie turn failed:", error);
    },
  });

  const stream = toUIMessageStream({
    stream: result.stream,
    tools,
    sendReasoning: false,
    onError: () => "Genie had a problem and could not finish. Please try again.",
    // Runs once, also after an error, so what the tools did is always on record.
    onEnd: async ({ responseMessage }) => {
      const parts = responseMessage.parts.map(withoutProviderData);
      if (parts.length > 0) await saveMessage(ctx, user, { role: "assistant", parts });
      const latencyMs = Date.now() - started;
      await ctx.db
        .insert(turns)
        .values({ userId: user.id, model: modelName(), ok, ...used, latencyMs, toolCalls, createdAt: ctx.now });
      await close();
    },
  });

  return createUIMessageStreamResponse({
    stream,
    // A second reader, so the turn finishes and is saved even if the user closes the page.
    consumeSseStream: ({ stream: copy }) => waitUntil(consumeStream({ stream: copy })),
  });
}

const needsPreview = (calls: ToolCallLog[]) => {
  const last = calls.at(-1);
  return last?.name === "place_order" && !last.ok && !calls.some((c) => c.name === "preview_order" && c.ok);
};

// OpenAI's own ids are of no use later, because we ask it not to store anything.
function withoutProviderData(part: UIMessage["parts"][number]) {
  const { providerMetadata: _a, callProviderMetadata: _b, resultProviderMetadata: _c, ...rest } = part as Record<string, unknown>;
  return rest as UIMessage["parts"][number];
}
