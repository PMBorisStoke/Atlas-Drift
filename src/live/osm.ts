import { localAt } from "../geo";
import type { OsmDump, OsmEl } from "./overpass";
import { orient, type XY } from "./geom";

export const WIDTH: Record<string, number> = {
  motorway: 14, trunk: 12, primary: 11, secondary: 10, tertiary: 9, residential: 8.2, unclassified: 6.6,
  living_street: 6, service: 4.4, pedestrian: 6.5, footway: 1.8, path: 1.6, cycleway: 2.2, track: 3,
  steps: 1.8, bridleway: 1.8,
};
export const DRIVE = new Set(["motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service"]);
export const WALKS = new Set(["primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "pedestrian"]);
const SIDEWALK: Record<string, number> = { primary: 2.6, secondary: 2.4, tertiary: 2.3, residential: 2.1, unclassified: 1.9, living_street: 1.8 };

export interface LiveRoad {
  kind: string; name: string; width: number; walk: boolean; sidewalk: number; service: string; oneway: boolean; line: XY[];
}
export interface LiveBuilding {
  id: string; ring: XY[]; holes: XY[][]; h: number | null; n: number | null; cls: string; name?: string; brand?: string;
  colour?: string; roofColour?: string; roofShape?: string; material?: string; shop?: string; amenity?: string; office?: string; cuisine?: string;
}
export interface LiveParsed {
  roads: LiveRoad[];
  buildings: LiveBuilding[];
  lots: XY[][];
  parks: XY[][];
  marks: { kind: string; x: number; z: number }[];
  lamps: [number, number][];
  benches: [number, number][];
  trees: [number, number][];
}

export function parseOsm(dump: OsmDump, lat0: number, lon0: number): LiveParsed {
  const nodes = new Map<number, OsmEl>();
  for (const el of dump.elements) if (el.type === "node") nodes.set(el.id, el);
  const xy = (lat: number, lon: number): XY => {
    const p = localAt(lat, lon, lat0, lon0);
    return [p.x, p.z];
  };
  const lineOf = (w: OsmEl): XY[] => (w.nodes ?? []).map((id) => nodes.get(id)).filter(Boolean).map((n) => xy(n!.lat!, n!.lon!));
  const ringOf = (w: OsmEl): XY[] | null => {
    const pts = lineOf(w);
    if (pts.length < 4) return null;
    if (pts[0][0] !== pts[pts.length - 1][0] || pts[0][1] !== pts[pts.length - 1][1]) pts.push(pts[0]);
    return orient(pts.slice(0, -1));
  };

  const roads: LiveRoad[] = [], buildings: LiveBuilding[] = [], lots: XY[][] = [], parks: XY[][] = [];
  const marks: LiveParsed["marks"] = [], lamps: [number, number][] = [], benches: [number, number][] = [], trees: [number, number][] = [];

  for (const w of dump.elements) {
    if (w.type !== "way") continue;
    const t = w.tags ?? {};
    if (t.highway) {
      const line = lineOf(w);
      if (line.length < 2) continue;
      const kind = t.highway;
      let width = parseLen(t.width) || WIDTH[kind] || 5;
      if (t.lanes && /^\d+$/.test(t.lanes)) width = Math.max(width, Number(t.lanes) * 3.2);
      const sidewalkTag = t.sidewalk;
      let walk = WALKS.has(kind) || ["both", "left", "right", "yes"].includes(sidewalkTag ?? "");
      if (sidewalkTag === "no" || sidewalkTag === "none") walk = false;
      const sw = parseLen(t["sidewalk:width"]) || SIDEWALK[kind] || (walk ? 1.8 : 0);
      roads.push({ kind, name: t.name || "", width, walk, sidewalk: walk ? sw : 0, service: t.service || "", oneway: t.oneway === "yes", line });
    }
    if (t.building && t.building !== "no") {
      const ring = ringOf(w);
      if (ring) buildings.push(buildingFrom( `w${w.id}`, ring, [], t));
    } else if (t.amenity === "fuel") {
      const ring = ringOf(w);
      if (ring) buildings.push(buildingFrom(`w${w.id}`, ring, [], { ...t, building: "roof" }));
    }
    if (t.amenity === "parking") {
      if (["underground", "multi-storey", "rooftop", "sheds", "carports"].includes(t.parking ?? "")) continue;
      const ring = ringOf(w);
      if (ring) lots.push(ring);
    } else if (t.leisure || t.landuse || t.natural === "wood") {
      const ring = ringOf(w);
      if (ring) parks.push(ring);
    }
  }

  const ways = dump.elements.filter((e) => e.type === "way");
  for (const rel of dump.elements) {
    if (rel.type !== "relation") continue;
    const t = rel.tags ?? {};
    if (!t.building || t.building === "no") continue;
    const outers: XY[][] = [], inners: XY[][] = [];
    for (const m of rel.members ?? []) {
      if (m.type !== "way") continue;
      const w = ways.find((x) => x.id === m.ref);
      if (!w) continue;
      const ring = ringOf(w);
      if (!ring) continue;
      (m.role === "inner" ? inners : outers).push(ring);
    }
    for (const ring of outers) buildings.push(buildingFrom(`r${rel.id}`, ring, inners, t));
  }

  for (const n of nodes.values()) {
    const t = n.tags ?? {};
    if (!t || n.lat == null || n.lon == null) continue;
    const [x, z] = xy(n.lat, n.lon);
    const hw = t.highway;
    if (hw === "crossing" || t.crossing) marks.push({ kind: "crossing", x, z });
    else if (hw === "stop" || hw === "give_way" || (t.traffic_sign && /stop/i.test(t.traffic_sign))) marks.push({ kind: "stop", x, z });
    else if (hw === "traffic_signals") marks.push({ kind: "signal", x, z });
    else if (t.traffic_sign) marks.push({ kind: "sign", x, z });
    if (hw === "street_lamp") lamps.push([x, z]);
    if (t.emergency === "fire_hydrant") marks.push({ kind: "hydrant", x, z });
    if (t.amenity === "bench") benches.push([x, z]);
    if (t.natural === "tree") trees.push([x, z]);
  }

  return { roads, buildings, lots, parks, marks, lamps, benches, trees };
}

function parseLen(v?: string): number | null {
  if (!v) return null;
  const n = parseFloat(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function buildingFrom(id: string, ring: XY[], holes: XY[][], t: Record<string, string>): LiveBuilding {
  let cls = t.building || "yes";
  if (t.shop && ["yes", "retail", "commercial"].includes(cls)) cls = "retail";
  if (["restaurant", "cafe", "bar", "fast_food", "bank", "pharmacy"].includes(t.amenity ?? "") && cls === "yes") cls = "commercial";
  if (t.amenity === "place_of_worship" || ["church", "cathedral", "chapel"].includes(cls)) cls = "church";
  if (t.amenity === "school" || cls === "school") cls = "school";
  if (cls === "warehouse" || cls === "industrial") cls = cls;
  if (t.building === "roof" || t.amenity === "fuel") cls = t.building === "roof" ? "roof" : cls;
  return {
    id, ring, holes, h: parseLen(t.height || t["building:height"]),
    n: t["building:levels"] && /^\d+(\.\d+)?$/.test(t["building:levels"]) ? Number(t["building:levels"]) : null,
    cls, name: t.name || t.brand, brand: t.brand, colour: t["building:colour"], roofColour: t["roof:colour"],
    roofShape: (t["roof:shape"] || "").replace("-", "_"), material: t["building:material"],
    shop: t.shop, amenity: t.amenity, office: t.office, cuisine: t.cuisine,
  };
}
