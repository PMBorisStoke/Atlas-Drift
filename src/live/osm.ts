import { localAt } from "../geo";
import type { OsmDump, OsmEl } from "./overpass";
import { centroid, closestOnLine, orient, pointInRing, signedArea, type XY } from "./geom";
import { inferSides, sidewalkWidth, taggedSides } from "./sidewalk";
import { osmCover, type CoverKind } from "./cover";
import { parkingSides, roadWidth } from "./width";
import { classFromOsm, colourHex, materialOf, parseLevels, roofMaterialOf } from "./attrs";

export { roadWidth } from "./width";
export const WIDTH: Record<string, number> = {
  motorway: 13.2, trunk: 11.2, primary: 10.4, secondary: 9.2, tertiary: 7.6, residential: 7.3, unclassified: 6.4,
  living_street: 5.4, service: 4.2, pedestrian: 6.2, footway: 1.8, path: 1.6, cycleway: 2.2, track: 3,
  steps: 1.8, bridleway: 1.8,
};
export const DRIVE = new Set(["motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service"]);
export const WALKS = new Set(["primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "pedestrian"]);

export interface LiveRoad {
  kind: string; name: string; width: number; walk: boolean; sidewalk: number;
  walkLeft: boolean; walkRight: boolean; sidewalkLeft: number; sidewalkRight: number;
  service: string; oneway: boolean; line: XY[]; footway: string;
  lanes: number; markings: boolean; kerb: boolean; separate?: boolean;
  parkLeft?: boolean; parkRight?: boolean; widthTagged?: boolean;
  bridge: boolean; boardwalk: boolean; layer: number;
  surface: string; maxspeed: string; ref: string;
  stepCount?: number; handrail?: boolean;
}
export interface LiveBuilding {
  id: string; ring: XY[]; holes: XY[][]; h: number | null; n: number | null; cls: string; name?: string; brand?: string;
  colour?: string; roofColour?: string; roofShape?: string; material?: string; shop?: string; amenity?: string; office?: string; cuisine?: string;
  roofMaterial?: string; roofLevels?: number | null; roofHeight?: number | null; minH?: number | null; subtype?: string;
  win?: string; storefront?: boolean; part?: boolean; taggedGlass?: boolean; roofTagged?: boolean;
}
export interface LiveParsed {
  roads: LiveRoad[];
  buildings: LiveBuilding[];
  lots: XY[][];
  parks: XY[][];
  marks: { kind: string; x: number; z: number; text?: string }[];
  lamps: [number, number][];
  benches: [number, number][];
  trees: { x: number; z: number; h?: number; species?: string; leaf?: string }[];
  fences: { kind: "rail" | "stone" | "iron"; line: XY[] }[];
  cover: { kind: CoverKind; ring: XY[] }[];
  landmarks: { kind: string; x: number; z: number; h: number; name?: string; form?: string; material?: string; colour?: string }[];
  waters: { kind: string; line: XY[]; width: number }[];
  falls: { x: number; z: number; h: number | null; name?: string }[];
  springs: { kind: "hot_spring" | "geyser"; x: number; z: number; name?: string; r?: number }[];
  shops: { x: number; z: number; name: string }[];
  entrances: { x: number; z: number; count: number }[];
  circles: { x: number; z: number; r?: number }[];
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
  const landmarks: LiveParsed["landmarks"] = [], waters: LiveParsed["waters"] = [], falls: LiveParsed["falls"] = [];
  const springs: LiveParsed["springs"] = [], shops: LiveParsed["shops"] = [], entrances: LiveParsed["entrances"] = [];
  const circles: LiveParsed["circles"] = [];
  const pending: { road: LiveRoad; tags: Record<string, string> }[] = [];

  for (const w of dump.elements) {
    if (w.type !== "way") continue;
    const t = w.tags ?? {};
    if (t.highway) {
      const line = lineOf(w);
      if (line.length < 2) continue;
      const kind = t.highway;
      const width = roadWidth(kind, t);
      const lanes = t.lanes && /^\d+$/.test(t.lanes) ? Number(t.lanes) : 0;
      const road: LiveRoad = {
        kind, name: t.name || "", width, walk: false, sidewalk: 0,
        walkLeft: false, walkRight: false, sidewalkLeft: 0, sidewalkRight: 0,
        service: t.service || "", oneway: t.oneway === "yes", line, footway: t.footway || "",
        lanes, markings: t.lane_markings !== "no" && (lanes >= 2 || ["primary", "secondary", "tertiary"].includes(kind)),
        kerb: t.kerb !== "no" && t.kerb !== "none",
        bridge: t.bridge === "yes" || t.bridge === "true" || t.bridge === "boardwalk",
        boardwalk: t.bridge === "boardwalk" || t.surface === "wood" || t.surface === "boardwalk" || t.footway === "boardwalk",
        layer: Number.isFinite(Number(t.layer)) ? Number(t.layer) : 0,
        surface: t.surface || "", maxspeed: t.maxspeed || "", ref: t.ref || "",
        stepCount: t.step_count && /^\d+$/.test(t.step_count) ? Number(t.step_count) : undefined,
        handrail: t.handrail === "yes" || t.handrail === "left" || t.handrail === "right" || t.handrail === "both",
        parkLeft: parkingSides(t).left, parkRight: parkingSides(t).right,
        widthTagged: !!(t.width || t.lanes),
      };
      roads.push(road);
      pending.push({ road, tags: t });
    }
    if (t.waterway === "river" || t.waterway === "stream" || t.waterway === "canal") {
      const line = lineOf(w);
      if (line.length >= 2) {
        const width = parseLen(t.width) || (t.waterway === "river" ? 12 : t.waterway === "canal" ? 8 : 3.2);
        waters.push({ kind: t.waterway, line, width });
      }
    }
    if (t.waterway === "waterfall") {
      const line = lineOf(w);
      const mid = line[Math.floor(line.length / 2)];
      if (mid) falls.push({ x: mid[0], z: mid[1], h: parseLen(t.height), name: t.name });
    }
    const spring = springKind(t);
    if (spring) {
      const ring = ringOf(w);
      const c = ring ? centroid(ring) : lineOf(w)[0];
      if (c) {
        const r = ring ? Math.max(2.2, Math.min(70, Math.sqrt(Math.abs(signedArea(ring)) / Math.PI))) : undefined;
        springs.push({ kind: spring, x: c[0], z: c[1], name: t.name, r });
      }
    }
    const landmark = landmarkOf(t);
    if (landmark && !t.building) {
      const ring = ringOf(w);
      const c = ring ? centroid(ring) : null;
      if (c) landmarks.push({ ...landmark, x: c[0], z: c[1] });
    }
    if (t.building && t.building !== "no") {
      const ring = ringOf(w);
      if (ring) buildings.push(buildingFrom(`w${w.id}`, ring, [], t));
    } else if (t["building:part"] && t["building:part"] !== "no") {
      const ring = ringOf(w);
      if (ring) buildings.push(buildingFrom(`p${w.id}`, ring, [], t, true));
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
    if (t.natural === "tree_row" || t.natural === "tree_row") {
      const line = lineOf(w);
      const step = 9;
      let along = 0;
      for (let i = 0; i < line.length - 1; i++) {
        const a = line[i], b = line[i + 1];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let d = step - (along % step); d < len; d += step) {
          const t0 = d / (len || 1);
          trees.push({ x: a[0] + (b[0] - a[0]) * t0, z: a[1] + (b[1] - a[1]) * t0, species: t.species || t.genus, leaf: t.leaf_type });
        }
        along += len;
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
    const isPart = !!(t["building:part"] && t["building:part"] !== "no" && (!t.building || t.building === "no"));
    if ((!t.building || t.building === "no") && !isPart) continue;
    const outers: XY[][] = [], inners: XY[][] = [];
    for (const m of rel.members ?? []) {
      if (m.type !== "way") continue;
      const w = ways.find((x) => x.id === m.ref);
      if (!w) continue;
      const ring = ringOf(w);
      if (!ring) continue;
      (m.role === "inner" ? inners : outers).push(ring);
    }
    for (const ring of outers) buildings.push(buildingFrom(isPart ? `q${rel.id}` : `r${rel.id}`, ring, inners, t, isPart));
  }

  attachPois(buildings, nodes, xy);
  replaceOutlinesWithParts(buildings);
  applySidewalks(pending, roads);

  for (const n of nodes.values()) {
    const t = n.tags ?? {};
    if (!t || n.lat == null || n.lon == null) continue;
    const [x, z] = xy(n.lat, n.lon);
    const hw = t.highway;
    if (hw === "turning_circle" || hw === "turning_loop") circles.push({ x, z });
    if (hw === "crossing" || t.crossing) marks.push({ kind: "crossing", x, z });
    else if (hw === "stop" || hw === "give_way" || (t.traffic_sign && /stop/i.test(t.traffic_sign))) marks.push({ kind: "stop", x, z });
    else if (hw === "traffic_signals") marks.push({ kind: "signal", x, z });
    else if (t.traffic_sign) marks.push(signMark(t.traffic_sign, x, z, t));
    if (t.maxspeed && hw !== "stop") marks.push({ kind: "speed", x, z, text: speedText(t.maxspeed) });
    if (hw === "street_lamp") lamps.push([x, z]);
    const landmark = landmarkOf(t);
    if (landmark) landmarks.push({ ...landmark, x, z });
    if (t.waterway === "waterfall") falls.push({ x, z, h: parseLen(t.height), name: t.name });
    const spring = springKind(t);
    if (spring) springs.push({ kind: spring, x, z, name: t.name });
    const stepCount = t.step_count && /^\d+$/.test(t.step_count) ? Number(t.step_count) : 0;
    if (t.entrance && stepCount > 0) entrances.push({ x, z, count: stepCount });
    const shopName = (t.name || t.brand || "").trim();
    if (shopName && (t.shop || t.amenity === "restaurant" || t.amenity === "cafe" || t.amenity === "fast_food" || t.amenity === "bank" || t.amenity === "pharmacy")) {
      shops.push({ x, z, name: shopName });
    }
    if (t.emergency === "fire_hydrant") marks.push({ kind: "hydrant", x, z });
    if (t.amenity === "bench") benches.push([x, z]);
    if (t.natural === "tree") {
      const h = parseLen(t.height);
      trees.push({ x, z, h: h ?? undefined, species: t.species || t.genus || t["species:en"], leaf: t.leaf_type || t.leaf_cycle });
    }
  }

  return { roads, buildings, lots, parks, marks, lamps, benches, trees, fences, cover, landmarks, waters, falls, springs, shops, entrances, circles };
}

function speedText(raw: string): string {
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return raw.toUpperCase().slice(0, 8);
  return String(Math.round(n));
}

function signMark(raw: string, x: number, z: number, tags: Record<string, string>): LiveParsed["marks"][number] {
  const s = raw.toLowerCase();
  if (s.includes("stop")) return { kind: "stop", x, z };
  if (s.includes("give_way") || s.includes("yield")) return { kind: "yield", x, z };
  if (s.includes("maxspeed") || tags.maxspeed) return { kind: "speed", x, z, text: speedText(tags.maxspeed || raw) };
  return { kind: "sign", x, z, text: raw.slice(0, 18) };
}

function landmarkOf(t: Record<string, string>): { kind: string; h: number; name?: string; form?: string; material?: string; colour?: string } | null {
  const art = t.artwork_type || "";
  let kind = "";
  if (t.tourism === "artwork" || art) kind = art === "statue" || art === "sculpture" ? "statue" : "sculpture";
  else if (t.historic === "memorial") kind = "memorial";
  else if (t.historic === "monument" || t.man_made === "obelisk") kind = t.man_made === "obelisk" ? "obelisk" : "monument";
  else if (t.amenity === "fountain") kind = "fountain";
  else if (t.man_made === "tower" && /obelisk|monument/i.test(t.name || "")) kind = "obelisk";
  if (!kind) return null;
  const named = (t.name || "").toLowerCase();
  const h = parseLen(t.height) || (named.includes("flamingo") ? 16 : named.includes("cloud gate") ? 10 : kind === "obelisk" ? 8 : kind === "fountain" ? 2.2 : kind === "statue" ? 3.4 : 4.2);
  const raw = t.colour || t["artwork:colour"];
  const hex = colourHex(raw);
  return { kind, h, name: t.name, form: art || t.memorial || t.monument || undefined, material: t.material, colour: hex ? `#${hex}` : raw };
}

function springKind(t: Record<string, string>): "hot_spring" | "geyser" | null {
  if ((t.natural === "geyser" || t.geyser) && !(/\b(spring|pool)\b/i.test(t.name || "") && !/geyser/i.test(t.name || ""))) return "geyser";
  if (t.natural === "hot_spring" || t.natural === "thermal" || t.water === "hot_spring" || t["spring:type"] === "hot") return "hot_spring";
  if (t.natural === "water" && (/spring|prismatic|geyser/i.test(t.name || "") || t["spring:type"] === "hot")) return "hot_spring";
  return null;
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
    road.separate = tag === "separate";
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
  if (!Number.isFinite(n) || n <= 0) return null;
  return /ft|feet|'/i.test(v) ? n * 0.3048 : n;
}

function buildingFrom(id: string, ring: XY[], holes: XY[][], t: Record<string, string>, part = false): LiveBuilding {
  const colour = colourHex(t["building:colour"] || t["building:facade:colour"] || t["facade:colour"]);
  const roofColour = colourHex(t["roof:colour"]);
  return {
    id, ring, holes, h: parseLen(t.height || t["building:height"]),
    n: parseLevels(t["building:levels"]),
    cls: classFromOsm(t), name: t.name || t.brand, brand: t.brand,
    colour: colour ? `#${colour}` : t["building:colour"] || t["building:facade:colour"],
    roofColour: roofColour ? `#${roofColour}` : t["roof:colour"],
    roofShape: (t["roof:shape"] || "").replace(/-/g, "_"), roofTagged: !!t["roof:shape"], material: materialOf(t),
    taggedGlass: (materialOf(t) || "").toLowerCase().includes("glass"),
    roofMaterial: roofMaterialOf(t), roofLevels: parseLevels(t["roof:levels"]), roofHeight: parseLen(t["roof:height"]),
    minH: parseLen(t.min_height) ?? (parseLevels(t["building:min_level"]) != null ? (parseLevels(t["building:min_level"]) || 0) * 3 : null),
    shop: t.shop, amenity: t.amenity, office: t.office, cuisine: t.cuisine, part,
    storefront: !!(t.shop || ["restaurant", "cafe", "bar", "fast_food", "bank", "pharmacy"].includes(t.amenity ?? "")),
  };
}

function attachPois(buildings: LiveBuilding[], nodes: Map<number, OsmEl>, xy: (lat: number, lon: number) => XY): void {
  for (const n of nodes.values()) {
    const t = n.tags ?? {};
    if (!t || n.lat == null || n.lon == null) continue;
    if (!(t.shop || t.office || ["restaurant", "cafe", "bar", "fast_food", "bank", "pharmacy"].includes(t.amenity ?? ""))) continue;
    const [x, z] = xy(n.lat, n.lon);
    let best: LiveBuilding | null = null, dist = 14;
    for (const b of buildings) {
      if (b.part) continue;
      const c = centroid(b.ring);
      const d = Math.hypot(c[0] - x, c[1] - z);
      if (d < dist && (pointInRing(x, z, b.ring) || d < 8)) { best = b; dist = d; }
    }
    if (!best) continue;
    if (t.shop && !best.shop) best.shop = t.shop;
    if (t.amenity && !best.amenity) best.amenity = t.amenity;
    if (t.office && !best.office) best.office = t.office;
    if (t.cuisine && !best.cuisine) best.cuisine = t.cuisine;
    if ((t.name || t.brand) && !best.name) best.name = t.name || t.brand;
    if (t.brand && !best.brand) best.brand = t.brand;
    best.storefront = true;
    if (best.cls === "yes") best.cls = t.office ? "office" : t.shop ? "retail" : "commercial";
  }
}

function replaceOutlinesWithParts(buildings: LiveBuilding[]): void {
  const parts = buildings.filter((b) => b.part);
  if (!parts.length) return;
  const drop = new Set<LiveBuilding>();
  for (const outline of buildings) {
    if (outline.part) continue;
    const kids = parts.filter((p) => {
      const c = centroid(p.ring);
      return pointInRing(c[0], c[1], outline.ring) || pointInRing(centroid(outline.ring)[0], centroid(outline.ring)[1], p.ring);
    });
    if (!kids.length) continue;
    const cover = kids.reduce((a, p) => a + Math.abs(signedArea(p.ring)), 0);
    if (cover < Math.abs(signedArea(outline.ring)) * 0.35 && kids.length < 2) continue;
    drop.add(outline);
    for (const p of kids) {
      if (!p.cls || p.cls === "yes") p.cls = outline.cls;
      if (!p.material) p.material = outline.material;
      if (outline.taggedGlass) p.taggedGlass = true;
      if (!p.colour) p.colour = outline.colour;
      if (!p.roofColour) p.roofColour = outline.roofColour;
      if (!p.roofMaterial) p.roofMaterial = outline.roofMaterial;
      if (!p.roofShape) p.roofShape = outline.roofShape;
      if (outline.roofTagged) p.roofTagged = true;
      if (!p.shop) p.shop = outline.shop;
      if (!p.amenity) p.amenity = outline.amenity;
      if (!p.office) p.office = outline.office;
      if (!p.name) p.name = outline.name;
      if (!p.brand) p.brand = outline.brand;
      if (outline.storefront) p.storefront = true;
      if (!p.n && outline.n) p.n = outline.n;
    }
  }
  if (!drop.size) return;
  const kept = buildings.filter((b) => !drop.has(b));
  buildings.length = 0;
  buildings.push(...kept);
}
