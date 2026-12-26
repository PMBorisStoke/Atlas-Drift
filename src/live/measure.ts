import type { Part } from "../world/buildings";
import type { Tree } from "../world/trees";
import { inside, type XY } from "./geom";
import { sampleLidar, type LidarGrid } from "./ept";

/** Fits a roof from lidar heights inside a footprint. */
export function fitRoof(ring: XY[], grid: LidarGrid, ground: (x: number, z: number) => number, floor: number): { t: Part["t"]; a: number; e: number; r: number; ax?: number; m?: number; h: number } | null {
  const samples: { x: number; z: number; h: number }[] = [];
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  for (let x = x0; x <= x1; x += 1) for (let z = z0; z <= z1; z += 1) {
    if (!inside(ring, x, z)) continue;
    const s = sampleLidar(grid, x, z);
    if (!s) continue;
    const h = s.z - ground(x, z);
    if (h > 1.6 && h < 280) samples.push({ x, z, h });
  }
  if (samples.length < 8) return null;
  const hs = samples.map((s) => s.h).sort((a, b) => a - b);
  const ridge = hs[Math.min(hs.length - 1, Math.floor(hs.length * 0.92))];
  const eaveH = hs[Math.floor(hs.length * 0.28)];
  const a = mainAxis(ring);
  if (ridge - eaveH < 0.85) return { t: "flat", a, e: floor + ridge, r: floor + ridge, h: ridge };
  const ca = Math.cos(a), sa = Math.sin(a);
  let edge = 0, mid = 0, ne = 0, nm = 0;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (const s of samples) {
    const u = (s.x - cx) * ca + (s.z - cz) * sa, v = -(s.x - cx) * sa + (s.z - cz) * ca;
    const ru = Math.max(...ring.map(([x, z]) => Math.abs((x - cx) * ca + (z - cz) * sa))) || 1;
    const rv = Math.max(...ring.map(([x, z]) => Math.abs(-(x - cx) * sa + (z - cz) * ca))) || 1;
    if (Math.abs(u) > ru * 0.72 || Math.abs(v) > rv * 0.72) { edge += s.h; ne++; }
    else { mid += s.h; nm++; }
  }
  const hip = ne && nm && mid / nm - edge / ne > 0.7 && ridge - eaveH > 1.1;
  return { t: hip ? "hip" : "gable", a, e: floor + eaveH, r: floor + ridge, ax: 0, m: 0.5, h: ridge };
}

/** Tree tops from lidar canopy height, with measured height and crown radius. */
export function lidarTrees(grid: LidarGrid, ground: (x: number, z: number) => number, blocked: (x: number, z: number) => boolean): Tree[] {
  const trees: Tree[] = [];
  const hAt = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= grid.cols || j >= grid.rows) return 0;
    const d = grid.dsm[j * grid.cols + i];
    if (d < -1e8) return 0;
    const x = grid.x0 + i * grid.step, z = grid.z0 + j * grid.step;
    return d - ground(x, z);
  };
  for (let j = 2; j < grid.rows - 2; j += 2) for (let i = 2; i < grid.cols - 2; i += 2) {
    const h = hAt(i, j);
    if (h < 4.2 || h > 38) continue;
    const c = grid.cls[j * grid.cols + i];
    if (c === 6 || c === 2 || c === 9) continue;
    let top = true;
    for (let dj = -2; dj <= 2 && top; dj++) for (let di = -2; di <= 2; di++) if ((di || dj) && hAt(i + di, j + dj) > h + 0.15) top = false;
    if (!top) continue;
    const x = grid.x0 + i * grid.step, z = grid.z0 + j * grid.step;
    if (blocked(x, z)) continue;
    let r = 1.6;
    for (let k = 2; k <= 8; k++) if (hAt(i + k, j) > h * 0.45 || hAt(i - k, j) > h * 0.45 || hAt(i, j + k) > h * 0.45) r = k;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 4.5)) continue;
    trees.push({ x, y: ground(x, z) + 0.04, z, h, r: Math.max(1.8, Math.min(7, r * 0.85)), ever: c === 4 || h > 16 && r < 3 });
  }
  return trees;
}

function mainAxis(ring: XY[]): number {
  let best = 0, len = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l > len) { len = l; best = Math.atan2(q[1] - p[1], q[0] - p[0]); }
  }
  return best;
}
