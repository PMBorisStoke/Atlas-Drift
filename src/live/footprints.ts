import { request } from "./net";
import { readCache, writeCache } from "./cache";
import { toLocal, type Origin } from "./frame";
import { bounds, inside, type XY } from "./geom";
import type { Building, OsmMap } from "./osm";

const FEMA = "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0/query";
const MICROSOFT = "https://services.arcgis.com/P3ePLMYs2RVChkJx/ArcGIS/rest/services/MSBFP2/FeatureServer/0/query";

interface Hit { ring: [number, number][]; height?: number; kind: string }

/** FEMA / ORNL USA Structures, with Microsoft footprints if that service is down. */
export async function loadFootprints(south: number, west: number, north: number, east: number, origin: Origin): Promise<Building[]> {
  const key = `fp:${[south, west, north, east].map((v) => v.toFixed(5)).join(",")}`;
  const cached = await readCache(key);
  let hits: Hit[];
  if (cached) hits = JSON.parse(new TextDecoder().decode(cached)) as Hit[];
  else {
    hits = await query(FEMA, south, west, north, east, true).catch(() => query(MICROSOFT, south, west, north, east, false));
    writeCache(key, new TextEncoder().encode(JSON.stringify(hits)).buffer);
  }
  return hits.map((h, i) => {
    const ring = close(h.ring.map(([lat, lon]) => { const p = toLocal(lat, lon, origin); return [p.x, p.z] as XY; }));
    const tags: Record<string, string> = { building: h.kind };
    if (h.height && h.height > 2) tags.height = String(h.height);
    return { id: `f${i}:${ring[0]?.[0].toFixed(1)}`, tags, ring };
  }).filter((b) => b.ring.length >= 4);
}

/** Adds open footprints that do not already sit on an OpenStreetMap building. */
export function mergeFootprints(osm: OsmMap, extra: Building[]): OsmMap {
  const have = osm.buildings;
  const add: Building[] = [];
  for (const b of extra) {
    const c = centre(b.ring);
    if (have.some((o) => inside(o.ring, c[0], c[1])) || add.some((o) => inside(o.ring, c[0], c[1]))) continue;
    if (osm.roads.some((r) => r.kind !== "footway" && r.kind !== "path" && nearRoad(r.pts, r.width / 2, c[0], c[1]))) continue;
    add.push(b);
  }
  return add.length ? { ...osm, buildings: have.concat(add) } : osm;
}

async function query(root: string, south: number, west: number, north: number, east: number, fema: boolean): Promise<Hit[]> {
  const out: Hit[] = [];
  for (let page = 0; page < 6; page++) {
    const q = new URLSearchParams({
      f: "geojson", returnGeometry: "true", spatialRel: "esriSpatialRelIntersects",
      geometry: JSON.stringify({ xmin: west, ymin: south, xmax: east, ymax: north, spatialReference: { wkid: 4326 } }),
      geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326",
      outFields: fema ? "HEIGHT,OCC_CLS,PRIM_OCC" : "OBJECTID",
      resultRecordCount: "2000", resultOffset: String(page * 2000),
    });
    const json = await (await request(`${root}?${q}`, {}, 2)).json() as { features?: { geometry?: { type: string; coordinates: number[][][] | number[][][][] }; properties?: Record<string, unknown> }[]; properties?: { exceededTransferLimit?: boolean } };
    for (const f of json.features ?? []) {
      const rings = ringsOf(f.geometry);
      const p = f.properties ?? {};
      const height = typeof p.HEIGHT === "number" ? p.HEIGHT : undefined;
      const kind = kindOf(String(p.OCC_CLS ?? ""), String(p.PRIM_OCC ?? ""));
      for (const ring of rings) if (ring.length >= 4) out.push({ ring, height, kind });
    }
    if (!json.properties?.exceededTransferLimit && (json.features?.length ?? 0) < 2000) break;
  }
  return out;
}

function ringsOf(g?: { type: string; coordinates: number[][][] | number[][][][] }): [number, number][][] {
  if (!g) return [];
  const polys = g.type === "MultiPolygon" ? g.coordinates as number[][][][] : [g.coordinates as number[][][]];
  return polys.map((poly) => (poly[0] ?? []).map(([lon, lat]) => [lat, lon] as [number, number]));
}

function kindOf(occ: string, prim: string): string {
  const t = `${occ} ${prim}`.toLowerCase();
  if (/industrial|warehouse/.test(t)) return "industrial";
  if (/commercial|retail|office/.test(t)) return "commercial";
  if (/education|school/.test(t)) return "school";
  if (/assembly|church/.test(t)) return "church";
  if (/multi|apartment/.test(t)) return "apartments";
  if (/residential|dwelling|mobile/.test(t)) return "house";
  return "yes";
}

function centre(ring: XY[]): XY {
  const [x0, z0, x1, z1] = bounds(ring);
  return [(x0 + x1) / 2, (z0 + z1) / 2];
}

function nearRoad(pts: XY[], half: number, x: number, z: number): boolean {
  for (let i = 0; i + 1 < pts.length; i++) {
    const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    if (Math.hypot(x - (ax + dx * t), z - (az + dz * t)) < half + 1.2) return true;
  }
  return false;
}

function close(ring: XY[]): XY[] {
  if (ring.length && (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1])) ring = ring.concat([ring[0]]);
  return ring;
}
