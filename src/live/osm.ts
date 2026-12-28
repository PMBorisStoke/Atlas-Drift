import { localAt } from "../geo";
import type { OsmDump, OsmEl } from "./overpass";
import { closestOnLine, orient, type XY } from "./geom";
import { inferSides, sidewalkWidth, taggedSides } from "./sidewalk";
import { osmCover, type CoverKind } from "./cover";

export const WIDTH: Record<string, number> = {
  motorway: 14, trunk: 12, primary: 11, secondary: 10, tertiary: 9, residential: 8.2, unclassified: 6.6,
  living_street: 6, service: 4.4, pedestrian: 6.5, footway: 1.8, path: 1.6, cycleway: 2.2, track: 3,
  steps: 1.8, bridleway: 1.8,
};
export const DRIVE = new Set(["motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service"]);
export const WALKS = new Set(["primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "pedestrian"]);

export interface LiveRoad {
  kind: string; name: string; width: number; walk: boolean; sidewalk: number;
  walkLeft: boolean; walkRight: boolean; sidewalkLeft: number; sidewalkRight: number;
  service: string; oneway: boolean; line: XY[]; footway: string;
  lanes: number; markings: boolean; kerb: boolean;
  bridge: boolean; layer: number;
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
  trees: { x: number; z: number; h?: number; species?: string; leaf?: string }[];
  fences: { kind: "rail" | "stone" | "iron"; line: XY[] }[];
  cover: { kind: CoverKind; ring: XY[] }[];
}

export function parseOsm(dump: OsmDump, lat0: number, lon0: number): LiveParsed {
  const nodes = new Map<number, OsmEl>();
  for (const el of dump.elements) if (el.type === "node") nodes.set(el.id, el);
  const xy = (lat: number, lon: number): XY => {
    const p = localAt(lat, lon, lat0, lon0);
    return [p.x, p.z];
  };
  const lineOf = (w: OsmEl): XY[] => {
    if (w.geometry?.length) return w.geometry.map((g) => xy(g.lat, g.lon));
    return (w.nodes ?? []).map((id) => nodes.get(id)).filter(Boolean).map((n) => xy(n!.lat!, n!.lon!));
  };
  const ringOf = (w: OsmEl): XY[] | null => {
    const pts = lineOf(w);
    if (pts.length < 4) return null;
    if (pts[0][0] !== pts[pts.length - 1][0] || pts[0][1] !== pts[pts.length - 1][1]) pts.push(pts[0]);
    return orient(pts.slice(0, -1));
  };

  const roads: LiveRoad[] = [], buildings: LiveBuilding[] = [], lots: XY[][] = [], parks: XY[][] = [];
  const marks: LiveParsed["marks"] = [], lamps: [number, number][] = [], benches: [number, number][] = [];
  const trees: LiveParsed["trees"] = [], fences: LiveParsed["fences"] = [], cover: LiveParsed["cover"] = [];
  const pending: { road: LiveRoad; tags: Record<string, string> }[] = [];

  for (const w of dump.elements) {
    if (w.type !== "way") continue;
    const t = w.tags ?? {};
    if (t.highway) {
      const line = lineOf(w);
      if (line.length < 2) continue;
      const kind = t.highway;
      let width = parseLen(t.width) || WIDTH[kind] || 5;
      if (t.lanes && /^\d+$/.test(t.lanes)) width = Math.max(width, Number(t.lanes) * 3.2);
      width = Math.min(width, kind === "motorway" || kind === "trunk" ? 16 : 14);
      if (t.service === "driveway") width = Math.min(width, 3.1);
      const lanes = t.lanes && /^\d+$/.test(t.lanes) ? Number(t.lanes) : 0;
      const road: LiveRoad = {
        kind, name: t.name || "", width, walk: false, sidewalk: 0,
        walkLeft: false, walkRight: false, sidewalkLeft: 0, sidewalkRight: 0,
        service: t.service || "", oneway: t.oneway === "yes", line, footway: t.footway || "",
        lanes, markings: t.lane_markings !== "no" && (lanes >= 2 || ["primary", "secondary", "tertiary"].includes(kind)),
        kerb: t.kerb !== "no" && t.kerb !== "none",
        bridge: t.bridge === "yes" || t.bridge === "true",
        layer: Number.isFinite(Number(t.layer)) ? Number(t.layer) : 0,
      };
      roads.push(road);
      pending.push({ road, tags: t });
    }
    if (t.building && t.building !== "no") {
      const ring = ringOf(w);
      if (ring) buildings.push(buildingFrom(`w${w.id}`, ring, [], t));
    } else if (t.amenity === "fuel") {
      const ring = ringOf(w);
      if (ring) buildings.push(buildingFrom(`w${w.id}`, ring, [], { ...t, building: "roof" }));
    }
    if (t.amenity === "parking") {
      if (["underground", "multi-storey", "rooftop", "sheds", "carports"].includes(t.parking ?? "")) continue;
      const ring = ringOf(w);
      if (ring) lots.push(ring);
    } else if (t.leisure || t.landuse || t.natural) {
      const ring = ringOf(w);
      if (ring) {
        const kind = osmCover(t);
        if (kind) cover.push({ kind, ring });
        if (t.leisure || t.landuse === "forest" || t.natural === "wood" || t.landuse === "grass") parks.push(ring);
      }
    }
    if (t.barrier && ["fence", "wall", "retaining_wall", "city_wall", "hedge"].includes(t.barrier)) {
      const line = lineOf(w);
      if (line.length >= 2) {
        const kind = t.barrier === "wall" || t.barrier === "retaining_wall" || t.barrier === "city_wall" ? "stone"
          : t.material === "metal" || t.material === "iron" || t.barrier === "fence" && t.fence_type === "bars" ? "iron" : "rail";
        fences.push({ kind, line });
      }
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

  applySidewalks(pending, roads);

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
    if (t.natural === "tree") {
      const h = parseLen(t.height);
      trees.push({ x, z, h: h ?? undefined, species: t.species || t.genus || t["species:en"], leaf: t.leaf_type || t.leaf_cycle });
    }
  }

  return { roads, buildings, lots, parks, marks, lamps, benches, trees, fences, cover };
}

function applySidewalks(pending: { road: LiveRoad; tags: Record<string, string> }[], roads: LiveRoad[]): void {
  const mapped = roads.filter((r) => r.kind === "footway" && (r.footway === "sidewalk" || (!r.name && r.footway !== "crossing")));
  const named = new Map<string, { left: boolean; right: boolean }>();
  for (const { road, tags } of pending) {
    const tag = taggedSides(tags);
    if (tag === "unknown" || tag === "separate" || tag === "none") continue;
    if (!road.name) continue;
    const prev = named.get(road.name) ?? { left: false, right: false };
    named.set(road.name, { left: prev.left || tag.left, right: prev.right || tag.right });
  }
  const evidence = roads.filter((r) => {
    const tag = taggedSides(pending.find((p) => p.road === r)?.tags ?? {});
    return tag !== "unknown" && tag !== "none" && tag !== "separate";
  });

  for (const { road, tags } of pending) {
    if (!DRIVE.has(road.kind) && road.kind !== "pedestrian") continue;
    const width = sidewalkWidth(road.kind, tags["sidewalk:width"] || tags["sidewalk:both:width"] || tags["sidewalk:left:width"] || tags["sidewalk:right:width"]);
    const tag = taggedSides(tags);
    let left = false, right = false;
    if (tag === "none" || tag === "separate") {
      left = right = false;
    } else if (tag !== "unknown") {
      left = tag.left; right = tag.right;
    } else {
      const mappedSides = mappedSidesOf(road, mapped);
      const namedSides = road.name ? named.get(road.name) ?? null : null;
      const urbanHits = urbanEvidence(road, evidence, mapped);
      const inf = inferSides(road.kind, mappedSides, namedSides, urbanHits);
      left = inf.left; right = inf.right;
    }
    road.walkLeft = left; road.walkRight = right;
    road.sidewalkLeft = left ? width : 0;
    road.sidewalkRight = right ? width : 0;
    road.walk = left || right;
    road.sidewalk = road.walk ? width : 0;
  }
}

function mappedSidesOf(road: LiveRoad, mapped: LiveRoad[]): { left: boolean; right: boolean } {
  let left = 0, right = 0, n = 0;
  for (let i = 0; i < road.line.length - 1; i++) {
    const a = road.line[i], b = road.line[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    const nx = -dz / L, nz = dx / L;
    n++;
    for (const m of mapped) {
      const hit = closestOnLine(mx, mz, m.line);
      if (hit.d > road.width / 2 + 6.5 || hit.d < road.width / 2 - 0.4) continue;
      const side = (hit.x - mx) * nx + (hit.z - mz) * nz;
      if (side > 0.4) left++;
      else if (side < -0.4) right++;
    }
  }
  return { left: n > 0 && left / n >= 0.35, right: n > 0 && right / n >= 0.35 };
}

function urbanEvidence(road: LiveRoad, tagged: LiveRoad[], mapped: LiveRoad[]): number {
  const mid = road.line[Math.floor(road.line.length / 2)];
  let n = 0;
  for (const r of tagged) {
    if (r === road) continue;
    if (closestOnLine(mid[0], mid[1], r.line).d < 120) n++;
  }
  for (const r of mapped) if (closestOnLine(mid[0], mid[1], r.line).d < 120) n++;
  return n;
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
