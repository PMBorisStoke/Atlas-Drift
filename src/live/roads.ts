import * as THREE from "three";
import { surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder, type Finish } from "../render/mesh";
import { distToSeg, inside, type XY } from "./geom";
import type { OsmMap, Road } from "./osm";

const ROAD = finish(Mat.Asphalt, "#7b7b79");
const WALK = finish(Mat.Concrete, "#a9a59b");
const CURBSTONE = finish(Mat.Concrete, "#b4b0a6");
const PATH = finish(Mat.Concrete, "#b7b3a8");
const DIRT = finish(Mat.Gravel, "#a08f74");
const PAINT = finish(Mat.Plain, "#e7e2d4");
const CURB = 0.15;
const SIDE = 2.1;

export interface Junction { x: number; z: number; r: number; names: string[] }

type HeightFn = (x: number, z: number) => number;

/** Road ribbons with trimmed intersection mouths, curb returns, and bridge decks that leave the ground alone. */
export function meshRoads(x0: number, z0: number, tile: number, osm: OsmMap, dem: HeightFn): { group: THREE.Group; junctions: Junction[] } {
  const m = new MeshBuilder();
  const junctions = findJunctions(osm.roads);
  const x1 = x0 + tile, z1 = z0 + tile;
  for (const r of osm.roads) {
    const pts = trim(densify(r.pts, 3.2), junctions, r);
    if (pts.length < 2) continue;
    const ys = smooth(pts.map(([x, z]) => deck(r, x, z, dem)));
    const half = r.width / 2;
    const left = mitre(pts, half), right = mitre(pts, -half);
    const look = pathLook(r.kind);
    for (let i = 0; i + 1 < pts.length; i++) {
      if (!hits(pts[i], pts[i + 1], x0, z0, x1, z1, half + SIDE + 2)) continue;
      strip(m, right[i], right[i + 1], left[i + 1], left[i], ys[i], ys[i + 1], look);
      if (r.bridge) {
        curb(m, left[i + 1], left[i], ys[i + 1] - 0.7, ys[i] - 0.7, ys[i + 1], ys[i], CURBSTONE);
        curb(m, right[i], right[i + 1], ys[i] - 0.7, ys[i + 1] - 0.7, ys[i], ys[i + 1], CURBSTONE);
        continue;
      }
      if (!r.walk) continue;
      for (const side of [1, -1] as const) {
        const inner = side > 0 ? left : right, outer = mitre([pts[i], pts[i + 1]], side * (half + SIDE));
        const mid: XY = [(inner[i][0] + outer[0][0] + inner[i + 1][0] + outer[1][0]) / 4, (inner[i][1] + outer[0][1] + inner[i + 1][1] + outer[1][1]) / 4];
        if (inJunction(junctions, mid[0], mid[1]) || insideRoad(osm.roads, mid[0], mid[1], r.id) || insideBuilding(osm, mid[0], mid[1])) continue;
        if (side > 0) strip(m, inner[i], inner[i + 1], outer[1], outer[0], ys[i] + CURB, ys[i + 1] + CURB, WALK);
        else strip(m, outer[0], outer[1], inner[i + 1], inner[i], ys[i] + CURB, ys[i + 1] + CURB, WALK);
        curb(m, inner[i + 1], inner[i], ys[i + 1], ys[i], ys[i + 1] + CURB, ys[i] + CURB, CURBSTONE);
      }
    }
  }
  for (const j of junctions) {
    if (j.x < x0 - 8 || j.z < z0 - 8 || j.x > x1 + 8 || j.z > z1 + 8) continue;
    apron(m, j, osm.roads, dem);
  }
  for (const mark of osm.marks) {
    if (mark.kind !== "crossing") continue;
    if (mark.x < x0 || mark.z < z0 || mark.x >= x1 || mark.z >= z1) continue;
    crosswalk(m, mark.x, mark.z, osm.roads, dem);
  }
  const g = new THREE.Group();
  if (!m.empty) {
    const mesh = new THREE.Mesh(m.geometry(), surfaceMaterial());
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return { group: g, junctions };
}

const junctionCache = new WeakMap<Road[], Junction[]>();

export function findJunctions(roads: Road[]): Junction[] {
  const had = junctionCache.get(roads);
  if (had) return had;
  const drive = roads.filter((r) => !pathKind(r.kind));
  const hits = new Map<string, { x: number; z: number; ids: Set<string>; names: Set<string>; w: number }>();
  const add = (x: number, z: number, road: Road) => {
    const k = `${Math.round(x / 2)},${Math.round(z / 2)}`;
    const hit = hits.get(k) ?? { x, z, ids: new Set<string>(), names: new Set<string>(), w: 0 };
    hit.ids.add(road.id);
    if (road.name) hit.names.add(road.name);
    hit.w = Math.max(hit.w, road.width);
    hits.set(k, hit);
  };
  const grid = new Map<string, Road[]>();
  for (const r of drive) for (const [x, z] of r.pts) {
    const k = `${Math.floor(x / 40)},${Math.floor(z / 40)}`;
    const list = grid.get(k) ?? [];
    if (!list.includes(r)) list.push(r);
    grid.set(k, list);
  }
  const nearby = (x: number, z: number) => {
    const out: Road[] = [];
    const i0 = Math.floor(x / 40), j0 = Math.floor(z / 40);
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) for (const r of grid.get(`${i},${j}`) ?? []) if (!out.includes(r)) out.push(r);
    return out;
  };
  for (const r of drive) {
    for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) {
      if (!p) continue;
      const others = nearby(p[0], p[1]).filter((o) => o.id !== r.id && meets(r, o, p[0], p[1]));
      if (others.length) { add(p[0], p[1], r); for (const o of others) add(p[0], p[1], o); }
    }
    for (let i = 1; i + 1 < r.pts.length; i++) {
      const [x, z] = r.pts[i];
      const others = nearby(x, z).filter((o) => o.id !== r.id && meets(r, o, x, z));
      if (others.length) { add(x, z, r); for (const o of others) add(x, z, o); }
    }
  }
  const raw = [...hits.values()].filter((h) => h.ids.size >= 2).map((h) => ({ x: h.x, z: h.z, r: h.w / 2 + 1.1, names: [...h.names] }));
  const found: Junction[] = [];
  for (const j of raw) {
    const hit = found.find((q) => Math.hypot(q.x - j.x, q.z - j.z) < 16);
    if (!hit) found.push(j);
    else {
      hit.x = (hit.x + j.x) / 2; hit.z = (hit.z + j.z) / 2; hit.r = Math.max(hit.r, j.r);
      for (const n of j.names) if (!hit.names.includes(n)) hit.names.push(n);
    }
  }
  junctionCache.set(roads, found);
  return found;
}

function trim(pts: XY[], junctions: Junction[], road: Road): XY[] {
  if (pathKind(road.kind) || pts.length < 2) return pts;
  const out: XY[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const j = junctions.find((q) => Math.hypot(p[0] - q.x, p[1] - q.z) < q.r);
    if (!j) { out.push(p); continue; }
    const prev = pts[i - 1], next = pts[i + 1];
    if (prev && Math.hypot(prev[0] - j.x, prev[1] - j.z) >= j.r) out.push(edge(prev, p, j));
    if (next && Math.hypot(next[0] - j.x, next[1] - j.z) >= j.r) out.push(edge(next, p, j));
  }
  return out.length >= 2 ? out : pts;
}

function edge(outside: XY, insidePt: XY, j: Junction): XY {
  const dx = insidePt[0] - outside[0], dz = insidePt[1] - outside[1];
  const fx = outside[0] - j.x, fz = outside[1] - j.z;
  const a = dx * dx + dz * dz, b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - j.r * j.r;
  const disc = Math.max(0, b * b - 4 * a * c), t = Math.max(0, Math.min(1, (-b - Math.sqrt(disc)) / (2 * a || 1)));
  return [outside[0] + dx * t, outside[1] + dz * t];
}

function apron(m: MeshBuilder, j: Junction, roads: Road[], dem: HeightFn): void {
  const y = dem(j.x, j.z) + 0.045;
  const ring: XY[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ring.push([j.x + Math.cos(a) * j.r, j.z + Math.sin(a) * j.r]);
  }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    m.quad([j.x, y, j.z], [a[0], y, a[1]], [b[0], y, b[1]], [j.x, y, j.z], ROAD);
  }
  void roads;
}

function returns(m: MeshBuilder, j: Junction, roads: Road[], dem: HeightFn): void {
  const y = dem(j.x, j.z);
  const arms = roads.filter((r) => r.walk && !r.bridge && near(r, j.x, j.z, r.width / 2 + 2));
  if (arms.length < 2) return;
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * Math.PI * 2, a1 = ((i + 1) / 12) * Math.PI * 2;
    const r0 = j.r + 0.15, r1 = j.r + SIDE;
    const p = (a: number, r: number): XY => [j.x + Math.cos(a) * r, j.z + Math.sin(a) * r];
    const mid = p((a0 + a1) / 2, (r0 + r1) / 2);
    if (insideRoad(roads, mid[0], mid[1], "")) continue;
    strip(m, p(a0, r0), p(a1, r0), p(a1, r1), p(a0, r1), y + CURB, y + CURB, WALK);
    curb(m, p(a1, r0), p(a0, r0), y, y, y + CURB, y + CURB, CURBSTONE);
  }
}

function crosswalk(m: MeshBuilder, x: number, z: number, roads: Road[], dem: HeightFn): void {
  let best: { r: Road; dx: number; dz: number } | null = null, dist = 8;
  for (const r of roads) {
    if (pathKind(r.kind)) continue;
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const d = distToSeg(x, z, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]);
      if (d < dist) { dist = d; best = { r, dx: r.pts[i + 1][0] - r.pts[i][0], dz: r.pts[i + 1][1] - r.pts[i][1] }; }
    }
  }
  if (!best) return;
  const len = Math.hypot(best.dx, best.dz) || 1;
  const px = -best.dz / len, pz = best.dx / len, half = best.r.width / 2 - 0.3;
  const y = dem(x, z) + 0.06;
  for (let k = -2; k <= 2; k++) {
    const ox = x + (best.dx / len) * k * 0.7, oz = z + (best.dz / len) * k * 0.7;
    m.quad([ox - px * half, y, oz - pz * half], [ox + px * half, y, oz + pz * half], [ox + px * half + best.dx / len * 0.28, y, oz + pz * half + best.dz / len * 0.28], [ox - px * half + best.dx / len * 0.28, y, oz - pz * half + best.dz / len * 0.28], PAINT);
  }
}

function deck(r: Road, x: number, z: number, dem: HeightFn): number {
  const ground = dem(x, z);
  if (!r.bridge && r.layer <= 0) return ground + 0.035;
  const lift = Math.max(1, r.layer) * 5.1;
  const end = Math.min(distEnd(r.pts, x, z), 22);
  return ground + lift * Math.min(1, end / 18) + 0.04;
}

function distEnd(pts: XY[], x: number, z: number): number {
  let along = 0, best = Infinity, at = 0, total = 0;
  for (let i = 0; i + 1 < pts.length; i++) total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  for (let i = 0; i + 1 < pts.length; i++) {
    const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l)));
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best) { best = d; at = along + t * l; }
    along += l;
  }
  return Math.min(at, total - at);
}

function mitre(pts: XY[], dist: number): XY[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    if (i > 0 && i + 1 < pts.length) {
      const d1x = p[0] - a[0], d1z = p[1] - a[1], l1 = Math.hypot(d1x, d1z) || 1;
      const d2x = b[0] - p[0], d2z = b[1] - p[1], l2 = Math.hypot(d2x, d2z) || 1;
      const n1x = d1z / l1, n1z = -d1x / l1, n2x = d2z / l2, n2z = -d2x / l2;
      let mx = n1x + n2x, mz = n1z + n2z, ml = Math.hypot(mx, mz) || 1;
      mx /= ml; mz /= ml;
      const scale = dist / Math.max(0.35, mx * n1x + mz * n1z);
      const lim = Math.abs(dist) * 2.4;
      const use = Math.max(-lim, Math.min(lim, scale));
      return [p[0] + mx * use, p[1] + mz * use];
    }
    return [p[0] + dz * dist, p[1] - dx * dist];
  });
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

function hits(a: XY, b: XY, x0: number, z0: number, x1: number, z1: number, pad: number): boolean {
  return Math.max(a[0], b[0]) >= x0 - pad && Math.min(a[0], b[0]) <= x1 + pad && Math.max(a[1], b[1]) >= z0 - pad && Math.min(a[1], b[1]) <= z1 + pad;
}

function insideRoad(roads: Road[], x: number, z: number, skip: string): boolean {
  for (const r of roads) {
    if (r.id === skip || pathKind(r.kind)) continue;
    if (near(r, x, z, r.width / 2 + 0.2)) return true;
  }
  return false;
}

function insideBuilding(osm: OsmMap, x: number, z: number): boolean {
  for (const b of osm.buildings) if (inside(b.ring, x, z)) return true;
  return false;
}

function meets(a: Road, b: Road, x: number, z: number): boolean {
  if (!near(b, x, z, Math.max(1.4, b.width / 2 + 0.6))) return false;
  const da = dirAt(a, x, z), db = dirAt(b, x, z);
  const cross = Math.abs(da[0] * db[1] - da[1] * db[0]);
  return cross > 0.35;
}

function dirAt(r: Road, x: number, z: number): XY {
  let best = Infinity, dir: XY = [1, 0];
  for (let i = 0; i + 1 < r.pts.length; i++) {
    const d = distToSeg(x, z, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]);
    if (d < best) { best = d; dir = [r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]]; }
  }
  const l = Math.hypot(dir[0], dir[1]) || 1;
  return [dir[0] / l, dir[1] / l];
}

function near(r: Road, x: number, z: number, rad: number): boolean {
  for (let i = 0; i + 1 < r.pts.length; i++) if (distToSeg(x, z, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]) < rad) return true;
  return false;
}

function inJunction(js: Junction[], x: number, z: number): boolean {
  return js.some((j) => Math.hypot(x - j.x, z - j.z) < j.r + 0.4);
}

function pathKind(kind: string): boolean {
  return kind === "footway" || kind === "path" || kind === "steps" || kind === "cycleway" || kind === "bridleway";
}

function pathLook(kind: string): Finish {
  return pathKind(kind) ? PATH : kind === "track" ? DIRT : ROAD;
}
