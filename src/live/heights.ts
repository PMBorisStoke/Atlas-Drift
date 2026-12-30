/** Overture building attributes from public GeoParquet. OSM tags stay in front. */

import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { localAt } from "../geo";
import { centroid, orient, pointInRing, signedArea, type XY } from "./geom";
import type { LiveBuilding, LiveParsed } from "./osm";
import { classFromOverture, colourHex } from "./attrs";
import { lookOfRegion } from "./region";

export interface HeightHit {
  lon: number;
  lat: number;
  h: number | null;
  n: number | null;
  roofShape?: string;
  roofMaterial?: string;
  roofColour?: string;
  roofHeight?: number | null;
  material?: string;
  colour?: string;
  cls?: string;
  subtype?: string;
  minH?: number | null;
  part?: boolean;
  buildingId?: string;
  ring: XY[];
}

const CATALOG = "https://stac.overturemaps.org/catalog.json";
let releaseP: Promise<string> | null = null;

const BUILDING_COLS = ["height", "num_floors", "bbox", "geometry", "roof_shape", "roof_material", "roof_color", "roof_height", "facade_material", "facade_color", "class", "subtype", "min_height", "has_parts"];
const PART_COLS = ["height", "num_floors", "bbox", "geometry", "roof_shape", "roof_material", "roof_color", "roof_height", "facade_material", "facade_color", "min_height", "building_id"];

export async function fetchOvertureHeights(west: number, south: number, east: number, north: number): Promise<HeightHit[]> {
  const release = await overtureRelease();
  const [buildings, parts] = await Promise.all([
    readCollection(release, "building", BUILDING_COLS, west, south, east, north, false),
    readCollection(release, "building_part", PART_COLS, west, south, east, north, true).catch(() => []),
  ]);
  return [...buildings, ...parts];
}

export function applyOvertureHeights(parsed: LiveParsed, hits: HeightHit[], lat0: number, lon0: number): number {
  if (!hits.length) return 0;
  const local = hits.map((hit) => {
    const ring = hit.ring.map(([lon, lat]) => {
      const p = localAt(lat, lon, lat0, lon0);
      return [p.x, p.z] as XY;
    });
    const c = ring.length ? centroid(ring) : (() => {
      const p = localAt(hit.lat, hit.lon, lat0, lon0);
      return [p.x, p.z] as XY;
    })();
    return { ...hit, ring, c };
  });
  let filled = 0;
  const outlines = local.filter((h) => !h.part);
  const parts = local.filter((h) => h.part && h.ring.length >= 3);
  for (const b of parsed.buildings) {
    const best = matchHit(b, outlines);
    if (!best) continue;
    if ((!b.h || b.h <= 2) && best.h && best.h > 2) { b.h = best.h; filled++; }
    else if (!b.n && best.n) b.n = best.n;
    if (!b.roofShape && best.roofShape) { b.roofShape = best.roofShape; b.roofTagged = true; }
    if (!b.roofMaterial && best.roofMaterial) b.roofMaterial = best.roofMaterial;
    if (!b.roofColour && best.roofColour) b.roofColour = best.roofColour;
    if (!b.roofHeight && best.roofHeight) b.roofHeight = best.roofHeight;
    if (!b.material && best.material && !(best.material.toLowerCase().includes("glass") && lookOfRegion(lat0, lon0) === "adobe")) b.material = best.material;
    if (!b.colour && best.colour) b.colour = best.colour;
    if ((!b.cls || b.cls === "yes") && best.cls) b.cls = best.cls;
    if (!b.subtype && best.subtype) b.subtype = best.subtype;
    if (b.minH == null && best.minH) b.minH = best.minH;
  }
  if (parts.length) applyParts(parsed, parts);
  return filled;
}

function applyParts(parsed: LiveParsed, parts: (HeightHit & { ring: XY[]; c: XY })[]): void {
  const drop = new Set<LiveBuilding>();
  const extra: LiveBuilding[] = [];
  for (const b of parsed.buildings) {
    if (b.part) continue;
    const kids = parts.filter((p) => pointInRing(p.c[0], p.c[1], b.ring) || pointInRing(centroid(b.ring)[0], centroid(b.ring)[1], p.ring));
    if (kids.length < 1) continue;
    const cover = kids.reduce((a, p) => a + Math.abs(signedArea(p.ring)), 0);
    if (cover < Math.abs(signedArea(b.ring)) * 0.35 && kids.length < 2) continue;
    drop.add(b);
    kids.forEach((p, i) => {
      extra.push({
        id: `${b.id}p${i}`, ring: orient(p.ring, true), holes: [],
        h: p.h ?? b.h, n: p.n ?? b.n, cls: b.cls, name: b.name, brand: b.brand,
        colour: p.colour || b.colour, roofColour: p.roofColour || b.roofColour, roofShape: p.roofShape || b.roofShape,
        material: p.material || b.material, roofMaterial: p.roofMaterial || b.roofMaterial,
        roofHeight: p.roofHeight ?? b.roofHeight, minH: p.minH ?? 0, shop: b.shop, amenity: b.amenity,
        office: b.office, cuisine: b.cuisine, subtype: b.subtype, storefront: b.storefront, part: true,
      });
    });
  }
  if (!drop.size) return;
  parsed.buildings = parsed.buildings.filter((b) => !drop.has(b)).concat(extra);
}

function matchHit(b: LiveBuilding, hits: (HeightHit & { ring: XY[]; c: XY })[]): (HeightHit & { ring: XY[]; c: XY }) | null {
  const c = centroid(b.ring);
  let best: (typeof hits)[number] | null = null, bestD = 10;
  for (const hit of hits) {
    const inside = hit.ring.length >= 3 && (pointInRing(c[0], c[1], hit.ring) || pointInRing(hit.c[0], hit.c[1], b.ring));
    const d = Math.hypot(c[0] - hit.c[0], c[1] - hit.c[1]);
    if (!inside && d > 8) continue;
    const score = inside ? d * 0.25 : d;
    if (score < bestD) { bestD = score; best = hit; }
  }
  return best;
}

async function overtureRelease(): Promise<string> {
  if (!releaseP) {
    releaseP = getJson(CATALOG).then((js) => String(js?.latest || "2026-12-16.0")).catch(() => "2026-12-16.0");
  }
  return releaseP;
}

async function readCollection(release: string, kind: string, columns: string[], west: number, south: number, east: number, north: number, part: boolean): Promise<HeightHit[]> {
  const collection = await getJson(`https://stac.overturemaps.org/${release}/buildings/${kind}/collection.json`);
  const boxes: number[][] = collection?.extent?.spatial?.bbox ?? [];
  const links: { href: string; rel: string }[] = collection?.links ?? [];
  const items = links.filter((l) => l.rel === "item").map((l) => l.href);
  const hits: HeightHit[] = [];
  const jobs: Promise<void>[] = [];
  for (let i = 0; i < items.length; i++) {
    const bb = boxes[i + 1] ?? boxes[0];
    if (!bb || bb[0] > east || bb[2] < west || bb[1] > north || bb[3] < south) continue;
    jobs.push((async () => {
      const item = await getJson(items[i]);
      const href = item?.assets?.aws?.href as string | undefined;
      if (!href) return;
      const rows = await readRows(href, columns, west, south, east, north, part);
      hits.push(...rows);
    })());
  }
  await Promise.all(jobs);
  return hits;
}

async function readRows(url: string, columns: string[], west: number, south: number, east: number, north: number, part: boolean): Promise<HeightHit[]> {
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
  const out: HeightHit[] = [];
  let row = 0;
  for (let i = 0; i < meta.row_groups.length; i++) {
    const n = Number(meta.row_groups[i].num_rows);
    if (groups.includes(i)) {
      const rows = await parquetReadObjects({ file, compressors, rowStart: row, rowEnd: row + n, columns });
      for (const r of rows) {
        const bb = r.bbox as { xmin: number; ymin: number; xmax: number; ymax: number } | undefined;
        if (!bb || bb.xmin > east || bb.xmax < west || bb.ymin > north || bb.ymax < south) continue;
        const height = typeof r.height === "number" && r.height > 1.5 && r.height < 500 ? r.height : null;
        const floors = typeof r.num_floors === "number" && r.num_floors > 0 ? r.num_floors : null;
        const facade = colourHex(typeof r.facade_color === "string" ? r.facade_color : null);
        const roof = colourHex(typeof r.roof_color === "string" ? r.roof_color : null);
        const cls = classFromOverture(typeof r.class === "string" ? r.class : null, typeof r.subtype === "string" ? r.subtype : null);
        const material = typeof r.facade_material === "string" ? r.facade_material : undefined;
        const roofMaterial = typeof r.roof_material === "string" ? r.roof_material : undefined;
        const roofShape = typeof r.roof_shape === "string" ? r.roof_shape.replace(/-/g, "_") : undefined;
        if (!height && !floors && !facade && !material && !cls && !roof && !roofMaterial && !roofShape && !part) continue;
        const ring = ringOf(r.geometry);
        out.push({
          lon: (bb.xmin + bb.xmax) / 2, lat: (bb.ymin + bb.ymax) / 2,
          h: height, n: floors, roofShape, roofMaterial, roofColour: roof ? `#${roof}` : undefined,
          roofHeight: typeof r.roof_height === "number" ? r.roof_height : null,
          material, colour: facade ? `#${facade}` : undefined, cls: cls ?? undefined,
          subtype: typeof r.subtype === "string" ? r.subtype : undefined,
          minH: typeof r.min_height === "number" ? r.min_height : null,
          part, buildingId: typeof r.building_id === "string" ? r.building_id : undefined, ring,
        });
      }
    }
    row += n;
  }
  return out;
}

function ringOf(geom: unknown): XY[] {
  if (!geom || typeof geom !== "object") return [];
  const g = geom as { type?: string; coordinates?: unknown };
  if (g.type === "Polygon" && Array.isArray(g.coordinates) && Array.isArray(g.coordinates[0])) {
    return (g.coordinates[0] as number[][]).map((p) => [p[0], p[1]] as XY);
  }
  if (g.type === "MultiPolygon" && Array.isArray(g.coordinates) && Array.isArray((g.coordinates as unknown[])[0])) {
    const first = (g.coordinates as number[][][][])[0]?.[0];
    return first ? first.map((p) => [p[0], p[1]] as XY) : [];
  }
  return [];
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
