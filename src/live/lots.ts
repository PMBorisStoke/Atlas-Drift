/** Per-lot NAIP samples: roof colour, yard cover, canopy, and setbacks. Never a texture. */

import { hexOf, lum, medianRgb, sampleRgb, type Raster } from "./raster";
import type { LiveBuilding, LiveParsed, LiveRoad } from "./osm";
import { centroid, closestOnLine, pointInRing, signedArea, type XY } from "./geom";
import { DRIVE } from "./osm";

export type YardKind = "lawn" | "gravel" | "xeriscape" | "pavement" | "dirt" | "shrub";

export interface LotYard {
  kind: YardKind;
  rgb: [number, number, number];
  setback: number;
}

export interface LotAtlas {
  yards: Map<string, LotYard>;
  trees: { x: number; z: number; h: number }[];
  walks: { road: LiveRoad; left: boolean; right: boolean }[];
  widths: Map<LiveRoad, number>;
  hedges: { kind: "rail"; line: XY[] }[];
}

const YARD_RGB: Record<YardKind, [number, number, number]> = {
  lawn: [78, 122, 40],
  gravel: [168, 150, 118],
  xeriscape: [138, 124, 78],
  pavement: [150, 146, 136],
  dirt: [138, 112, 72],
  shrub: [62, 96, 42],
};

export function yardRgb(kind: YardKind): [number, number, number] {
  return YARD_RGB[kind];
}

export function classifyYard(rgb: [number, number, number]): YardKind {
  const [r, g, b] = rgb;
  const L = lum(rgb);
  const gray = Math.abs(r - g) < 14 && Math.abs(g - b) < 14;
  // Alta Loma NAIP lawns are muted olive, often only 4–9 green over red.
  if (!gray && g >= r + 4 && g >= b + 2 && L > 42 && L < 168) return L < 78 ? "shrub" : "lawn";
  if (gray && L >= 88 && L < 172) return "pavement";
  if (r > g + 6 && r + 2 >= b && L > 68 && L < 185) return "dirt";
  if (L > 148 && r > b + 4) return "gravel";
  if (g > r + 1 && L > 86 && L < 160) return "xeriscape";
  if (L > 120 && Math.abs(r - g) < 20) return "gravel";
  return L > 100 ? "xeriscape" : "dirt";
}

function ll(x: number, z: number, lat0: number, lon0: number): [number, number] {
  return [lat0 - z / 110540, lon0 + x / (111320 * Math.cos((lat0 * Math.PI) / 180))];
}

function sampleAt(img: Raster, x: number, z: number, lat0: number, lon0: number): [number, number, number] | null {
  const [lat, lon] = ll(x, z, lat0, lon0);
  return sampleRgb(img, lat, lon);
}

function canopyScore(rgb: [number, number, number]): number {
  const [r, g, b] = rgb;
  const L = lum(rgb);
  if (L < 22 || L > 168) return 0;
  if (g < r + 5 || g < b + 2) return 0;
  const ndvi = (g - r) / Math.max(1, g + r);
  if (ndvi < 0.05) return 0;
  return ndvi;
}

function isPavement(rgb: [number, number, number]): boolean {
  const L = lum(rgb);
  return L > 88 && L < 175 && Math.abs(rgb[0] - rgb[1]) < 18 && Math.abs(rgb[1] - rgb[2]) < 18;
}

function isAsphalt(rgb: [number, number, number]): boolean {
  const L = lum(rgb);
  return L < 118 && Math.abs(rgb[0] - rgb[1]) < 16 && Math.abs(rgb[1] - rgb[2]) < 16;
}

/** Inner-roof median, dropping eave shade and lawn bleed. */
export function sampleRoofColour(img: Raster, ring: XY[], lat0: number, lon0: number): string | undefined {
  const c = centroid(ring);
  const samples: [number, number, number][] = [];
  const push = (x: number, z: number) => {
    const rgb = sampleAt(img, x, z, lat0, lon0);
    if (rgb && lum(rgb) > 28 && lum(rgb) < 230) samples.push(rgb);
  };
  push(c[0], c[1]);
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    for (const t of [0.28, 0.5, 0.72]) {
      const x = c[0] * 0.62 + (p[0] + (q[0] - p[0]) * t) * 0.38;
      const z = c[1] * 0.62 + (p[1] + (q[1] - p[1]) * t) * 0.38;
      if (pointInRing(x, z, ring)) push(x, z);
    }
  }
  if (samples.length < 3) return undefined;
  const tile = samples.filter((s) => s[0] > s[1] + 6 && s[0] > s[2] + 4 && lum(s) > 60 && lum(s) < 210);
  const ranked = (tile.length >= 2 ? tile : samples).slice().sort((a, b) => lum(a) - lum(b));
  const keep = ranked.slice(Math.floor(ranked.length * 0.28));
  const med = medianRgb(keep.length >= 3 ? keep : ranked);
  if (!med || lum(med) < 30) return undefined;
  if (med[1] > med[0] + 12 && med[1] > med[2] + 8) return undefined;
  return hexOf(med, 8);
}

function nearestStreet(c: XY, roads: LiveRoad[]): { road: LiveRoad; hit: ReturnType<typeof closestOnLine> } | null {
  let best: { road: LiveRoad; hit: ReturnType<typeof closestOnLine> } | null = null;
  for (const road of roads) {
    if (!DRIVE.has(road.kind) || road.service === "driveway" || road.bridge || road.layer !== 0) continue;
    const hit = closestOnLine(c[0], c[1], road.line);
    if (!best || hit.d < best.hit.d) best = { road, hit };
  }
  return best;
}

function footprintSetback(ring: XY[], road: LiveRoad): number {
  let near = Infinity;
  for (const p of ring) near = Math.min(near, closestOnLine(p[0], p[1], road.line).d);
  return Math.max(0, near - road.width / 2);
}

function sampleYard(img: Raster, ring: XY[], road: LiveRoad | null, lat0: number, lon0: number): LotYard {
  const c = centroid(ring);
  const votes = new Map<YardKind, number>();
  const reach = road ? Math.min(16, Math.max(5, closestOnLine(c[0], c[1], road.line).d - road.width / 2 - 1.2)) : 8;
  const dirs: XY[] = [];
  if (road) {
    const hit = closestOnLine(c[0], c[1], road.line);
    const dx = c[0] - hit.x, dz = c[1] - hit.z, L = Math.hypot(dx, dz) || 1;
    dirs.push([dx / L, dz / L], [-dx / L, -dz / L], [-dz / L, dx / L], [dz / L, -dx / L]);
  } else {
    dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
  }
  for (const [ux, uz] of dirs) {
    for (const d of [4.6, 6.8, 9.0, Math.max(reach, 10)]) {
      const x = c[0] + ux * d, z = c[1] + uz * d;
      if (pointInRing(x, z, ring)) continue;
      if (road && closestOnLine(x, z, road.line).d < road.width / 2 + 3.4) continue;
      const rgb = sampleAt(img, x, z, lat0, lon0);
      if (!rgb || canopyScore(rgb) >= 0.12) continue;
      const kind = classifyYard(rgb);
      votes.set(kind, (votes.get(kind) ?? 0) + 1);
    }
  }
  const lawnVotes = (votes.get("lawn") ?? 0) + (votes.get("shrub") ?? 0);
  let kind: YardKind = "xeriscape";
  let best = -1;
  for (const [k, n] of votes) {
    if (k === "pavement") continue;
    if (n > best) { best = n; kind = k; }
  }
  if (lawnVotes >= 2) kind = (votes.get("lawn") ?? 0) >= (votes.get("shrub") ?? 0) ? "lawn" : "shrub";
  else if (best < 0) kind = (votes.get("pavement") ?? 0) > 0 ? "pavement" : "xeriscape";
  const setback = road ? footprintSetback(ring, road) : 6;
  return { kind, rgb: yardRgb(kind), setback };
}

function scanCanopy(img: Raster, parsed: LiveParsed, lat0: number, lon0: number): { x: number; z: number; h: number }[] {
  const trees: { x: number; z: number; h: number }[] = [];
  const taken = (x: number, z: number) => trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 16);
  const inBuilding = (x: number, z: number) => parsed.buildings.some((b) => pointInRing(x, z, b.ring));
  const onRoad = (x: number, z: number) => parsed.roads.some((r) => DRIVE.has(r.kind) && r.service !== "driveway" && closestOnLine(x, z, r.line).d < r.width / 2 + 0.4);
  for (let x = -500; x <= 500; x += 3.2) for (let z = -500; z <= 500; z += 3.2) {
    if (inBuilding(x, z) || onRoad(x, z)) continue;
    const rgb = sampleAt(img, x, z, lat0, lon0);
    if (!rgb) continue;
    const score = canopyScore(rgb);
    if (score < 0.07) continue;
    const nrgb = sampleAt(img, x + 3.2, z, lat0, lon0);
    const srgb = sampleAt(img, x, z + 3.2, lat0, lon0);
    if ((nrgb && canopyScore(nrgb) > score + 0.03) || (srgb && canopyScore(srgb) > score + 0.03)) continue;
    if (taken(x, z)) continue;
    trees.push({ x, z, h: 4.4 + Math.min(8.5, score * 32) });
    if (trees.length > 1100) return trees;
  }
  return trees;
}

function bounds(ring: XY[]): [number, number, number, number] {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of ring) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  return [x0, z0, x1, z1];
}

function measureWidth(img: Raster, road: LiveRoad, lat0: number, lon0: number): number | null {
  if (road.line.length < 2) return null;
  const mid = road.line[Math.floor(road.line.length / 2)];
  const nxt = road.line[Math.min(road.line.length - 1, Math.floor(road.line.length / 2) + 1)];
  const dx = nxt[0] - mid[0], dz = nxt[1] - mid[1], L = Math.hypot(dx, dz) || 1;
  const nx = -dz / L, nz = dx / L;
  let left = 0, right = 0;
  for (let d = 0.6; d <= 12; d += 0.6) {
    const a = sampleAt(img, mid[0] + nx * d, mid[1] + nz * d, lat0, lon0);
    const b = sampleAt(img, mid[0] - nx * d, mid[1] - nz * d, lat0, lon0);
    if (a && isAsphalt(a)) left = d;
    if (b && isAsphalt(b)) right = d;
  }
  const w = left + right;
  return w >= 4.2 && w <= 16 ? w : null;
}

function sidewalkHint(img: Raster, road: LiveRoad, lat0: number, lon0: number): { left: boolean; right: boolean } {
  const mid = road.line[Math.floor(road.line.length / 2)];
  const nxt = road.line[Math.min(road.line.length - 1, Math.floor(road.line.length / 2) + 1)] ?? mid;
  const dx = nxt[0] - mid[0], dz = nxt[1] - mid[1], L = Math.hypot(dx, dz) || 1;
  const nx = -dz / L, nz = dx / L;
  const side = (sign: number) => {
    let hits = 0, n = 0;
    for (const extra of [1.3, 2.1, 2.9]) {
      const rgb = sampleAt(img, mid[0] + nx * sign * (road.width / 2 + extra), mid[1] + nz * sign * (road.width / 2 + extra), lat0, lon0);
      if (!rgb) continue;
      n++;
      if (isPavement(rgb) && lum(rgb) > 118) hits++;
    }
    return n > 0 && hits / n >= 0.5;
  };
  return { left: side(1), right: side(-1) };
}

export function analyseLots(parsed: LiveParsed, img: Raster, lat0: number, lon0: number): LotAtlas {
  const yards = new Map<string, LotYard>();
  const walks: LotAtlas["walks"] = [];
  const widths = new Map<LiveRoad, number>();
  const streets = parsed.roads.filter((r) => DRIVE.has(r.kind) && r.service !== "driveway" && !r.bridge && r.layer === 0);
  for (const b of parsed.buildings) {
    if (!b.roofColour) {
      const hex = sampleRoofColour(img, b.ring, lat0, lon0);
      if (hex) b.roofColour = `#${hex}`;
    }
    const near = nearestStreet(centroid(b.ring), streets);
    yards.set(b.id, sampleYard(img, b.ring, near?.road ?? null, lat0, lon0));
  }
  for (const road of streets) {
    if (road.kind === "service") continue;
    const measured = measureWidth(img, road, lat0, lon0);
    if (measured) widths.set(road, measured);
    walks.push({ road, ...sidewalkHint(img, road, lat0, lon0) });
  }
  return { yards, trees: scanCanopy(img, parsed, lat0, lon0), walks, widths, hedges: scanHedges(img, parsed, lat0, lon0) };
}

function scanHedges(img: Raster, parsed: LiveParsed, lat0: number, lon0: number): { kind: "rail"; line: XY[] }[] {
  const hedges: { kind: "rail"; line: XY[] }[] = [];
  const houses = parsed.buildings.filter((b) => Math.abs(signedArea(b.ring)) > 40);
  for (let i = 0; i < houses.length; i++) {
    const a = centroid(houses[i].ring);
    for (let j = i + 1; j < houses.length; j++) {
      const b = centroid(houses[j].ring);
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d < 10 || d > 28) continue;
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (pointInRing(mx, mz, houses[i].ring) || pointInRing(mx, mz, houses[j].ring)) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], L = d || 1;
      const nx = -dz / L, nz = dx / L;
      let hits = 0, n = 0;
      for (const t of [-0.28, 0, 0.28]) {
        const rgb = sampleAt(img, mx + nx * t * 4, mz + nz * t * 4, lat0, lon0);
        if (!rgb) continue;
        n++;
        const kind = classifyYard(rgb);
        if (kind === "shrub" || (kind === "lawn" && lum(rgb) < 92)) hits++;
      }
      if (n >= 2 && hits / n >= 0.67) {
        hedges.push({ kind: "rail", line: [[mx + nx * 3.2, mz + nz * 3.2], [mx - nx * 3.2, mz - nz * 3.2]] });
      }
    }
  }
  return hedges;
}

export function applyLotRoofs(buildings: LiveBuilding[], img: Raster, lat0: number, lon0: number): number {
  let n = 0;
  for (const b of buildings) {
    if (b.roofColour) continue;
    const hex = sampleRoofColour(img, b.ring, lat0, lon0);
    if (hex) { b.roofColour = `#${hex}`; n++; }
  }
  return n;
}
