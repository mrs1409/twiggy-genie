import type { UIMessage } from "ai";

// Decides in code, not in the prompt, whether an order may be placed.

// Devanagari can write the same word in more than one way: हाँ or हां, प्लीज़ or प्लीज.
const simplified = (text: string) => text.toLowerCase().normalize("NFC").replace(/ँ/g, "ं").replace(/\u093C/g, "");
const wordsOf = (text: string) => simplified(text).split(/[\s.,!;:।-]+/).filter(Boolean);

// A message is a yes only if every word is on this list and at least one of them
// agrees. So "yes, but make it two", "yes?" and "yes, not now" are not a yes. When
// in doubt the answer is no, and Genie asks again.
const AGREE = new Set([
  ...wordsOf("yes yeah yep yup ya ok okay sure confirm confirmed correct proceed go place order buy 👍"),
  ...wordsOf("haan han haanji theek thik bilkul kardo karo"),
  ...wordsOf("हाँ हांजी ठीक बिल्कुल बिलकुल करो करदो यस ओके कन्फर्म ऑर्डर आर्डर"),
]);
const FILLER = new Set([
  ...wordsOf("please pls it the this that now ahead and im i am genie looks good great perfect"),
  ...wordsOf("ji hai kar है जी कर प्लीज़"),
]);
// "do" and दो also mean two, so "haan, do" may be asking for two plates. They count
// only in these phrases: do it, order it, send it.
const GO_AHEAD = / (do it|kar do|mangwa do|bhej do|कर दो|मंगवा दो|भेज दो) /g;

export function isYes(message: string): boolean {
  const text = ` ${wordsOf(message.replace(/['’]/g, "")).join(" ")} `.replace(GO_AHEAD, " go ");
  const words = text.trim().split(" ");
  return words.some((w) => AGREE.has(w)) && words.every((w) => AGREE.has(w) || FILLER.has(w));
}

// Genie may lower a price limit, but raise it only to a number the user has just
// written, or after a plain yes. Otherwise the old limit stays.
export const mayRaiseLimit = (message: string, limit: number): boolean => isYes(message) || writes(message, limit);

const writes = (message: string, limit: number) => {
  const numbers: string[] = message.replace(/(\d),(?=\d)/g, "$1").match(/\d+/g) ?? [];
  return numbers.includes(String(limit));
};

// The usual budget in the profile asks for one more yes, but it is not a limit. It only
// becomes one if the user writes the number, or speaks of their budget, in this chat.
export const madeBudgetALimit = (messages: string[], budget: number): boolean =>
  messages.some((m) => writes(m, budget) || /budget|बजट/i.test(m));

// The confirmation id that the last message of the history left open, if any. Both
// a preview and a "please confirm once more" leave one open.
function openConfirmation(history: UIMessage[]): string | null {
  const last = history.at(-1);
  if (last?.role !== "assistant") return null;
  let open: string | null = null;
  for (const part of last.parts) {
    if (part.type !== "dynamic-tool" || part.state !== "output-available") continue;
    const output = part.output as { isError?: boolean; confirmation_id?: string };
    if (output.isError) continue;
    if (part.toolName === "preview_order") open = output.confirmation_id ?? null;
    // Placing uses the id up. The result has a new one if a second yes is needed.
    if (part.toolName === "place_order") open = output.confirmation_id ?? null;
  }
  return open;
}

// The one confirmation id that place_order may use in this turn, or null.
// `history` is read from the database and ends before the user's new message, so an
// id issued during this turn can never be in it. That is why a preview needs a yes
// in a later turn, and why the second confirmation needs a yes of its own.
export const approvedConfirmation = (history: UIMessage[], message: string): string | null =>
  isYes(message) ? openConfirmation(history) : null;
