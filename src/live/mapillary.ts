/** Optional Mapillary street-level cues. Photos are sampled in memory and never drawn or stored. */

import { localAt } from "../geo";
import { applyFacadeCues, readFacade, type FacadeCue } from "./facade";
import { fetchRaster } from "./raster";
import type { LiveParsed } from "./osm";

const GRAPH = "https://graph.mapillary.com";
const KEY = "atlas-drift-v3";

export interface MapillaryHit {
  cues: FacadeCue[];
  marks: { kind: string; x: number; z: number; text?: string }[];
  lamps: [number, number][];
  benches: [number, number][];
}

export function mapillaryToken(explicit?: string | null): string {
  const given = (explicit ?? "").trim();
  if (given) return given;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { mapillaryToken?: string };
    if (typeof saved.mapillaryToken === "string" && saved.mapillaryToken.trim()) return saved.mapillaryToken.trim();
  } catch { /* private mode */ }
  const env = String(import.meta.env.VITE_MAPILLARY_TOKEN ?? "").trim();
  return env;
}

export async function fetchMapillary(lat: number, lon: number, token: string, west: number, south: number, east: number, north: number): Promise<MapillaryHit> {
  const empty: MapillaryHit = { cues: [], marks: [], lamps: [], benches: [] };
  if (!token) return empty;
  const bbox = clampBbox(west, south, east, north);
  const [cues, features] = await Promise.all([
    sampleImages(token, bbox, lat, lon).catch(() => []),
    readFeatures(token, bbox, lat, lon).catch(() => ({ marks: [], lamps: [], benches: [] })),
  ]);
  return { cues, ...features };
}

export function applyMapillary(parsed: LiveParsed, hit: MapillaryHit, lat0: number, lon0: number, adobe = false): number {
  let n = applyFacadeCues(parsed.buildings, hit.cues, lat0, lon0, adobe);
  for (const mark of hit.marks) {
    if (parsed.marks.some((m) => m.kind === mark.kind && Math.hypot(m.x - mark.x, m.z - mark.z) < 12)) continue;
    parsed.marks.push(mark);
    n++;
  }
  for (const lamp of hit.lamps) {
    if (parsed.lamps.some(([x, z]) => Math.hypot(x - lamp[0], z - lamp[1]) < 10)) continue;
    parsed.lamps.push(lamp);
    n++;
  }
  for (const bench of hit.benches) {
    if (parsed.benches.some(([x, z]) => Math.hypot(x - bench[0], z - bench[1]) < 8)) continue;
    parsed.benches.push(bench);
    n++;
  }
  return n;
}

async function sampleImages(token: string, bbox: string, lat0: number, lon0: number): Promise<FacadeCue[]> {
  const js = await graph(token, `/images?fields=id,thumb_256_url,computed_geometry,compass_angle&bbox=${bbox}&limit=18`);
  const rows = Array.isArray(js?.data) ? js.data as Record<string, unknown>[] : [];
  const cues: FacadeCue[] = [];
  for (const row of rows.slice(0, 12)) {
    const url = typeof row.thumb_256_url === "string" ? row.thumb_256_url : "";
    const geom = row.computed_geometry as { coordinates?: number[] } | undefined;
    const lon = Number(geom?.coordinates?.[0]), lat = Number(geom?.coordinates?.[1]);
    if (!url || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const img = await fetchRaster(url, lon, lat, lon, lat, 8000);
    if (!img) continue;
    const look = readFacade(img);
    if (!look) continue;
    cues.push({ lat, lon, src: "mapillary", ...look });
    if (cues.length >= 10) break;
  }
  void lat0; void lon0;
  return cues;
}

async function readFeatures(token: string, bbox: string, lat0: number, lon0: number): Promise<Pick<MapillaryHit, "marks" | "lamps" | "benches">> {
  const values = "regulatory--stop,regulatory--maximum-speed-limit*,object--street-light,object--fire-hydrant,object--bench";
  const js = await graph(token, `/map_features?fields=id,object_value,geometry&bbox=${bbox}&object_values=${encodeURIComponent(values)}&limit=180`);
  const rows = Array.isArray(js?.data) ? js.data as Record<string, unknown>[] : [];
  const marks: MapillaryHit["marks"] = [];
  const lamps: [number, number][] = [];
  const benches: [number, number][] = [];
  for (const row of rows) {
    const geom = row.geometry as { coordinates?: number[] } | undefined;
    const lon = Number(geom?.coordinates?.[0]), lat = Number(geom?.coordinates?.[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const p = localAt(lat, lon, lat0, lon0);
    const value = String(row.object_value || "").toLowerCase();
    if (value.includes("stop") && value.includes("regulatory")) marks.push({ kind: "stop", x: p.x, z: p.z });
    else if (value.includes("maximum-speed-limit") || value.includes("speed-limit")) {
      const n = value.match(/(\d{2,3})/);
      marks.push({ kind: "speed", x: p.x, z: p.z, text: n ? n[1] : undefined });
    } else if (value.includes("street-light") || value.includes("street_light")) lamps.push([p.x, p.z]);
    else if (value.includes("fire-hydrant") || value.includes("hydrant")) marks.push({ kind: "hydrant", x: p.x, z: p.z });
    else if (value.includes("bench")) benches.push([p.x, p.z]);
  }
  return { marks, lamps, benches };
}

function clampBbox(west: number, south: number, east: number, north: number): string {
  let w = west, s = south, e = east, n = north;
  const area = () => Math.max(0, e - w) * Math.max(0, n - s);
  while (area() >= 0.0095) {
    const cx = (w + e) / 2, cy = (s + n) / 2;
    w = cx - (cx - w) * 0.85; e = cx + (e - cx) * 0.85;
    s = cy - (cy - s) * 0.85; n = cy + (n - cy) * 0.85;
  }
  return `${w},${s},${e},${n}`;
}

async function graph(token: string, path: string): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(`${GRAPH}${path}`, {
      signal: ctrl.signal, mode: "cors",
      headers: { Authorization: `OAuth ${token}` },
    });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}
