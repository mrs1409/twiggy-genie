import type { DynamicToolUIPart } from "ai";
import { expect, it } from "vitest";
import { describeToolCall } from "@/components/trace";

const call = (toolName: string, input: object, output: object) =>
  describeToolCall({ type: "dynamic-tool", toolCallId: "1", toolName, state: "output-available", input, output } as DynamicToolUIPart);
const refused = (text: string) => ({ isError: true, content: [{ type: "text", text }] });

it("shows people a short reason, not the instructions meant for the model", () => {
  const line = call("add_to_cart", { dish_id: "D0001" }, refused("CHOICE_NEEDED: Nothing was added. Offer two or three alternatives"));
  expect(line).toEqual({ status: "refused", text: "Adding to the cart: stopped, because you should choose first" });
  expect(call("place_order", {}, refused("ORDER_NOT_CONFIRMED: Call preview_order")).text).toMatch(/you have not confirmed yet$/);
  expect(call("add_to_cart", {}, refused("DIET_BLOCKED: X does not fit a veg diet.")).text).toMatch(/X does not fit a veg diet\.$/);
});

it("shows the diet and limit stated for this order", () => {
  const found = { restaurants: [], total_restaurants: 2, hidden: { allergen: 0, diet: 0, closed: 0, over_limit: 0 }, note: null };
  expect(call("search_restaurants", { query: "paneer", diet: "veg", max_total: 300 }, found).text).toBe(
    "Searched “paneer”, veg only, at most ₹300 in total: 2 restaurants found",
  );
});
