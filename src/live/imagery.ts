/** USGS Imagery / NAIP colour samples. Imagery is never displayed. */

import { fetchRaster, hexOf, lum, medianRgb, sampleRgb, type Raster } from "./raster";
import type { LiveBuilding } from "./osm";
import { centroid, type XY } from "./geom";

const USGS = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export";
const NAIP = "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage";

export async function fetchAerial(west: number, south: number, east: number, north: number): Promise<{ img: Raster; src: string } | null> {
  const size = 512;
  const naip = `${NAIP}?bbox=${west},${south},${east},${north}&bboxSR=4326&imageSR=4326&size=${size},${size}&format=jpg&f=image`;
  const usgs = `${USGS}?bbox=${west},${south},${east},${north}&bboxSR=4326&imageSR=4326&size=${size},${size}&format=jpg&f=image`;
  const a = await fetchRaster(naip, west, south, east, north, 14000);
  if (a) return { img: a, src: "USGS NAIP" };
  const b = await fetchRaster(usgs, west, south, east, north, 14000);
  if (b) return { img: b, src: "USGS Imagery" };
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

export function applyRoofColours(buildings: LiveBuilding[], img: Raster, lat0: number, lon0: number): number {
  let n = 0;
  for (const b of buildings) {
    if (b.roofColour) continue;
    const hex = sampleRoof(img, b.ring, lat0, lon0);
    if (hex) { b.roofColour = `#${hex}`; n++; }
  }
  return n;
}
