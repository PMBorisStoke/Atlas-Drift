/** FEMA USA Structures, then Microsoft footprints. Both are CORS-open GeoJSON a static site can read. */
import { localAt } from "../geo";
import { centroid, orient, pointInRing, signedArea, type XY } from "./geom";
import type { LiveBuilding, LiveParsed } from "./osm";
import { occupancyLook } from "./occupancy";

const FEMA = "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0/query";
const MICROSOFT = "https://services.arcgis.com/P3ePLMYs2RVChkJx/ArcGIS/rest/services/MSBFP2/FeatureServer/0/query";

export interface FootprintHit {
  source: "fema" | "microsoft";
  features: GeoFeat[];
}
interface GeoFeat {
  properties?: Record<string, unknown>;
  geometry?: { type: string; coordinates: unknown };
}

export async function fetchFootprints(south: number, west: number, north: number, east: number, onTry?: (msg: string) => void): Promise<FootprintHit> {
  try {
    onTry?.("Fetching building footprints (FEMA)");
    const features = await arcgis(FEMA, west, south, east, north, "HEIGHT,OCC_CLS,PRIM_OCC");
    if (features.length) return { source: "fema", features };
  } catch { /* try Microsoft next */ }
  try {
    onTry?.("Fetching building footprints (Microsoft)");
    const features = await arcgis(MICROSOFT, west, south, east, north, "OBJECTID");
    return { source: "microsoft", features };
  } catch {
    return { source: "microsoft", features: [] };
  }
}

async function arcgis(url: string, west: number, south: number, east: number, north: number, fields: string): Promise<GeoFeat[]> {
  const out: GeoFeat[] = [];
  for (let page = 0; page < 6; page++) {
    const q = new URLSearchParams({
      where: "1=1", f: "geojson", returnGeometry: "true",
      geometry: JSON.stringify({ xmin: west, ymin: south, xmax: east, ymax: north, spatialReference: { wkid: 4326 } }),
      geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326",
      outFields: fields, resultOffset: String(page * 2000),
    });
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 28000);
    const r = await fetch(`${url}?${q}`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) throw new Error(`${url} ${r.status}`);
    const js = await r.json() as { features?: GeoFeat[]; error?: unknown };
    if (js.error) throw new Error("arcgis query failed");
    const feats = js.features ?? [];
    out.push(...feats);
    if (feats.length < 2000) break;
  }
  return out;
}

export function mergeFootprints(parsed: LiveParsed, hit: FootprintHit, lat0: number, lon0: number): number {
  const xy = (lat: number, lon: number): XY => {
    const p = localAt(lat, lon, lat0, lon0);
    return [p.x, p.z];
  };
  let added = 0;
  for (let i = 0; i < hit.features.length; i++) {
    const f = hit.features[i];
    const rings = ringsOf(f.geometry, xy);
    const props = f.properties ?? {};
    const height = typeof props.HEIGHT === "number" && props.HEIGHT > 2 ? props.HEIGHT : null;
    const look = occupancyLook(String(props.OCC_CLS ?? ""), String(props.PRIM_OCC ?? ""));
    const cls = look.cls;
    for (const ring of rings) {
      if (ring.length < 3 || Math.abs(signedArea(ring)) < 12) continue;
      const c = centroid(ring);
      const match = parsed.buildings.find((b) => overlaps(b.ring, ring, c));
      if (match) {
        // Keep the more detailed real outline. A coarse OSM rectangle hides wings and garages.
        if (ring.length > match.ring.length + 1 || Math.abs(signedArea(ring)) > Math.abs(signedArea(match.ring)) * 1.12) {
          match.ring = orient(ring, true);
        }
        if (!match.h && height) {
          match.h = height > 80 ? height * 0.3048 : height;
          if (!match.n) match.n = match.h >= 6.3 ? 2 : 1;
        }
        applyOccupancy(match, look);
        continue;
      }
      if (parsed.roads.some((r) => r.line.length > 1 && distToRoad(c, r.line) < r.width / 2 + 0.4)) continue;
      const metres = height && height > 80 ? height * 0.3048 : height;
      const addedBuilding = {
        id: `f${hit.source[0]}${i}`, ring: orient(ring, true), holes: [], h: metres, n: metres && metres >= 6.3 ? 2 : metres ? 1 : null, cls,
      } as LiveBuilding;
      applyOccupancy(addedBuilding, look);
      parsed.buildings.push(addedBuilding);
      added++;
    }
  }
  return added;
}

function ringsOf(geom: GeoFeat["geometry"], xy: (lat: number, lon: number) => XY): XY[][] {
  if (!geom) return [];
  const toRing = (coords: number[][]): XY[] => {
    const pts = coords.map(([lon, lat]) => xy(lat, lon));
    if (pts.length >= 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
    return pts;
  };
  if (geom.type === "Polygon") {
    const c = geom.coordinates as number[][][];
    return c[0] ? [toRing(c[0])] : [];
  }
  if (geom.type === "MultiPolygon") {
    return (geom.coordinates as number[][][][]).map((p) => toRing(p[0])).filter((r) => r.length >= 3);
  }
  return [];
}

function overlaps(have: XY[], ring: XY[], c: XY): boolean {
  if (pointInRing(c[0], c[1], have)) return true;
  const hc = centroid(have);
  if (pointInRing(hc[0], hc[1], ring)) return true;
  let hits = 0;
  for (const p of ring) if (pointInRing(p[0], p[1], have)) hits++;
  return hits >= Math.max(2, Math.ceil(ring.length * 0.35));
}

function distToRoad(c: XY, line: XY[]): number {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const ax = line[i][0], az = line[i][1], bx = line[i + 1][0], bz = line[i + 1][1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-12;
    const t = Math.max(0, Math.min(1, ((c[0] - ax) * dx + (c[1] - az) * dz) / l2));
    best = Math.min(best, Math.hypot(c[0] - (ax + dx * t), c[1] - (az + dz * t)));
  }
  return best;
}

function applyOccupancy(b: LiveBuilding, look: ReturnType<typeof occupancyLook>): void {
  if ((!b.cls || b.cls === "yes") && look.cls !== "yes") b.cls = look.cls;
  if (!b.shop && look.shop) b.shop = look.shop;
  if (!b.amenity && look.amenity) b.amenity = look.amenity;
  if (!b.office && look.office) b.office = look.office;
  if (look.storefront && !b.storefront) b.storefront = true;
}
