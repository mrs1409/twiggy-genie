import type { DynamicToolUIPart } from "ai";
import type { Cart, Menu, Order, Placed, Preview, SearchResult } from "./types";

type Failure = { isError: true; content: { text: string }[] };
// These messages are written for the model, so people get shorter ones.
const FOR_PEOPLE: Record<string, string> = {
  ORDER_NOT_CONFIRMED: "stopped, because you have not confirmed yet",
  CHOICE_NEEDED: "stopped, because you should choose first",
};

export type TraceLine = { status: "running" | "done" | "refused"; text: string };

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// One tool call as a sentence a person can read.
export function describeToolCall(part: DynamicToolUIPart): TraceLine {
  const doing = describeInput(part.toolName, (part.input ?? {}) as Record<string, any>);
  if (part.state === "output-error") return { status: "refused", text: `${doing}: failed` };
  if (part.state !== "output-available") return { status: "running", text: `${doing}…` };
  const output = part.output as Failure | object;
  if ("isError" in output) {
    const [code, ...message] = output.content[0].text.split(": ");
    return { status: "refused", text: `${doing}: ${FOR_PEOPLE[code] ?? message.join(": ")}` };
  }
  return { status: "done", text: `${doing}: ${describeOutput(part.toolName, output)}` };
}

function describeInput(tool: string, input: Record<string, any>): string {
  switch (tool) {
    case "search_restaurants": {
      const filters = [
        input.query && `“${input.query}”`,
        input.cuisine,
        input.diet ? `${input.diet} only` : input.veg_only && "veg only",
        input.max_price && `up to ₹${input.max_price}`,
        input.max_total && `at most ₹${input.max_total} in total`,
        input.min_rating && `rated ${input.min_rating}+`,
        input.max_eta_minutes && `within ${input.max_eta_minutes} min`,
        input.min_spice && `spice ${input.min_spice}+`,
        input.max_spice !== undefined && `spice up to ${input.max_spice}`,
        input.exclude_allergens?.length > 0 && `without ${input.exclude_allergens.join(", ")}`,
      ].filter(Boolean);
      return `Searched ${filters.join(", ") || "everything open"}`;
    }
    case "get_menu":
      return "Read the menu";
    case "add_to_cart":
      if (input.mode !== "set") return "Adding to the cart";
      return input.quantity === 0 ? "Removed a dish" : `Set the quantity to ${input.quantity ?? 1}`;
    case "view_cart":
      return "Looked at the cart";
    case "preview_order":
      return "Checked the order";
    case "place_order":
      return "Placing the order";
    case "track_order":
      return "Checked the order status";
    case "cancel_order":
      return "Cancelling the order";
    default:
      return tool;
  }
}

function describeOutput(tool: string, output: object): string {
  switch (tool) {
    case "search_restaurants": {
      const { total_restaurants, note, hidden } = output as SearchResult;
      const left = hidden.allergen + hidden.diet;
      const suffix = left > 0 ? ` (${count(left, "dish").replace("dishs", "dishes")} hidden for your diet or allergens)` : "";
      return total_restaurants > 0 ? `${count(total_restaurants, "restaurant")} found${suffix}` : (note ?? "nothing found");
    }
    case "get_menu": {
      const { restaurant, dishes } = output as Menu;
      return `${restaurant.name}, ${dishes.filter((d) => d.allowed_for_user).length} of ${dishes.length} dishes fit you`;
    }
    case "add_to_cart":
    case "view_cart": {
      const { items, total } = output as Cart;
      return items.length > 0 ? `${items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}, ₹${total}` : "it is empty";
    }
    case "preview_order":
      return `ready, ₹${(output as Preview).total}`;
    case "place_order": {
      const placed = output as Placed;
      return placed.result === "placed" ? "done" : "one more confirmation needed";
    }
    default:
      return (output as Order).status.replaceAll("_", " ").toLowerCase();
  }
}
