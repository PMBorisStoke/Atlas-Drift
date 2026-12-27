import * as THREE from "three";
import { surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder, type Finish, type V2, type V3 } from "../render/mesh";
import { ball, cannon, loft, man, rod, robed, seated, wings, type Pose, type Ring } from "./figures";
import { sign, signMesh } from "./signs";
import type { Solids } from "./solids";

/**
 * The battlefield monuments. Positions, widths and heights are measured from the 2025 lidar; the
 * proportions in between are read off photographs by the Library of Congress, the Park Service and Commons.
 */

const GRANITE = finish(Mat.Ashlar, "#cfcabd"), SMOOTH = finish(Mat.Plain, "#d0cbbf"), PALE = finish(Mat.Plain, "#dcd8ce");
const SHADE = finish(Mat.Plain, "#bab4a6"), BRONZE = finish(Mat.Plain, "#3b382f"), PLAQUE = finish(Mat.Plain, "#3a3128");
const TAN = finish(Mat.Plain, "#cbbfa8"), MARBLE = finish(Mat.Plain, "#e2ddd2"), DARK = finish(Mat.Plain, "#24221f");
const RUGGED = finish(Mat.Ashlar, "#b3a48d"), RUGGED_TRIM = finish(Mat.Plain, "#bdb09a"), GREY = finish(Mat.Ashlar, "#a7a297"), GREY_TRIM = finish(Mat.Plain, "#b3aea3");
const IRON = finish(Mat.Plain, "#2c322e"), STEEL = finish(Mat.Plain, "#2e2f30");
const BOULDER = finish(Mat.Rock, "#8d8880"), PAVED = finish(Mat.Concrete, "#c3bdb0");

const R: V3 = [1, 0, 0], F: V3 = [0, 0, 1];

/** A monument's own frame: x right, z out of its front, turned to face a compass bearing. */
export class Site {
  private c: number;
  private s: number;
  readonly turn: number;
  constructor(readonly x: number, readonly y: number, readonly z: number, bearing: number, private solids: Solids, readonly m = new MeshBuilder()) {
    this.turn = Math.PI - (bearing * Math.PI) / 180;
    this.c = Math.cos(this.turn); this.s = Math.sin(this.turn);
  }
  xz(p: V2): V2 { return [this.x + p[0] * this.c + p[1] * this.s, this.z - p[0] * this.s + p[1] * this.c]; }
  put(o: MeshBuilder, at: V3 = [0, 0, 0], turn = 0, scale = 1): void {
    const [x, z] = this.xz([at[0], at[2]]);
    this.m.add(o, [x, this.y + at[1], z], this.turn + turn, scale);
  }
  block(ring: V2[], lo: number, hi: number): void { this.solids.block({ ring: ring.map((p) => this.xz(p)), lo: this.y + lo, hi: this.y + hi }); }
  floor(ring: V2[], y: number): void { this.solids.floor({ ring: ring.map((p) => this.xz(p)), y: this.y + y }); }
  /** Steps climbing from the near edge z0 (low) to z1 (high). */
  ramp(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): void {
    const { x, z, s, c } = this;
    this.solids.floor({ ring: rect(x0, Math.min(z0, z1), x1, Math.max(z0, z1)).map((p) => this.xz(p)), y: (px, pz) => {
      const w = (px - x) * s + (pz - z) * c;
      return this.y + y0 + (y1 - y0) * Math.min(1, Math.max(0, (w - z0) / (z1 - z0)));
    } });
  }
  /** Lettering on a face turned `turn` from the front, `out` from the centre. */
  words(lines: string[], x: number, y: number, out: number, w: number, h: number, back: string, fore: string, turn = 0): void {
    const c = Math.cos(turn), s = Math.sin(turn);
    const [px, pz] = this.xz([x * c + out * s, -x * s + out * c]);
    const a = this.turn + turn;
    sign(this.m, lines, [px, this.y + y, pz], [Math.cos(a), 0, -Math.sin(a)], w, h, back, fore);
  }
}

export const rect = (x0: number, z0: number, x1: number, z1: number): V2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
export const square = (h: number): V2[] => rect(-h, -h, h, h);
export const ngon = (r: number, n: number, rot = 0): V2[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + rot; return [Math.cos(a) * r, Math.sin(a) * r]; });

/** Walls between two outlines of equal length: a prism, batter or moulding. */
export function skin(m: MeshBuilder, a: V2[], y0: number, b: V2[], y1: number, f: Finish): void {
  let run = 0;
  const flip = area(a) > 0;
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length, l = Math.hypot(a[j][0] - a[i][0], a[j][1] - a[i][1]);
    const p: V3 = [a[i][0], y0, a[i][1]], q: V3 = [a[j][0], y0, a[j][1]], r: V3 = [b[j][0], y1, b[j][1]], s: V3 = [b[i][0], y1, b[i][1]];
    if (flip) m.quad(q, p, s, r, f, [run, y0]); else m.quad(p, q, r, s, f, [run, y0]);
    run += l;
  }
}
const area = (p: V2[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
export const grow = (p: V2[], d: number): V2[] => p.map(([x, z]) => { const l = Math.hypot(x, z) || 1; return [x + (x / l) * d, z + (z / l) * d]; });

/** Stacked tiers of one outline: [scale or half-width, y] pairs, capped on top. */
export function tiers(m: MeshBuilder, shape: (r: number) => V2[], steps: V2[], f: Finish, cap = true): void {
  for (let i = 0; i < steps.length - 1; i++) {
    const [r0, y0] = steps[i], [r1, y1] = steps[i + 1];
    if (y0 === y1) { // a ledge
      const [o, n, up] = r0 > r1 ? [shape(r0), shape(r1), true] : [shape(r1), shape(r0), false];
      m.poly(o, r0 * r1 === 0 ? [] : [n], () => y0, f, up);
    } else skin(m, shape(r0), y0, shape(r1), y1, f);
  }
  const [r, y] = steps[steps.length - 1];
  if (cap && r > 0) m.poly(shape(r), [], () => y, f);
}

/** A wall in the plane z with an arched opening of half-width r springing at `spring`. */
function archWall(m: MeshBuilder, z: number, half: number, y0: number, y1: number, r: number, spring: number, f: Finish): void {
  m.quad([-half, y0, z], [-r, y0, z], [-r, y1, z], [-half, y1, z], f, [-half, y0]);
  m.quad([r, y0, z], [half, y0, z], [half, y1, z], [r, y1, z], f, [r, y0]);
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = Math.PI - (i / n) * Math.PI, b = Math.PI - ((i + 1) / n) * Math.PI;
    const p: V2 = [Math.cos(a) * r, spring + Math.sin(a) * r], q: V2 = [Math.cos(b) * r, spring + Math.sin(b) * r];
    m.quad([p[0], p[1], z], [q[0], q[1], z], [q[0], y1, z], [p[0], y1, z], f, [p[0], p[1]]);
  }
}
/** The passage behind an arch, from z0 (front) back to z1. */
function vault(m: MeshBuilder, z0: number, z1: number, y0: number, r: number, spring: number, f: Finish): void {
  m.quad([-r, y0, z0], [-r, y0, z1], [-r, spring, z1], [-r, spring, z0], f, [0, y0]);
  m.quad([r, y0, z1], [r, y0, z0], [r, spring, z0], [r, spring, z1], f, [0, y0]);
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = Math.PI - (i / n) * Math.PI, b = Math.PI - ((i + 1) / n) * Math.PI;
    m.quad([Math.cos(a) * r, spring + Math.sin(a) * r, z0], [Math.cos(a) * r, spring + Math.sin(a) * r, z1], [Math.cos(b) * r, spring + Math.sin(b) * r, z1], [Math.cos(b) * r, spring + Math.sin(b) * r, z0], f);
  }
}
/** A raised band around an arch, from radius r0 to r1. */
export function archivolt(m: MeshBuilder, z: number, d: number, r0: number, r1: number, cy: number, f: Finish, a0 = 0, a1 = Math.PI, n = 16): void {
  for (let i = 0; i < n; i++) {
    const a = a1 - ((a1 - a0) * i) / n, b = a1 - ((a1 - a0) * (i + 1)) / n;
    const p = (t: number, r: number, k: number): V3 => [Math.cos(t) * r, cy + Math.sin(t) * r, z + k];
    m.quad(p(a, r0, d), p(b, r0, d), p(b, r1, d), p(a, r1, d), f);
    m.quad(p(a, r1, d), p(b, r1, d), p(b, r1, 0), p(a, r1, 0), f);
    m.quad(p(b, r0, d), p(a, r0, d), p(a, r0, 0), p(b, r0, 0), f);
  }
}

/** Runs a builder for each of the four sides. */
export function sides(m: MeshBuilder, make: (s: MeshBuilder, k: number) => void): void {
  for (let k = 0; k < 4; k++) { const s = new MeshBuilder(); make(s, k); m.add(s, [0, 0, 0], (k * Math.PI) / 2); }
}

/** Dedicated 1910: a domed granite pavilion on a terrace lined with bronze tablets of 34,530 names. */
function pennsylvania(s: Site): void {
  const m = new MeshBuilder(), D = 2.05, T = 12.2;
  // Paving around it, terrace deck with the notch for the stairs.
  m.poly(square(15.2), [square(T - 0.1)], () => 0.1, PAVED);
  skin(m, square(15.2), -0.6, square(15.2), 0.1, PAVED);
  const w = 3.45, back = 8.7;
  m.poly([[-T, -T], [T, -T], [T, T], [w, T], [w, back], [-w, back], [-w, T], [-T, T]], [], () => D, finish(Mat.Concrete, "#d2cdc2"));
  const wall = (x0: number, z0: number, x1: number, z1: number) => {
    m.box([(x0 + x1) / 2, -0.6, (z0 + z1) / 2], R, F, x1 - x0, 3.15, z1 - z0, SMOOTH, "u");
    m.box([(x0 + x1) / 2, 2.55, (z0 + z1) / 2], R, F, x1 - x0 + 0.12, 0.27, z1 - z0 + 0.12, PALE);
    s.block(rect(x0, z0, x1, z1), -1, 2.82);
  };
  const t = 0.7;
  wall(-T, -T, T, -T + t); wall(-T, -T + t, -T + t, T - t); wall(T - t, -T + t, T, T - t); wall(-T, T - t, -w, T); wall(w, T - t, T, T);
  wall(-w - t, back, -w, T - t); wall(w, back, w + t, T - t);
  const tablets = (b: MeshBuilder, x0: number, x1: number) => {
    const n = Math.round((x1 - x0) / 1.16), p = (x1 - x0) / n;
    b.box([(x0 + x1) / 2, 0.1, T], R, F, x1 - x0 + 0.4, 0.38, 0.12, SMOOTH, "bu");
    for (let i = 0; i < n; i++) b.box([x0 + p * (i + 0.5), 0.52, T], R, F, p - 0.2, 1.78, 0.03, PLAQUE, "b");
  };
  sides(m, (b, k) => { if (k) tablets(b, -10.9, 10.9); else { tablets(b, -10.9, -w - 0.5); tablets(b, w + 0.5, 10.9); } });
  const steps = 13, z1 = T + 0.55;
  for (let i = 0; i < steps; i++) { const y = ((i + 1) * D) / steps, a = z1 - ((z1 - back) * i) / steps; m.box([0, -0.4, (a + back) / 2 - 0.1], R, F, w * 2, y + 0.4, a - back + 0.2, PALE, "bu"); }
  s.ramp(-w, w, z1, back + 0.3, 0.1, D);
  s.floor([[-T, -T], [T, -T], [T, T], [w, T], [w, back + 0.3], [-w, back + 0.3], [-w, T], [-T, T]], D);
  s.floor(square(15.2), 0.1);

  // Four piers, arches between them, twelve Ionic columns.
  const r = 2.07, spring = 8.4, face = 5.4, top = 12.4;
  for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) s.block(rect(Math.min(i * r, i * 6.7), Math.min(j * r, j * 6.7), Math.max(i * r, i * 6.7), Math.max(j * r, j * 6.7)), 1, 12);
  sides(m, (b, k) => {
    archWall(b, face, face, D, top, r, spring, SMOOTH);
    vault(b, face, r, D, r, spring, PALE);
    archivolt(b, face, 0.16, r, r + 0.78, spring, PALE);
    archivolt(b, face, 0.24, r + 0.62, r + 0.8, spring, PALE);
    b.box([0, spring + r - 0.05, face + 0.12], R, F, 0.6, 0.95, 0.36, PALE); // keystone
    b.box([0, spring + r + 0.15, face + 0.3], R, F, 0.42, 0.5, 0.06, BRONZE);
    for (const d of [-1, 1]) {
      // Victories in the spandrels, kept to low relief.
      ball(b, [d * 2.55, spring + 2.5, face], 0.55, 0.28, 0.12, PALE, 8, 4); ball(b, [d * 1.8, spring + 3.0, face], 0.4, 0.2, 0.12, PALE, 8, 4);
      b.box([d * (r + 0.3), spring - 0.35, face], R, F, 0.62, 0.35, 0.3, PALE);
      // Pedestal, projecting past the jamb.
      const x = d * 4.65;
      b.box([x, D, 5.6], R, F, 4.1, 0.35, 2.4, PALE, "u"); b.box([x, D + 0.35, 5.55], R, F, 3.96, 2.0, 2.3, SMOOTH, "u"); b.box([x, D + 2.35, 5.6], R, F, 4.12, 0.32, 2.4, PALE);
      b.box([d * (r - 0.02), D + 0.5, 3.7], R, F, 0.06, 1.4, 1.9, PLAQUE);
      // Wreath and glyph bars above each general.
      const c = d * 4.45;
      const ring: MeshBuilder = new MeshBuilder();
      archivolt(ring, 0, 0.14, 0.42, 0.62, 0, PALE, 0, Math.PI * 2, 14); for (let q = -3; q < 4; q++) ring.box([q * 0.1, -0.3 + Math.abs(q) * 0.03, 0], R, F, 0.06, 0.6 - Math.abs(q) * 0.06, 0.06, SHADE); b.add(ring, [c, 11.2, face]);
      for (const q of [-0.36, 0, 0.36]) { b.box([c + q, 9.3, face], R, F, 0.16, 1.15, 0.05, SHADE); b.box([c + q, 8.2, face], R, F, 0.16, 0.8, 0.05, SHADE); }
      b.add(man(BRONZE, GENERALS[k * 2 + (d + 1) / 2]), [c, D + 2.67 + 0.12, face + 0.62], 0, 1.48);
      b.box([c, D + 2.67, face + 0.6], R, F, 1.1, 0.14, 0.9, BRONZE);
      column(b, d * 3.08, D + 2.67, 6.05, top);
    }
    column(b, 6.0, D + 2.67, 6.0, top); // corners are shared by two sides
    // Entablature, with the state's name over the arch.
    b.box([0, 14.95 - 1.8, face + 0.88], R, F, 5.9, 2.35, 0.3, PALE);
    b.box([0, 12.4, face + 0.9], R, F, 5.9, 0.75, 0.5, PALE);
    relief(b, face + 1.03, k);
    for (const d of [-1, 1]) b.box([d * 2.97, 13.15, face + 1.1], R, F, 0.3, 1.9, 0.3, PALE);
    // Curved pediment, running back to the drum.
    const R0 = 5.15, cy = 16.25 - R0, a = Math.acos(3.35 / R0);
    archivolt(b, 4.4, 2.35, R0 - 0.42, R0, cy, PALE, a, Math.PI - a, 14);
    archivolt(b, 4.4, 2.15, R0 - 0.62, R0 - 0.42, cy, SHADE, a, Math.PI - a, 14);
    const n = 12;
    for (let i = 0; i < n; i++) { // wall behind the relief and the roof's rear face
      const x0 = -3.2 + (6.4 * i) / n, x1 = -3.2 + (6.4 * (i + 1)) / n, h = (x: number) => cy + Math.sqrt((R0 - 0.5) ** 2 - x * x);
      b.quad([x0, 14.5, 6.2], [x1, 14.5, 6.2], [x1, h(x1), 6.2], [x0, h(x0), 6.2], PALE); b.quad([x1, 14.5, 4.4], [x0, 14.5, 4.4], [x0, h(x0), 4.4], [x1, h(x1), 4.4], PALE);
    }
    s.words(["PENNSYLVANIA"], 0, 12.78, face + 1.17, 5.2, 0.6, "#cdc8bb", "#8b8578", (k * Math.PI) / 2);
    const names = [[["MEADE"], ["REYNOLDS"]], [["BIRNEY", "GEARY"], ["HUMPHREYS", "HAYS"]], [["HANCOCK"], ["GREGG"]], [["CRAWFORD", "ROWLEY"], ["PLEASONTON", "GIBBON"]]][k];
    for (const d of [0, 1]) s.words(names[d], (d * 2 - 1) * 4.7, 13.45, 6.43, 2.4, names[d].length > 1 ? 0.95 : 0.55, "#cbc6b9", "#8b8578", (k * Math.PI) / 2);
  });
  tiers(m, square, [[5.3, top], [6.35, top], [6.35, 12.85], [6.42, 12.9], [6.42, 14.0], [6.6, 14.05], [6.7, 14.25], [6.95, 14.3], [6.95, 14.5], [7.02, 14.62], [5.2, 14.62]], SMOOTH, true);
  for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    m.box([i * 4.98, 14.6, j * 4.98], R, F, 3.0, 0.72, 3.0, SMOOTH); m.box([i * 4.98, 15.32, j * 4.98], R, F, 3.16, 0.16, 3.16, PALE);
    m.box([i * 5.6, 15.48, j * 5.6], R, F, 0.9, 0.16, 0.9, PALE);
  }
  for (let i = 0; i < 26; i++) sides(m, (b) => b.box([-6.4 + i * 0.512, 14.06, 6.62], R, F, 0.2, 0.16, 0.24, PALE, "bt"));
  // Ceiling under the crossing, then the drum and the dome that sits on it.
  m.poly(square(r + 0.3), [], () => spring + r, SHADE, false);
  m.lathe([0, 0, 0], [[4.75, 14.6], [4.75, 16.35], [4.75, 16.35], [4.95, 16.45], [4.95, 16.7], [4.95, 16.7], [4.6, 16.75], [4.6, 17.15], [4.6, 17.15], [4.36, 17.2]], SMOOTH, 40);
  m.lathe([0, 0, 0], Array.from({ length: 13 }, (_, i): V2 => { const a = (i / 12) * 1.42; return [4.36 * Math.cos(a), 17.2 + 5 * Math.sin(a)]; }), GRANITE, 40);
  for (let i = 0; i < 8; i++) { // ribs
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8, p: Ring[] = [];
    for (let k = 0; k <= 8; k++) { const q = (k / 8) * 1.38, e = 4.38 * Math.cos(q); p.push([Math.cos(a) * e, 17.2 + 5.02 * Math.sin(q), Math.sin(a) * e, 0.11]); }
    loft(m, p, PALE, 5);
  }
  m.lathe([0, 0, 0], [[0.85, 21.95], [0.62, 22.3], [0.55, 22.7], [0.68, 23.3], [0.86, 23.75], [0.86, 23.75], [0.78, 23.85], [0, 23.9]], PALE, 16);
  // Winged Victory and Peace, 21 feet to the tip of the sword.
  ball(m, [0, 24.5, 0], 0.72, 0.72, 0.72, BRONZE, 14, 8);
  const v = robed(BRONZE, { right: [[-0.3, 1.66, 0.04], [-0.24, 1.98, 0.08]], left: [[0.3, 1.12, 0.06], [0.24, 0.98, 0.26]], extra: (b, f) => {
    wings(b, f); rod(b, [-0.24, 1.95, 0.08], [-0.27, 2.52, 0.06], 0.022, 0.008, f); rod(b, [-0.31, 2.03, 0.02], [-0.18, 2.03, 0.14], 0.018, 0.018, f);
    rod(b, [0.24, 0.8, 0.3], [0.3, 1.5, 0.3], 0.02, 0.035, f); for (let i = 0; i < 4; i++) rod(b, [0.27, 1.1 + i * 0.1, 0.3], [0.27 + (i % 2 ? 0.1 : -0.08), 1.22 + i * 0.1, 0.34], 0.02, 0.008, f, 4);
  } });
  m.add(v, [0, 25.12, 0], 0, 3.33);
  s.put(m);
}

const GENERALS: Pose[] = [
  { beard: true, right: [[-0.31, 1.18, 0.02], [-0.42, 1.1, 0.34]] }, { left: [[0.31, 1.18, 0.02], [0.16, 1.14, 0.2]] }, // front: Lincoln, Curtin
  { hat: "slouch", beard: true, right: [[-0.33, 1.2, 0], [-0.16, 1.05, 0.2]] }, { hat: "slouch", beard: true }, // south: Birney, Pleasonton
  { hat: "slouch", beard: true, left: [[0.34, 1.17, -0.04], [0.2, 1.02, 0.14]] }, { hat: "slouch", beard: true, right: [[-0.33, 1.2, 0.1], [-0.42, 1.2, 0.36]] }, // east: Hancock, Gregg
  { beard: true, hat: "slouch" }, { hat: "slouch", beard: true, left: [[0.33, 1.16, 0], [0.12, 1.1, 0.2]] }, // north: Reynolds, Meade
];

function column(m: MeshBuilder, x: number, y: number, z: number, top: number): void {
  m.box([x, y, z], R, F, 1.02, 0.12, 1.02, PALE, "u");
  loft(m, [[x, y + 0.12, z, 0.5], [x, y + 0.25, z, 0.5], [x, y + 0.34, z, 0.43]], PALE, 14);
  loft(m, [[x, y + 0.34, z, 0.41], [x, y + 2.6, z, 0.41], [x, top - 0.6, z, 0.345]], PALE, 28, 0.035, 14);
  for (const s of [-1, 1]) loft(m, [[x + s * 0.4, top - 0.37, z - 0.4, 0.02], [x + s * 0.4, top - 0.37, z - 0.39, 0.19], [x + s * 0.4, top - 0.37, z, 0.13], [x + s * 0.4, top - 0.37, z + 0.39, 0.19], [x + s * 0.4, top - 0.37, z + 0.4, 0.02]], PALE, 9);
  loft(m, [[x, top - 0.6, z, 0.4], [x, top - 0.45, z, 0.42], [x, top - 0.2, z, 0.4]], PALE, 12);
  m.box([x, top - 0.18, z], R, F, 1.0, 0.18, 0.95, PALE);
}

/** The scene over each arch in low relief: infantry in front, then cavalry, signal corps and artillery round the sides. */
function relief(m: MeshBuilder, z: number, k: number): void {
  let q = (k + 1) * 7919;
  const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647);
  const soldier = (x: number, y: number, h: number, lean: number, aim: number) => {
    loft(m, [[x - 0.08, y, z, 0.05, 0.05], [x - 0.03, y + h * 0.42, z, 0.08, 0.08], [x + lean * 0.4, y + h * 0.5, z, 0.13, 0.11], [x + lean, y + h * 0.8, z, 0.15, 0.12], [x + lean, y + h * 0.84, z, 0.04]], SHADE, 6);
    rod(m, [x + 0.12, y, z], [x + 0.03, y + h * 0.45, z], 0.05, 0.07, SHADE, 5);
    ball(m, [x + lean, y + h * 0.94, z], 0.09, 0.12, 0.09, SHADE, 6, 4);
    if (aim) rod(m, [x + lean - 0.1 * aim, y + h * 0.7, z + 0.1], [x + lean + 0.62 * aim, y + h * 0.84, z + 0.1], 0.03, 0.02, SHADE, 4);
  };
  const horse = (x: number, y: number, s: number) => {
    ball(m, [x, y + 0.72 * s, z], 0.46 * s, 0.22 * s, 0.14, SHADE, 8, 5); rod(m, [x + 0.36 * s, y + 0.8 * s, z], [x + 0.62 * s, y + 1.12 * s, z], 0.13 * s, 0.09 * s, SHADE, 6); ball(m, [x + 0.7 * s, y + 1.1 * s, z], 0.17 * s, 0.09 * s, 0.09, SHADE, 6, 4);
    for (const [a, b] of [[-0.36, -0.62], [-0.26, -0.2], [0.24, 0.42], [0.34, 0.72]]) rod(m, [x + a * s, y + 0.62 * s, z], [x + b * s, y + 0.06, z], 0.07 * s, 0.035 * s, SHADE, 5);
    loft(m, [[x, y + 0.85 * s, z, 0.1, 0.1], [x + 0.05, y + 1.35 * s, z, 0.13, 0.1], [x + 0.05, y + 1.4 * s, z, 0.03]], SHADE, 6); ball(m, [x + 0.08, y + 1.52 * s, z], 0.085, 0.11, 0.085, SHADE, 6, 4);
    rod(m, [x + 0.1, y + 1.25 * s, z + 0.08], [x + 0.5, y + 1.62 * s, z + 0.06], 0.03, 0.012, SHADE, 4);
  };
  m.box([0, 13.2, z - 0.02], R, F, 5.6, 0.1, 0.2, PALE);
  const y = 13.3;
  if (k === 0) { for (let i = 0; i < 11; i++) soldier(-0.6 + i * 0.29, y + 0.25 + (i % 2) * 0.12 + rnd() * 0.08, 1.35 + rnd() * 0.12, 0.05, -1); for (let i = 0; i < 4; i++) rod(m, [-2.6 + i * 0.5, y + 0.2, z], [-2.3 + i * 0.45, y + 0.75, z], 0.05, 0.04, SHADE, 4); for (const h of [0.35, 0.6]) rod(m, [-2.7, y + h, z], [-0.9, y + h - 0.1, z], 0.04, 0.04, SHADE, 4); }
  if (k === 1) for (let i = 0; i < 6; i++) horse(-2.15 + i * 0.78, y + (i % 2) * 0.35, 1 - (i % 2) * 0.12);
  if (k === 2) { soldier(-0.7, y, 1.75, 0, 0); soldier(0.85, y, 1.65, 0, 1); rod(m, [-0.5, y + 1.2, z + 0.08], [-0.1, y + 2.0, z + 0.06], 0.025, 0.02, SHADE, 4); }
  if (k === 3) { horse(-1.9, y, 0.95); horse(-1.0, y + 0.2, 0.95); for (const x of [0.6, 1.5]) { const w = new MeshBuilder(); archivolt(w, 0, 0.12, 0.3, 0.42, 0, SHADE, 0, Math.PI * 2, 12); m.add(w, [x, y + 0.45, z - 0.04]); } rod(m, [0.3, y + 0.5, z + 0.06], [1.7, y + 0.95, z + 0.06], 0.11, 0.08, SHADE, 7); for (const x of [0.1, 1.95, 2.35]) soldier(x, y, 1.4, 0.1, x > 2 ? -1 : 1); }
}

/** Dedicated 1869, beside the ground where Lincoln spoke. Liberty looks out over the graves. */
function soldiers(s: Site): void {
  const m = new MeshBuilder(), oct = (h: number) => ngon(h / Math.cos(Math.PI / 8), 8, Math.PI / 8);
  tiers(m, square, [[3.8, -0.8], [3.8, 0.3], [3.45, 0.3], [3.45, 0.65], [0, 0.65]], SMOOTH, false);
  s.floor(square(3.8), 0.3); s.floor(square(3.45), 0.65);
  // Four arms run out to the corners, each carrying a seated figure.
  const arm = (l: number, w: number): V2[] => { const c = Math.SQRT1_2, p = (a: number, b: number): V2 => [(a - b) * c, (a + b) * c]; const q = [p(l, w), p(l, -w), p(w, -w)]; return [0, 1, 2, 3].flatMap((k) => q.map(([x, z]): V2 => { const a = (k * -Math.PI) / 2; return [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]; })); };
  const X = (d: number) => arm(3.2 + d, 0.98 + d * 0.6);
  tiers(m, X, [[0.22, 0.65], [0.22, 1.35], [0.27, 1.38], [0.24, 1.48], [0.08, 1.6], [0, 1.62], [0, 2.55]], SMOOTH);
  tiers(m, oct, [[1.72, 0.65], [1.72, 1.35], [1.62, 1.6], [1.56, 1.62], [1.56, 2.56]], SMOOTH);
  s.block(X(0.1), 0, 4); s.block(oct(1.6), 0, 4);
  tiers(m, oct, [[1.32, 2.55], [1.32, 2.85], [1.2, 2.95], [1.2, 4.75], [1.34, 4.85], [1.34, 5.0], [1.12, 5.15], [1.12, 7.2], [1.22, 7.3], [1.42, 7.5], [1.5, 7.62], [1.5, 7.85], [1.2, 8.05]], TAN);
  for (let i = 0; i < 8; i++) { // sunk panels
    const a = (i * Math.PI) / 4, d: V3 = [Math.sin(a), 0, Math.cos(a)], r: V3 = [Math.cos(a), 0, -Math.sin(a)];
    const p = (o: number, y: number): V3 => [d[0] * o, y, d[2] * o];
    m.box(p(1.12, 5.4), r, d, 0.62, 1.6, 0.03, finish(Mat.Plain, "#b8a98d"));
    if (i % 2 === 0) m.box(p(1.2, 3.2), r, d, 0.72, 1.3, 0.03, finish(Mat.Plain, "#b8a98d"));
  }
  s.words(["GETTYSBURG", "JULY 1, 2, 3,", "1863."], 0, 3.85, 1.225, 0.68, 0.95, "#b8a98d", "#6f6350");
  tiers(m, oct, [[1.05, 8.05], [1.05, 8.35], [0.86, 8.6], [0.8, 9.9], [0.7, 10.0]], TAN);
  ball(m, [0, 9.2, 0.84], 0.24, 0.3, 0.1, BRONZE, 8, 5); for (const d of [-1, 1]) ball(m, [d * 0.2, 9.3, 0.82], 0.12, 0.26, 0.07, BRONZE, 7, 4);
  m.lathe([0, 0, 0], [[0.7, 9.95], [0.7, 10.05], [0.66, 10.1], [0.62, 11.35], [0.62, 11.35], [0.74, 11.45], [0.8, 11.6], [0.97, 11.72], [0.98, 11.9], [0.86, 12.05], [0.6, 12.15], [0.6, 12.15], [0.62, 12.3], [0.68, 12.55], [0.62, 12.8], [0.42, 12.98], [0, 13.02]], TAN, 28);
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; ball(m, [Math.sin(a) * 0.655, 10.75, Math.cos(a) * 0.655], 0.05, 0.05, 0.03, BRONZE, 5, 2); }
  const liberty = robed(MARBLE, { left: [[0.29, 1.16, 0.02], [0.16, 1.18, 0.2]], right: [[-0.29, 1.12, 0], [-0.3, 0.86, 0.1]], extra: (b, f) => {
    const w = new MeshBuilder(); archivolt(w, 0, 0.05, 0.07, 0.13, 0, f, 0, Math.PI * 2, 10); b.add(w, [-0.31, 0.74, 0.12], -0.6); rod(b, [0.2, 0.7, 0.2], [0.24, 1.4, 0.16], 0.045, 0.05, f);
    loft(b, [[0.12, 1.42, -0.12, 0.12, 0.05], [0.18, 1.0, -0.17, 0.2, 0.06], [0.16, 0.2, -0.24, 0.24, 0.07]], f, 14, 0.12, 5);
  } });
  m.add(liberty, [0, 13.0, 0], 0, 1.72);
  // War on the left, History on the right; Plenty and Peace behind.
  const at = (x: number, z: number, b: MeshBuilder) => m.add(b, [x * 1.72, 2.55, z * 1.72], Math.atan2(x, z), 1.74);
  at(-1, 1, seated(MARBLE, false, { hat: "kepi", beard: true, right: [[-0.28, 0.74, 0], [-0.24, 0.72, 0.26]], extra: (b, f) => rod(b, [-0.24, 0.02, 0.34], [-0.24, 1.15, 0.2], 0.025, 0.018, f) }));
  at(1, 1, seated(MARBLE, true, { right: [[-0.26, 0.76, 0.06], [-0.06, 1.02, 0.12]], left: [[0.26, 0.74, 0.02], [0.14, 0.7, 0.26]], extra: (b, f) => b.box([0.06, 0.66, 0.24], R, F, 0.3, 0.05, 0.22, f) }));
  at(-1, -1, seated(MARBLE, false, { left: [[0.3, 0.74, -0.08], [0.2, 0.58, 0.1]], extra: (b, f) => { const w = new MeshBuilder(); archivolt(w, 0, 0.09, 0.12, 0.22, 0, f, 0, Math.PI * 2, 12); b.add(w, [-0.36, 0.23, 0.2], -1.57); } }));
  at(1, -1, seated(MARBLE, true, { extra: (b, f) => { ball(b, [0.1, 0.72, 0.22], 0.16, 0.1, 0.12, f); ball(b, [-0.3, 0.12, 0.3], 0.14, 0.12, 0.14, f); } }));
  s.put(m);
}

/** The "castle" of the 44th and 12th New York, 1893. Two doorways, west over the valley and east to the path. */
function castle(s: Site): void {
  const m = new MeshBuilder(), f0 = 0.75, w = 3.05, d = 2.62;
  const plan = (g: number): V2[] => [[-w - g, -d - g], [w + g, -d - g], [w + g, d + g], [1.35, d + g - 0.35 * (g + 0.2)], [0, d + 1.25 + g], [-1.35, d + g - 0.35 * (g + 0.2)], [-w - g, d + g]];
  s.floor(rect(-w - 0.8, -1, w + 0.8, 1), f0 * 0.45); s.floor(rect(-w - 0.1, -1.0, w + 0.1, 1.0), f0); s.floor(rect(-1.83, -1.83, 1.83, 1.83), f0);
  const put = (x0: number, z0: number, x1: number, z1: number) => s.block(rect(x0, z0, x1, z1), -1, 5.4);
  put(-w, -d, -1.83, -0.78); put(-w, 0.78, -1.83, d); put(1.83, -d, w, -0.78); put(1.83, 0.78, w, d); put(-1.83, -d, 1.83, -1.83); put(-1.83, 1.83, 1.83, d);
  s.block([[-1.35, d - 0.1], [0, d + 1.25], [1.35, d - 0.1]], -1, 5.4);
  tiers(m, plan, [[0.38, -0.8], [0.38, 0.3], [0.2, 0.3]], RUGGED_TRIM, false);
  // Side walls from the plan; the two ends are built around their arches.
  const long = (g: number, y0: number, h: number, y1: number, f: Finish) => {
    const a = plan(g), b = plan(h);
    let run = 0;
    for (const i of [0, 2, 3, 4, 5]) { const j = i + 1; m.quad([a[j][0], y0, a[j][1]], [a[i][0], y0, a[i][1]], [b[i][0], y1, b[i][1]], [b[j][0], y1, b[j][1]], f, [run, y0]); run += Math.hypot(a[j][0] - a[i][0], a[j][1] - a[i][1]); }
  };
  long(0.2, 0.3, 0.2, 1.0, RUGGED_TRIM); long(0.12, 1.0, 0, 4.3, RUGGED);
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.box([x * (w - 0.14), 0.3, z * (d - 0.14)], R, F, 0.44, 4.05, 0.44, RUGGED);
  for (const k of [-1, 1]) {
    const e = new MeshBuilder();
    archWall(e, w, d, 0.3, 4.35, 0.74, 2.35, RUGGED); vault(e, w, 1.83, f0, 0.74, 2.35, RUGGED_TRIM);
    archivolt(e, w, 0.18, 0.74, 1.02, 2.35, RUGGED_TRIM); archivolt(e, w, 0.1, 1.02, 1.35, 2.35, RUGGED_TRIM); archivolt(e, w, 0.2, 1.35, 1.5, 2.35, RUGGED_TRIM); archivolt(e, w, 0.07, 1.5, 1.92, 2.35, RUGGED); archivolt(e, w, 0.16, 1.92, 2.04, 2.35, RUGGED_TRIM);
    const roundel = new MeshBuilder(); archivolt(roundel, 0, 0.1, 0, 0.2, 0, BRONZE, 0, Math.PI * 2, 12); e.add(roundel, [0, 3.6, w + 0.16]);
    for (const q of [-1, 1]) {
      e.box([q * 1.85, 0.3, w + 0.06], R, F, 1.5, 0.85, 0.32, RUGGED_TRIM); e.box([q * 1.9, 1.3, w + 0.05], R, F, 1.1, 0.85, 0.1, PLAQUE);
      e.box([q * 1.85, 2.25, w + 0.04], R, F, 1.56, 0.14, 0.3, RUGGED_TRIM);
      for (const [x, z] of [[0.88, 0.14], [1.18, 0.1]]) { loft(e, [[q * x, 0.7, w + z, 0.13], [q * x, 0.85, w + z, 0.1], [q * x, 2.0, w + z, 0.1], [q * x, 2.1, w + z, 0.16], [q * x, 2.3, w + z, 0.16]], RUGGED_TRIM, 8); }
      e.box([q * 0.98, 0.0, w + 0.1], R, F, 0.5, 0.72, 0.3, RUGGED_TRIM);
    }
    for (let i = 0; i < 2; i++) e.box([0, 0, w + 0.5 - i * 0.3], R, F, 1.7, (f0 * (i + 1)) / 3, 0.6, GREY_TRIM);
    m.add(e, [0, 0, 0], (k * Math.PI) / 2);
  }
  // Chamber.
  m.quad([-1.83, f0, 1.83], [w, f0, 1.0], [w, f0, -1.0], [-1.83, f0, -1.83], GREY_TRIM); m.quad([-w, f0, 1.0], [1.83, f0, 1.83], [1.83, f0, -1.83], [-w, f0, -1.0], GREY_TRIM);
  m.quad([-1.83, 4.2, -1.83], [1.83, 4.2, -1.83], [1.83, 4.2, 1.83], [-1.83, 4.2, 1.83], RUGGED_TRIM);
  for (const k of [0, 1, 2, 3]) {
    const e = new MeshBuilder();
    if (k % 2) archWall(e, 0, 1.83, f0, 4.2, 0.74, 2.35, RUGGED_TRIM); else { e.quad([-1.83, f0, 0], [1.83, f0, 0], [1.83, 4.2, 0], [-1.83, 4.2, 0], RUGGED_TRIM); e.box([0, 1.6, 0], R, F, 1.9, 1.4, 0.06, PLAQUE); }
    const t = new MeshBuilder(); t.add(e, [0, 0, -1.83]); m.add(t, [0, 0, 0], (k * Math.PI) / 2);
  }
  // Corbelled cornice and battlements.
  tiers(m, plan, [[0, 4.3], [0.2, 4.36], [0.2, 4.5], [0.3, 4.55], [0.3, 4.78], [0.1, 4.8]], RUGGED_TRIM, false);
  const rim = plan(0.05), inner = plan(-0.4);
  tiers(m, (g) => plan(g), [[0.1, 4.8], [0.1, 4.98]], RUGGED, false); m.poly(rim, [inner], () => 4.98, RUGGED_TRIM); skin(m, [...inner].reverse(), 4.5, [...inner].reverse(), 4.98, RUGGED); m.poly(inner, [], () => 4.55, GREY_TRIM);
  const merlon = (x: number, z: number, wd: number, dp: number) => m.box([x, 4.9, z], R, F, wd, 0.55, dp, RUGGED);
  for (const x of [-1, 1]) { for (const z of [-d + 0.3, d - 0.3]) merlon(x * (w - 0.3), z, 0.8, 0.8); merlon(x * (w - 0.2), 0, 0.5, 0.9); }
  merlon(0, d + 0.75, 0.8, 0.8);
  // Tower on the north side.
  const tx = 0.3, tz = -3.15;
  s.block(ngon(1.75, 12).map(([x, z]): V2 => [x + tx, z + tz]), -1, 12);
  const o: V3 = [tx, 0, tz];
  m.lathe(o, [[1.8, -0.8], [1.8, 0.9], [1.8, 0.9], [1.62, 1.0], [1.5, 7.9], [1.5, 7.9], [1.6, 7.95], [1.6, 8.12], [1.5, 8.18], [1.5, 8.5]], RUGGED, 24);
  m.lathe(o, [[1.28, 8.5], [1.28, 10.2]], DARK, 16);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, c = new MeshBuilder();
    c.box([0, 8.5, 1.32], R, F, 0.42, 1.7, 0.36, RUGGED_TRIM); m.add(c, o, a);
    const e = new MeshBuilder(); archivolt(e, 1.36, 0.1, 0.26, 0.62, 9.75, RUGGED_TRIM, 0.35, Math.PI - 0.35, 6); m.add(e, o, a + Math.PI / 8);
  }
  m.lathe(o, [[1.5, 10.05], [1.52, 10.3], [1.72, 10.45], [1.72, 10.6], [1.6, 10.65], [1.62, 11.15], [1.62, 11.15], [1.3, 11.15], [1.3, 11.0], [0, 11.3]], RUGGED, 24);
  for (let i = 0; i < 8; i++) { const c = new MeshBuilder(); c.box([0, 11.1, 1.46], R, F, 0.66, 0.42, 0.34, RUGGED); m.add(c, o, (i / 8) * Math.PI * 2); }
  m.lathe(o, [[0.62, 11.2], [0.42, 11.9], [0.36, 12.35], [0.36, 12.35], [0.5, 12.45], [0.5, 12.55], [0.4, 12.6]], RUGGED_TRIM, 12);
  maltese(m, [tx, 13.05, tz], 0.55, 0.5, RUGGED_TRIM);
  s.put(m);
}

/** The Fifth Corps badge in stone. */
function maltese(m: MeshBuilder, c: V3, r: number, d: number, f: Finish): void {
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, p = (u: number, v: number, z: number): V3 => [c[0] + u * Math.cos(a) - v * Math.sin(a), c[1] + u * Math.sin(a) + v * Math.cos(a), c[2] + z];
    const h = d / 2, A: V2 = [0, 0.1 * r], B: V2 = [r, 0.62 * r];
    for (const z of [h, -h]) { const q = [p(0, -A[1], z), p(B[0], -B[1], z), p(B[0], B[1], z), p(0, A[1], z)]; if (z < 0) q.reverse(); m.quad(q[0], q[1], q[2], q[3], f); }
    m.quad(p(r, -B[1], h), p(r, -B[1], -h), p(r, B[1], -h), p(r, B[1], h), f);
    m.quad(p(r, B[1], h), p(r, B[1], -h), p(0, A[1], -h), p(0, A[1], h), f);
    m.quad(p(0, -A[1], h), p(0, -A[1], -h), p(r, -B[1], -h), p(r, -B[1], h), f);
  }
}

/** 91st Pennsylvania: a rugged tower with a taller pier at one corner carrying the corps badge. */
function penn91(s: Site): void {
  const m = new MeshBuilder();
  tiers(m, square, [[1.18, -0.5], [1.12, 0.85], [0.92, 0.85], [0.92, 1.15], [0.84, 1.15], [0.8, 2.95], [0.95, 3.0], [0.95, 3.2], [0.76, 3.25], [0.74, 4.6], [0.88, 4.65], [0.88, 4.82], [0.7, 4.86], [0.67, 6.65], [0.76, 6.7], [0.76, 6.85]], GREY);
  for (const [x, z] of [[-1, 1], [-1, -1], [0, 1], [0, -1], [-1, 0], [1, -1]]) m.box([x * 0.58, 6.8, z * 0.58], R, F, 0.34, 0.24, 0.34, GREY_TRIM);
  m.box([0.52, 0.85, 0.52], R, F, 0.62, 6.45, 0.62, GREY); m.box([0.52, 7.3, 0.52], R, F, 0.72, 0.12, 0.72, GREY_TRIM); maltese(m, [0.52, 7.62, 0.52], 0.3, 0.26, GREY_TRIM);
  m.box([-0.25, 1.25, 0.82], R, F, 0.85, 1.5, 0.06, PLAQUE);
  s.words(["91ST PENNA.", "INFANTRY"], -0.22, 3.9, 0.765, 1.1, 0.42, "#a7a297", "#5d584e");
  s.block(square(1.15), -1, 8);
  s.put(m);
}

/** 155th Pennsylvania: a Zouave loading his rifle, on a shaft set on a boulder. */
function penn155(s: Site): void {
  const m = new MeshBuilder(), b = 1.45, f = finish(Mat.Plain, "#bfb3a3");
  loft(m, [[0, -0.6, 0.1, 2.5, 2.3], [0.1, 0.5, 0.05, 2.3, 2.05], [0.1, 1.15, 0, 1.85, 1.6], [0, 1.5, 0, 1.2, 1.15], [0, 1.52, 0, 0.01]], BOULDER, 9, 0.09, 4);
  s.block(ngon(1.95, 9), -1, 5);
  tiers(m, square, [[0.86, b - 0.4], [0.86, b + 0.5], [0.68, b + 0.55], [0.68, b + 0.85], [0.58, b + 0.9], [0.5, b + 2.35], [0.54, b + 2.4], [0.72, b + 2.8], [0.76, b + 2.85], [0.76, b + 3.0], [0.5, b + 3.12]], f);
  s.words(["155TH", "PENNA. VOLS."], 0, b + 1.6, 0.575, 0.8, 0.5, "#bfb3a3", "#6b6155");
  m.add(man(f, { hat: "kepi", coat: "short", beard: true, left: [[0.32, 1.2, 0.04], [0.1, 1.3, 0.24]], right: [[-0.32, 1.25, 0.05], [-0.02, 1.52, 0.2]], extra: (g, q) => rod(g, [0.12, 0.05, 0.22], [0.04, 1.45, 0.24], 0.03, 0.018, q) }), [0, b + 3.12, 0], 0, 1.08);
  s.put(m);
}

/** 140th New York, where Colonel O'Rorke fell: a gabled block with his portrait in bronze. */
function ny140(s: Site): void {
  const m = new MeshBuilder(), b = (w: number, d: number) => rect(-w, -d, w, d);
  for (const [w, d, y0, y1] of [[1.25, 0.85, -0.4, 0.4], [1.0, 0.66, 0.4, 0.8]]) m.box([0, y0, 0], R, F, w * 2, y1 - y0, d * 2, GREY);
  m.box([0, 0.8, 0], R, F, 1.4, 1.35, 0.9, GREY);
  const g = 0.45, p: V2[] = [[-0.72, 2.15], [0.72, 2.15], [0.72, 2.35], [0.3, 2.5], [0, 2.6], [-0.3, 2.5], [-0.72, 2.35]];
  for (let i = 1; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; m.quad([a[0], a[1], g], [a[0], a[1], -g], [c[0], c[1], -g], [c[0], c[1], g], GREY_TRIM); }
  for (let i = 1; i < p.length - 1; i++) { m.tri([...p[0], g] as V3, [...p[i], g] as V3, [...p[i + 1], g] as V3, GREY_TRIM); m.tri([...p[0], -g] as V3, [...p[i + 1], -g] as V3, [...p[i], -g] as V3, GREY_TRIM); }
  const r = new MeshBuilder(); archivolt(r, 0, 0.05, 0, 0.36, 0, DARK, 0, Math.PI * 2, 16); archivolt(r, 0, 0.09, 0.34, 0.42, 0, GREY_TRIM, 0, Math.PI * 2, 16); ball(r, [0, 0.06, 0.05], 0.11, 0.15, 0.09, BRONZE); ball(r, [0, -0.2, 0.04], 0.2, 0.12, 0.08, BRONZE); m.add(r, [0, 1.5, 0.45]);
  s.block(b(1.25, 0.85), -1, 3);
  s.put(m);
}

/** General Warren on his boulder, field glasses in hand, looking west. */
function warren(s: Site): void {
  const m = new MeshBuilder();
  m.box([0, -0.25, 0], R, F, 1.0, 0.33, 0.9, BRONZE);
  m.add(man(BRONZE, { hat: "slouch", left: [[0.31, 1.12, -0.02], [0.27, 0.9, 0.12]], right: [[-0.3, 1.14, 0.02], [-0.14, 1.2, 0.27]], extra: (b, f) => {
    for (const x of [-0.17, -0.1]) rod(b, [x, 1.21, 0.27], [x, 1.21, 0.43], 0.028, 0.036, f);
    rod(b, [0.29, 0.95, 0.12], [0.31, 0.05, 0.22], 0.016, 0.01, f, 5); rod(b, [0.12, 0.98, 0.14], [-0.12, 0.98, 0.14], 0.02, 0.02, f, 5); b.box([0.27, 0.95, -0.1], R, F, 0.1, 0.16, 0.14, f);
  } }), [0, 0.08, 0], 0, 1.37);
  s.block(square(0.5), -1, 3);
  s.put(m);
}

/** 1st Pennsylvania Light, Battery B, in front of the state memorial: a shaft under a cannonball between two guns. */
function battery(s: Site): void {
  const m = new MeshBuilder(), f = finish(Mat.Plain, "#c4bcae");
  tiers(m, square, [[1.05, -0.4], [1.05, 0.15], [0.62, 0.75], [0.58, 0.8], [0.5, 1.3], [0.44, 1.35], [0.42, 2.35], [0.52, 2.4], [0.52, 2.6], [0.4, 2.85]], f);
  m.lathe([0, 0, 0], [[0.38, 2.85], [0.34, 3.1], [0.42, 3.15], [0.42, 3.3], [0.24, 3.38]], f, 16); ball(m, [0, 3.72, 0], 0.38, 0.38, 0.38, f, 14, 8);
  m.box([0, 0.85, 0.52], R, F, 0.8, 0.42, 0.14, PLAQUE);
  s.block(square(1), -1, 4);
  s.put(m);
}

/**
 * The Soldiers' National Cemetery: arcs of granite curbing cut with the names of the dead, state by state,
 * and small numbered cubes for the unknown. Radii, breaks and spacing are measured from the aerial photo.
 */
function graves(m: MeshBuilder, ground: (x: number, z: number) => number): void {
  const cx = -9.1, cz = 1234.6, CURB = finish(Mat.Plain, "#a9a69d"), CUBE = finish(Mat.Plain, "#d9d6cc");
  const at = (deg: number, r: number): V2 => { const a = (deg * Math.PI) / 180; return [cx + r * Math.sin(a), cz - r * Math.cos(a)]; };
  const curb = (r: number, a0: number, a1: number) => {
    const n = Math.max(1, Math.round(((a1 - a0) * Math.PI * r) / 180 / 2.2)), w = 0.17, h = 0.2;
    let last: V3[] | null = null;
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n, [ix, iz] = at(a, r - w), [ox, oz] = at(a, r + w), y = ground(...at(a, r));
      const c: V3[] = [[ix, y - 0.1, iz], [ix, y + h, iz], [ox, y + h, oz], [ox, y - 0.1, oz]];
      if (last) for (let k = 0; k < 3; k++) m.quad(last[k], last[k + 1], c[k + 1], c[k], CURB);
      if (i === 0) m.quad(c[0], c[3], c[2], c[1], CURB); if (i === n) m.quad(c[1], c[2], c[3], c[0], CURB);
      last = c;
    }
  };
  const cubes = (r: number, a0: number, a1: number) => {
    const step = (0.61 / r) * (180 / Math.PI);
    for (let a = a0; a < a1; a += step) { const [x, z] = at(a, r), t = (a * Math.PI) / 180; m.box([x, ground(x, z) - 0.05, z], [Math.cos(t), 0, Math.sin(t)], [-Math.sin(t), 0, Math.cos(t)], 0.24, 0.23, 0.24, CUBE, "u"); }
  };
  const ARC: V2[] = [[228.8, 233.7], [236.6, 246.4], [249.5, 264], [266.9, 303.4], [306.6, 360.4], [363.8, 372.6], [375.3, 381.9]];
  for (const r of [73.9, 77.6, 81.3, 84.9, 88.5, 92.2]) for (const [a, b] of ARC) curb(r, a, b);
  curb(70.2, 266.9, 303.4); curb(70.2, 306.6, 360.4); for (const r of [63, 66.6]) curb(r, 363.8, 372);
  for (const r of [63, 66.6, 70.2, 73.9, 77.6, 81.3, 84.9, 88.5, 92.2]) { cubes(r, 204.8, 225.8); cubes(r, 384.8, 383.6 + 21 * (0.98 + (63 - r) * 0.004)); }
  const inner: [number, V2[]][] = [[42.1, [[197, 224.3], [240, 246.8], [264, 282], [287.7, 301.8]]], [45.8, [[198, 224.3], [230.2, 234.8], [240, 250.5], [276, 282], [287.7, 302.1], [308.1, 325.5], [330.8, 342], [358.5, 362.1]]],
    [49.4, [[201, 224.3], [229.5, 234.8], [239.7, 250.8], [268.5, 282], [287.4, 302.3], [307.5, 325.7], [330.8, 352.8], [358, 362.3], [367.5, 371.6]]], [53.1, [[203, 224.6], [229.5, 234.5], [239.7, 246.8], [267.8, 282], [287.4, 302.4], [307.2, 325.8], [330.8, 353.3], [357.8, 362.4], [367, 371.6]]]];
  for (const [r, arcs] of inner) { for (const [a, b] of arcs) curb(r, a, b); cubes(r, r > 48 ? 390 : 385.8, 409); }
  for (const a of [210.3, 232.5, 246, 275.3, 294.8, 316.5, 336.3, 349.8, 360.3, 369.3, 378.5]) { // the states' marker stones
    const [x, z] = at(a, 41), t = (a * Math.PI) / 180;
    m.box([x, ground(x, z) - 0.05, z], [Math.cos(t), 0, Math.sin(t)], [-Math.sin(t), 0, Math.cos(t)], 0.75, 0.5, 0.4, CURB, "u");
  }
}

export class Monuments {
  readonly group = new THREE.Group();
  private material = surfaceMaterial();
  private jobs: { x: number; z: number; far: number; make: () => Site }[] = [];

  constructor(solids: Solids, ground: (x: number, z: number) => number) {
    const add = (x: number, z: number, bearing: number, build: (s: Site) => void, y?: number, far = 700) => {
      // `ground` includes boulders, so General Warren stands on his.
      this.jobs.push({ x, z, far, make: () => { const s = new Site(x, y ?? ground(x, z), z, bearing, solids); build(s); return s; } });
    };
    add(-347.97, 2584.38, 237, pennsylvania, 42.72, 3000);
    add(-9.1, 1234.6, 305, soldiers, 59.91, 1500);
    add(-9.1, 1234.6, 180, (s) => { const g = new MeshBuilder(); graves(g, ground); s.m.add(g, [0, 0, 0]); }, 0, 420);
    add(-506.4, 4403.6, 180, castle, 69.05, 1500);
    add(-482.2, 4303.6, 280, penn91);
    add(-462.2, 4213.4, 280, penn155);
    add(-508.4, 4383.1, 90, ny140);
    add(-479.2, 4262.3, 268, warren);
    add(-374.6, 2600.6, 237, battery);
    for (const [x, z] of [[-376.6, 2597.2], [-372.9, 2603.4]]) add(x, z, 237, (s) => { s.put(cannon(IRON, STEEL)); s.block(square(0.95), -1, 1.4); });
  }

  /** Builds at most one monument that has come into view; `all` finishes everything within 200 m. */
  update(x: number, z: number, ready: (x: number, z: number) => boolean, all = false): void {
    for (let i = 0; i < this.jobs.length; i++) {
      const j = this.jobs[i], d = Math.hypot(j.x - x, j.z - z);
      if (d > (all ? 200 : j.far) || !ready(j.x, j.z)) continue;
      this.jobs.splice(i--, 1);
      const s = j.make();
      const mesh = new THREE.Mesh(s.m.geometry(), this.material);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
      const words = signMesh(s.m);
      if (words) this.group.add(words);
      if (!all) return;
    }
  }
}
