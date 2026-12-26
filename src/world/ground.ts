import * as THREE from "three";
import { surfaceMaterial } from "../render/materials";
import type { Pack } from "./pack";

type Row = [string, number, number, number, number, number, number]; // sheet, origin x, z, first vertex, count, first index, count

const SIZE = 128;
const CELL = 4;

/** Streets, curbs, sidewalks, lots and paint baked by tools/ground.py, plus exact footing on them. */
export class Streets {
  readonly group = new THREE.Group();
  private chunks = new Map<string, { ox: number; oz: number; pos: Int16Array; idx: Uint32Array; cells: Map<number, number[]> | null }>();
  private mats: Record<string, THREE.Material> = { ground: surfaceMaterial(), paint: surfaceMaterial() };

  constructor() {
    this.mats.paint.polygonOffset = true;
    this.mats.paint.polygonOffsetFactor = -2;
    this.mats.paint.polygonOffsetUnits = -4;
  }

  addTile(pack: Pack<{ ground: Row[] }>): void {
    const { p: P, a: A, i: I } = pack.arrays;
    if (!P) return;
    const n = P.length / 3;
    for (const [name, ox, oz, v0, vn, i0, ni] of pack.meta.ground) {
      const pos = new Int16Array(vn * 4);
      const uv = new Float32Array(vn * 2);
      const tint = new Uint8Array(vn * 4);
      const layer = new Uint8Array(vn);
      for (let i = 0; i < vn; i++) {
        const s = v0 + i;
        pos[i * 4] = P[s];
        pos[i * 4 + 1] = P[n + s];
        pos[i * 4 + 2] = P[2 * n + s];
        uv[i * 2] = ox + P[s] / 100;
        uv[i * 2 + 1] = oz + P[2 * n + s] / 100;
        for (let k = 0; k < 4; k++) tint[i * 4 + k] = A[k * n + s];
        layer[i] = A[4 * n + s];
      }
      const idx = Uint32Array.from(I.subarray(i0, i0 + ni), (v) => v - v0);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 4));
      g.setAttribute("normal", new THREE.BufferAttribute(normals(pos, idx, uv), 4, true));
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      g.setAttribute("tint", new THREE.BufferAttribute(tint, 4, true));
      g.setAttribute("layer", new THREE.BufferAttribute(layer, 1));
      g.setIndex(new THREE.BufferAttribute(vn > 65535 ? idx : new Uint16Array(idx), 1));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.mats[name]);
      m.scale.setScalar(0.01);
      m.position.set(ox, 0, oz);
      m.receiveShadow = true;
      m.renderOrder = name === "paint" ? 1 : 0;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      this.group.add(m);
      if (name === "ground") this.chunks.set(`${Math.floor(ox / SIZE)},${Math.floor(oz / SIZE)}`, { ox, oz, pos, idx, cells: null });
    }
  }

  /** Distant roads are already in the ground's own colour, so only nearby ones are drawn. */
  update(x: number, z: number): void {
    for (const m of this.group.children) {
      const c = (m as THREE.Mesh).geometry.boundingSphere!.center;
      m.visible = Math.hypot(m.position.x + c.x / 100 - x, m.position.z + c.z / 100 - z) < (m.renderOrder ? 260 : 900);
    }
  }

  /** Highest street surface at a point that is not above `from`, or NaN off the streets. */
  heightAt(x: number, z: number, from: number): number {
    const c = this.chunks.get(`${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`);
    if (!c) return NaN;
    c.cells ??= index(c.pos, c.idx);
    const px = (x - c.ox) * 100;
    const pz = (z - c.oz) * 100;
    let best = NaN;
    for (const t of c.cells.get(cellOf(px, pz)) ?? []) {
      const a = c.idx[t] * 4;
      const b = c.idx[t + 1] * 4;
      const d = c.idx[t + 2] * 4;
      const p = c.pos;
      const x0 = p[b] - p[a], z0 = p[b + 2] - p[a + 2], x1 = p[d] - p[a], z1 = p[d + 2] - p[a + 2];
      const det = x0 * z1 - x1 * z0;
      if (Math.abs(det) < 1) continue;
      const u = ((px - p[a]) * z1 - (pz - p[a + 2]) * x1) / det;
      const v = ((pz - p[a + 2]) * x0 - (px - p[a]) * z0) / det;
      if (u < -0.002 || v < -0.002 || u + v > 1.002) continue;
      const h = (p[a + 1] + u * (p[b + 1] - p[a + 1]) + v * (p[d + 1] - p[a + 1])) / 100;
      if (h <= from && !(h <= best)) best = h;
    }
    return best;
  }
}

const cellOf = (px: number, pz: number) => (Math.floor(px / (CELL * 100)) + 64) * 256 + Math.floor(pz / (CELL * 100)) + 64;

function index(p: Int16Array, idx: Uint32Array): Map<number, number[]> {
  const cells = new Map<number, number[]>();
  const s = CELL * 100;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 4, b = idx[t + 1] * 4, d = idx[t + 2] * 4;
    for (let i = Math.floor(Math.min(p[a], p[b], p[d]) / s); i <= Math.floor(Math.max(p[a], p[b], p[d]) / s); i++)
      for (let j = Math.floor(Math.min(p[a + 2], p[b + 2], p[d + 2]) / s); j <= Math.floor(Math.max(p[a + 2], p[b + 2], p[d + 2]) / s); j++) {
        const k = (i + 64) * 256 + j + 64;
        const l = cells.get(k);
        if (l) l.push(t);
        else cells.set(k, [t]);
      }
  }
  return cells;
}

/** Face-weighted normals; vertical faces also get wall UVs so the texture is not smeared down them. */
function normals(p: Int16Array, idx: Uint32Array, uv: Float32Array): Int8Array {
  const n = new Float32Array((p.length / 4) * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const [i, j, k] = [idx[t], idx[t + 1], idx[t + 2]];
    const [a, b, c] = [i * 4, j * 4, k * 4];
    const ax = p[b] - p[a], ay = p[b + 1] - p[a + 1], az = p[b + 2] - p[a + 2];
    const bx = p[c] - p[a], by = p[c + 1] - p[a + 1], bz = p[c + 2] - p[a + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
    for (const v of [i, j, k]) { n[v * 3] += x; n[v * 3 + 1] += y; n[v * 3 + 2] += z; }
  }
  const out = new Int8Array(p.length);
  for (let i = 0; i < p.length / 4; i++) {
    const l = 127 / (Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1);
    out[i * 4] = n[i * 3] * l;
    out[i * 4 + 1] = n[i * 3 + 1] * l;
    out[i * 4 + 2] = n[i * 3 + 2] * l;
    if (Math.abs(out[i * 4 + 1]) < 40) {
      uv[i * 2] += uv[i * 2 + 1];
      uv[i * 2 + 1] = p[i * 4 + 1] / 100;
    }
  }
  return out;
}
