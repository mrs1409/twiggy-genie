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
import { listOrders } from "@/domain/orders";
import { approvedConfirmation } from "./confirm";
import { loadHistory, saveMessage } from "./history";
import { getModel, modelName, modelOptions } from "./model";
import { systemPrompt } from "./prompt";
import { genieTools } from "./tools";

export const MAX_STEPS = 10; // model calls per turn; the last one has to answer
const HISTORY_MESSAGES = 20;

// One chat turn: the user's text in, a stream of Genie's reply and tool calls out.
export async function runTurn(ctx: Ctx, user: User, token: string, text: string): Promise<Response> {
  const started = Date.now();
  const history = await loadHistory(ctx, user, HISTORY_MESSAGES);
  const message: UIMessage = { id: "new", role: "user", parts: [{ type: "text", text }] };
  const approved = approvedConfirmation(history, text);
  await saveMessage(ctx, user, message);

  const [latestOrder] = await listOrders(ctx, user);
  const toolCalls: ToolCallLog[] = [];
  const { tools, close } = await genieTools(token, approved, toolCalls);
  const used = { steps: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
  let ok = true;

  const result = streamText({
    model: getModel(),
    providerOptions: modelOptions,
    instructions: systemPrompt(user, ctx.now, latestOrder),
    messages: await convertToModelMessages([...history, message], { tools, ignoreIncompleteToolCalls: true }),
    tools,
    maxOutputTokens: 2000,
    timeout: { totalMs: 90_000 },
    stopWhen: isStepCount(MAX_STEPS),
    prepareStep: ({ stepNumber }) => (stepNumber === MAX_STEPS - 1 ? { toolChoice: "none" } : {}),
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
      if (parts.length > 0) await saveMessage({ ...ctx, now: new Date() }, user, { role: "assistant", parts });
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

// OpenAI's own ids are of no use later, because we ask it not to store anything.
function withoutProviderData(part: UIMessage["parts"][number]) {
  const { providerMetadata: _a, callProviderMetadata: _b, resultProviderMetadata: _c, ...rest } = part as Record<string, unknown>;
  return rest as UIMessage["parts"][number];
}
