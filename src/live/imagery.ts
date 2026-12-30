/** USGS Imagery / NAIP colour samples. Imagery is never displayed. */

import { fetchRaster, hexOf, lum, medianRgb, sampleRgb, type Raster } from "./raster";
import type { LiveBuilding } from "./osm";
import { centroid, type XY } from "./geom";

const USGS = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export";
const NAIP = "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage";
const USDA = "https://apps.geo.fpac.usda.gov/geo-imagery/rest/services/naip/conus_naip/ImageServer/exportImage";

export async function fetchAerial(west: number, south: number, east: number, north: number): Promise<{ img: Raster; src: string } | null> {
  const { cached, raceOk, NET_MS } = await import("./net");
  const { sourceKey } = await import("./cache");
  return cached(sourceKey("aerial", [west, south, east, north]), async () => {
    // The servers widen a box to match the picture's shape unless told not to, which moved every colour by up to a fifth of the way.
    const wide = 512, high = Math.max(64, Math.round((wide * (north - south)) / (east - west)));
    const q = `bbox=${west},${south},${east},${north}&bboxSR=4326&imageSR=4326&size=${wide},${high}&format=jpg&adjustAspectRatio=false&f=image`;
    return raceOk([
      async () => {
        const img = await fetchRaster(`${USDA}?${q}`, west, south, east, north, NET_MS);
        return img ? { img, src: "USDA NAIP" } : null;
      },
      async () => {
        const img = await fetchRaster(`${NAIP}?${q}`, west, south, east, north, NET_MS);
        return img ? { img, src: "USGS NAIP" } : null;
      },
      async () => {
        const img = await fetchRaster(`${USGS}?${q}`, west, south, east, north, NET_MS);
        return img ? { img, src: "USGS Imagery" } : null;
      },
    ]);
  }, (v) => !!v);
}

/** Green canopy score from NAIP, 0–100. Used only as a tree hint, never as a texture. */
export function canopyHint(img: Raster, lat: number, lon: number): number {
  const rgb = sampleRgb(img, lat, lon);
  if (!rgb) return 0;
  const [r, g, b] = rgb;
  const lum = r * 0.3 + g * 0.59 + b * 0.11;
  if (lum < 28 || lum > 190) return 0;
  if (g < r + 8 || g < b + 4) return 0;
  const ndvi = (g - r) / Math.max(1, g + r);
  if (ndvi < 0.08) return 0;
  return Math.max(0, Math.min(100, Math.round(ndvi * 220 + (g - b) * 0.4)));
}

export function stylizedGround(rgb: [number, number, number]): [number, number, number] | null {
  const [r, g, b] = rgb;
  const lum = r * 0.3 + g * 0.59 + b * 0.11;
  if (Math.abs(r - g) < 16 && Math.abs(g - b) < 16 && lum < 120) return [118, 118, 114];
  if (g > r + 8 && g > b + 4 && lum > 55) return lum > 120 ? [92, 128, 58] : [62, 104, 42];
  if (g > r + 2 && lum > 90 && lum < 160) return [132, 128, 72];
  if (r > g + 6 && r > b && lum > 70 && lum < 175) return [138, 112, 72];
  if (lum > 150) return [168, 150, 118];
  return null;
}

export function sampleRoof(img: Raster, ring: XY[], lat0: number, lon0: number): string | undefined {
  const c = centroid(ring);
  const samples: [number, number, number][] = [];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const x = c[0] * 0.55 + p[0] * 0.45, z = c[1] * 0.55 + p[1] * 0.45;
    const lat = lat0 - z / 110540;
    const lon = lon0 + x / (111320 * Math.cos((lat0 * Math.PI) / 180));
    const rgb = sampleRgb(img, lat, lon);
    if (rgb && lum(rgb) > 28 && lum(rgb) < 230) samples.push(rgb);
  }
  const midLat = lat0 - c[1] / 110540;
  const midLon = lon0 + c[0] / (111320 * Math.cos((lat0 * Math.PI) / 180));
  const mid = sampleRgb(img, midLat, midLon);
  if (mid) samples.push(mid);
  const med = medianRgb(samples);
  if (!med || lum(med) < 30) return undefined;
  // Skip samples that read as lawn, asphalt or wall rather than a roof.
  if (med[1] > med[0] + 12 && med[1] > med[2] + 8) return undefined;
  if (lum(med) < 70 && Math.abs(med[0] - med[1]) < 14 && Math.abs(med[1] - med[2]) < 14) return undefined;
  return hexOf(med);
}

export function sampleGround(img: Raster, lat: number, lon: number): [number, number, number] | null {
  return sampleRgb(img, lat, lon);
}

/** Grey pavement in an aerial sample. Photos are never drawn; this only sizes a cul-de-sac. */
export function pavementSample(img: Raster, lat: number, lon: number): boolean {
  const rgb = sampleRgb(img, lat, lon);
  return !!rgb && pavementRgb(rgb);
}

export function pavementRgb(rgb: [number, number, number]): boolean {
  const [r, g, b] = rgb;
  const lum = r * 0.3 + g * 0.59 + b * 0.11;
  if (lum < 38 || lum > 172) return false;
  if (g > r + 10 && g > b + 6) return false;
  return Math.max(r, g, b) - Math.min(r, g, b) < 34;
}

/** Lawn or planted yard. A driveway path that reads as lawn is evidence of no pavement. */
export function lawnRgb(rgb: [number, number, number]): boolean {
  const [r, g, b] = rgb;
  const lum = r * 0.3 + g * 0.59 + b * 0.11;
  return lum > 36 && lum < 168 && g > r + 8 && g > b + 4;
}

/** Concrete or asphalt between a garage and the curb, including bright suburban slabs. */
export function drivewayPavementRgb(rgb: [number, number, number]): boolean {
  const [r, g, b] = rgb;
  if (lawnRgb(rgb)) return false;
  const lum = r * 0.3 + g * 0.59 + b * 0.11;
  if (lum < 78 || lum > 228) return false;
  // Warm roof tile and bare dirt are not a driveway slab.
  if (r > g + 22 && r > b + 16) return false;
  return Math.max(r, g, b) - Math.min(r, g, b) < 52;
}

export function drivewayPavement(img: Raster, lat: number, lon: number): boolean {
  const rgb = sampleRgb(img, lat, lon);
  return !!rgb && drivewayPavementRgb(rgb);
}

export function lawnSample(img: Raster, lat: number, lon: number): boolean {
  const rgb = sampleRgb(img, lat, lon);
  return !!rgb && lawnRgb(rgb);
}

export function applyRoofColours(buildings: LiveBuilding[], img: Raster, lat0: number, lon0: number): number {
  let n = 0;
  for (const b of buildings) {
    if (b.roofColour) continue;
    const hex = sampleRoof(img, b.ring, lat0, lon0);
    if (hex) { b.roofColour = `#${hex}`; n++; }
  }
  return n;
}
