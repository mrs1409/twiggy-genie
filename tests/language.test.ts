import { describe, expect, it } from "vitest";
import dishData from "../data/dishes.json";
import intents from "../data/intents.json";
import restaurantData from "../data/restaurants.json";
import { languageOf } from "@/genie/language";

describe("the language of a message", () => {
  it.each(["something nice", "do it", "yes", "jain food, gluten free", "the first one, please", "dal makhani for the main course", ...intents.map((i) => i.text)])(
    "%j is English",
    (text) => expect(languageOf(text)).toBe("English"),
  );

  it.each(["do chicken biryani bhej do", "haan", "haan ji", "bilkul", "pehla wala", "theek hai, kar do", "ek butter chicken order karo", "Kuch meetha khilao", "wahi mangwa do"])(
    "%j is Hinglish",
    (text) => expect(languageOf(text)).toBe("Hinglish"),
  );

  it("sees Devanagari, also in a mixed message", () => {
    expect(languageOf("जी हाँ")).toBe("Hindi in Devanagari letters");
    expect(languageOf("order पनीर please")).toBe("Hindi in Devanagari letters");
  });

  it("is not misled by the name of a dish or restaurant", () => {
    const names = [...new Set([...dishData, ...restaurantData].map((x) => x.name))];
    expect(names.filter((name) => languageOf(name) !== "English")).toEqual([]);
  });
});
