import type { Restaurant } from "@/db/schema";

const IST_OFFSET_MINUTES = 330; // India is UTC+5:30 all year.
const DAY = 24 * 60;

export function istMinuteOfDay(now: Date): number {
  return (now.getUTCHours() * 60 + now.getUTCMinutes() + IST_OFFSET_MINUTES) % DAY;
}

function toMinutes(clock: string): number {
  const [hours, minutes] = clock.split(":").map(Number);
  return hours * 60 + minutes;
}

// Opening time counts as open, closing time as closed.
export function isWithinHours(openHours: string, now: Date): boolean {
  const [opens, closes] = openHours.split("-").map(toMinutes);
  const minute = istMinuteOfDay(now);
  if (opens <= closes) return minute >= opens && minute < closes;
  return minute >= opens || minute < closes; // e.g. 18:00-02:00 passes midnight
}

export function isOpenNow(r: Pick<Restaurant, "isOpen" | "openHours">, now: Date): boolean {
  return r.isOpen && isWithinHours(r.openHours, now);
}
