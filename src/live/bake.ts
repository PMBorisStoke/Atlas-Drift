import * as THREE from "three";
import { surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder, type Finish, type V3 } from "../render/mesh";
import type { Part } from "../world/buildings";
import type { FenceLine } from "../world/fences";
import type { Tree } from "../world/trees";
import { bounds, clockwise, distToSeg, hash2, inside, type XY } from "./geom";
import type { OsmMap } from "./osm";
import type { LidarGrid } from "./ept";
import { fitRoof, lidarTrees } from "./measure";
import { meshRoads } from "./roads";

export const TILE = 512;
export const STEP = 2;
const CELL = 1;
const CURB = 0.15;
const SIDE = 2.1;

const ROAD = finish(Mat.Asphalt, "#7b7b79");
const WALK = finish(Mat.Concrete, "#a9a59b");
const CURBSTONE = finish(Mat.Concrete, "#b4b0a6");
const PATH = finish(Mat.Concrete, "#b7b3a8");
const WATER = finish(Mat.Plain, "#3d6d78");
const DIRT = finish(Mat.Gravel, "#a08f74");

export interface TileBake {
  i: number; j: number;
  x0: number; z0: number;
  h: Float32Array;
  cover: Uint8Array;
  kind: Uint8Array;
  streetY: Float32Array;
  cols: number;
  streets: THREE.Group;
  water: THREE.Mesh | null;
  buildings: Part[];
  trees: Tree[];
  fences: FenceLine[];
  lamps: [number, number][];
  benches: [number, number][];
  junctions: { x: number; z: number; names: string[] }[];
}

export type HeightFn = (x: number, z: number) => number;

/** Builds one 512 m tile: graded ground, streets with curbs, buildings, trees and fences. */
export function bakeTile(i: number, j: number, dem: HeightFn, osm: OsmMap, lidar: LidarGrid | null = null, region = ""): TileBake {
  const x0 = i * TILE, z0 = j * TILE;
  const cols = TILE / STEP + 1;
  const raw = new Float32Array(cols * cols);
  for (let jz = 0; jz < cols; jz++) for (let ix = 0; ix < cols; ix++) raw[jz * cols + ix] = dem(x0 + ix * STEP, z0 + jz * STEP);

  const n = TILE / CELL;
  const kind = new Uint8Array(n * n); // 0 land, 1 road, 2 walk, 3 path, 4 water, 5 park, 6 wood
  const streetY = new Float32Array(n * n);
  stampAreas(kind, n, x0, z0, osm);
  stampRoads(kind, streetY, n, x0, z0, osm, dem);
  stampWalks(kind, n, x0, z0, osm);
  punchBuildings(kind, n, x0, z0, osm);

  const h = raw.slice();
  const cover = new Uint8Array(cols * cols);
  grade(h, cover, cols, x0, z0, kind, streetY, n);

  const built = meshRoads(x0, z0, TILE, osm, dem);
  const streets = built.group;
  const water = meshWater(x0, z0, kind, n, dem);
  const ground = (x: number, z: number) => sample(h, cols, x0, z0, x, z);
  const buildings = makeBuildings(osm, x0, z0, ground, lidar, region);
  const trees = makeTrees(osm, x0, z0, kind, n, ground, lidar);
  const fences = makeFences(osm, x0, z0);
  const lamps = osm.lamps.filter(([x, z]) => x >= x0 && x < x0 + TILE && z >= z0 && z < z0 + TILE);
  const benches = osm.benches.filter(([x, z]) => x >= x0 && x < x0 + TILE && z >= z0 && z < z0 + TILE);
  const junctions = built.junctions.filter((q) => q.x >= x0 && q.x < x0 + TILE && q.z >= z0 && q.z < z0 + TILE).map((q) => ({ x: q.x, z: q.z, names: q.names }));
  return { i, j, x0, z0, h, cover, kind, streetY, cols, streets, water, buildings, trees, fences, lamps, benches, junctions };
}

function stampAreas(kind: Uint8Array, n: number, x0: number, z0: number, osm: OsmMap): void {
  for (const a of osm.areas) fillRing(kind, n, x0, z0, a.ring, a.kind === "water" ? 4 : a.kind === "wood" ? 6 : 5);
}

function stampRoads(kind: Uint8Array, streetY: Float32Array, n: number, x0: number, z0: number, osm: OsmMap, dem: HeightFn): void {
  for (const r of osm.roads) {
    const half = r.width / 2;
    const paint = r.kind === "footway" || r.kind === "path" || r.kind === "steps" || r.kind === "cycleway" || r.kind === "bridleway" ? 3 : 1;
    for (let s = 0; s + 1 < r.pts.length; s++) {
      const [ax, az] = r.pts[s], [bx, bz] = r.pts[s + 1];
      const [minx, minz, maxx, maxz] = pad(ax, az, bx, bz, half + 0.6);
      const i0 = Math.max(0, Math.floor((minx - x0) / CELL)), i1 = Math.min(n - 1, Math.floor((maxx - x0) / CELL));
      const j0 = Math.max(0, Math.floor((minz - z0) / CELL)), j1 = Math.min(n - 1, Math.floor((maxz - z0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL;
        if (distToSeg(x, z, ax, az, bx, bz) > half) continue;
        const k = j * n + i;
        if (kind[k] === 4 && !r.bridge) continue;
        if (r.bridge || r.layer > 0) continue;
        kind[k] = paint;
        streetY[k] = dem(x, z);
      }
    }
  }
  // Smooth the carriageway so a road follows the hill without stepping on every survey bump.
  const copy = streetY.slice();
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i;
    if (kind[k] !== 1 && kind[k] !== 3) continue;
    let s = copy[k], c = 1;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const q = (j + dj) * n + i + di;
      if (kind[q] === 1 || kind[q] === 3) { s += copy[q]; c++; }
    }
    streetY[k] = s / c;
  }
}

function stampWalks(kind: Uint8Array, n: number, x0: number, z0: number, osm: OsmMap): void {
  for (const r of osm.roads) {
    if (!r.walk) continue;
    const half = r.width / 2, outer = half + SIDE;
    for (let s = 0; s + 1 < r.pts.length; s++) {
      const [ax, az] = r.pts[s], [bx, bz] = r.pts[s + 1];
      const [minx, minz, maxx, maxz] = pad(ax, az, bx, bz, outer + 0.4);
      const i0 = Math.max(0, Math.floor((minx - x0) / CELL)), i1 = Math.min(n - 1, Math.floor((maxx - x0) / CELL));
      const j0 = Math.max(0, Math.floor((minz - z0) / CELL)), j1 = Math.min(n - 1, Math.floor((maxz - z0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * n + i;
        if (kind[k] === 1 || kind[k] === 3 || kind[k] === 4) continue;
        const d = distToSeg(x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL, ax, az, bx, bz);
        if (d > half && d <= outer) kind[k] = 2;
      }
    }
  }
}

function punchBuildings(kind: Uint8Array, n: number, x0: number, z0: number, osm: OsmMap): void {
  for (const b of osm.buildings) {
    const ring = b.ring;
    const [minx, minz, maxx, maxz] = bounds(ring);
    const i0 = Math.max(0, Math.floor((minx - x0) / CELL)), i1 = Math.min(n - 1, Math.floor((maxx - x0) / CELL));
    const j0 = Math.max(0, Math.floor((minz - z0) / CELL)), j1 = Math.min(n - 1, Math.floor((maxz - z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (!inside(ring, x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL)) continue;
      const k = j * n + i;
      if (kind[k] === 2) kind[k] = 0;
    }
  }
}

function fillRing(kind: Uint8Array, n: number, x0: number, z0: number, ring: XY[], value: number): void {
  const [minx, minz, maxx, maxz] = bounds(ring);
  const i0 = Math.max(0, Math.floor((minx - x0) / CELL)), i1 = Math.min(n - 1, Math.floor((maxx - x0) / CELL));
  const j0 = Math.max(0, Math.floor((minz - z0) / CELL)), j1 = Math.min(n - 1, Math.floor((maxz - z0) / CELL));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if (inside(ring, x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL)) kind[j * n + i] = value;
  }
}

function grade(h: Float32Array, cover: Uint8Array, cols: number, x0: number, z0: number, kind: Uint8Array, streetY: Float32Array, n: number): void {
  const at = (x: number, z: number) => {
    const i = Math.max(0, Math.min(n - 1, Math.floor((x - x0) / CELL)));
    const j = Math.max(0, Math.min(n - 1, Math.floor((z - z0) / CELL)));
    return { k: kind[j * n + i], y: streetY[j * n + i] };
  };
  for (let j = 0; j < cols; j++) for (let i = 0; i < cols; i++) {
    const x = x0 + i * STEP, z = z0 + j * STEP, k = j * cols + i;
    const c = at(x, z);
    if (c.k === 1 || c.k === 2 || c.k === 3) {
      const y = c.y || h[k];
      h[k] = y - 0.12;
      cover[k] = 1;
      continue;
    }
    // Ease back to the survey a few metres off the pavement so grass cannot poke through the asphalt.
    let near = 0, y = 0;
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
      const q = at(x + di * CELL, z + dj * CELL);
      if (q.k === 1 || q.k === 2 || q.k === 3) { near++; y += q.y || h[k]; }
    }
    if (near) {
      const t = Math.min(1, near / 8);
      h[k] = h[k] * (1 - t) + (y / near - 0.04) * t;
    }
  }
}

function meshStreets(x0: number, z0: number, osm: OsmMap, dem: HeightFn, ground: HeightFn): THREE.Group {
  const m = new MeshBuilder();
  const x1 = x0 + TILE, z1 = z0 + TILE;
  const roads = osm.roads;
  for (const r of roads) {
    const pts = densify(r.pts, 3.5);
    if (pts.length < 2) continue;
    const ys = smooth(pts.map(([x, z]) => (r.bridge ? dem(x, z) + 4.5 : dem(x, z) + 0.03)));
    const half = r.width / 2;
    const left = offset(pts, half), right = offset(pts, -half);
    const look = r.kind === "footway" || r.kind === "path" || r.kind === "steps" || r.kind === "cycleway" ? PATH : r.kind === "track" ? DIRT : ROAD;
    for (let i = 0; i + 1 < pts.length; i++) {
      if (!hitsTile(pts[i], pts[i + 1], x0, z0, x1, z1, half + SIDE + 2)) continue;
      const y0 = ys[i], y1 = ys[i + 1];
      strip(m, right[i], right[i + 1], left[i + 1], left[i], y0, y1, look);
      if (!r.walk) {
        curb(m, left[i + 1], left[i], y1 - 0.28, y0 - 0.28, y1, y0, look);
        curb(m, right[i], right[i + 1], y0 - 0.28, y1 - 0.28, y0, y1, look);
        continue;
      }
      for (const side of [1, -1] as const) {
        const inner = offset([pts[i], pts[i + 1]], side * half);
        const outer = offset([pts[i], pts[i + 1]], side * (half + SIDE));
        const mid: XY = [(inner[0][0] + outer[0][0] + inner[1][0] + outer[1][0]) / 4, (inner[0][1] + outer[0][1] + inner[1][1] + outer[1][1]) / 4];
        if (insideRoad(roads, mid[0], mid[1], r.id)) continue;
        if (insideBuilding(osm, mid[0], mid[1])) continue;
        if (side > 0) strip(m, inner[0], inner[1], outer[1], outer[0], y0 + CURB, y1 + CURB, WALK);
        else strip(m, outer[0], outer[1], inner[1], inner[0], y0 + CURB, y1 + CURB, WALK);
        curb(m, inner[1], inner[0], y1, y0, y1 + CURB, y0 + CURB, CURBSTONE);
        curb(m, outer[0], outer[1], y0 + CURB - 0.22, y1 + CURB - 0.22, y0 + CURB, y1 + CURB, WALK);
      }
    }
  }
  void ground;
  const g = new THREE.Group();
  if (!m.empty) {
    const mesh = new THREE.Mesh(m.geometry(), surfaceMaterial());
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}

function densify(pts: XY[], step: number): XY[] {
  if (pts.length < 2) return pts;
  const out: XY[] = [pts[0]];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / step));
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

function offset(pts: XY[], dist: number): XY[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [p[0] + (dz / l) * dist, p[1] - (dx / l) * dist];
  });
}

function smooth(y: number[]): number[] {
  return y.map((_, i) => {
    let s = 0, n = 0;
    for (let k = Math.max(0, i - 2); k <= Math.min(y.length - 1, i + 2); k++) { s += y[k]; n++; }
    return s / n;
  });
}

function strip(m: MeshBuilder, a: XY, b: XY, c: XY, d: XY, y0: number, y1: number, look: Finish): void {
  m.quad([a[0], y0, a[1]], [b[0], y1, b[1]], [c[0], y1, c[1]], [d[0], y0, d[1]], look);
}

function curb(m: MeshBuilder, a: XY, b: XY, ya0: number, yb0: number, ya1: number, yb1: number, look: Finish): void {
  m.quad([a[0], ya0, a[1]], [b[0], yb0, b[1]], [b[0], yb1, b[1]], [a[0], ya1, a[1]], look);
}

function hitsTile(a: XY, b: XY, x0: number, z0: number, x1: number, z1: number, pad: number): boolean {
  return Math.max(a[0], b[0]) >= x0 - pad && Math.min(a[0], b[0]) <= x1 + pad && Math.max(a[1], b[1]) >= z0 - pad && Math.min(a[1], b[1]) <= z1 + pad;
}

function insideRoad(roads: OsmMap["roads"], x: number, z: number, skip: string): boolean {
  for (const r of roads) {
    if (r.id === skip) continue;
    const half = r.width / 2 + 0.15;
    for (let i = 0; i + 1 < r.pts.length; i++) if (distToSeg(x, z, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]) < half) return true;
  }
  return false;
}

function insideBuilding(osm: OsmMap, x: number, z: number): boolean {
  for (const b of osm.buildings) if (inside(b.ring, x, z)) return true;
  return false;
}

function meshWater(x0: number, z0: number, kind: Uint8Array, n: number, dem: HeightFn): THREE.Mesh | null {
  const m = new MeshBuilder();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (kind[j * n + i] !== 4) continue;
    const xa = x0 + i * CELL, za = z0 + j * CELL, y = dem(xa + 0.5, za + 0.5) - 0.25;
    m.quad([xa, y, za], [xa, y, za + CELL], [xa + CELL, y, za + CELL], [xa + CELL, y, za], WATER);
  }
  if (m.empty) return null;
  const mesh = new THREE.Mesh(m.geometry(), surfaceMaterial());
  mesh.receiveShadow = true;
  return mesh;
}

function makeBuildings(osm: OsmMap, x0: number, z0: number, ground: HeightFn, lidar: LidarGrid | null, region: string): Part[] {
  const out: Part[] = [];
  for (const b of osm.buildings) {
    const ring = clockwise(cleanRing(b.ring));
    if (ring.length < 3 || Math.abs(ringArea(ring)) < 12) continue;
    const [minx, minz, maxx, maxz] = bounds(ring);
    if (maxx < x0 || minx >= x0 + TILE || maxz < z0 || minz >= z0 + TILE) continue;
    const samples: number[] = [];
    for (const [x, z] of ring) samples.push(ground(x, z));
    const base = Math.min(...samples), topG = Math.max(...samples);
    const floor = Math.min(Math.max(median(samples), base), base + 3.2);
    let skirt = base;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const dx = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dx, dz) || 1;
      let nx = dz / len, nz = -dx / len;
      if (inside(ring, (p[0] + q[0]) / 2 + nx, (p[1] + q[1]) / 2 + nz)) { nx = -nx; nz = -nz; }
      for (const t of [0, 0.5, 1]) for (const d of [0.6, 2, 4, 7, 11]) {
        skirt = Math.min(skirt, ground(p[0] + dx * t + nx * d, p[1] + dz * t + nz * d));
      }
    }
    const fitted = lidar ? fitRoof(ring, lidar, ground, floor) : null;
    const h = fitted?.h ?? heightOf(b.tags, ring);
    const roof = fitted ?? roofOf(b.tags, ring, floor, h);
    const f: number[] = [];
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      f.push(facesRoad(osm, mx, mz) ? 1 : 0, 0, Math.max(ground(p[0], p[1]), ground(q[0], q[1]), ground(mx, mz)));
    }
    const urban = /commercial|retail|office|apartments|hotel|civic|public|train_station|supermarket/.test(b.tags.building) || h > 14;
    out.push({
      id: b.id, p: ring.flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)]),
      y: skirt - 0.35, g: Math.min(floor, roof.e - 2.1), t: roof.t, a: roof.a, e: roof.e, r: roof.r, f,
      ax: roof.ax, m: roof.m, town: urban, name: b.tags.name, c: b.tags.building,
      mat: b.tags["building:material"], col: b.tags["building:colour"] ?? b.tags["building:color"],
      rc: roofHex(b.tags["roof:colour"] ?? b.tags["roof:color"]),
      shop: !!(b.tags.shop || b.tags.amenity === "restaurant" || b.tags.amenity === "cafe"), region,
    });
    void topG;
  }
  return out;
}

function roofHex(raw?: string): string | undefined {
  if (!raw) return undefined;
  const named: Record<string, string> = { white: "ece8dc", grey: "8d8b86", gray: "8d8b86", brown: "6b5344", red: "7a3b32", black: "3a3a38", green: "4d5c45" };
  const key = raw.trim().toLowerCase();
  if (named[key]) return named[key];
  return /^#?[0-9a-f]{6}$/i.test(key) ? key.replace(/^#/, "") : undefined;
}

function heightOf(tags: Record<string, string>, ring: XY[]): number {
  const raw = tags.height ?? tags["building:height"];
  if (raw) {
    const n = parseFloat(raw);
    if (n > 1) return /ft|'/i.test(raw) ? n * 0.3048 : n;
  }
  const levels = parseFloat(tags["building:levels"] ?? "");
  if (levels > 0) return Math.max(2.6, levels * 3.15);
  const a = Math.abs(ringArea(ring));
  const t = tags.building;
  if (t === "garage" || t === "shed" || t === "hut" || t === "carport") return 3;
  if (t === "apartments" || t === "residential" && a > 280) return 12;
  if (t === "commercial" || t === "retail" || t === "office") return a > 800 ? 18 : 11;
  if (t === "industrial" || t === "warehouse") return 9;
  if (t === "church" || t === "cathedral") return 14;
  return a > 400 ? 10 : a > 80 ? 7.2 : 5.4;
}

function roofOf(tags: Record<string, string>, ring: XY[], floor: number, h: number): { t: Part["t"]; a: number; e: number; r: number; ax?: number; m?: number } {
  const a = mainAxis(ring);
  const shape = (tags["roof:shape"] ?? "").toLowerCase();
  const wall = Math.max(2.4, h * (shape === "flat" || h > 16 ? 1 : 0.78));
  const e = floor + wall, r = floor + Math.max(h, wall + 0.4);
  if (shape === "flat" || shape === "skillion" && h > 16) return { t: "flat", a, e: floor + h, r: floor + h };
  if (shape === "skillion" || shape === "lean_to") return { t: "shed", a, e, r, ax: 0 };
  if (shape === "hipped" || shape === "pyramidal" || shape === "half-hipped") return { t: "hip", a, e, r: floor + h, ax: 0, m: 0.5 };
  if (shape === "gabled" || shape === "gable" || shape === "saltbox") return { t: "gable", a, e, r: floor + h, ax: 0, m: 0.5 };
  if (h > 16 || /commercial|retail|office|industrial|warehouse|apartments/.test(tags.building)) return { t: "flat", a, e: floor + h, r: floor + h };
  return { t: "gable", a, e, r: floor + Math.max(h, wall + 1.4), ax: 0, m: 0.5 };
}

function makeTrees(osm: OsmMap, x0: number, z0: number, kind: Uint8Array, n: number, ground: HeightFn, lidar: LidarGrid | null): Tree[] {
  const trees: Tree[] = [];
  const taken = new Set<string>();
  const add = (x: number, z: number, h: number, r: number, ever: boolean) => {
    if (x < x0 || z < z0 || x >= x0 + TILE || z >= z0 + TILE) return;
    const key = `${Math.round(x)},${Math.round(z)}`;
    if (taken.has(key)) return;
    const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL);
    if (i >= 0 && j >= 0 && i < n && j < n && (kind[j * n + i] === 1 || kind[j * n + i] === 2 || kind[j * n + i] === 4)) return;
    taken.add(key);
    trees.push({ x, y: ground(x, z) + 0.04, z, h, r, ever });
  };
  if (lidar) {
    for (const t of lidarTrees(lidar, ground, (x, z) => {
      const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL);
      return i >= 0 && j >= 0 && i < n && j < n && (kind[j * n + i] === 1 || kind[j * n + i] === 2 || kind[j * n + i] === 4 || kind[j * n + i] === 0 && false);
    })) add(t.x, t.z, t.h, t.r, t.ever);
    if (trees.length > 12) return trees;
  }
  for (const [x, z] of osm.trees) add(x, z, 9 + hash2(x, z) * 6, 2.6 + hash2(z, x) * 1.8, hash2(x + 3, z) < 0.18);
  for (let j = 0; j < n; j += 7) for (let i = 0; i < n; i += 7) {
    if (kind[j * n + i] !== 6) continue;
    const x = x0 + i + hash2(i, j) * 6, z = z0 + j + hash2(j, i) * 6;
    add(x, z, 11 + hash2(i + 2, j) * 8, 3 + hash2(i, j + 4) * 2, hash2(i, j + 9) < 0.35);
  }
  for (let j = 2; j < n; j += 11) for (let i = 2; i < n; i += 11) {
    if (kind[j * n + i] !== 5) continue;
    if (hash2(i, j) < 0.45) continue;
    add(x0 + i + hash2(i, j) * 4, z0 + j + hash2(j, i) * 4, 8 + hash2(i, j) * 5, 2.4 + hash2(j, i), false);
  }
  return trees;
}

function makeFences(osm: OsmMap, x0: number, z0: number): FenceLine[] {
  const out: FenceLine[] = [];
  for (const f of osm.fences) {
    const pts: number[] = [];
    for (const [x, z] of f.pts) {
      if (x > x0 - 20 && x < x0 + TILE + 20 && z > z0 - 20 && z < z0 + TILE + 20) pts.push(Math.round(x * 10), Math.round(z * 10));
    }
    if (pts.length >= 4) out.push([f.kind, ...pts]);
  }
  return out;
}

function facesRoad(osm: OsmMap, x: number, z: number): boolean {
  for (const r of osm.roads) {
    if (r.kind === "footway" || r.kind === "path") continue;
    for (let i = 0; i + 1 < r.pts.length; i++) if (distToSeg(x, z, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]) < r.width / 2 + 14) return true;
  }
  return false;
}

function sample(h: Float32Array, cols: number, x0: number, z0: number, x: number, z: number): number {
  const fx = Math.max(0, Math.min(cols - 1.001, (x - x0) / STEP));
  const fz = Math.max(0, Math.min(cols - 1.001, (z - z0) / STEP));
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * cols + i;
  return u + v <= 1 ? h[k] + (h[k + 1] - h[k]) * u + (h[k + cols] - h[k]) * v : h[k + cols + 1] + (h[k + cols] - h[k + cols + 1]) * (1 - u) + (h[k + 1] - h[k + cols + 1]) * (1 - v);
}

function pad(ax: number, az: number, bx: number, bz: number, r: number): [number, number, number, number] {
  return [Math.min(ax, bx) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(az, bz) + r];
}

function median(v: number[]): number {
  const s = v.slice().sort((a, b) => a - b);
  return s[s.length >> 1] ?? 0;
}

function cleanRing(ring: XY[]): XY[] {
  const out: XY[] = [];
  for (const p of ring) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.15) out.push(p);
  }
  if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 0.15) out.pop();
  return out;
}

function ringArea(ring: XY[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}

function mainAxis(ring: XY[]): number {
  let best = 0, len = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l > len) { len = l; best = Math.atan2(q[1] - p[1], q[0] - p[0]); }
  }
  return best;
}

export function nearestRoad(osm: OsmMap, x: number, z: number): { x: number; z: number; heading: number } | null {
  let best = 40, hit: { x: number; z: number; heading: number } | null = null;
  for (const r of osm.roads) {
    if (r.kind === "footway" || r.kind === "path" || r.kind === "steps") continue;
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
      if (d < best) { best = d; hit = { x: px, z: pz, heading: ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360 }; }
    }
  }
  return hit;
}
