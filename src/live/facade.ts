/** Street-level cues from Panoramax, KartaView, and Wikimedia Commons. Photos are never rendered. */

import { fetchRaster, hexOf, lum, medianRgb, type Raster } from "./raster";
import type { LiveBuilding } from "./osm";
import { centroid } from "./geom";

export interface FacadeCue {
  lat: number;
  lon: number;
  hex: string;
  src: string;
  material?: string;
  win?: string;
  storefront?: boolean;
}

export async function fetchFacadeCues(lat: number, lon: number): Promise<{ cues: FacadeCue[]; src: string[] }> {
  const src: string[] = [];
  const cues: FacadeCue[] = [];
  const dLat = 0.0046, dLon = 0.0052 / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const pano = await panoramax(lon - dLon, lat - dLat, lon + dLon, lat + dLat);
  if (pano.length) { cues.push(...pano); src.push("Panoramax"); }
  const karta = await kartaview(lat, lon);
  if (karta.length) { cues.push(...karta); src.push("KartaView"); }
  const commons = await wikimedia(lat, lon);
  if (commons.length) { cues.push(...commons); src.push("Wikimedia Commons"); }
  const trail = await opentrailview(lat, lon);
  if (trail.length) { cues.push(...trail); src.push("OpenTrailView"); }
  return { cues, src };
}

async function opentrailview(lat: number, lon: number): Promise<FacadeCue[]> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch(`https://www.opentrailview.org/panorama/nearby/${lon}/${lat}/8`, { signal: ctrl.signal, mode: "cors" });
    clearTimeout(t);
    if (!r.ok) return [];
    const rows = await r.json() as { id?: number; lat?: number; lon?: number }[];
    const out: FacadeCue[] = [];
    for (const p of (Array.isArray(rows) ? rows : []).slice(0, 6)) {
      const plat = Number(p.lat), plon = Number(p.lon), id = Number(p.id);
      if (!id || !Number.isFinite(plat) || !Number.isFinite(plon)) continue;
      if (Math.hypot((plon - lon) * 85000, (plat - lat) * 111000) > 450) continue;
      const cue = await sampleFacade(`https://www.opentrailview.org/panorama/${id}.r320.jpg`, plat, plon, "opentrailview");
      if (cue) out.push(cue);
    }
    return out;
  } catch {
    return [];
  }
}

async function panoramax(west: number, south: number, east: number, north: number): Promise<FacadeCue[]> {
  const apis = ["https://api.panoramax.xyz/api", "https://panoramax.openstreetmap.fr/api"];
  for (const api of apis) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 10000);
      const r = await fetch(`${api}/search?bbox=${west},${south},${east},${north}&limit=18`, { signal: ctrl.signal, mode: "cors" });
      clearTimeout(t);
      if (!r.ok) continue;
      const js = await r.json() as { features?: { geometry?: { coordinates?: number[] }; assets?: Record<string, { href?: string }> }[] };
      const out: FacadeCue[] = [];
      for (const f of (js.features ?? []).slice(0, 16)) {
        const lon = f.geometry?.coordinates?.[0], lat = f.geometry?.coordinates?.[1];
        const url = f.assets?.sd?.href || f.assets?.thumb?.href;
        if (lat == null || lon == null || !url) continue;
        const cue = await sampleFacade(url, lat, lon, "panoramax");
        if (cue) out.push(cue);
      }
      if (out.length) return out;
    } catch { /* try the next public instance */ }
  }
  return [];
}

async function kartaview(lat: number, lon: number): Promise<FacadeCue[]> {
  const spots: [number, number][] = [[lat, lon], [lat + 0.0016, lon], [lat - 0.0016, lon], [lat, lon + 0.0018], [lat, lon - 0.0018]];
  const seen = new Set<string>();
  const out: FacadeCue[] = [];
  for (const [plat0, plon0] of spots) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 10000);
      const r = await fetch(`https://api.kartaview.org/2.0/photo/?lat=${plat0}&lng=${plon0}&zoomLevel=16&radius=320`, { signal: ctrl.signal });
      clearTimeout(t);
      if (!r.ok) continue;
      const js = await r.json() as { result?: { data?: Record<string, unknown>[] }; data?: Record<string, unknown>[] };
      const data = js.result?.data ?? js.data ?? [];
      for (const p of data.slice(0, 10)) {
        const plat = Number(p.lat ?? p.latitude);
        const plon = Number(p.lng ?? p.lon ?? p.longitude);
        const thumbs = p.imageThumbs as Record<string, string> | undefined;
        const url = thumbs?.large || thumbs?.medium || String(p.fileurlTh || p.imageThUrl || p.fileurl || p.imageUrl || "");
        const key = `${plat.toFixed(5)},${plon.toFixed(5)},${url}`;
        if (!plat || !plon || !url || seen.has(key)) continue;
        seen.add(key);
        const cue = await sampleFacade(url, plat, plon, "kartaview");
        if (cue) out.push(cue);
        if (out.length >= 28) return out;
      }
    } catch { /* CORS or timeout: try the next nearby query */ }
  }
  return out;
}

async function wikimedia(lat: number, lon: number): Promise<FacadeCue[]> {
  const spots: [number, number][] = [[lat, lon], [lat + 0.0024, lon + 0.0024], [lat - 0.0024, lon - 0.0024]];
  const seen = new Set<string>();
  const out: FacadeCue[] = [];
  for (const [plat, plon] of spots) {
    try {
      const q = new URLSearchParams({
        action: "query", format: "json", origin: "*", generator: "geosearch",
        ggscoord: `${plat}|${plon}`, ggsradius: "1000", ggslimit: "16", ggsnamespace: "6",
        prop: "imageinfo|coordinates", iiprop: "url|mime", iiurlwidth: "320",
      });
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 12000);
      const r = await fetch(`https://commons.wikimedia.org/w/api.php?${q}`, { signal: ctrl.signal });
      clearTimeout(t);
      if (!r.ok) continue;
      const js = await r.json() as { query?: { pages?: Record<string, { coordinates?: { lat: number; lon: number }[]; imageinfo?: { thumburl?: string; url?: string; mime?: string }[] }> } };
      for (const p of Object.values(js.query?.pages ?? {})) {
        const info = p.imageinfo?.[0];
        const mime = info?.mime ?? "";
        if (mime && !/^image\/(jpeg|png|webp)$/.test(mime)) continue;
        const url = info?.thumburl || info?.url;
        const c = p.coordinates?.[0];
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const cue = await sampleFacade(url, c?.lat ?? plat, c?.lon ?? plon, "wikimedia");
        if (cue) out.push(cue);
        if (out.length >= 24) return out;
      }
    } catch { /* skip this geosearch */ }
  }
  return out;
}

async function sampleFacade(url: string, lat: number, lon: number, src: string): Promise<FacadeCue | null> {
  const img = await fetchRaster(url, lon, lat, lon, lat, 10000);
  if (!img) return null;
  const look = readFacade(img);
  if (!look) return null;
  return { lat, lon, src, ...look };
}

export function readFacade(img: Raster): { hex: string; material?: string; win?: string; storefront?: boolean } | null {
  const samples: [number, number, number][] = [];
  const bands: [number, number, number, number][] = [
    [0.16, 0.84, 0.30, 0.62],
    [0.08, 0.42, 0.28, 0.70],
    [0.58, 0.92, 0.28, 0.70],
  ];
  let brick = 0, glass = 0, wood = 0, metal = 0, kept = 0;
  let darkCols = 0, cols = 0, groundGlass = 0, groundN = 0;
  for (const [x0f, x1f, y0f, y1f] of bands) {
    const x0 = Math.floor(img.w * x0f), x1 = Math.floor(img.w * x1f);
    const y0 = Math.floor(img.h * y0f), y1 = Math.floor(img.h * y1f);
    for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) {
      const k = (y * img.w + x) * 4;
      const rgb: [number, number, number] = [img.data[k], img.data[k + 1], img.data[k + 2]];
      const L = lum(rgb);
      if (L < 48 || L > 228) continue;
      if (rgb[2] > rgb[0] + 18 && rgb[2] > rgb[1] + 8) continue;
      if (rgb[1] > rgb[0] + 16 && rgb[1] > rgb[2] + 10) continue;
      if (L < 90 && Math.abs(rgb[0] - rgb[1]) < 12 && Math.abs(rgb[1] - rgb[2]) < 12) continue;
      samples.push(rgb);
      kept++;
      if (rgb[0] > rgb[1] + 12 && rgb[0] > rgb[2] + 8 && L < 170) brick++;
      if (rgb[2] > rgb[0] + 6 && Math.abs(rgb[1] - rgb[2]) < 18 && L > 90 && L < 190) glass++;
      if (rgb[0] > rgb[2] + 10 && rgb[1] > rgb[2] && L > 70 && L < 160 && rgb[0] - rgb[1] < 28) wood++;
      if (Math.abs(rgb[0] - rgb[1]) < 10 && Math.abs(rgb[1] - rgb[2]) < 10 && L > 100 && L < 190) metal++;
    }
  }
  // Window rhythm: count dark vertical gaps across the middle band.
  const yA = Math.floor(img.h * 0.34), yB = Math.floor(img.h * 0.58);
  for (let x = Math.floor(img.w * 0.18); x < img.w * 0.82; x += 4) {
    let dark = 0, n = 0;
    for (let y = yA; y < yB; y += 3) {
      const k = (y * img.w + x) * 4;
      const L = lum([img.data[k], img.data[k + 1], img.data[k + 2]]);
      if (L < 70) dark++;
      n++;
    }
    cols++;
    if (n && dark / n > 0.28) darkCols++;
  }
  const gy0 = Math.floor(img.h * 0.58), gy1 = Math.floor(img.h * 0.78);
  for (let y = gy0; y < gy1; y += 3) for (let x = Math.floor(img.w * 0.2); x < img.w * 0.8; x += 4) {
    const k = (y * img.w + x) * 4;
    const rgb: [number, number, number] = [img.data[k], img.data[k + 1], img.data[k + 2]];
    const L = lum(rgb);
    groundN++;
    if (L > 70 && L < 170 && rgb[2] + 4 >= rgb[0] && Math.abs(rgb[0] - rgb[1]) < 22) groundGlass++;
  }
  const med = medianRgb(samples);
  if (!med) return null;
  const hex = hexOf(med);
  let material: string | undefined;
  if (kept) {
    if (brick / kept > 0.28) material = "brick";
    else if (glass / kept > 0.34) material = "glass";
    else if (wood / kept > 0.30) material = "wood";
    else if (metal / kept > 0.42) material = "metal";
    else material = "stucco";
  }
  const rhythm = cols ? darkCols / cols : 0;
  const win = material === "glass" || rhythm > 0.42 ? "curtain" : rhythm > 0.22 ? "ribbon" : "sash";
  const storefront = groundN > 0 && groundGlass / groundN > 0.28;
  return { hex, material, win, storefront };
}

export function applyFacadeCues(buildings: LiveBuilding[], cues: FacadeCue[], lat0: number, lon0: number, adobe = false): number {
  if (!cues.length) return 0;
  const taken = new Set<LiveBuilding>();
  let n = 0;
  for (const cue of cues) {
    if (!plausibleWall(cue.hex)) continue;
    let best: LiveBuilding | null = null, dist = 32;
    for (const b of buildings) {
      if (taken.has(b)) continue;
      const c = centroid(b.ring);
      const lat = lat0 - c[1] / 110540;
      const lon = lon0 + c[0] / (111320 * Math.cos((lat0 * Math.PI) / 180));
      const d = Math.hypot((cue.lon - lon) * 85000, (cue.lat - lat) * 111000);
      if (d < dist) { best = b; dist = d; }
    }
    if (!best) continue;
    taken.add(best);
    if (!best.colour) best.colour = `#${cue.hex}`;
    if (!best.material && cue.material && !(adobe && cue.material === "glass")) best.material = cue.material;
    if (!best.win && cue.win && !(adobe && cue.win === "curtain" && cue.material !== "glass")) best.win = cue.win;
    if (cue.storefront && !best.storefront && !best.shop) best.storefront = true;
    n++;
  }
  return n;
}

function plausibleWall(hex: string): boolean {
  const s = hex.replace("#", "");
  if (s.length !== 6) return false;
  const r = parseInt(s.slice(0, 2), 16), g = parseInt(s.slice(2, 4), 16), b = parseInt(s.slice(4, 6), 16);
  const lum = r * 0.3 + g * 0.59 + b * 0.11;
  if (lum < 70 || lum > 220) return false;
  if (g > r + 18 && g > b + 10) return false;
  if (b > r + 16 && b > g + 8) return false;
  return true;
}
