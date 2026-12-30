/** Per-building attributes from OpenStreetMap, Overture, and occupancy. Real tags win over inference. */

export interface BuildingAttrs {
  id: string;
  cls: string;
  h: number | null;
  n: number | null;
  colour?: string;
  roofColour?: string;
  roofShape?: string;
  roofMaterial?: string;
  roofLevels?: number | null;
  roofHeight?: number | null;
  material?: string;
  shop?: string;
  amenity?: string;
  office?: string;
  cuisine?: string;
  name?: string;
  brand?: string;
  subtype?: string;
  minH?: number | null;
  win?: string;
  storefront?: boolean;
  part?: boolean;
}

const HOUSE = new Set(["house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "cabin", "hut", "farm", "static_caravan"]);
const CIVIC = new Set(["church", "cathedral", "chapel", "mosque", "temple", "synagogue", "school", "university", "kindergarten", "hospital", "civic", "public"]);

export function parseLen(v?: string | number | null): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : null;
  const n = parseFloat(String(v));
  if (!Number.isFinite(n) || n <= 0) return null;
  return /ft|feet|'/i.test(String(v)) ? n * 0.3048 : n;
}

export function parseLevels(v?: string | number | null): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).split(";")[0]);
  return Number.isFinite(n) && n > 0 && n < 200 ? n : null;
}

export function colourHex(c?: string | null): string | undefined {
  if (!c) return undefined;
  const named: Record<string, string> = {
    red: "8a3a32", brown: "6b4a32", grey: "8a8a86", gray: "8a8a86", white: "d8d4cc", black: "2a2a2a",
    beige: "cbbfa8", tan: "c4b496", cream: "e4d8c0", yellow: "d2c07a", orange: "c4783a", pink: "c48a8a",
    silver: "b0b0aa", green: "4a6a48", blue: "3a4a6a",
  };
  const s = c.trim().toLowerCase();
  if (named[s]) return named[s];
  if (/^#[0-9a-f]{6}$/.test(s)) return s.slice(1);
  if (/^[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return s.slice(1).split("").map((ch) => ch + ch).join("");
  return undefined;
}

export function classFromOsm(t: Record<string, string>): string {
  let cls = t.building && t.building !== "yes" ? t.building : t["building:part"] && t["building:part"] !== "yes" ? t["building:part"] : (t.building || "yes");
  if (t.shop && ["yes", "retail", "commercial", "kiosk"].includes(cls)) cls = "retail";
  if (["restaurant", "cafe", "bar", "fast_food", "bank", "pharmacy", "marketplace"].includes(t.amenity ?? "") && (cls === "yes" || cls === "commercial")) cls = "commercial";
  if (t.amenity === "place_of_worship" || ["church", "cathedral", "chapel", "mosque", "temple", "synagogue"].includes(cls)) cls = "church";
  if (t.amenity === "school" || t.amenity === "university" || t.amenity === "college" || ["school", "university", "kindergarten"].includes(cls)) cls = "school";
  if (t.office && (cls === "yes" || cls === "commercial")) cls = "office";
  if (t.tourism === "hotel" || t.tourism === "motel" || cls === "hotel") cls = "hotel";
  if (cls === "apartments" || cls === "dormitory" || cls === "residential" && (parseLevels(t["building:levels"]) ?? 0) >= 3) cls = cls === "residential" ? "apartments" : cls;
  if (cls === "warehouse") cls = "warehouse";
  if (cls === "industrial" || cls === "manufacture" || cls === "factory") cls = "industrial";
  if (t.building === "roof" || t.amenity === "fuel") cls = t.building === "roof" ? "roof" : cls;
  return cls;
}

export function classFromOverture(cls?: string | null, subtype?: string | null): string | null {
  const c = (cls || "").toLowerCase();
  const s = (subtype || "").toLowerCase();
  if (["house", "detached", "bungalow", "terrace", "semidetached_house"].includes(c)) return "house";
  if (c === "apartments" || c === "dormitory") return "apartments";
  if (["retail", "supermarket", "kiosk"].includes(c)) return "retail";
  if (c === "office" || c === "commercial") return c === "office" ? "office" : "commercial";
  if (c === "hotel") return "hotel";
  if (["warehouse", "industrial"].includes(c)) return c;
  if (["school", "university", "college", "kindergarten"].includes(c) || s === "education") return "school";
  if (["church", "cathedral", "chapel", "mosque", "temple", "synagogue"].includes(c) || s === "religious") return "church";
  if (c === "hospital" || s === "medical") return "commercial";
  if (s === "residential") return c === "apartments" ? "apartments" : "house";
  if (s === "commercial") return "commercial";
  if (s === "industrial") return "industrial";
  if (s === "agricultural" || s === "outbuilding") return "shed";
  if (c) return c;
  if (s) return s;
  return null;
}

export function materialOf(t: Record<string, string>): string | undefined {
  return t["building:material"] || t["building:facade:material"] || t["facade:material"] || t.material || undefined;
}

export function roofMaterialOf(t: Record<string, string>): string | undefined {
  return t["roof:material"] || undefined;
}

export function isStorefront(b: { shop?: string; amenity?: string; office?: string; cls?: string; storefront?: boolean }): boolean {
  if (b.storefront) return true;
  if (b.shop) return true;
  if (["restaurant", "cafe", "bar", "fast_food", "bank", "pharmacy", "marketplace"].includes(b.amenity ?? "")) return true;
  return ["retail", "commercial"].includes(b.cls ?? "");
}

export function houseClass(cls: string): boolean {
  return HOUSE.has(cls);
}

export function civicClass(cls: string): boolean {
  return CIVIC.has(cls);
}

/** Fill only missing fields. Surroundings decide untyped buildings. */
export function inferMissing(b: BuildingAttrs, area: number, near: { commercial: number; industrial: number; houses: number }, regionMat: string, regionRoof: string, adobe = false): void {
  const h = b.h || ((b.n || 0) * 3.1) || 0;
  if (!b.cls || b.cls === "yes") {
    if (b.shop || b.amenity || b.office) b.cls = b.office ? "office" : b.shop ? "retail" : "commercial";
    else if (near.industrial >= 2 && area > 280) b.cls = "industrial";
    else if (near.commercial >= 2 && (area > 160 || h >= 8 || (b.n ?? 0) >= 3)) b.cls = area > 420 || h >= 14 ? "commercial" : "retail";
    else if ((b.n ?? 0) >= 4 || h >= 13 || ((b.n ?? 0) >= 3 && area > 320)) b.cls = "apartments";
    else if (area >= 700 && h >= 7) b.cls = "commercial";
    else if (area < 70) b.cls = "shed";
    else b.cls = "house";
  }
  if (!b.material) b.material = inferMaterial(b, area, h, regionMat, adobe);
  if (!b.roofShape) b.roofShape = inferRoof(b, area, h, regionRoof);
  if (!b.win) b.win = inferWindows(b, h, adobe);
  if (b.storefront == null) b.storefront = isStorefront(b);
}

export function inferMaterial(b: BuildingAttrs, area: number, h: number, regionMat: string, adobe = false): string {
  const cls = b.cls || "yes";
  if (b.material) return b.material;
  if (cls === "industrial" || cls === "warehouse") return h >= 8 || area > 600 ? "metal" : "concrete";
  if (adobe) return plasterWall(cls, regionMat);
  if (cls === "office" || cls === "hotel" || (h >= 18 && !houseClass(cls))) return "glass";
  if (cls === "commercial" || cls === "retail" || cls === "supermarket") return h >= 12 ? "glass" : regionMat === "wood" ? "stucco" : regionMat === "stucco" ? "stucco" : regionMat === "adobe" ? "stucco" : "brick";
  if (cls === "apartments") return h >= 16 ? "concrete" : regionMat === "wood" ? "brick" : regionMat;
  if (cls === "church" || cls === "school") return regionMat === "wood" ? "brick" : regionMat === "stucco" ? "stucco" : "stone";
  if (cls === "shed" || cls === "garage" || cls === "garages" || cls === "roof") return "metal";
  return regionMat;
}

function plasterWall(cls: string, regionMat: string): string {
  if (cls === "shed" || cls === "garage" || cls === "garages" || cls === "roof") return "metal";
  if (cls === "industrial" || cls === "warehouse") return "stucco";
  return regionMat === "adobe" ? "adobe" : "stucco";
}

export function inferRoof(b: BuildingAttrs, area: number, h: number, regionRoof: string): string {
  if (b.roofShape) return b.roofShape;
  const cls = b.cls || "yes";
  if (["commercial", "retail", "apartments", "industrial", "warehouse", "office", "hotel", "school", "roof"].includes(cls) || b.shop || b.office) return "flat";
  if (cls === "church") return "gabled";
  if (["house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "yes", ""].includes(cls) && (b.n ?? 0) < 3 && h < 12 && area < 700) {
    return regionRoof === "flat" ? "hip" : regionRoof;
  }
  if ((b.n ?? 0) >= 3 || h >= 9.5 || area >= 320) return "flat";
  return regionRoof;
}

export function inferWindows(b: BuildingAttrs, h: number, adobe = false): string {
  const mat = (b.material || "").toLowerCase();
  if (mat.includes("glass")) return "curtain";
  if (adobe) {
    if (isStorefront(b)) return "shop";
    if (b.cls === "industrial" || b.cls === "warehouse") return "sparse";
    return "sash";
  }
  if (b.cls === "office" || h >= 18) return "curtain";
  if (b.cls === "apartments" || b.cls === "hotel" || h >= 11) return "ribbon";
  if (isStorefront(b)) return "shop";
  if (b.cls === "industrial" || b.cls === "warehouse") return "sparse";
  return "sash";
}

export function surroundings(buildings: { ring: [number, number][]; cls: string; shop?: string; office?: string; amenity?: string }[], i: number): { commercial: number; industrial: number; houses: number } {
  const me = buildings[i];
  const c = centroid(me.ring);
  let commercial = 0, industrial = 0, houses = 0;
  for (let j = 0; j < buildings.length; j++) {
    if (j === i) continue;
    const o = buildings[j];
    const d = Math.hypot(centroid(o.ring)[0] - c[0], centroid(o.ring)[1] - c[1]);
    if (d > 55) continue;
    if (o.shop || o.office || ["commercial", "retail", "office", "hotel"].includes(o.cls) || ["restaurant", "cafe", "bank"].includes(o.amenity ?? "")) commercial++;
    else if (["industrial", "warehouse"].includes(o.cls)) industrial++;
    else if (houseClass(o.cls) || o.cls === "yes") houses++;
  }
  return { commercial, industrial, houses };
}

function centroid(ring: [number, number][]): [number, number] {
  let x = 0, z = 0;
  for (const p of ring) { x += p[0]; z += p[1]; }
  return [x / ring.length, z / ring.length];
}

export function realAttrCount(b: BuildingAttrs): number {
  let n = 0;
  if (b.material) n++;
  if (b.colour) n++;
  if (b.roofMaterial) n++;
  if (b.roofColour) n++;
  if (b.roofShape) n++;
  if (b.roofLevels) n++;
  if (b.n) n++;
  if (b.h) n++;
  if (b.cls && b.cls !== "yes") n++;
  if (b.shop || b.amenity || b.office) n++;
  if (b.subtype) n++;
  if (b.part) n++;
  return n;
}
