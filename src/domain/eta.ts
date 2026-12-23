type Point = { lat: number; lng: number };

const SPEED_KMH = 25;
const EARTH_RADIUS_KM = 6371;

// Straight-line distance over the earth's surface (haversine formula).
export function distanceKm(a: Point, b: Point): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

// Rounded up, so we never promise a faster delivery than we calculated.
export function etaMinutes(prepMinutes: number, from: Point, to: Point): number {
  return Math.ceil(prepMinutes + (distanceKm(from, to) / SPEED_KMH) * 60);
}
