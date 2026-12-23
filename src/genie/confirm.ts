import type { UIMessage } from "ai";

// Decides in code, not in the prompt, whether an order may be placed.

// A message is a yes only if every word is on this list and at least one of them
// agrees. So "yes, but make it two", "yes?" and "yes, not now" are not a yes. When
// in doubt the answer is no, and Genie asks again.
const AGREE = new Set(
  "yes yeah yep yup ya ok okay sure confirm confirmed correct proceed go place order buy haan han theek thik kardo karo 👍".split(" "),
);
const FILLER = new Set("please pls it the this that now ahead and do im i am genie ji hai kar do looks good great perfect".split(" "));

export function isYes(message: string): boolean {
  const words = message.toLowerCase().replace(/['’]/g, "").split(/[\s.,!;:-]+/).filter(Boolean);
  return words.some((w) => AGREE.has(w)) && words.every((w) => AGREE.has(w) || FILLER.has(w));
}

// Genie may lower a price limit, but raise it only to a number the user has just
// written, or after a plain yes. Otherwise the old limit stays.
export function mayRaiseLimit(message: string, limit: number): boolean {
  const numbers: string[] = message.replace(/(\d),(?=\d)/g, "$1").match(/\d+/g) ?? [];
  return isYes(message) || numbers.includes(String(limit));
}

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
