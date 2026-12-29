/** FEMA USA Structures occupancy classes. OSM usage tags stay in front. */

export interface OccupancyLook {
  cls: string;
  shop?: string;
  amenity?: string;
  office?: string;
  storefront?: boolean;
}

export function occupancyLook(occ?: string | null, prim?: string | null): OccupancyLook {
  const o = String(occ ?? "").toLowerCase();
  const p = String(prim ?? "").toLowerCase();
  const t = `${o} ${p}`;
  if (!t.trim() || t.includes("unclassified")) return { cls: "yes" };
  if (o.includes("industrial") || t.includes("warehouse") || t.includes("manufactur")) return { cls: "industrial" };
  if (o.includes("education") || t.includes("school") || t.includes("college") || t.includes("university")) return { cls: "school" };
  if (o.includes("assembly") || t.includes("church") || t.includes("worship")) return { cls: t.includes("church") || t.includes("worship") ? "church" : "civic" };
  if (o.includes("government") || t.includes("emergency")) return { cls: "civic" };
  if (t.includes("multi") || t.includes("apartment")) return { cls: "apartments" };
  if (t.includes("lodging") || t.includes("hotel") || t.includes("motel")) return { cls: "hotel" };
  if (o.includes("residential") || t.includes("dwelling") || t.includes("mobile")) return { cls: "house" };
  if (t.includes("restaurant") || t.includes("food")) return { cls: "commercial", amenity: "restaurant", storefront: true };
  if (t.includes("retail") || t.includes("wholesale")) return { cls: "retail", shop: "yes", storefront: true };
  if (t.includes("professional") || t.includes("office") || t.includes("clinic") || t.includes("medical")) return { cls: "office", office: "yes" };
  if (t.includes("parking")) return { cls: "commercial" };
  if (o.includes("commercial") || t.includes("entertainment") || t.includes("theater") || t.includes("theatre")) return { cls: "commercial", storefront: true };
  if (o.includes("agriculture")) return { cls: "farm" };
  return { cls: "yes" };
}
