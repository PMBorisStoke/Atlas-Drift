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
        const hex = await sampleFacade(url, plat, plon);
        if (hex) out.push({ lat: plat, lon: plon, hex, src: "kartaview" });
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
        const hex = await sampleFacade(url, c?.lat ?? plat, c?.lon ?? plon);
        if (hex) out.push({ lat: c?.lat ?? plat, lon: c?.lon ?? plon, hex, src: "wikimedia" });
        if (out.length >= 24) return out;
      }
    } catch { /* skip this geosearch */ }
  }
  return out;
}

async function sampleFacade(url: string, lat: number, lon: number): Promise<string | null> {
  const img = await fetchRaster(url, lon, lat, lon, lat, 10000);
  if (!img) return null;
  const samples: [number, number, number][] = [];
  // Prefer the middle band of a street photo, where walls sit, and skip sky, road and foliage.
  const bands: [number, number, number, number][] = [
    [0.16, 0.84, 0.30, 0.62],
    [0.08, 0.42, 0.28, 0.70],
    [0.58, 0.92, 0.28, 0.70],
  ];
  for (const [x0f, x1f, y0f, y1f] of bands) {
    const x0 = Math.floor(img.w * x0f), x1 = Math.floor(img.w * x1f);
    const y0 = Math.floor(img.h * y0f), y1 = Math.floor(img.h * y1f);
    for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) {
      const k = (y * img.w + x) * 4;
      const rgb: [number, number, number] = [img.data[k], img.data[k + 1], img.data[k + 2]];
      const L = lum(rgb);
      if (L < 48 || L > 228) continue;
      if (rgb[2] > rgb[0] + 18 && rgb[2] > rgb[1] + 8) continue; // sky
      if (rgb[1] > rgb[0] + 16 && rgb[1] > rgb[2] + 10) continue; // foliage
      if (L < 90 && Math.abs(rgb[0] - rgb[1]) < 12 && Math.abs(rgb[1] - rgb[2]) < 12) continue; // asphalt
      samples.push(rgb);
    }
  }
  const med = medianRgb(samples);
  return med ? hexOf(med) : null;
}

export function applyFacadeCues(buildings: LiveBuilding[], cues: FacadeCue[], lat0: number, lon0: number): number {
  if (!cues.length) return 0;
  const taken = new Set<LiveBuilding>();
  let n = 0;
  // Each street photo colours only the nearest unpainted building, so one cue cannot flatten a block.
  for (const cue of cues) {
    if (!plausibleWall(cue.hex)) continue;
    let best: LiveBuilding | null = null, dist = 32;
    for (const b of buildings) {
      if (b.colour || taken.has(b)) continue;
      const c = centroid(b.ring);
      const lat = lat0 - c[1] / 110540;
      const lon = lon0 + c[0] / (111320 * Math.cos((lat0 * Math.PI) / 180));
      const d = Math.hypot((cue.lon - lon) * 85000, (cue.lat - lat) * 111000);
      if (d < dist) { best = b; dist = d; }
    }
    if (best) { best.colour = `#${cue.hex}`; taken.add(best); n++; }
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
