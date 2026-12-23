import type { Cart, Dish, User } from "@/db/schema";
import { DomainError, type Problem } from "./errors";

export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
export type Diet = (typeof DIETS)[number];

export const ALLERGENS = [
  "gluten",
  "dairy",
  "egg",
  "soy",
  "peanut",
  "tree_nut",
  "shellfish",
  "fish",
] as const;
export type Allergen = (typeof ALLERGENS)[number];

// What people say -> what the dataset calls it. A vague word maps to every
// allergen it could mean, so we block too much rather than too little.
const ALIASES: Record<string, Allergen[]> = {
  wheat: ["gluten"],
  milk: ["dairy"],
  lactose: ["dairy"],
  soya: ["soy"],
  soybean: ["soy"],
  groundnut: ["peanut"],
  nut: ["peanut", "tree_nut"],
  cashew: ["tree_nut"],
  almond: ["tree_nut"],
  walnut: ["tree_nut"],
  pistachio: ["tree_nut"],
  prawn: ["shellfish"],
  shrimp: ["shellfish"],
  crab: ["shellfish"],
  lobster: ["shellfish"],
  crustacean: ["shellfish"],
  seafood: ["shellfish", "fish"],
};

// Unknown names are rejected: silently ignoring an allergy would be unsafe.
export function normaliseAllergens(names: string[]): Allergen[] {
  const found = new Set<Allergen>();
  for (const name of names) {
    const word = name.trim().toLowerCase().replace(/[\s-]+/g, "_");
    const candidates = [word, word.replace(/s$/, "")];
    const known = ALLERGENS.find((a) => candidates.includes(a));
    const alias = candidates.map((c) => (Object.hasOwn(ALIASES, c) ? ALIASES[c] : null)).find(Boolean);
    const matches = known ? [known] : alias;
    if (!matches) {
      throw new DomainError(
        "UNKNOWN_ALLERGEN",
        `"${name}" is not an allergen we track. We track: ${ALLERGENS.join(", ")}.`,
      );
    }
    matches.forEach((m) => found.add(m));
  }
  return [...found].sort();
}

export function dietAllows(diet: Diet, dish: Pick<Dish, "vegType" | "jainFriendly">): boolean {
  switch (diet) {
    case "jain":
      return dish.vegType === "veg" && dish.jainFriendly;
    case "veg":
      return dish.vegType === "veg";
    case "eggetarian":
      return dish.vegType !== "nonveg";
    case "nonveg":
      return true;
  }
}

// Every diet allows less than the one after it, so of two diets one is always stricter.
const STRICTEST_FIRST: Diet[] = ["jain", "veg", "eggetarian", "nonveg"];
export const stricterDiet = (a: Diet, b: Diet): Diet => STRICTEST_FIRST.find((d) => d === a || d === b)!;

// What the user stated for this order, on top of the profile. It is kept on the cart.
export type Stated = Pick<Cart, "statedAllergens" | "statedDiet">;

// The one place that decides if a person may eat a dish. Search, menu, cart,
// preview and place all call it.
export function dishProblem(
  user: Pick<User, "diet" | "allergens">,
  stated: Stated,
  dish: Pick<Dish, "name" | "vegType" | "jainFriendly" | "allergens">,
): Problem | null {
  const avoid = new Set([...user.allergens, ...stated.statedAllergens]);
  const hits = dish.allergens.filter((a) => avoid.has(a));
  if (hits.length > 0) {
    return { code: "ALLERGEN_BLOCKED", message: `${dish.name} contains ${hits.join(" and ")}.` };
  }
  const diet = stricterDiet(user.diet, stated.statedDiet ?? user.diet);
  if (!dietAllows(diet, dish)) {
    return { code: "DIET_BLOCKED", message: `${dish.name} does not fit a ${diet} diet.` };
  }
  return null;
}
