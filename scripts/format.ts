import type { UIMessage } from "ai";

// One of Genie's replies as lines of text: each tool call with a short result, and the words.
export function describeReply(message: Pick<UIMessage, "parts"> | undefined): string[] {
  return (message?.parts ?? []).flatMap((part) => {
    if (part.type === "text") return [`GENIE  ${part.text}`];
    if (part.type === "dynamic-tool") return [`  ${part.toolName} ${JSON.stringify(part.input)}`, `    -> ${summary(part.output)}`];
    return [];
  });
}

function summary(output: any): string {
  if (!output) return "no result";
  if (output.isError) return output.content[0].text;
  if (output.restaurants) {
    const found = output.restaurants.map((r: any) => `${r.name}: ${r.dishes.map((d: any) => `${d.name} ₹${d.price}`).join(", ")}`);
    const others = (output.alternatives ?? []).map((d: any) => `${d.name} ₹${d.price} at ${d.restaurant.name}`);
    return output.note ? `${output.note}${others.length ? ` ALTERNATIVES: ${others.join(", ")}` : ""}` : found.join(" | ");
  }
  if (output.dishes) return `${output.dishes.length} dishes at ${output.restaurant.name}`;
  if (output.result === "second_confirmation_required") return `NOT ORDERED, second confirmation: ${output.message}`;
  const order = output.order ?? output;
  const items = order.items.map((i: any) => `${i.quantity} x ${i.name}`).join(", ") || "empty";
  const notes = order.items.map((i: any) => (i.note ? ` [${i.note}]` : "")).join("");
  return `${order.status ?? (output.confirmation_id ? "preview" : "cart")}: ${items}, ₹${order.total}, ${order.eta_minutes ?? "-"} min${notes}`;
}
