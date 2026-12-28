import * as THREE from "three";
import { clamp } from "../geo";
import { Mat, rgb } from "../render/mesh";
import { surfaceMaterial } from "../render/materials";
import type { Pack } from "./pack";

interface Meta { x0: number; z0: number; step: number; scale: number; cols: number; rows: number; tile: number; coarse: number }

const CELLS = 64; // per chunk side, so 128 m chunks
const LODS = [1, 2, 4];
const RANGE = [190, 420, Infinity];
/** Beyond this a whole tile is one mesh, which keeps the number of draws low. */
const FAR = 1000;

interface Chunk { cx: number; cz: number; cells: number; steps: number[]; mesh: THREE.Mesh; lod: number; geo: (THREE.BufferGeometry | null)[]; parts?: Chunk[] }

/** Bare-earth surface from the USGS survey. Chunks swap detail by distance; skirts hide the seams. */
export class Terrain {
  readonly group = new THREE.Group();
  readonly cols: number;
  readonly rows: number;
  readonly meta: Meta;
  readonly h: Float32Array;
  /** 1 where baked streets replace the terrain, 2 where they lie on top and the terrain ducks under. */
  private cover: Uint8Array;
  private stale: THREE.BufferGeometry[] = [];
  tint: (x: number, z: number, out: number[]) => void = (_x, _z, out) => { [out[0], out[1], out[2]] = rgb("#6f8a45"); out[3] = Mat.Grass; };
  /** Extra drop under streets. Gettysburg stays at 0 so its baked roads keep their original fit. */
  roadDuck = 0;
  private tiles: Chunk[] = [];
  /** Coarser ground is pushed back a little, so distant grass cannot cut through the roads on it. */
  private mats = new Map([1, 2, 4, 8].map((s) => {
    const m = surfaceMaterial();
    m.polygonOffset = s > 1; m.polygonOffsetFactor = s * 0.8; m.polygonOffsetUnits = s * 6;
    return [s, m];
  }));
  private last = { x: 1e9, z: 1e9, done: false };

  /** Starts from the coarse grid of the whole area; tiles sharpen it as they arrive. */
  constructor(pack: Pack<Meta>) {
    this.meta = pack.meta;
    this.cols = pack.meta.cols;
    this.rows = pack.meta.rows;
    this.h = new Float32Array(this.cols * this.rows);
    this.cover = new Uint8Array(this.cols * this.rows);
    const src = pack.arrays.h, [r, c] = pack.shapes.h, k = 8;
    for (let j = 0; j < this.rows; j++) {
      const v = Math.min(r - 1.001, j / k), j0 = Math.floor(v), q = v - j0;
      for (let i = 0; i < this.cols; i++) {
        const u = Math.min(c - 1.001, i / k), i0 = Math.floor(u), p = u - i0, a = j0 * c + i0;
        this.h[j * this.cols + i] = ((src[a] * (1 - p) + src[a + 1] * p) * (1 - q) + (src[a + c] * (1 - p) + src[a + c + 1] * p) * q) * this.meta.coarse;
      }
    }
    const tile = this.meta.tile, per = tile / (CELLS * this.meta.step), side = tile / per;
    const make = (cx: number, cz: number, cells: number, steps: number[]): Chunk => {
      const mesh = new THREE.Mesh(undefined, this.mats.get(1));
      mesh.receiveShadow = true;
      mesh.visible = false;
      this.group.add(mesh);
      return { cx, cz, cells, steps, mesh, lod: -1, geo: steps.map(() => null) };
    };
    for (let z = this.meta.z0; z < this.meta.z0 + (this.rows - 1) * this.meta.step - 1; z += tile)
      for (let x = this.meta.x0; x < this.meta.x0 + (this.cols - 1) * this.meta.step - 1; x += tile) {
        const t = make(x + tile / 2, z + tile / 2, CELLS * per, [8]);
        t.parts = [];
        for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) t.parts.push(make(x + (i + 0.5) * side, z + (j + 0.5) * side, CELLS, LODS));
        this.tiles.push(t);
      }
  }

  /** Puts a tile's full-detail heights in place. */
  addTile(ti: number, tj: number, pack: Pack): void {
    const n = this.meta.tile / this.meta.step;
    const [rows, cols] = pack.shapes.h;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const k = (tj * n + j) * this.cols + ti * n + i;
        this.h[k] = pack.arrays.h[j * cols + i] * this.meta.scale;
        this.cover[k] = pack.arrays.cover[j * cols + i];
      }
    const x = this.meta.x0 + ti * this.meta.tile, z = this.meta.z0 + tj * this.meta.tile, t = this.meta.tile;
    for (const q of this.tiles) if (Math.abs(q.cx - x - t / 2) < t * 1.1 && Math.abs(q.cz - z - t / 2) < t * 1.1) {
      this.reset(q);
      for (const c of q.parts!) if (c.cx > x - 100 && c.cz > z - 100 && c.cx < x + t + 100 && c.cz < z + t + 100) this.reset(c);
    }
  }

  private reset(c: Chunk): void {
    c.geo.forEach((g, i) => { if (g && i !== c.lod) g.dispose(); });
    if (c.lod >= 0) this.stale.push(c.mesh.geometry); // stays on screen until its replacement is built
    c.geo = c.steps.map(() => null);
    c.lod = -1;
    this.last.done = false;
  }

  heightAt(x: number, z: number): number {
    const { x0, z0, step } = this.meta;
    const fx = clamp((x - x0) / step, 0, this.cols - 1.001);
    const fz = clamp((z - z0) / step, 0, this.rows - 1.001);
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const u = fx - i;
    const v = fz - j;
    const k = j * this.cols + i;
    const h = this.h;
    // Same diagonal as the mesh, so feet never sink into or float above the drawn surface.
    return u + v <= 1
      ? h[k] + (h[k + 1] - h[k]) * u + (h[k + this.cols] - h[k]) * v
      : h[k + this.cols + 1] + (h[k + this.cols] - h[k + this.cols + 1]) * (1 - u) + (h[k + 1] - h[k + this.cols + 1]) * (1 - v);
  }

  inside(x: number, z: number, margin = 0): boolean {
    const { x0, z0, step } = this.meta;
    return x > x0 + margin && z > z0 + margin && x < x0 + (this.cols - 1) * step - margin && z < z0 + (this.rows - 1) * step - margin;
  }

  /** Repaints the ground, for a change of season. */
  setTint(tint: Terrain["tint"]): void {
    this.tint = tint;
    for (const t of this.tiles) { this.reset(t); t.parts!.forEach((c) => this.reset(c)); }
  }

  /** Builds at most `budget` chunk meshes per call so walking never hitches. */
  update(x: number, z: number, budget = 2): boolean {
    if (this.last.done && Math.hypot(x - this.last.x, z - this.last.z) < 4) return true;
    this.last = { x, z, done: false };
    let left = budget;
    const h = this.meta.tile / 2, span = CELLS * this.meta.step;
    const gap = (t: Chunk) => Math.hypot(Math.max(0, Math.abs(x - t.cx) - h), Math.max(0, Math.abs(z - t.cz) - h));
    for (const { t, d } of this.tiles.map((t) => ({ t, d: gap(t) })).sort((a, b) => a.d - b.d)) {
      const far = d > (t.mesh.visible ? FAR : FAR * 1.1);
      if (far) {
        if (!this.show(t, 0, () => left-- > 0)) return false;
        for (const c of t.parts!) c.mesh.visible = false;
        continue;
      }
      let whole = true;
      for (const c of t.parts!) {
        const e = Math.max(0, Math.hypot(c.cx - x, c.cz - z) - span * 0.7);
        let want = RANGE.findIndex((r) => e < r);
        if (c.lod >= 0 && want > c.lod && e < RANGE[c.lod] * 1.12) want = c.lod;
        if (!this.show(c, want, () => left-- > 0)) { whole = false; break; }
      }
      if (!whole) { if (t.mesh.visible) for (const c of t.parts!) c.mesh.visible = false; return false; }
      t.mesh.visible = false;
    }
    this.last.done = true;
    return true;
  }

  /** Puts a chunk on screen at one level of detail; false when there is no time left to build it. */
  private show(c: Chunk, want: number, allowed: () => boolean): boolean {
    if (want !== c.lod) {
      if (!c.geo[want]) {
        if (!allowed()) return false;
        c.geo[want] = this.chunk(c.cx, c.cz, c.steps[want], c.cells);
      }
      const old = this.stale.indexOf(c.mesh.geometry);
      if (old >= 0) this.stale.splice(old, 1)[0].dispose();
      c.mesh.geometry = c.geo[want]!;
      c.mesh.material = this.mats.get(c.steps[want])!;
      c.lod = want;
    }
    c.mesh.visible = c.geo[want]!.index!.count > 0;
    return true;
  }

  private chunk(cx: number, cz: number, s: number, cells: number): THREE.BufferGeometry {
    const { x0, z0, step } = this.meta;
    const n = cells / s;
    const i0 = Math.round((cx - x0) / step) - cells / 2;
    const j0 = Math.round((cz - z0) / step) - cells / 2;
    const side = n + 1;
    const count = side * side + side * 4;
    const pos = new Float32Array(count * 3);
    const nor = new Int8Array(count * 3);
    const uv = new Float32Array(count * 2);
    const tint = new Uint8Array(count * 4);
    const layer = new Uint8Array(count);
    const at = (i: number, j: number) => this.h[clamp(j, 0, this.rows - 1) * this.cols + clamp(i, 0, this.cols - 1)];
    const t = [0, 0, 0, 0];
    const covered = new Uint8Array(side * side);
    const put = (k: number, i: number, j: number, drop: number) => {
      const gi = i0 + i * s;
      const gj = j0 + j * s;
      const x = x0 + gi * step;
      const z = z0 + gj * step;
      const under = this.cover[clamp(gj, 0, this.rows - 1) * this.cols + clamp(gi, 0, this.cols - 1)];
      // Live streets punch cover=1. Duck those vertices too when roadDuck is on, so mixed
      // edge and coarse-LOD quads cannot climb through a steep carriageway. Gettysburg keeps roadDuck 0.
      const duck = under === 2 || (under === 1 && this.roadDuck > 0) ? this.roadDuck + 0.12 * (s - 1) : 0;
      pos.set([x, at(gi, gj) - drop - duck, z], k * 3);
      const dx = (at(gi - 1, gj) - at(gi + 1, gj)) / (2 * step);
      const dz = (at(gi, gj - 1) - at(gi, gj + 1)) / (2 * step);
      const l = 127 / Math.hypot(dx, 1, dz);
      nor.set([dx * l, l, dz * l], k * 3);
      uv.set([x, z], k * 2);
      this.tint(x, z, t);
      tint.set([Math.sqrt(t[0]) * 255, Math.sqrt(t[1]) * 255, Math.sqrt(t[2]) * 255, 255], k * 4);
      layer[k] = t[3];
      return under;
    };
    for (let j = 0, k = 0; j <= n; j++)
      for (let i = 0; i <= n; i++, k++) {
        covered[k] = put(k, i, j, 0) === 1 ? 1 : 0;
      }
    const idx: number[] = [];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = j * side + i;
        if (covered[a] && covered[a + 1] && covered[a + side] && covered[a + side + 1]) continue;
        idx.push(a, a + side, a + 1, a + 1, a + side, a + side + 1);
      }
    let k = side * side;
    const skirt = (list: [number, number][], flip: boolean) => {
      const start = k;
      for (const [i, j] of list) put(k++, i, j, 0.6 * s);
      for (let q = 0; q < list.length - 1; q++) {
        const a = list[q][1] * side + list[q][0];
        const b = list[q + 1][1] * side + list[q + 1][0];
        if (covered[a] && covered[b]) continue;
        const c = start + q;
        const d = c + 1;
        if (flip) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
    };
    const run = Array.from({ length: side }, (_, q) => q);
    skirt(run.map((q) => [q, 0]), false);
    skirt(run.map((q) => [q, n]), true);
    skirt(run.map((q) => [0, q]), true);
    skirt(run.map((q) => [n, q]), false);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3, true));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setAttribute("tint", new THREE.BufferAttribute(tint, 4, true));
    g.setAttribute("layer", new THREE.BufferAttribute(layer, 1));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}
