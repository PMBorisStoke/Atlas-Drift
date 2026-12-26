import { getJSON, request } from "./net";
import { cachedBuf } from "./cache";
import { toLatLon, toLocal, type Origin } from "./frame";

const EPT = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public";
const INDEX = "https://raw.githubusercontent.com/hobuinc/usgs-lidar/master/boundaries/resources.geojson";
const STAC = "https://usgs-lidar-stac.s3-us-west-2.amazonaws.com/ept";

export interface LidarGrid {
  x0: number; z0: number; step: number; cols: number; rows: number;
  dsm: Float32Array;
  cls: Uint8Array;
  project: string;
}

interface EptMeta {
  bounds: number[];
  span: number;
  schema: { name: string; scale?: number; offset?: number }[];
}

interface Project { name: string; url: string; bbox: [number, number, number, number]; points: number }

const grids = new Map<string, Promise<LidarGrid | null>>();
let index: Promise<Project[]> | null = null;

/** Starts the public lidar project index so the first tile does not wait on it. */
export function prefetchLidar(): void { void covering(0, 0).catch(() => undefined); }

/** Streams USGS 3DEP EPT nodes for one tile and keeps a 1 m surface grid, not the raw cloud. */
export function loadLidar(west: number, south: number, east: number, north: number, origin: Origin): Promise<LidarGrid | null> {
  const key = [west, south, east, north, origin.lat, origin.lon].map((v) => v.toFixed(5)).join(",");
  let hit = grids.get(key);
  if (!hit) {
    hit = buildGrid(west, south, east, north, origin).catch(() => null);
    grids.set(key, hit);
  }
  return hit;
}

async function buildGrid(west: number, south: number, east: number, north: number, origin: Origin): Promise<LidarGrid | null> {
  const found = await covering((west + east) / 2, (south + north) / 2);
  if (!found.length) return null;
  const project = found.sort((a, b) => area(a) - area(b) || b.points - a.points)[0];
  const meta = await getJSON<EptMeta>(`${EPT}/${project.name}/ept.json`);
  const sw = toMerc(west, south), ne = toMerc(east, north);
  const box = { x0: Math.min(sw[0], ne[0]), y0: Math.min(sw[1], ne[1]), x1: Math.max(sw[0], ne[0]), y1: Math.max(sw[1], ne[1]) };
  const nodes = await overlappingNodes(project.name, meta, box);
  if (!nodes.length) return null;
  const phone = matchMedia("(pointer: coarse)").matches;
  const step = phone ? 2 : 1;
  const a = toLocal(north, west, origin), b = toLocal(south, east, origin);
  const x0 = Math.min(a.x, b.x), z0 = Math.min(a.z, b.z);
  const cols = Math.ceil(Math.abs(b.x - a.x) / step) + 1, rows = Math.ceil(Math.abs(b.z - a.z) / step) + 1;
  const dsm = new Float32Array(cols * rows).fill(-1e9);
  const cls = new Uint8Array(cols * rows);
  const scale = Object.fromEntries(meta.schema.map((s) => [s.name, s]));
  const lp = await laz();
  const batchSize = phone ? 3 : 4;
  for (let n = 0; n < nodes.length; n += batchSize) {
    const batch = await Promise.all(nodes.slice(n, n + batchSize).map(async (node) => {
      const url = `${EPT}/${project.name}/ept-data/${node}.laz`;
      return new Uint8Array(await cachedBuf(url, async () => (await request(url)).arrayBuffer()));
    }));
    for (const buf of batch) decode(lp, buf, (x, y, z, c) => {
      const [lon, lat] = fromMerc(x, y);
      const p = toLocal(lat, lon, origin);
      const i = Math.round((p.x - x0) / step), j = Math.round((p.z - z0) / step);
      if (i < 0 || j < 0 || i >= cols || j >= rows) return;
      const k = j * cols + i;
      const local = z - origin.elev;
      if (local > dsm[k]) { dsm[k] = local; cls[k] = c; }
    }, scale);
    await new Promise((ok) => setTimeout(ok, 0));
  }
  let hits = 0;
  for (const v of dsm) if (v > -1e8) hits++;
  if (hits < 40) return null;
  return { x0, z0, step, cols, rows, dsm, cls, project: project.name };
}

async function covering(lon: number, lat: number): Promise<Project[]> {
  const list = await (index ??= getJSON<{ features: { properties: { name: string; count?: number; url: string }; geometry: { type: string; coordinates: number[][][] | number[][][][] } }[] }>(INDEX).then((g) => g.features.map((f) => {
    const b = boundsOf(f.geometry);
    return { name: f.properties.name, url: f.properties.url, bbox: b, points: f.properties.count ?? 0, geom: f.geometry };
  })));
  const hits = list.filter((p) => lon >= p.bbox[0] && lon <= p.bbox[2] && lat >= p.bbox[1] && lat <= p.bbox[3] && inGeom((p as Project & { geom: { type: string; coordinates: number[][][] | number[][][][] } }).geom, lon, lat));
  return hits.length ? hits : stacCovering(lon, lat);
}

function area(p: Project): number { return Math.max(1e-6, (p.bbox[2] - p.bbox[0]) * (p.bbox[3] - p.bbox[1])); }

async function stacCovering(lon: number, lat: number): Promise<Project[]> {
  const state = stateCode(lon, lat);
  if (!state) return [];
  const cat = await getJSON<{ links: { href: string }[] }>(`${STAC}/catalog.json`);
  const names = cat.links.map((l) => l.href.split("/").pop()!.replace(/\.json$/, "")).filter((n) => n.includes(`_${state}_`) || n.includes(`_${state}`) || n.startsWith(`${state}_`) || n.includes(`LPC_${state}_`));
  const rows = await Promise.all(names.slice(0, 60).map(async (name) => {
    try {
      const item = await getJSON<{ bbox?: number[]; properties?: { "ept:count"?: number; "pc:count"?: number } }>(`${STAC}/${name}.json`);
      const b = item.bbox;
      if (!b || lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) return null;
      return { name, url: `${EPT}/${name}/ept.json`, bbox: [b[0], b[1], b[2], b[3]] as [number, number, number, number], points: item.properties?.["pc:count"] ?? 0 };
    } catch { return null; }
  }));
  return rows.filter((r): r is Project => !!r);
}

function stateCode(lon: number, lat: number): string | null {
  const boxes: [string, number, number, number, number][] = [
    ["AL", -88.5, 30.2, -84.9, 35.0], ["AZ", -114.9, 31.3, -109.0, 37.0], ["AR", -94.7, 33.0, -89.6, 36.5],
    ["CA", -124.5, 32.5, -114.1, 42.1], ["CO", -109.1, 36.9, -102.0, 41.1], ["CT", -73.8, 40.9, -71.8, 42.1],
    ["DE", -75.8, 38.4, -75.0, 39.9], ["FL", -87.7, 24.4, -79.8, 31.1], ["GA", -85.7, 30.3, -80.8, 35.1],
    ["ID", -117.3, 41.9, -111.0, 49.1], ["IL", -91.6, 36.9, -87.4, 42.6], ["IN", -88.1, 37.7, -84.7, 41.8],
    ["IA", -96.7, 40.3, -90.1, 43.6], ["KS", -102.1, 36.9, -94.5, 40.1], ["KY", -89.6, 36.4, -81.9, 39.2],
    ["LA", -94.1, 28.8, -88.7, 33.1], ["ME", -71.1, 42.9, -66.8, 47.5], ["MD", -79.5, 37.8, -75.0, 39.8],
    ["MA", -73.6, 41.2, -69.8, 42.9], ["MI", -90.5, 41.6, -82.1, 48.3], ["MN", -97.3, 43.4, -89.4, 49.4],
    ["MS", -91.7, 30.1, -88.0, 35.1], ["MO", -95.8, 35.9, -89.0, 40.7], ["MT", -116.1, 44.3, -104.0, 49.1],
    ["NE", -104.1, 39.9, -95.3, 43.1], ["NV", -120.1, 35.0, -114.0, 42.1], ["NH", -72.6, 42.6, -70.5, 45.4],
    ["NJ", -75.6, 38.8, -73.8, 41.4], ["NM", -109.1, 31.3, -103.0, 37.1], ["NY", -79.8, 40.4, -71.7, 45.1],
    ["NC", -84.4, 33.7, -75.4, 36.6], ["ND", -104.1, 45.9, -96.5, 49.1], ["OH", -84.9, 38.3, -80.5, 42.0],
    ["OK", -103.1, 33.6, -94.4, 37.1], ["OR", -124.6, 41.9, -116.4, 46.3], ["PA", -80.6, 39.7, -74.6, 42.3],
    ["RI", -71.9, 41.1, -71.1, 42.1], ["SC", -83.4, 32.0, -78.5, 35.3], ["SD", -104.1, 42.4, -96.4, 46.0],
    ["TN", -90.4, 34.9, -81.6, 36.7], ["TX", -106.7, 25.8, -93.5, 36.6], ["UT", -114.1, 36.9, -109.0, 42.1],
    ["VT", -73.5, 42.7, -71.4, 45.1], ["VA", -83.7, 36.5, -75.2, 39.5], ["WA", -124.9, 45.5, -116.9, 49.1],
    ["WV", -82.7, 37.1, -77.7, 40.7], ["WI", -92.9, 42.4, -86.2, 47.1], ["WY", -111.1, 40.9, -104.0, 45.1],
  ];
  return boxes.find(([, w, s, e, n]) => lon >= w && lon <= e && lat >= s && lat <= n)?.[0] ?? null;
}

function boundsOf(geom: { type: string; coordinates: number[][][] | number[][][][] }): [number, number, number, number] {
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  const rings = geom.type === "MultiPolygon" ? (geom.coordinates as number[][][][]).flat() : geom.coordinates as number[][][];
  for (const ring of rings) for (const [x, y] of ring) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}

function inGeom(geom: { type: string; coordinates: number[][][] | number[][][][] }, lon: number, lat: number): boolean {
  const polys = geom.type === "MultiPolygon" ? geom.coordinates as number[][][][] : [geom.coordinates as number[][][]];
  for (const poly of polys) {
    const ring = poly[0];
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x1, y1] = ring[j], [x2, y2] = ring[i];
      if (y1 > lat !== y2 > lat && lon < ((x2 - x1) * (lat - y1)) / (y2 - y1 || 1e-18) + x1) c = !c;
    }
    if (c) return true;
  }
  return false;
}

async function overlappingNodes(name: string, meta: EptMeta, box: { x0: number; y0: number; x1: number; y1: number }): Promise<string[]> {
  const hier: Record<string, number> = {};
  const load = async (key: string) => Object.assign(hier, await getJSON<Record<string, number>>(`${EPT}/${name}/ept-hierarchy/${key}.json`));
  await load("0-0-0-0");
  const out: string[] = [];
  const walk = async (key: string) => {
    const [d, x, y, z] = key.split("-").map(Number);
    if (!hits(meta, d, x, y, box)) return;
    const n = hier[key];
    if (n === -1) await load(key);
    if ((hier[key] ?? 0) > 0) out.push(key);
    const width = (meta.bounds[3] - meta.bounds[0]) / 2 ** d;
    if (width < (matchMedia("(pointer: coarse)").matches ? 160 : 90)) return;
    for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++) {
      const child = `${d + 1}-${x * 2 + dx}-${y * 2 + dy}-${z * 2 + dz}`;
      if (hier[child] === undefined && hier[key] !== -1) continue;
      await walk(child);
    }
  };
  await walk("0-0-0-0");
  return out;
}

function hits(meta: EptMeta, d: number, x: number, y: number, box: { x0: number; y0: number; x1: number; y1: number }): boolean {
  const w = (meta.bounds[3] - meta.bounds[0]) / 2 ** d, h = (meta.bounds[4] - meta.bounds[1]) / 2 ** d;
  const x0 = meta.bounds[0] + x * w, y0 = meta.bounds[1] + y * h;
  return x0 <= box.x1 && x0 + w >= box.x0 && y0 <= box.y1 && y0 + h >= box.y0;
}

type Laz = { LASZip: new () => { open: (p: number, n: number) => void; getPoint: (p: number) => void; getCount: () => number; getPointLength: () => number; getPointFormat: () => number; delete: () => void }; _malloc: (n: number) => number; _free: (p: number) => void; HEAPU8: Uint8Array };
let lazReady: Promise<Laz> | null = null;
async function laz(): Promise<Laz> {
  if (!lazReady) lazReady = (async () => {
    const mod = await import("laz-perf");
    const wasm = (await import("laz-perf/lib/web/laz-perf.wasm?url")).default;
    return mod.create({ locateFile: () => wasm }) as Promise<Laz>;
  })();
  return lazReady;
}

function decode(lp: Laz, buf: Uint8Array, put: (x: number, y: number, z: number, c: number) => void, scale: Record<string, { scale?: number; offset?: number }>): void {
  const zip = new lp.LASZip();
  const ptr = lp._malloc(buf.length);
  lp.HEAPU8.set(buf, ptr);
  zip.open(ptr, buf.length);
  const n = zip.getCount(), len = zip.getPointLength(), fmt = zip.getPointFormat();
  const out = lp._malloc(len);
  const sx = scale.X?.scale ?? 0.01, ox = scale.X?.offset ?? 0;
  const sy = scale.Y?.scale ?? 0.01, oy = scale.Y?.offset ?? 0;
  const sz = scale.Z?.scale ?? 0.01, oz = scale.Z?.offset ?? 0;
  for (let i = 0; i < n; i++) {
    zip.getPoint(out);
    const dv = new DataView(lp.HEAPU8.buffer, out, len);
    const c = fmt >= 6 ? dv.getUint8(16) : dv.getUint8(15) & 31;
    if (c === 7 || c === 18) continue;
    put(dv.getInt32(0, true) * sx + ox, dv.getInt32(4, true) * sy + oy, dv.getInt32(8, true) * sz + oz, c);
  }
  zip.delete();
  lp._free(out);
  lp._free(ptr);
}

export function sampleLidar(g: LidarGrid, x: number, z: number): { z: number; c: number } | null {
  const i = Math.round((x - g.x0) / g.step), j = Math.round((z - g.z0) / g.step);
  if (i < 0 || j < 0 || i >= g.cols || j >= g.rows) return null;
  const v = g.dsm[j * g.cols + i];
  return v > -1e8 ? { z: v, c: g.cls[j * g.cols + i] } : null;
}

function toMerc(lon: number, lat: number): [number, number] {
  const x = lon * 20037508.342789244 / 180;
  const y = Math.log(Math.tan((90 + lat) * Math.PI / 360)) / (Math.PI / 180) * 20037508.342789244 / 180;
  return [x, y];
}

function fromMerc(x: number, y: number): [number, number] {
  const lon = x / 20037508.342789244 * 180;
  const lat = Math.atan(Math.exp(y / 20037508.342789244 * Math.PI)) * 360 / Math.PI - 90;
  return [lon, lat];
}

