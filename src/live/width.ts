/** Carriageway width from class, lane count, and a tagged width. */

const DEFAULT: Record<string, number> = {
  motorway: 13.2, trunk: 11.2, primary: 10.4, secondary: 9.2, tertiary: 7.6, residential: 7.3, unclassified: 6.4,
  living_street: 5.4, service: 4.2, pedestrian: 6.2, footway: 1.8, path: 1.6, cycleway: 2.2, track: 3,
  steps: 1.8, bridleway: 1.8,
};
const CAP: Record<string, number> = {
  motorway: 16, trunk: 14, primary: 13.2, secondary: 11.4, tertiary: 9.4, residential: 8.4, unclassified: 7.4,
  living_street: 6.2, service: 5.2, pedestrian: 7.2,
};
const FLOOR: Record<string, number> = {
  motorway: 9.5, trunk: 8, primary: 6.6, secondary: 6.2, tertiary: 5.4, residential: 5.2, unclassified: 4.8,
  living_street: 4, service: 3.1, pedestrian: 3.2,
};

export function parseRoadLen(v?: string): number | null {
  if (!v) return null;
  const n = parseFloat(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (/ft|feet|'/i.test(v)) return n * 0.3048;
  // A bare number above a city street is almost always feet.
  if (n > 22) return n * 0.3048;
  return n;
}

export function roadWidth(kind: string, tags: Record<string, string> = {}): number {
  if (tags.service === "driveway") return 3.1;
  const tagged = parseRoadLen(tags.width);
  const lanes = tags.lanes && /^\d+(?:\.\d+)?$/.test(tags.lanes) ? Math.round(Number(tags.lanes)) : 0;
  const oneway = tags.oneway === "yes" || tags.oneway === "1" || tags.oneway === "-1";
  let width = tagged ?? DEFAULT[kind] ?? 5;
  if (!tagged && lanes > 0) {
    const n = !oneway && lanes === 1 && kind !== "service" && kind !== "living_street" ? 2 : lanes;
    width = n * 3.15 + (oneway ? 0.65 : 0.95);
  }
  const cap = CAP[kind] ?? 12;
  const floor = FLOOR[kind] ?? 2.4;
  return Math.max(floor, Math.min(cap, width));
}
