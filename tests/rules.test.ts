import { describe, expect, it, test } from "vitest";
import dishData from "../data/dishes.json";
import { withFishAllergen } from "@/db/seed";
import { distanceKm, etaMinutes } from "@/domain/eta";
import { ALLERGENS, DIETS, dietAllows, dishProblem, normaliseAllergens, stricterDiet } from "@/domain/food-rules";
import { isOpenNow, isWithinHours } from "@/domain/hours";
import { canCancel, orderStatus, timeline } from "@/domain/order-status";

const NOTHING_STATED = { statedAllergens: [], statedDiet: null };
const ist = (clock: string) => new Date(`2026-12-23T${clock}:00+05:30`);

describe("diet", () => {
  // [veg, veg + jain friendly, egg, nonveg]
  test.each([
    ["jain", [false, true, false, false]],
    ["veg", [true, true, false, false]],
    ["eggetarian", [true, true, true, false]],
    ["nonveg", [true, true, true, true]],
  ] as const)("%s", (diet, expected) => {
    const kinds = [
      { vegType: "veg", jainFriendly: false },
      { vegType: "veg", jainFriendly: true },
      { vegType: "egg", jainFriendly: false },
      { vegType: "nonveg", jainFriendly: false },
    ] as const;
    expect(kinds.map((k) => dietAllows(diet, k))).toEqual(expected);
  });

  it("does not trust a jain_friendly flag on a dish that is not veg", () => {
    expect(dietAllows("jain", { vegType: "egg", jainFriendly: true })).toBe(false);
  });
});

describe("every diet and allergen against all 3,000 dishes", () => {
  const all = dishData.map((d) => ({
    name: d.name,
    vegType: d.veg_type as "veg" | "egg" | "nonveg",
    jainFriendly: d.jain_friendly,
    allergens: withFishAllergen(d.name, d.allergens),
  }));

  test.each(DIETS.flatMap((diet) => ALLERGENS.map((a) => [diet, a] as const)))("%s, no %s", (diet, allergen) => {
    const allowed = all.filter((d) => !dishProblem({ diet, allergens: [allergen] }, NOTHING_STATED, d));
    expect(allowed.length).toBeGreaterThan(0);
    expect(allowed.filter((d) => d.allergens.includes(allergen))).toEqual([]);
    if (diet !== "nonveg") expect(allowed.filter((d) => d.vegType === "nonveg")).toEqual([]);
    if (diet === "veg" || diet === "jain") expect(allowed.filter((d) => d.vegType !== "veg")).toEqual([]);
    if (diet === "jain") expect(allowed.filter((d) => !d.jainFriendly)).toEqual([]);
  });
});

describe("a diet stated for one order", () => {
  const dish = (vegType: "veg" | "egg" | "nonveg", jainFriendly = false) => ({ name: "x", vegType, jainFriendly, allergens: [] });
  const kinds = [dish("veg", true), dish("veg"), dish("egg"), dish("nonveg")];

  // For every profile diet and every stated diet: a dish is allowed only if both allow it.
  test.each(DIETS.flatMap((profile) => DIETS.map((stated) => [profile, stated] as const)))("profile %s, stated %s", (profile, statedDiet) => {
    for (const d of kinds) {
      const allowed = !dishProblem({ diet: profile, allergens: [] }, { statedAllergens: [], statedDiet }, d);
      expect(allowed).toBe(dietAllows(profile, d) && dietAllows(statedDiet, d));
    }
    expect(stricterDiet(profile, statedDiet)).toBe(stricterDiet(statedDiet, profile));
  });
});

describe("allergens", () => {
  const dish = { name: "Chikki", vegType: "veg", jainFriendly: true, allergens: ["peanut"] } as const;
  const food = { ...dish, allergens: [...dish.allergens] };

  it("blocks an allergen from the profile", () => {
    expect(dishProblem({ diet: "veg", allergens: ["peanut"] }, NOTHING_STATED, food)?.code).toBe("ALLERGEN_BLOCKED");
  });

  it("blocks an allergen stated only in the request", () => {
    expect(dishProblem({ diet: "veg", allergens: [] }, { ...NOTHING_STATED, statedAllergens: ["peanut"] }, food)?.code).toBe("ALLERGEN_BLOCKED");
    expect(dishProblem({ diet: "veg", allergens: [] }, NOTHING_STATED, food)).toBeNull();
  });

  test.each([
    [["Peanuts"], ["peanut"]],
    [["milk"], ["dairy"]],
    [["prawns"], ["shellfish"]],
    [["tree nuts"], ["tree_nut"]],
    [["tree-nut"], ["tree_nut"]],
    [["eggs", "egg"], ["egg"]],
    [["nuts"], ["peanut", "tree_nut"]],
    [["seafood"], ["fish", "shellfish"]],
    [[], []],
  ])("reads %j as %j", (input, expected) => {
    expect(normaliseAllergens(input)).toEqual(expected);
  });

  test.each(["kryptonite", "", "constructor"])("rejects %j", (name) => {
    expect(() => normaliseAllergens([name])).toThrow(/not an allergen we track/);
  });

  it("tags Fish Fry with fish and leaves other dishes alone", () => {
    expect(withFishAllergen("Fish Fry (Large)", [])).toEqual(["fish"]);
    expect(withFishAllergen("Prawn Curry", ["shellfish"])).toEqual(["shellfish"]);
  });
});

describe("opening hours in IST", () => {
  test.each([
    ["10:00-23:00", "09:59", false],
    ["10:00-23:00", "10:00", true],
    ["10:00-23:00", "22:59", true],
    ["10:00-23:00", "23:00", false],
    ["10:00-23:00", "02:00", false],
    ["18:00-02:00", "17:59", false],
    ["18:00-02:00", "18:00", true],
    ["18:00-02:00", "23:59", true],
    ["18:00-02:00", "00:00", true],
    ["18:00-02:00", "01:59", true],
    ["18:00-02:00", "02:00", false],
  ])("%s at %s -> %s", (hours, clock, expected) => {
    expect(isWithinHours(hours, ist(clock))).toBe(expected);
  });

  it("stays closed when is_open is false, even within hours", () => {
    expect(isOpenNow({ isOpen: false, openHours: "10:00-23:00" }, ist("13:00"))).toBe(false);
  });
});

describe("ETA", () => {
  const centre = { lat: 12.97, lng: 77.59 };

  it("is the prep time when the restaurant is next door", () => {
    expect(etaMinutes(20, centre, centre)).toBe(20);
  });

  it("adds travel at 25 km/h and rounds up", () => {
    const north = { lat: centre.lat + 0.045, lng: centre.lng };
    expect(distanceKm(centre, north)).toBeCloseTo(5.004, 2);
    expect(etaMinutes(20, centre, north)).toBe(33); // 20 + 12.01
  });
});

describe("order simulator", () => {
  const placedAt = ist("13:00");
  const after = (seconds: number) => new Date(placedAt.getTime() + seconds * 1000);
  const order = { placedAt, cancelledAt: null };

  test.each([
    [0, "PLACED"],
    [44, "PLACED"],
    [45, "ACCEPTED"],
    [149, "ACCEPTED"],
    [150, "PREPARING"],
    [240, "OUT_FOR_DELIVERY"],
    [359, "OUT_FOR_DELIVERY"],
    [360, "DELIVERED"],
    [86400, "DELIVERED"],
  ])("after %i seconds is %s", (seconds, status) => {
    expect(orderStatus(order, after(seconds))).toBe(status);
  });

  it("allows cancelling for at least two minutes, and never once PREPARING", () => {
    expect(canCancel(order, after(120))).toBe(true);
    for (let s = 0; s <= 400; s++) {
      const early = ["PLACED", "ACCEPTED"].includes(orderStatus(order, after(s)));
      expect(canCancel(order, after(s))).toBe(early);
    }
  });

  it("freezes a cancelled order", () => {
    const cancelled = { placedAt, cancelledAt: after(60) };
    expect(orderStatus(cancelled, after(9999))).toBe("CANCELLED");
    expect(timeline(cancelled, after(9999)).map((s) => s.status)).toEqual(["PLACED", "ACCEPTED", "CANCELLED"]);
  });
});
