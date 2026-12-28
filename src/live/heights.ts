/** Overture building heights from public GeoParquet. OSM and FEMA heights stay in front. */

import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { localAt } from "../geo";
import { centroid, pointInRing, type XY } from "./geom";
import type { LiveParsed } from "./osm";

export interface HeightHit {
  lon: number;
  lat: number;
  h: number | null;
  n: number | null;
  roofShape?: string;
  ring: XY[];
}

const CATALOG = "https://stac.overturemaps.org/catalog.json";
let releaseP: Promise<string> | null = null;

export async function fetchOvertureHeights(west: number, south: number, east: number, north: number): Promise<HeightHit[]> {
  const release = await overtureRelease();
  const collection = await getJson(`https://stac.overturemaps.org/${release}/buildings/building/collection.json`);
  const boxes: number[][] = collection?.extent?.spatial?.bbox ?? [];
  const links: { href: string; rel: string }[] = collection?.links ?? [];
  const items = links.filter((l) => l.rel === "item").map((l) => l.href);
  const hits: HeightHit[] = [];
  const jobs: Promise<void>[] = [];
  for (let i = 0; i < items.length; i++) {
    const bb = boxes[i + 1];
    if (!bb || bb[0] > east || bb[2] < west || bb[1] > north || bb[3] < south) continue;
    jobs.push((async () => {
      const item = await getJson(items[i]);
      const href = item?.assets?.aws?.href as string | undefined;
      if (!href) return;
      const part = await readHeights(href, west, south, east, north);
      hits.push(...part);
    })());
  }
  await Promise.all(jobs);
  return hits;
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
  for (const b of parsed.buildings) {
    if (b.h && b.h > 2) continue;
    const c = centroid(b.ring);
    let best: (typeof local)[number] | null = null, bestD = 10;
    for (const hit of local) {
      const inside = hit.ring.length >= 3 && (pointInRing(c[0], c[1], hit.ring) || pointInRing(hit.c[0], hit.c[1], b.ring));
      const d = Math.hypot(c[0] - hit.c[0], c[1] - hit.c[1]);
      if (!inside && d > 8) continue;
      const score = inside ? d * 0.25 : d;
      if (score < bestD) { bestD = score; best = hit; }
    }
    if (!best) continue;
    if (best.h && best.h > 2) { b.h = best.h; filled++; }
    else if (!b.n && best.n) b.n = best.n;
    if (!b.roofShape && best.roofShape) b.roofShape = best.roofShape;
  }
  return filled;
}

async function overtureRelease(): Promise<string> {
  if (!releaseP) {
    releaseP = getJson(CATALOG).then((js) => String(js?.latest || "2026-12-16.0")).catch(() => "2026-12-16.0");
  }
  return releaseP;
}

async function readHeights(url: string, west: number, south: number, east: number, north: number): Promise<HeightHit[]> {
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
      const rows = await parquetReadObjects({
        file, compressors, rowStart: row, rowEnd: row + n,
        columns: ["height", "num_floors", "bbox", "geometry", "roof_shape"],
      });
      for (const r of rows) {
        const bb = r.bbox as { xmin: number; ymin: number; xmax: number; ymax: number } | undefined;
        if (!bb || bb.xmin > east || bb.xmax < west || bb.ymin > north || bb.ymax < south) continue;
        const height = typeof r.height === "number" && r.height > 1.5 && r.height < 500 ? r.height : null;
        const floors = typeof r.num_floors === "number" && r.num_floors > 0 ? r.num_floors : null;
        if (!height && !floors) continue;
        const ring = ringOf(r.geometry);
        out.push({
          lon: (bb.xmin + bb.xmax) / 2, lat: (bb.ymin + bb.ymax) / 2,
          h: height, n: floors, roofShape: typeof r.roof_shape === "string" ? r.roof_shape : undefined, ring,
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
