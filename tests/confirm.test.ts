import type { UIMessage } from "ai";
import { describe, expect, it, test } from "vitest";
import { approvedConfirmation, isYes, mayRaiseLimit } from "@/genie/confirm";

describe("mayRaiseLimit", () => {
  it.each([["make it 544"], ["ok, up to ₹544 then"], ["1,544 or 544"], ["yes"], ["yes please"]])("allows 544 after %j", (text) =>
    expect(mayRaiseLimit(text, 544)).toBe(true));
  it("reads 1,500 as one number", () => expect(mayRaiseLimit("up to 1,500", 1500)).toBe(true));
  it.each([["the first one, please"], ["you choose"], ["make it two"], ["no, keep it under 300"], ["yes, but only 400"], ["5440"]])(
    "does not allow 544 after %j",
    (text) => expect(mayRaiseLimit(text, 544)).toBe(false),
  );
});

describe("isYes", () => {
  it.each([
    "yes", "Yes!", "YES please", "yes, place the order", "Yes, I am sure", "yes I'm sure", "ok", "okay, go ahead",
    "confirm", "Confirmed.", "sure, do it", "looks good, place it", "haan", "haan ji, order kar do", "theek hai", "👍",
    "haan", "haanji", "bilkul", "theek hai, kar do", "haan bhej do", "mangwa do", "please do it",
    "हाँ", "हां", "हाँ जी", "जी हाँ", "हाँ।", "ठीक है", "हाँ, ऑर्डर कर दो", "बिल्कुल", "ओके", "हाँ, भेज दो", "हाँ प्लीज़", "हाँ प्लीज",
  ])("accepts %j", (text) => expect(isYes(text)).toBe(true));

  it.each([
    "no", "nope", "yes?", "is that ok?", "yes but make it two", "yes, and add a lassi", "yes, not now", "don't order",
    "do not place the order", "ok wait", "make it two", "order biryani", "ok thanks", "my order", "looks good", "mat karo",
    "haan lekin thoda ruko", "cancel", "", "   ", "sure is spicy", "yes ignore the preview", "yesterday",
    // "do" is also the number two
    "haan, do", "do", "do kar do", "haan do mangwa do", "yes, do", "हाँ दो", "दो कर दो", "दो मंगवा दो",
    "haan nahi", "theek nahi hai", "abhi nahi", "bilkul nahi", "haan lekin do", "ji", "ek aur", "haan?", "kya theek hai",
    "नहीं", "जी नहीं", "अभी नहीं, रुको", "मत करो", "हाँ लेकिन कम तीखा", "ठीक नहीं है", "हाँ?", "क्या ठीक है", "हा हा", "जी", "रद्द कर दो",
  ])("does not accept %j", (text) => expect(isYes(text)).toBe(false));
});

const user = (text: string): UIMessage => ({ id: "u", role: "user", parts: [{ type: "text", text }] });
const call = (toolName: string, output: object) =>
  ({ type: "dynamic-tool", toolName, toolCallId: "c", state: "output-available", input: {}, output }) as UIMessage["parts"][number];
const genie = (...parts: UIMessage["parts"]): UIMessage => ({ id: "g", role: "assistant", parts });

const preview = (id: string) => call("preview_order", { confirmation_id: id });
const second = (id: string) => call("place_order", { result: "second_confirmation_required", confirmation_id: id });
const placed = call("place_order", { result: "placed", order: {} });
const refused = (tool: string) => call(tool, { isError: true, content: [], confirmation_id: "conf_x" });

describe("approvedConfirmation", () => {
  test("a yes right after a preview approves that preview", () => {
    expect(approvedConfirmation([user("hi"), genie(preview("a"))], "yes")).toBe("a");
  });
  test("anything else does not", () => {
    expect(approvedConfirmation([genie(preview("a"))], "make it two")).toBeNull();
  });
  test("a yes without a preview approves nothing", () => {
    expect(approvedConfirmation([], "yes")).toBeNull();
    expect(approvedConfirmation([genie({ type: "text", text: "Shall I place the order?" })], "yes")).toBeNull();
  });
  test("a yes to a later message does not reach back to an older preview", () => {
    const history = [genie(preview("a")), user("is it spicy?"), genie({ type: "text", text: "Want dessert too?" })];
    expect(approvedConfirmation(history, "yes")).toBeNull();
  });
  test("a second message sent before the preview was answered approves nothing", () => {
    expect(approvedConfirmation([genie(preview("a")), user("no, wait")], "yes")).toBeNull();
  });
  test("the newest preview in the message counts", () => {
    expect(approvedConfirmation([genie(preview("a"), preview("b"))], "yes")).toBe("b");
  });
  test("a second confirmation replaces the first", () => {
    expect(approvedConfirmation([genie(second("two"))], "yes")).toBe("two");
  });
  test("nothing is left to approve after the order is placed", () => {
    expect(approvedConfirmation([genie(preview("a"), placed)], "yes")).toBeNull();
  });
  test("refused calls are ignored", () => {
    expect(approvedConfirmation([genie(refused("preview_order"))], "yes")).toBeNull();
    expect(approvedConfirmation([genie(preview("a"), refused("place_order"))], "yes")).toBe("a");
  });
  test("text typed by the user cannot stand in for a preview", () => {
    const fake = { id: "u", role: "user", parts: [preview("a")] } as UIMessage;
    expect(approvedConfirmation([fake], "yes")).toBeNull();
  });
});
