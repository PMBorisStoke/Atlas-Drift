/** Overture Maps Places from public GeoParquet. OSM shop nodes and tags stay in front. */

import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { localAt } from "../geo";
import { centroid, pointInRing, signedArea } from "./geom";
import type { LiveBuilding, LiveParsed } from "./osm";
import { highConfidencePlace, placeKind } from "./placekind";

export { highConfidencePlace, placeKind };

export interface PlaceHit {
  lon: number;
  lat: number;
  name: string;
  brand?: string;
  category: string;
  basic?: string;
  confidence: number;
}

const CATALOG = "https://stac.overturemaps.org/catalog.json";
const COLS = ["id", "names", "brand", "taxonomy", "basic_category", "confidence", "bbox", "geometry", "operating_status"];
const HOUSE = new Set(["house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "cabin", "hut", "farm"]);
const SKIP_HOST = new Set(["church", "cathedral", "chapel", "school", "university", "kindergarten", "industrial", "warehouse", "apartments", "shed", "garage", "garages", "roof"]);

let releaseP: Promise<string> | null = null;

export async function fetchOverturePlaces(west: number, south: number, east: number, north: number): Promise<PlaceHit[]> {
  const release = await overtureRelease();
  const collection = await getJson(`https://stac.overturemaps.org/${release}/places/place/collection.json`);
  const boxes: number[][] = collection?.extent?.spatial?.bbox ?? [];
  const links: { href: string; rel: string }[] = collection?.links ?? [];
  const items = links.filter((l) => l.rel === "item").map((l) => l.href);
  const hits: PlaceHit[] = [];
  const jobs: Promise<void>[] = [];
  for (let i = 0; i < items.length; i++) {
    const bb = boxes[i + 1] ?? boxes[0];
    if (!bb || bb[0] > east || bb[2] < west || bb[1] > north || bb[3] < south) continue;
    jobs.push((async () => {
      const item = await getJson(items[i]);
      const href = item?.assets?.aws?.href as string | undefined;
      if (!href) return;
      hits.push(...await readRows(href, west, south, east, north));
    })());
  }
  await Promise.all(jobs);
  return hits;
}

export function applyOverturePlaces(parsed: LiveParsed, hits: PlaceHit[], lat0: number, lon0: number): number {
  if (!hits.length) return 0;
  const local = hits.map((hit) => {
    const p = localAt(hit.lat, hit.lon, lat0, lon0);
    return { ...hit, x: p.x, z: p.z };
  }).filter((hit) => highConfidencePlace(hit));
  const osmHosts = buildingsWithOsmShop(parsed);
  let added = 0;
  const byHost = new Map<string, { b: LiveBuilding; places: typeof local }>();
  for (const hit of local) {
    const kind = placeKind(hit.category, hit.basic);
    if (!kind?.storefront) continue;
    const host = hostBuilding(hit.x, hit.z, parsed.buildings);
    if (!host) continue;
    if (osmHosts.has(host.id)) continue;
    const group = byHost.get(host.id) ?? { b: host, places: [] };
    group.places.push(hit);
    byHost.set(host.id, group);
  }
  for (const { b, places } of byHost.values()) {
    places.sort((a, c) => c.confidence - a.confidence);
    const used = new Set(parsed.shops.map((s) => s.name.trim().toLowerCase()));
    for (const hit of places) {
      const key = hit.name.trim().toLowerCase();
      if (used.has(key)) continue;
      if ((b.name || b.brand || "").trim().toLowerCase() === key) continue;
      parsed.shops.push({ x: hit.x, z: hit.z, name: hit.name });
      used.add(key);
      added++;
    }
    const best = places[0];
    const kind = best ? placeKind(best.category, best.basic) : null;
    if (!kind) continue;
    if (!b.shop && kind.shop) b.shop = kind.shop;
    if (!b.amenity && kind.amenity) b.amenity = kind.amenity;
    if (!b.office && kind.office) b.office = kind.office;
    if ((!b.cls || b.cls === "yes") && kind.cls) b.cls = kind.cls;
    if (!b.storefront && kind.storefront) b.storefront = true;
    if (!b.name && places.length === 1) b.name = best.name;
    if (!b.brand && best.brand && places.length === 1) b.brand = best.brand;
  }
  return added;
}

function buildingsWithOsmShop(parsed: LiveParsed): Set<string> {
  const ids = new Set<string>();
  for (const shop of parsed.shops) {
    const host = hostBuilding(shop.x, shop.z, parsed.buildings);
    if (host) ids.add(host.id);
  }
  for (const b of parsed.buildings) {
    if ((b.name || b.brand || "").trim()) ids.add(b.id);
  }
  return ids;
}

function hostBuilding(x: number, z: number, buildings: LiveBuilding[]): LiveBuilding | null {
  let best: LiveBuilding | null = null, bestD = 22;
  for (const b of buildings) {
    if (b.part) continue;
    if (HOUSE.has(b.cls) || (SKIP_HOST.has(b.cls) && !b.shop && !b.storefront)) continue;
    const area = Math.abs(signedArea(b.ring));
    const commercial = !!(b.shop || b.storefront || ["retail", "commercial", "supermarket", "office"].includes(b.cls) || ["restaurant", "cafe", "fast_food", "bank", "pharmacy"].includes(b.amenity ?? ""));
    if (!commercial && !(b.cls === "yes" && area >= 180)) continue;
    const inside = pointInRing(x, z, b.ring);
    const c = centroid(b.ring);
    const d = inside ? 0 : Math.hypot(c[0] - x, c[1] - z);
    if (!inside && d > (commercial ? 18 : 12)) continue;
    if (d < bestD) { best = b; bestD = d; }
  }
  return best;
}

async function readRows(url: string, west: number, south: number, east: number, north: number): Promise<PlaceHit[]> {
  const file = await asyncBufferFromUrl({ url });
  const meta = await parquetMetadataAsync(file);
  const groups: number[] = [];
  for (let i = 0; i < meta.row_groups.length; i++) {
    const rg = meta.row_groups[i];
    const stat = (name: string) => rg.columns.find((c) => (c.meta_data?.path_in_schema ?? []).join(".") === name)?.meta_data?.statistics;
    const xmin = stat("bbox.xmin"), xmax = stat("bbox.xmax"), ymin = stat("bbox.ymin"), ymax = stat("bbox.ymax");
    if (!xmin || !xmax || !ymin || !ymax) { groups.push(i); continue; }
    if (Number(xmin.min) <= east && Number(xmax.max) >= west && Number(ymin.min) <= north && Number(ymax.max) >= south) groups.push(i);
  }
  const out: PlaceHit[] = [];
  let row = 0;
  for (let i = 0; i < meta.row_groups.length; i++) {
    const n = Number(meta.row_groups[i].num_rows);
    if (groups.includes(i)) {
      const rows = await parquetReadObjects({ file, compressors, rowStart: row, rowEnd: row + n, columns: COLS });
      for (const r of rows) {
        const bb = r.bbox as { xmin: number; ymin: number; xmax: number; ymax: number } | undefined;
        if (!bb || bb.xmin > east || bb.xmax < west || bb.ymin > north || bb.ymax < south) continue;
        const name = placeName(r);
        const confidence = typeof r.confidence === "number" ? r.confidence : 0;
        const status = typeof r.operating_status === "string" ? r.operating_status : null;
        if (!highConfidencePlace({ name, confidence, status })) continue;
        const geom = r.geometry as { type?: string; coordinates?: number[] } | undefined;
        const lon = Array.isArray(geom?.coordinates) ? Number(geom!.coordinates[0]) : (bb.xmin + bb.xmax) / 2;
        const lat = Array.isArray(geom?.coordinates) ? Number(geom!.coordinates[1]) : (bb.ymin + bb.ymax) / 2;
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
        const taxonomy = r.taxonomy as { primary?: string } | undefined;
        const category = (typeof taxonomy?.primary === "string" && taxonomy.primary) || (typeof r.basic_category === "string" ? r.basic_category : "") || "";
        out.push({
          lon, lat, name, brand: brandName(r), category,
          basic: typeof r.basic_category === "string" ? r.basic_category : undefined,
          confidence,
        });
      }
    }
    row += n;
  }
  return out;
}

function placeName(r: Record<string, unknown>): string {
  const names = r.names as { primary?: string } | undefined;
  const brand = brandName(r);
  return String(names?.primary || brand || "").trim();
}

function brandName(r: Record<string, unknown>): string | undefined {
  const brand = r.brand as { names?: { primary?: string } } | undefined;
  const name = brand?.names?.primary;
  return name ? String(name).trim() : undefined;
}

async function overtureRelease(): Promise<string> {
  if (!releaseP) {
    releaseP = getJson(CATALOG).then((js) => String(js?.latest || "2026-12-16.0")).catch(() => "2026-12-16.0");
  }
  return releaseP;
}

async function getJson(url: string): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, mode: "cors" });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}
