import type { z } from "zod";
import type { cartOutput, menuOutput, orderOutput, placeOrderOutput, previewOutput, searchOutput } from "@/domain/outputs";

export type Cart = z.infer<typeof cartOutput>;
export type Preview = z.infer<typeof previewOutput>;
export type Order = z.infer<typeof orderOutput>;
export type Placed = z.infer<typeof placeOrderOutput>;
export type SearchResult = z.infer<typeof searchOutput>;
export type Menu = z.infer<typeof menuOutput>;

export type Profile = {
  email: string | null;
  diet: string;
  allergens: string[];
  city: string;
  address: string;
  budget: number | null;
};
