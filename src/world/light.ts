import * as THREE from "three";
import { shared } from "../render/materials";
import type { Terrain } from "./terrain";
import type { Buildings } from "./buildings";
import type { Solid } from "./buildings";
import type { Tree } from "./trees";

/** Pools of lamplight on a 1 m grid: brightness and the direction it comes from, for any number of lamps. */
export function bakeLamps(lamps: { x: number; z: number; power: number; reach?: number }[]): void {
  const n = 640;
  const x0 = -n / 2, z0 = -n / 2;
  const e = new Float32Array(n * n), dx = new Float32Array(n * n), dz = new Float32Array(n * n);
  for (const l of lamps) {
    const R = l.reach ?? 24;
    for (let j = Math.max(0, Math.floor(l.z - z0 - R)); j < Math.min(n, l.z - z0 + R); j++)
      for (let i = Math.max(0, Math.floor(l.x - x0 - R)); i < Math.min(n, l.x - x0 + R); i++) {
        const u = l.x - (x0 + i + 0.5), v = l.z - (z0 + j + 0.5), d2 = u * u + v * v;
        const fade = Math.max(0, 1 - Math.sqrt(d2) / R);
        const p = (l.power * 8 * fade) / (d2 + 13);
        const k = j * n + i, len = Math.sqrt(d2 + 9);
        e[k] += p; dx[k] += (u / len) * p; dz[k] += (v / len) * p;
      }
  }
  const px = new Uint8Array(n * n * 4);
  for (let k = 0; k < n * n; k++) {
    const s = e[k] || 1;
    px[k * 4] = Math.min(255, Math.sqrt(e[k] / 4) * 255);
    px[k * 4 + 1] = (dx[k] / s * 0.5 + 0.5) * 255;
    px[k * 4 + 2] = (dz[k] / s * 0.5 + 0.5) * 255;
    px[k * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(px, n, n);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  shared.uLampMap.value = t;
  shared.uLampRect.value.set(x0, z0, n, n);
}

const SIZE = 512;

/**
 * Shade beyond the sharp shadow map. For each 2 m cell it stores how high the shadow of everything
 * toward the sun reaches, found in one sweep across the grid.
 */
export class FarShade {
  private base: Float32Array;
  private data = new Uint16Array(SIZE * SIZE);
  private s = new Float32Array(SIZE * SIZE);
  private tex: THREE.DataTexture;
  private at = { x: 1e9, z: 1e9 };
  private dir = new THREE.Vector3();

  constructor(private t: Terrain, private b: Buildings, private trees: Tree[], private treeDensity: number) {
    this.base = t.h.slice();
    this.addTrees(trees);
    this.addSolids(b.solids);
    this.tex = new THREE.DataTexture(this.data, SIZE, SIZE, THREE.RedFormat, THREE.HalfFloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    shared.uShade.value = this.tex;
    shared.uShadeOn.value = 1;
  }

  private put = (x: number, z: number, y: number): void => {
    const { meta: { x0, z0, step }, cols, rows } = this.t;
    const i = Math.round((x - x0) / step), j = Math.round((z - z0) / step);
    if (i < 0 || j < 0 || i >= cols || j >= rows) return;
    const k = j * cols + i;
    if (y > this.base[k]) this.base[k] = y;
  };

  addTrees(list: Tree[]): void {
    const { step } = this.t.meta;
    for (const q of list) {
      const r = q.r * 0.8;
      for (let x = -r; x <= r; x += step) for (let z = -r; z <= r; z += step) if (x * x + z * z <= r * r) this.put(q.x + x, q.z + z, q.y + q.h * this.treeDensity);
    }
  }

  private addSolids(list: Solid[]): void {
    for (const s of list) this.b.each(s, this.t.meta.step, this.put);
  }

  /** Takes in a tile's sharper ground and its buildings. */
  addTile(ti: number, tj: number, solids: Solid[]): void {
    const { meta: { x0, z0, step, tile }, cols, rows, h } = this.t;
    const n = tile / step, x = x0 + ti * tile, z = z0 + tj * tile;
    for (let j = tj * n; j < Math.min(rows, (tj + 1) * n); j++) this.base.set(h.subarray(j * cols + ti * n, j * cols + Math.min(cols, (ti + 1) * n)), j * cols + ti * n);
    this.addTrees(this.trees.filter((q) => q.x > x - 6 && q.z > z - 6 && q.x < x + tile + 6 && q.z < z + tile + 6));
    this.addSolids(solids);
    this.at.x = 1e9;
  }

  update(x: number, z: number, dir: THREE.Vector3): void {
    if (Math.hypot(x - this.at.x, z - this.at.z) < 140 && dir.distanceTo(this.dir) < 0.012) return;
    this.at = { x, z };
    this.dir.copy(dir);
    const { cols, rows, meta: { x0, z0, step } } = this.t;
    const n = SIZE;
    const ci = Math.round((x - x0) / step) - n / 2, cj = Math.round((z - z0) / step) - n / 2;
    const flat = Math.hypot(dir.x, dir.z) || 1e-4;
    let ux = dir.x / flat, uz = dir.z / flat;
    const major = Math.max(Math.abs(ux), Math.abs(uz));
    ux /= major; uz /= major; // one cell along the main axis, a fraction along the other
    const drop = (step * Math.hypot(ux, uz) * dir.y) / flat;
    const s = this.s;
    const base = (i: number, j: number) => { const a = i + ci, b = j + cj; return a < 0 || b < 0 || a >= cols || b >= rows ? -100 : this.base[b * cols + a]; };
    const alongX = Math.abs(ux) >= Math.abs(uz);
    const sx = Math.sign(ux) || 1, sz = Math.sign(uz) || 1;
    const f = alongX ? Math.abs(uz) : Math.abs(ux);
    const val = (i: number, j: number) => { if (i < 0 || j < 0 || i >= n || j >= n) return -100; const b = base(i, j), v = s[j * n + i]; return b > v ? b : v; };
    for (let a = 0; a < n; a++) {
      const p = alongX ? (sx > 0 ? n - 1 - a : a) : sz > 0 ? n - 1 - a : a;
      for (let q = 0; q < n; q++) {
        const [i, j] = alongX ? [p, q] : [q, p];
        const [i1, j1, i2, j2] = alongX ? [i + sx, j, i + sx, j + sz] : [i, j + sz, i + sx, j + sz];
        const v = val(i1, j1) * (1 - f) + val(i2, j2) * f - drop;
        s[j * n + i] = v;
      }
    }
    for (let k = 0; k < n * n; k++) this.data[k] = THREE.DataUtils.toHalfFloat(s[k]);
    this.tex.needsUpdate = true;
    shared.uShadeRect.value.set(x0 + (ci - 0.5) * step, z0 + (cj - 0.5) * step, n * step, n * step);
  }
}
