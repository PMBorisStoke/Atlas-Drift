import { clamp } from "../geo";
import type { V2 } from "../render/mesh";

/** Something to stand on. */
export interface Floor { ring: V2[]; y: number | ((x: number, z: number) => number) }
/** Something in the way between two heights. */
export interface Block { ring: V2[]; lo: number; hi: number | ((x: number, z: number) => number) }

const CELL = 16;
const HEAD = 1.8;
export const STEP = 0.55;

export function inside(ring: V2[], x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c;
  }
  return c;
}

/** Moves a circle out of a closed outline along the shortest way. */
export function pushOut(ring: V2[], p: { x: number; z: number }, radius: number): void {
  let best = Infinity, bx = 0, bz = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const t = clamp(((p.x - a[0]) * dx + (p.z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const qx = a[0] + dx * t, qz = a[1] + dz * t, d = Math.hypot(p.x - qx, p.z - qz);
    if (d < best) { best = d; bx = qx; bz = qz; }
  }
  const within = inside(ring, p.x, p.z);
  if (!within && best >= radius) return;
  const k = (within ? -1 : 1) / (best || 1e-6);
  const ux = (p.x - bx) * k, uz = (p.z - bz) * k;
  p.x = bx + ux * (radius + 1e-3);
  p.z = bz + uz * (radius + 1e-3);
}

/** Monuments, boulders and walls you can bump into, step onto or walk through. */
export class Solids {
  private cells = new Map<string, { floors: Floor[]; blocks: Block[] }>();

  private each(ring: V2[], put: (c: { floors: Floor[]; blocks: Block[] }) => void): void {
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
    for (let i = Math.floor((Math.min(...xs) - 1) / CELL); i <= Math.floor((Math.max(...xs) + 1) / CELL); i++)
      for (let j = Math.floor((Math.min(...zs) - 1) / CELL); j <= Math.floor((Math.max(...zs) + 1) / CELL); j++) {
        const k = `${i},${j}`;
        let c = this.cells.get(k);
        if (!c) this.cells.set(k, (c = { floors: [], blocks: [] }));
        put(c);
      }
  }

  floor(f: Floor): void { this.each(f.ring, (c) => c.floors.push(f)); }
  block(b: Block): void { this.each(b.ring, (c) => c.blocks.push(b)); }

  private at(x: number, z: number) { return this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`); }

  /** The highest floor under a point that is not above `from`; NaN if there is none. */
  heightAt(x: number, z: number, from: number): number {
    let y = NaN;
    for (const f of this.at(x, z)?.floors ?? []) {
      if (!inside(f.ring, x, z)) continue;
      const h = typeof f.y === "number" ? f.y : f.y(x, z);
      if (h <= from && !(h < y)) y = h;
    }
    return y;
  }

  resolve(p: { x: number; z: number }, radius: number, y: number): void {
    for (const b of this.at(p.x, p.z)?.blocks ?? []) {
      if (b.lo > y + HEAD || (typeof b.hi === "number" ? b.hi : b.hi(p.x, p.z)) <= y + STEP) continue;
      pushOut(b.ring, p, radius);
    }
  }
}
