/** Street-level colour cues from KartaView and Wikimedia Commons. Photos are never rendered. */

import { fetchRaster, hexOf, lum, medianRgb } from "./raster";
import type { LiveBuilding } from "./osm";
import { centroid } from "./geom";

export interface FacadeCue {
  lat: number;
  lon: number;
  hex: string;
  src: string;
}

export async function fetchFacadeCues(lat: number, lon: number): Promise<{ cues: FacadeCue[]; src: string[] }> {
  const src: string[] = [];
  const cues: FacadeCue[] = [];
  const karta = await kartaview(lat, lon);
  if (karta.length) { cues.push(...karta); src.push("KartaView"); }
  const commons = await wikimedia(lat, lon);
  if (commons.length) { cues.push(...commons); src.push("Wikimedia Commons"); }
  return { cues, src };
}

async function kartaview(lat: number, lon: number): Promise<FacadeCue[]> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    const r = await fetch(`https://api.kartaview.org/2.0/photo/?lat=${lat}&lng=${lon}&zoomLevel=16&radius=280`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) return [];
    const js = await r.json() as { result?: { data?: Record<string, unknown>[] }; data?: Record<string, unknown>[] };
    const data = js.result?.data ?? js.data ?? [];
    const out: FacadeCue[] = [];
    for (const p of data.slice(0, 12)) {
      const plat = Number(p.lat ?? p.latitude);
      const plon = Number(p.lng ?? p.lon ?? p.longitude);
      const thumbs = p.imageThumbs as Record<string, string> | undefined;
      const url = thumbs?.large || thumbs?.medium || String(p.fileurlTh || p.imageThUrl || p.fileurl || p.imageUrl || "");
      if (!plat || !plon || !url) continue;
      const hex = await sampleFacade(url, plat, plon);
      if (hex) out.push({ lat: plat, lon: plon, hex, src: "kartaview" });
    }
    return out;
  } catch {
    return [];
  }
}

async function wikimedia(lat: number, lon: number): Promise<FacadeCue[]> {
  try {
    const q = new URLSearchParams({
      action: "query", format: "json", origin: "*", generator: "geosearch",
      ggscoord: `${lat}|${lon}`, ggsradius: "800", ggslimit: "8", ggsnamespace: "6",
      prop: "imageinfo|coordinates", iiprop: "url", iiurlwidth: "240",
    });
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    const r = await fetch(`https://commons.wikimedia.org/w/api.php?${q}`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) return [];
    const js = await r.json() as { query?: { pages?: Record<string, { coordinates?: { lat: number; lon: number }[]; imageinfo?: { thumburl?: string; url?: string }[] }> } };
    const pages = Object.values(js.query?.pages ?? {});
    const out: FacadeCue[] = [];
    for (const p of pages) {
      const url = p.imageinfo?.[0]?.thumburl || p.imageinfo?.[0]?.url;
      const c = p.coordinates?.[0];
      if (!url) continue;
      const hex = await sampleFacade(url, c?.lat ?? lat, c?.lon ?? lon);
      if (hex) out.push({ lat: c?.lat ?? lat, lon: c?.lon ?? lon, hex, src: "wikimedia" });
    }
    return out;
  } catch {
    return [];
  }
}

async function sampleFacade(url: string, lat: number, lon: number): Promise<string | null> {
  const img = await fetchRaster(url, lon, lat, lon, lat, 10000);
  if (!img) return null;
  const samples: [number, number, number][] = [];
  const x0 = Math.floor(img.w * 0.18), x1 = Math.floor(img.w * 0.82);
  const y0 = Math.floor(img.h * 0.28), y1 = Math.floor(img.h * 0.72);
  for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) {
    const k = (y * img.w + x) * 4;
    const rgb: [number, number, number] = [img.data[k], img.data[k + 1], img.data[k + 2]];
    if (lum(rgb) >= 55 && lum(rgb) <= 220) samples.push(rgb);
  }
  const med = medianRgb(samples);
  return med ? hexOf(med) : null;
}

export function applyFacadeCues(buildings: LiveBuilding[], cues: FacadeCue[], lat0: number, lon0: number): number {
  if (!cues.length) return 0;
  let n = 0;
  for (const b of buildings) {
    if (b.colour) continue;
    const c = centroid(b.ring);
    const lat = lat0 - c[1] / 110540;
    const lon = lon0 + c[0] / (111320 * Math.cos((lat0 * Math.PI) / 180));
    let best: FacadeCue | null = null, dist = 18;
    for (const cue of cues) {
      const d = Math.hypot((cue.lon - lon) * 85000, (cue.lat - lat) * 111000);
      if (d < dist) { best = cue; dist = d; }
    }
    if (best) { b.colour = `#${best.hex}`; n++; }
  }
  return n;
}
