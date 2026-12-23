import { istMinuteOfDay } from "./hours";

// What people in India like to eat at which time of day. The names are the kinds of
// dish in the dataset. Each row holds until the hour in `until`.
const LATE = { meal: "a late-night bite", dishes: ["Chicken Kathi Roll", "Egg Fried Rice", "Veg Hakka Noodles", "Pav Bhaji", "Masala Dosa", "Chocolate Brownie"] };
export const MEAL_TIMES = [
  { until: 5, ...LATE },
  { until: 12, meal: "breakfast", dishes: ["Idli Sambar", "Masala Dosa", "Rava Upma", "Medu Vada", "Aloo Paratha", "Mysore Masala Dosa"] },
  { until: 16, meal: "lunch", dishes: ["Veg Thali", "Hyderabadi Chicken Biryani", "Veg Dum Biryani", "Chole Bhature", "Dal Makhani", "Grilled Chicken Bowl", "Lemon Rice", "Quinoa Salad"] },
  { until: 19, meal: "an evening snack", dishes: ["Vada Pav", "Pani Puri", "Pav Bhaji", "Chicken Kathi Roll", "Bhel Puri", "Dabeli", "Sprouts Chaat", "Medu Vada"] },
  { until: 23, meal: "dinner", dishes: ["Butter Chicken", "Paneer Butter Masala", "Mutton Biryani", "Kadai Paneer", "Dal Makhani", "Paneer Biryani", "Prawn Curry", "Veg Hakka Noodles"] },
  { until: 24, ...LATE },
];

// `onOffer` is what foodOnOffer returns, so everything suggested is open and safe for the user.
export function suitedToTime(now: Date, onOffer: Map<string, string[]>): { meal: string; dishes: string[] } {
  const hour = istMinuteOfDay(now) / 60;
  const { meal, dishes } = MEAL_TIMES.find((m) => hour < m.until)!;
  const available = new Set([...onOffer.values()].flat());
  return { meal, dishes: dishes.filter((d) => available.has(d)).slice(0, 5) };
}
