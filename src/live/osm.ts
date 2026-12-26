import { request } from "./net";
import { readCache, writeCache } from "./cache";
import { toLocal, type Origin } from "./frame";

export interface Road { id: string; kind: string; name: string; width: number; walk: boolean; bridge: boolean; layer: number; pts: [number, number][] }
export interface Building { id: string; tags: Record<string, string>; ring: [number, number][] }
export interface Area { kind: "water" | "park" | "wood"; ring: [number, number][] }
export interface Fence { kind: "rail" | "stone" | "iron"; pts: [number, number][] }
export interface Mark { kind: "stop" | "signal" | "crossing" | "hydrant" | "mailbox"; x: number; z: number }
export interface OsmMap {
  roads: Road[];
  buildings: Building[];
  areas: Area[];
  fences: Fence[];
  trees: [number, number][];
  lamps: [number, number][];
  benches: [number, number][];
  marks: Mark[];
}

const WIDTH: Record<string, number> = {
  motorway: 14, trunk: 12, primary: 11, secondary: 10, tertiary: 9, residential: 8, unclassified: 6.6,
  living_street: 6, service: 4.4, pedestrian: 6.5, footway: 1.8, path: 1.6, cycleway: 2.2, track: 3, steps: 1.8, bridleway: 1.8,
};
const WALKS = new Set(["primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "pedestrian"]);

const OVERPASS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.osm.ch/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const cache = new Map<string, Promise<OsmMap>>();

export function loadOsm(south: number, west: number, north: number, east: number, origin: Origin): Promise<OsmMap> {
  const key = [south, west, north, east].map((v) => v.toFixed(5)).join(",");
  let hit = cache.get(key);
  if (!hit) {
    hit = fetchOsm(south, west, north, east).then((raw) => project(raw, origin)).catch((e) => { cache.delete(key); throw e; });
    cache.set(key, hit);
  }
  return hit;
}

interface Raw {
  roads: { id: string; tags: Record<string, string>; ll: [number, number][] }[];
  buildings: { id: string; tags: Record<string, string>; ll: [number, number][] }[];
  areas: { kind: Area["kind"]; ll: [number, number][] }[];
  fences: { kind: Fence["kind"]; ll: [number, number][] }[];
  trees: [number, number][];
  lamps: [number, number][];
  benches: [number, number][];
  marks: { kind: Mark["kind"]; ll: [number, number] }[];
}

async function fetchOsm(south: number, west: number, north: number, east: number): Promise<Raw> {
  const key = `osm:${[south, west, north, east].map((v) => v.toFixed(5)).join(",")}`;
  const hit = await readCache(key);
  if (hit) return JSON.parse(new TextDecoder().decode(hit)) as Raw;
  const raw = await downloadOsm(south, west, north, east);
  writeCache(key, new TextEncoder().encode(JSON.stringify(raw)).buffer);
  return raw;
}

async function downloadOsm(south: number, west: number, north: number, east: number): Promise<Raw> {
  const q = `[out:json][timeout:40];
(
  way["highway"](${south},${west},${north},${east});
  way["building"](${south},${west},${north},${east});
  relation["building"](${south},${west},${north},${east});
  way["natural"~"^(water|wood|scrub)$"](${south},${west},${north},${east});
  relation["natural"="water"](${south},${west},${north},${east});
  way["water"](${south},${west},${north},${east});
  way["waterway"="riverbank"](${south},${west},${north},${east});
  way["leisure"~"^(park|garden|pitch|golf_course|playground)$"](${south},${west},${north},${east});
  way["landuse"~"^(grass|forest|meadow|recreation_ground|village_green|cemetery|orchard)$"](${south},${west},${north},${east});
  way["barrier"~"^(fence|wall|hedge|retaining_wall|city_wall)$"](${south},${west},${north},${east});
  node["natural"="tree"](${south},${west},${north},${east});
  node["highway"="street_lamp"](${south},${west},${north},${east});
  node["amenity"="bench"](${south},${west},${north},${east});
  node["highway"~"^(stop|traffic_signals|crossing|give_way)$"](${south},${west},${north},${east});
  node["emergency"="fire_hydrant"](${south},${west},${north},${east});
  node["amenity"="post_box"](${south},${west},${north},${east});
);
out geom;`;
  const body = `data=${encodeURIComponent(q)}`;
  try {
    return await Promise.any(OVERPASS.map(async (url) => {
      const res = await request(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" }, body }, 1);
      const json = await res.json() as { elements?: OverEl[]; remark?: string };
      if (json.remark) throw new Error(json.remark);
      if (!json.elements?.length) throw new Error("empty");
      return fromOverpass(json.elements);
    }));
  } catch (e) {
    try { return await fromMapApiSplit(south, west, north, east); }
    catch { throw e instanceof Error ? e : new Error("Map data missing"); }
  }
}

interface OverEl {
  type: string; id: number; lat?: number; lon?: number; tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
  members?: { type: string; role: string; geometry?: { lat: number; lon: number }[] }[];
}

function fromOverpass(els: OverEl[]): Raw {
  const raw = empty();
  for (const e of els) {
    const tags = e.tags ?? {};
    if (e.type === "node" && e.lat !== undefined && e.lon !== undefined) {
      if (tags.natural === "tree") raw.trees.push([e.lat, e.lon]);
      else if (tags.highway === "street_lamp") raw.lamps.push([e.lat, e.lon]);
      else if (tags.amenity === "bench") raw.benches.push([e.lat, e.lon]);
      else if (tags.highway === "stop" || tags.highway === "give_way") raw.marks.push({ kind: "stop", ll: [e.lat, e.lon] });
      else if (tags.highway === "traffic_signals") raw.marks.push({ kind: "signal", ll: [e.lat, e.lon] });
      else if (tags.highway === "crossing") raw.marks.push({ kind: "crossing", ll: [e.lat, e.lon] });
      else if (tags.emergency === "fire_hydrant") raw.marks.push({ kind: "hydrant", ll: [e.lat, e.lon] });
      else if (tags.amenity === "post_box") raw.marks.push({ kind: "mailbox", ll: [e.lat, e.lon] });
      continue;
    }
    const rings = ringsOf(e);
    if (tags.building && tags.building !== "no" && tags.building !== "roof") {
      for (const ll of rings) if (ll.length >= 4) raw.buildings.push({ id: `${e.type[0]}${e.id}`, tags, ll });
      continue;
    }
    if (tags.highway && e.geometry && e.geometry.length >= 2) {
      raw.roads.push({ id: `w${e.id}`, tags, ll: e.geometry.map((p) => [p.lat, p.lon]) });
      continue;
    }
    const area = areaKind(tags);
    if (area) for (const ll of rings) if (ll.length >= 4) raw.areas.push({ kind: area, ll });
    const fence = fenceKind(tags);
    if (fence && e.geometry && e.geometry.length >= 2) raw.fences.push({ kind: fence, ll: e.geometry.map((p) => [p.lat, p.lon]) });
  }
  return raw;
}

function ringsOf(e: OverEl): [number, number][][] {
  if (e.geometry && e.geometry.length >= 4) return [e.geometry.map((p) => [p.lat, p.lon])];
  if (!e.members) return [];
  return e.members.filter((m) => m.role !== "inner" && m.geometry && m.geometry.length >= 4).map((m) => m.geometry!.map((p) => [p.lat, p.lon]));
}

async function fromMapApiSplit(south: number, west: number, north: number, east: number): Promise<Raw> {
  const step = 0.004;
  const raw = empty();
  for (let s = south; s < north; s += step) for (let w = west; w < east; w += step) {
    const part = await fromMapApi(s, w, Math.min(north, s + step), Math.min(east, w + step));
    raw.roads.push(...part.roads); raw.buildings.push(...part.buildings); raw.areas.push(...part.areas);
    raw.fences.push(...part.fences); raw.trees.push(...part.trees); raw.lamps.push(...part.lamps); raw.benches.push(...part.benches); raw.marks.push(...part.marks);
  }
  return raw;
}

async function fromMapApi(south: number, west: number, north: number, east: number): Promise<Raw> {
  const xml = await (await request(`https://api.openstreetmap.org/api/0.6/map?bbox=${west},${south},${east},${north}`)).text();
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const nodes = new Map<string, [number, number]>();
  for (const n of doc.querySelectorAll("node")) nodes.set(n.getAttribute("id")!, [Number(n.getAttribute("lat")), Number(n.getAttribute("lon"))]);
  const ways = new Map<string, { tags: Record<string, string>; ll: [number, number][] }>();
  for (const w of doc.querySelectorAll("way")) {
    const tags: Record<string, string> = {};
    w.querySelectorAll("tag").forEach((t) => tags[t.getAttribute("k")!] = t.getAttribute("v")!);
    const ll = [...w.querySelectorAll("nd")].map((nd) => nodes.get(nd.getAttribute("ref")!)).filter((p): p is [number, number] => !!p);
    ways.set(w.getAttribute("id")!, { tags, ll });
  }
  const raw = empty();
  for (const n of doc.querySelectorAll("node")) {
    const tags: Record<string, string> = {};
    n.querySelectorAll("tag").forEach((t) => tags[t.getAttribute("k")!] = t.getAttribute("v")!);
    const ll: [number, number] = [Number(n.getAttribute("lat")), Number(n.getAttribute("lon"))];
    if (tags.natural === "tree") raw.trees.push(ll);
    else if (tags.highway === "street_lamp") raw.lamps.push(ll);
    else if (tags.amenity === "bench") raw.benches.push(ll);
    else if (tags.highway === "stop" || tags.highway === "give_way") raw.marks.push({ kind: "stop", ll });
    else if (tags.highway === "traffic_signals") raw.marks.push({ kind: "signal", ll });
    else if (tags.highway === "crossing") raw.marks.push({ kind: "crossing", ll });
    else if (tags.emergency === "fire_hydrant") raw.marks.push({ kind: "hydrant", ll });
    else if (tags.amenity === "post_box") raw.marks.push({ kind: "mailbox", ll });
  }
  for (const [id, w] of ways) {
    if (w.tags.building && w.tags.building !== "no" && w.tags.building !== "roof" && w.ll.length >= 4) raw.buildings.push({ id: `w${id}`, tags: w.tags, ll: w.ll });
    else if (w.tags.highway && w.ll.length >= 2) raw.roads.push({ id: `w${id}`, tags: w.tags, ll: w.ll });
    const area = areaKind(w.tags);
    if (area && w.ll.length >= 4) raw.areas.push({ kind: area, ll: w.ll });
    const fence = fenceKind(w.tags);
    if (fence && w.ll.length >= 2) raw.fences.push({ kind: fence, ll: w.ll });
  }
  for (const r of doc.querySelectorAll("relation")) {
    const tags: Record<string, string> = {};
    r.querySelectorAll("tag").forEach((t) => tags[t.getAttribute("k")!] = t.getAttribute("v")!);
    if (!(tags.building && tags.building !== "no") && areaKind(tags) !== "water") continue;
    for (const m of r.querySelectorAll("member")) {
      if (m.getAttribute("type") !== "way" || m.getAttribute("role") === "inner") continue;
      const w = ways.get(m.getAttribute("ref")!);
      if (!w || w.ll.length < 4) continue;
      if (tags.building) raw.buildings.push({ id: `r${r.getAttribute("id")}`, tags, ll: w.ll });
      else raw.areas.push({ kind: "water", ll: w.ll });
    }
  }
  return raw;
}

function empty(): Raw {
  return { roads: [], buildings: [], areas: [], fences: [], trees: [], lamps: [], benches: [], marks: [] };
}

function areaKind(tags: Record<string, string>): Area["kind"] | null {
  if (tags.natural === "water" || tags.water || tags.waterway === "riverbank" || tags.landuse === "reservoir") return "water";
  if (tags.natural === "wood" || tags.natural === "scrub" || tags.landuse === "forest") return "wood";
  if (tags.leisure === "park" || tags.leisure === "garden" || tags.leisure === "pitch" || tags.leisure === "golf_course" || tags.leisure === "playground") return "park";
  if (tags.landuse === "grass" || tags.landuse === "meadow" || tags.landuse === "recreation_ground" || tags.landuse === "village_green" || tags.landuse === "cemetery" || tags.landuse === "orchard") return "park";
  return null;
}

function fenceKind(tags: Record<string, string>): Fence["kind"] | null {
  if (tags.barrier === "wall" || tags.barrier === "retaining_wall" || tags.barrier === "city_wall") return "stone";
  if (tags.barrier === "fence" || tags.barrier === "hedge") return tags.fence_type === "bars" || tags.barrier === "fence" && tags.material === "metal" ? "iron" : "rail";
  return null;
}

function project(raw: Raw, o: Origin): OsmMap {
  const xy = ([lat, lon]: [number, number]): [number, number] => { const p = toLocal(lat, lon, o); return [p.x, p.z]; };
  return {
    roads: raw.roads.filter((r) => r.tags.highway !== "proposed" && r.tags.highway !== "construction" && r.tags.tunnel !== "yes").map((r) => ({
      id: r.id, kind: r.tags.highway, name: r.tags.name ?? "", width: roadWidth(r.tags), walk: WALKS.has(r.tags.highway) && r.tags.bridge !== "yes",
      bridge: r.tags.bridge === "yes", layer: Number(r.tags.layer ?? (r.tags.bridge === "yes" ? 1 : 0)) || 0, pts: r.ll.map(xy),
    })),
    buildings: raw.buildings.map((b) => ({ id: b.id, tags: b.tags, ring: close(b.ll.map(xy)) })),
    areas: raw.areas.map((a) => ({ kind: a.kind, ring: close(a.ll.map(xy)) })),
    fences: raw.fences.map((f) => ({ kind: f.kind, pts: f.ll.map(xy) })),
    trees: raw.trees.map(xy),
    lamps: raw.lamps.map(xy),
    benches: raw.benches.map(xy),
    marks: (raw.marks ?? []).map((m) => { const p = xy(m.ll); return { kind: m.kind, x: p[0], z: p[1] }; }),
  };
}

function roadWidth(tags: Record<string, string>): number {
  const tagged = parseFloat(tags.width ?? "");
  if (tagged > 1.5) return /ft|'/.test(tags.width) ? tagged * 0.3048 : tagged;
  const lanes = parseFloat(tags.lanes ?? "");
  if (lanes > 0) return Math.max(WIDTH[tags.highway] ?? 5, lanes * 3.15 + 0.8);
  return WIDTH[tags.highway] ?? 5;
}

function close(ring: [number, number][]): [number, number][] {
  if (ring.length && (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1])) ring = ring.concat([ring[0]]);
  return ring;
}
