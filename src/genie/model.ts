import { openai, type OpenAILanguageModelResponsesOptions } from "@ai-sdk/openai";

export const modelName = () => process.env.LLM_MODEL || "gpt-6-luna";

export const getModel = () => openai(modelName());

export const modelOptions = {
  openai: {
    store: false, // OpenAI should not keep the conversations
    reasoningEffort: "low", // enough to choose a dish, and much faster than the default
    parallelToolCalls: false, // add_to_cart must finish before preview_order
  } satisfies OpenAILanguageModelResponsesOptions,
};
