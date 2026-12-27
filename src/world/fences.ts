import * as THREE from "three";
import { hash } from "../geo";
import { surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder, type V2, type V3 } from "../render/mesh";
import type { Solids } from "./solids";

export type FenceLine = [kind: "rail" | "stone" | "iron", ...at: number[]];

const RAIL = finish(Mat.Bark, "#8b8278"), IRON = finish(Mat.Plain, "#1d2020");
const SEEN = 420;

/** Split-rail fences, dry-stone field walls and iron palings, from tools/fences.py. */
export class Fences {
  readonly group = new THREE.Group();
  private material = surfaceMaterial();
  private waiting: { x: number; z: number; r: number; lines: FenceLine[] }[] = [];

  constructor(private solids: Solids, private ground: (x: number, z: number) => number) {}

  addTile(lines: FenceLine[] | undefined): void {
    // Grouped on a 128 m grid so only what is close gets built and drawn.
    const bins = new Map<string, FenceLine[]>();
    for (const [kind, ...p] of lines ?? []) for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i] / 10, az = p[i + 1] / 10, bx = p[i + 2] / 10, bz = p[i + 3] / 10, n = Math.ceil(Math.hypot(bx - ax, bz - az) / 60);
      for (let k = 0; k < n; k++) {
        const q = [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, ax + ((bx - ax) * (k + 1)) / n, az + ((bz - az) * (k + 1)) / n];
        const key = `${Math.floor((q[0] + q[2]) / 256)},${Math.floor((q[1] + q[3]) / 256)}`;
        if (!bins.has(key)) bins.set(key, []);
        bins.get(key)!.push([kind, ...q]);
      }
    }
    for (const list of bins.values()) {
      const x = list.reduce((a, l) => a + l[1] + l[3], 0) / list.length / 2, z = list.reduce((a, l) => a + l[2] + l[4], 0) / list.length / 2;
      this.waiting.push({ x, z, r: 90, lines: list });
    }
  }

  update(x: number, z: number, budget = 1): void {
    for (const m of this.group.children) { const s = (m as THREE.Mesh).geometry.boundingSphere!; m.visible = Math.hypot(s.center.x - x, s.center.z - z) - s.radius < SEEN; }
    for (let i = 0; i < this.waiting.length && budget > 0; i++) {
      const w = this.waiting[i];
      if (Math.hypot(w.x - x, w.z - z) - w.r > SEEN) continue;
      this.waiting.splice(i--, 1);
      budget--;
      const m = new MeshBuilder();
      for (const [kind, ax, az, bx, bz] of w.lines) this[kind](m, [ax, az], [bx, bz]);
      const mesh = new THREE.Mesh(m.geometry(), this.material);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  private walk(a: V2, b: V2, pitch: number): { p: V3[]; r: V3; d: V3 } {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / pitch));
    const p = Array.from({ length: n + 1 }, (_, i): V3 => { const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n; return [x, this.ground(x, z), z]; });
    const r: V3 = [(b[0] - a[0]) / l, 0, (b[1] - a[1]) / l];
    return { p, r, d: [-r[2], 0, r[0]] };
  }

  /** Low walls and rails can be stepped over: the footing rises to a crest and falls again. */
  private stile(a: V2, b: V2, d: V3, h: number): void {
    const w = 0.95, l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    const ring: V2[] = [[a[0] - d[0] * w, a[1] - d[2] * w], [b[0] - d[0] * w, b[1] - d[2] * w], [b[0] + d[0] * w, b[1] + d[2] * w], [a[0] + d[0] * w, a[1] + d[2] * w]];
    this.solids.floor({ ring, y: (x, z) => {
      const t = Math.min(1, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / l2));
      const off = Math.hypot(x - a[0] - (b[0] - a[0]) * t, z - a[1] - (b[1] - a[1]) * t);
      return this.ground(x, z) + h * Math.max(0, 1 - off / w);
    } });
  }

  rail(m: MeshBuilder, a: V2, b: V2): void {
    const { p, r, d } = this.walk(a, b, 2.9);
    p.forEach((o, i) => m.box([o[0], o[1] - 0.2, o[2]], r, d, 0.13, 1.45 + 0.1 * hash(i, Math.round(o[0])), 0.13, RAIL, "u"));
    for (let i = 0; i + 1 < p.length; i++) for (const y of [0.3, 0.68, 1.06]) {
      const j = (k: number) => (hash(i * 7 + k, Math.round(y * 100 + p[i][0])) - 0.5) * 0.12;
      beam(m, [p[i][0], p[i][1] + y + j(1), p[i][2]], [p[i + 1][0], p[i + 1][1] + y + j(2), p[i + 1][2]], d, 0.055, RAIL);
    }
    this.stile(a, b, d, 0.7);
  }

  iron(m: MeshBuilder, a: V2, b: V2): void {
    const { p, r, d } = this.walk(a, b, 2.4);
    for (const o of p) m.box([o[0], o[1] - 0.2, o[2]], r, d, 0.07, 1.75, 0.07, IRON, "u");
    for (let i = 0; i + 1 < p.length; i++) {
      const [u, v] = [p[i], p[i + 1]], n = 14;
      for (const y of [0.18, 1.2]) beam(m, [u[0], u[1] + y, u[2]], [v[0], v[1] + y, v[2]], d, 0.02, IRON);
      for (let k = 1; k < n; k++) { const t = k / n, x = u[0] + (v[0] - u[0]) * t, y = u[1] + (v[1] - u[1]) * t, z = u[2] + (v[2] - u[2]) * t; m.box([x, y + 0.08, z], r, d, 0.02, 1.32, 0.02, IRON, "ut"); }
    }
    const w = 0.12;
    this.solids.block({ ring: [[a[0] - d[0] * w, a[1] - d[2] * w], [b[0] - d[0] * w, b[1] - d[2] * w], [b[0] + d[0] * w, b[1] + d[2] * w], [a[0] + d[0] * w, a[1] + d[2] * w]], lo: -1e3, hi: 1e3 });
  }

  stone(m: MeshBuilder, a: V2, b: V2): void {
    const { p, d } = this.walk(a, b, 0.9);
    // Rough courses: the outline wanders in height and width from one pace to the next.
    const cut = p.map((o, i) => {
      const q = (k: number) => hash(Math.round(o[0] * 10) + k, Math.round(o[2] * 10) + i) - 0.5;
      const h = 0.72 + q(1) * 0.26, w0 = 0.46 + q(2) * 0.16, w1 = 0.27 + q(3) * 0.14;
      const at = (s: number, y: number): V3 => [o[0] + d[0] * s, o[1] + y, o[2] + d[2] * s];
      return [at(-w0, -0.25), at(-w1 - 0.06, h * 0.72), at(-w1 * 0.5, h), at(w1 * 0.6, h * (0.95 + q(4) * 0.2)), at(w1 + 0.06, h * 0.7), at(w0, -0.25)];
    });
    for (let i = 0; i + 1 < cut.length; i++) {
      const tone = 0.2 + 0.08 * hash(i, Math.round(p[i][0])), f = { mat: Mat.Fieldstone, color: [tone * 1.05, tone, tone * 0.9] as V3 };
      for (let k = 0; k < 5; k++) m.quad(cut[i][k], cut[i][k + 1], cut[i + 1][k + 1], cut[i + 1][k], f, [i * 0.9, k * 0.8]);
    }
    for (const c of [cut[0], [...cut[cut.length - 1]].reverse()]) { const f = { mat: Mat.Fieldstone, color: [0.24, 0.23, 0.2] as V3 }; m.quad(c[5], c[4], c[1], c[0], f); m.quad(c[4], c[3], c[2], c[1], f); }
    this.stile(a, b, d, 0.75);
  }
}

/** A square bar from a to b. */
function beam(m: MeshBuilder, a: V3, b: V3, d: V3, h: number, f: ReturnType<typeof finish>): void {
  const p = (o: V3, s: number, y: number): V3 => [o[0] + d[0] * s, o[1] + y, o[2] + d[2] * s];
  m.quad(p(a, h, -h), p(b, h, -h), p(b, h, h), p(a, h, h), f); m.quad(p(b, -h, -h), p(a, -h, -h), p(a, -h, h), p(b, -h, h), f);
  m.quad(p(a, h, h), p(b, h, h), p(b, -h, h), p(a, -h, h), f); m.quad(p(b, h, -h), p(a, h, -h), p(a, -h, -h), p(b, -h, -h), f);
}
