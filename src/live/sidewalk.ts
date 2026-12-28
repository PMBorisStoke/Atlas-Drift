/** Sidewalk presence from OSM tags and nearby evidence. Never invent a sidewalk on an untagged rural road. */

export type TaggedSides = { left: boolean; right: boolean } | "none" | "separate" | "unknown";

const NO = new Set(["no", "none"]);
const URBAN = new Set(["primary", "secondary", "tertiary"]);

export function taggedSides(t: Record<string, string>): TaggedSides {
  const sidewalk = t.sidewalk;
  const both = t["sidewalk:both"];
  const leftTag = t["sidewalk:left"];
  const rightTag = t["sidewalk:right"];
  if (sidewalk === "separate" || both === "separate") return "separate";
  if ((sidewalk === "no" || sidewalk === "none") && !leftTag && !rightTag && !both) return "none";

  let left = false, right = false, known = false;
  if (sidewalk === "both" || sidewalk === "yes") { left = right = true; known = true; }
  else if (sidewalk === "left") { left = true; known = true; }
  else if (sidewalk === "right") { right = true; known = true; }
  else if (sidewalk && NO.has(sidewalk)) { known = true; }

  if (both) {
    known = true;
    if (!NO.has(both) && both !== "separate") left = right = true;
    else if (NO.has(both)) { left = false; right = false; }
  }
  if (leftTag) { known = true; left = !NO.has(leftTag); }
  if (rightTag) { known = true; right = !NO.has(rightTag); }

  if (!known) return "unknown";
  if (!left && !right) return "none";
  return { left, right };
}

export function sidewalkWidth(kind: string, tagged?: string): number {
  if (tagged) {
    const n = parseFloat(tagged);
    if (Number.isFinite(n) && n > 0.4) return Math.min(3.2, n);
  }
  if (kind === "primary") return 2.4;
  if (kind === "secondary") return 2.2;
  if (kind === "tertiary") return 2.0;
  if (kind === "residential") return 1.8;
  if (kind === "unclassified") return 1.7;
  if (kind === "living_street") return 1.6;
  return 1.6;
}

/**
 * Untagged roads stay without generated sidewalks unless evidence says otherwise:
 * - a mapped sidewalk way runs along that side
 * - another segment of the same named street is tagged
 * - dense urban context: primary/secondary/tertiary with several tagged or mapped sidewalks nearby
 * Residential, unclassified, service, track, hillside and rural roads without that evidence get none.
 */
export function inferSides(
  kind: string,
  mapped: { left: boolean; right: boolean },
  named: { left: boolean; right: boolean } | null,
  urbanHits: number,
): { left: boolean; right: boolean } {
  if (mapped.left || mapped.right) return mapped;
  if (named && (named.left || named.right)) return named;
  if (URBAN.has(kind) && urbanHits >= 3) return { left: true, right: true };
  return { left: false, right: false };
}
