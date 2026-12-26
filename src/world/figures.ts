import type { Finish, V3 } from "../render/mesh";
import { MeshBuilder } from "../render/mesh";

/** One ring of a lofted form: centre, half-width, half-depth. */
export type Ring = [x: number, y: number, z: number, rx: number, rz?: number];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Skins a row of rings, smoothly shaded. `fold` ripples the outline: drapery, or the flutes of a column. */
export function loft(m: MeshBuilder, rings: Ring[], f: Finish, seg = 8, fold = 0, folds = 7): void {
  const n = rings.length, pts: V3[] = [];
  for (let j = 0; j < n; j++) {
    const [x, y, z, rx, rz = rx] = rings[j];
    const a = rings[Math.max(0, j - 1)], b = rings[Math.min(n - 1, j + 1)];
    let t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    if (Math.hypot(...t) < 0.5) { const q = rings[0], e = rings[n - 1]; t = unit([e[0] - q[0], e[1] - q[1], e[2] - q[2]]); } // a flat rim
    const up: V3 = Math.abs(t[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1];
    const s = unit(cross(up, t)), d = cross(t, s);
    for (let i = 0; i < seg; i++) {
      const q = (i / seg) * Math.PI * 2, k = 1 + fold * Math.cos(q * folds);
      const c = Math.cos(q) * rx * k, e = Math.sin(q) * rz * k;
      pts.push([x + s[0] * c + d[0] * e, y + s[1] * c + d[1] * e, z + s[2] * c + d[2] * e]);
    }
  }
  const at = (j: number, i: number) => pts[j * seg + ((i + seg) % seg)];
  const base = m.pos.length / 3;
  let run = 0;
  for (let j = 0; j < n; j++) {
    if (j) run += Math.hypot(...sub(rings[j].slice(0, 3) as V3, rings[j - 1].slice(0, 3) as V3));
    for (let i = 0; i <= seg; i++) {
      const p = at(j, i);
      const nrm = unit(cross(sub(at(j, i + 1), at(j, i - 1)), sub(at(Math.min(n - 1, j + 1), i), at(Math.max(0, j - 1), i))));
      m.vert(p, nrm, (i / seg) * 6.3 * rings[j][3], run, f);
    }
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) {
    const a = base + j * (seg + 1) + i, b = a + seg + 1;
    m.idx.push(a, a + 1, b + 1, a, b + 1, b);
  }
}

export const ball = (m: MeshBuilder, c: V3, rx: number, ry: number, rz: number, f: Finish, seg = 8, rows = 5): void =>
  loft(m, Array.from({ length: rows + 1 }, (_, i): Ring => { const a = (i / rows) * Math.PI; return [c[0], c[1] - Math.cos(a) * ry, c[2], Math.sin(a) * rx + 1e-3, Math.sin(a) * rz + 1e-3]; }), f, seg);

export const rod = (m: MeshBuilder, a: V3, b: V3, r0: number, r1: number, f: Finish, seg = 6): void => {
  const e = (k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  loft(m, [[...e(-0.01), 1e-3], [...e(0), r0], [...e(1), r1], [...e(1.01), 1e-3]], f, seg);
};

const limb = (m: MeshBuilder, a: V3, b: V3, c: V3, r: number, f: Finish) => {
  loft(m, [[...a, r * 0.8], [(a[0] * 2 + b[0]) / 3, (a[1] * 2 + b[1]) / 3, (a[2] * 2 + b[2]) / 3, r], [...b, r * 0.85], [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2, (b[2] + c[2]) / 2, r * 0.8], [...c, r * 0.6]], f, 7);
  ball(m, c, r * 0.75, r * 0.9, r * 0.75, f, 6, 4);
};

export interface Pose {
  /** Right and left arm: elbow then hand, in metres from the feet. x is the figure's left, z its front. */
  right?: [V3, V3];
  left?: [V3, V3];
  hat?: "slouch" | "kepi" | "none";
  coat?: "frock" | "short";
  beard?: boolean;
  extra?: (m: MeshBuilder, f: Finish) => void;
}

function head(m: MeshBuilder, y: number, z: number, f: Finish, p: Pose): void {
  loft(m, [[0, y - 0.21, z - 0.02, 0.06], [0, y - 0.1, z, 0.055]], f, 7);
  ball(m, [0, y, z + 0.01], 0.078, 0.118, 0.098, f, 9, 6);
  ball(m, [0, y - 0.01, z + 0.105], 0.014, 0.025, 0.018, f, 5, 3);
  if (p.beard) ball(m, [0, y - 0.1, z + 0.06], 0.06, 0.09, 0.05, f, 7, 4);
  if (p.hat === "slouch") {
    loft(m, [[0, y + 0.045, z, 1e-3], [0, y + 0.045, z, 0.17, 0.19], [0, y + 0.065, z, 0.165, 0.185], [0, y + 0.07, z, 0.09, 0.11], [0, y + 0.18, z, 0.08, 0.095], [0, y + 0.19, z, 1e-3]], f, 10);
  } else if (p.hat === "kepi") {
    loft(m, [[0, y + 0.05, z, 0.09, 0.105], [0, y + 0.14, z + 0.02, 0.075, 0.085], [0, y + 0.145, z + 0.02, 1e-3]], f, 9);
    m.box([0, y + 0.045, z + 0.13], [1, 0, 0], [0, 0, 1], 0.12, 0.012, 0.07, f);
  } else ball(m, [0, y + 0.03, z - 0.02], 0.088, 0.108, 0.1, f, 8, 4);
}

/** A standing man, 1.8 m tall, facing +z. */
export function man(f: Finish, p: Pose = {}): MeshBuilder {
  const m = new MeshBuilder();
  for (const s of [-1, 1]) {
    loft(m, [[s * 0.1, 0.92, 0, 0.1, 0.11], [s * 0.11, 0.5, 0.015, 0.075, 0.085], [s * 0.115, 0.3, 0, 0.07, 0.08], [s * 0.12, 0.08, -0.01, 0.05, 0.06]], f, 8);
    loft(m, [[s * 0.12, 0.05, -0.08, 0.03], [s * 0.125, 0.055, -0.03, 0.052], [s * 0.14, 0.045, 0.1, 0.05, 0.04], [s * 0.145, 0.03, 0.2, 0.025]], f, 7);
  }
  const hem = p.coat === "short" ? 0.8 : 0.5;
  loft(m, [[0, hem, -0.01, 0.15, 0.12], [0, hem, -0.01, 0.235, 0.19], [0, 0.88, 0, 0.19, 0.15], [0, 1.08, 0.005, 0.155, 0.12], [0, 1.27, 0.015, 0.19, 0.135], [0, 1.41, 0, 0.2, 0.115], [0, 1.475, -0.01, 0.13, 0.085], [0, 1.51, -0.015, 0.07, 0.07]], f, 12);
  const [re, rh] = p.right ?? [[-0.3, 1.13, -0.03], [-0.29, 0.86, 0.06]];
  const [le, lh] = p.left ?? [[0.3, 1.13, -0.03], [0.29, 0.86, 0.06]];
  limb(m, [-0.2, 1.41, 0], re, rh, 0.062, f);
  limb(m, [0.2, 1.41, 0], le, lh, 0.062, f);
  head(m, 1.665, 0.01, f, p);
  p.extra?.(m, f);
  return m;
}

/** A standing woman in long drapery, 1.8 m tall. */
export function robed(f: Finish, p: Pose = {}): MeshBuilder {
  const m = new MeshBuilder();
  loft(m, [[0, 0, -0.03, 0.3, 0.27], [0, 0.35, -0.01, 0.245, 0.215], [0.02, 0.75, 0, 0.21, 0.18], [0.01, 0.95, 0, 0.19, 0.155]], f, 28, 0.075, 9);
  loft(m, [[0.01, 0.9, 0, 0.205, 0.17], [0, 1.1, 0.005, 0.145, 0.115], [0, 1.27, 0.02, 0.165, 0.14], [0, 1.41, 0, 0.18, 0.105], [0, 1.475, -0.01, 0.12, 0.08], [0, 1.52, -0.015, 0.055]], f, 16, 0.03, 8);
  const [re, rh] = p.right ?? [[-0.27, 1.13, 0], [-0.3, 0.88, 0.08]];
  const [le, lh] = p.left ?? [[0.27, 1.15, 0.02], [0.12, 1.2, 0.18]];
  limb(m, [-0.18, 1.41, 0], re, rh, 0.05, f);
  limb(m, [0.18, 1.41, 0], le, lh, 0.05, f);
  head(m, 1.665, 0.01, f, p);
  p.extra?.(m, f);
  return m;
}

/** A seated figure on a block, about 1.35 m to the crown; the seat is at 0.5 m. */
export function seated(f: Finish, woman: boolean, p: Pose = {}): MeshBuilder {
  const m = new MeshBuilder();
  m.box([0, 0, -0.16], [1, 0, 0], [0, 0, 1], 0.56, 0.46, 0.46, f);
  m.box([0, 0, -0.42], [1, 0, 0], [0, 0, 1], 0.56, 0.8, 0.08, f);
  for (const s of [-1, 1]) {
    const k: V3 = [s * 0.15, 0.55, 0.3];
    loft(m, [[s * 0.1, 0.54, -0.12, 0.1], [s * 0.12, 0.55, 0.1, 0.092], [...k, 0.075], [k[0], 0.44, 0.36, 0.07], [k[0] * 1.05, 0.1, 0.36, 0.05]], f, 8);
    loft(m, [[k[0] * 1.05, 0.05, 0.29, 0.04], [k[0] * 1.05, 0.055, 0.38, 0.05], [k[0] * 1.1, 0.035, 0.52, 0.025]], f, 7);
  }
  if (woman) loft(m, [[0, 0, 0.27, 0.33, 0.21], [0, 0.3, 0.24, 0.27, 0.19], [0, 0.55, 0.17, 0.25, 0.17], [0, 0.63, 0.06, 0.19, 0.14]], f, 28, 0.07, 9);
  loft(m, [[0, 0.46, -0.1, 0.18, 0.15], [0, 0.66, -0.08, 0.15, 0.12], [0, 0.84, -0.05, 0.18, 0.13], [0, 0.98, -0.06, 0.19, 0.11], [0, 1.045, -0.07, 0.12, 0.08], [0, 1.09, -0.07, 0.06]], f, 12, woman ? 0.03 : 0, 8);
  const [re, rh] = p.right ?? [[-0.27, 0.74, 0], [-0.17, 0.62, 0.22]];
  const [le, lh] = p.left ?? [[0.27, 0.74, 0], [0.17, 0.62, 0.22]];
  limb(m, [-0.19, 0.97, -0.06], re, rh, 0.06, f);
  limb(m, [0.19, 0.97, -0.06], le, lh, 0.06, f);
  head(m, 1.24, -0.05, f, p);
  p.extra?.(m, f);
  return m;
}

/** A pair of raised wings on the back of a 1.8 m figure: overlapping feathers in three shorter-to-longer rows. */
export function wings(m: MeshBuilder, f: Finish): void {
  for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 8; i++) {
    const k = i / 7, a = 0.55 - k * 1.7, l = (0.5 + row * 0.24) * (1 - k * 0.12), w = 0.1 + row * 0.02;
    const o: V3 = [s * (0.05 + (1 - k) * 0.14), 1.3 + (1 - k) * 0.26, -0.13 - (2 - row) * 0.018];
    const d: V3 = [s * Math.cos(a) * 0.5, Math.sin(a), -Math.abs(Math.cos(a)) * 0.72], n: V3 = [-s * Math.sin(a) * 0.5 * w, Math.cos(a) * w, Math.sin(a) * 0.72 * w];
    const p = (u: number, v: number): V3 => [o[0] + d[0] * l * u + n[0] * v, o[1] + d[1] * l * u + n[1] * v, o[2] + d[2] * l * u + n[2] * v];
    const q = [p(0, -1), p(0.9, -1), p(1, 0), p(0.9, 1), p(0, 1)];
    for (const e of [[0, 1, 2], [0, 2, 4], [2, 3, 4]]) { m.tri(q[e[0]], q[e[1]], q[e[2]], f); m.tri(q[e[2]], q[e[1]], q[e[0]], f); }
  }
}

/** A field gun on its carriage, muzzle towards +z. */
export function cannon(iron: Finish, tube: Finish): MeshBuilder {
  const m = new MeshBuilder(), R = 0.72;
  loft(m, [[0, 1.0, -0.72, 0.03], [0, 1.0, -0.68, 0.06], [0, 1.01, -0.62, 0.05], [0, 1.01, -0.58, 0.15], [0, 1.02, -0.2, 0.15], [0, 1.03, 0.25, 0.115], [0, 1.05, 0.95, 0.09], [0, 1.05, 1.0, 0.115], [0, 1.05, 1.06, 0.1], [0, 1.05, 1.06, 0.05], [0, 1.05, 0.9, 0.05]], tube, 12);
  loft(m, [[0, 0.86, 0.25, 0.1, 0.14], [0, 0.7, -0.5, 0.09, 0.12], [0, 0.12, -2.1, 0.07, 0.08]], iron, 6);
  for (const s of [-1, 1]) {
    m.box([s * 0.15, 0.78, -0.05], [1, 0, 0], [0, 0, 1], 0.07, 0.26, 0.75, iron);
    const x = s * 0.76;
    loft(m, [[x - 0.12, R, 0, 0.1], [x + 0.12, R, 0, 0.09]], iron, 8);
    const at = (a: number, r: number, k: number): V3 => [x + k, R + Math.sin(a) * r, Math.cos(a) * r];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, b = ((i + 1) / 14) * Math.PI * 2, w = 0.035;
      m.quad(at(a, R, -w), at(a, R, w), at(b, R, w), at(b, R, -w), iron);
      m.quad(at(b, R - 0.08, -w), at(b, R - 0.08, w), at(a, R - 0.08, w), at(a, R - 0.08, -w), iron);
      m.quad(at(a, R - 0.08, w), at(b, R - 0.08, w), at(b, R, w), at(a, R, w), iron);
      m.quad(at(b, R - 0.08, -w), at(a, R - 0.08, -w), at(a, R, -w), at(b, R, -w), iron);
      rod(m, at(a, 0.08, 0), at(a, R - 0.07, 0), 0.024, 0.02, iron, 4);
    }
  }
  loft(m, [[-0.76, R, 0, 0.05], [0.76, R, 0, 0.05]], iron, 6);
  return m;
}

export type Gait = "stand" | "walk" | "rear";

/** A horse about 1.6 m at the withers with its rider, facing +z; 2.65 m to the hat. */
export function mounted(f: Finish, p: Pose = {}, gait: Gait = "stand", rider = true): MeshBuilder {
  const m = new MeshBuilder();
  loft(m, [[0, 1.3, -0.86, 0.06], [0, 1.3, -0.8, 0.22, 0.26], [0, 1.26, -0.55, 0.3, 0.33], [0, 1.2, -0.1, 0.29, 0.32], [0, 1.22, 0.35, 0.27, 0.34], [0, 1.32, 0.62, 0.2, 0.3], [0, 1.36, 0.74, 0.05]], f, 12);
  loft(m, [[0, 1.3, 0.48, 0.17, 0.27], [0, 1.6, 0.72, 0.12, 0.2], [0, 1.88, 0.86, 0.09, 0.14], [0, 2.0, 0.9, 0.05]], f, 9);
  loft(m, [[0, 2.02, 0.82, 0.05], [0, 1.96, 0.92, 0.1, 0.12], [0, 1.76, 1.12, 0.075, 0.085], [0, 1.6, 1.26, 0.06, 0.065], [0, 1.57, 1.29, 0.02]], f, 8);
  for (const s of [-1, 1]) rod(m, [s * 0.06, 2.0, 0.86], [s * 0.075, 2.13, 0.85], 0.03, 0.008, f, 5);
  loft(m, [[0, 1.42, -0.82, 0.05], [0, 1.36, -0.97, 0.06], [0, 0.95, -1.04, 0.075], [0, 0.55, -1.0, 0.02]], f, 7);
  const leg = (x: number, z: number, back: boolean, up: number) => {
    const k: V3 = [x, 0.62 + up * 0.35, z + (back ? 0.06 : 0.02) + up * 0.34], foot: V3 = [x, 0.08 + up * 0.42, z + (back ? 0.02 : 0.04) + up * 0.1];
    loft(m, [[x * 0.95, 1.15, z, 0.13, 0.17], [(x + k[0]) / 2, (1.15 + k[1]) / 2, (z + k[2]) / 2 + (back ? 0.05 : 0), 0.085, 0.11], [...k, 0.055], [(k[0] + foot[0]) / 2, (k[1] + foot[1]) / 2, (k[2] + foot[2]) / 2 - (back ? 0.05 : 0), 0.04], [...foot, 0.045], [foot[0], foot[1] - 0.08, foot[2] + 0.03, 0.065]], f, 7);
  };
  leg(-0.16, 0.45, false, gait === "stand" ? 0 : gait === "walk" ? 0.8 : 1); leg(0.16, 0.45, false, gait === "rear" ? 0.8 : 0);
  leg(-0.17, -0.62, true, 0); leg(0.17, -0.62, true, gait === "walk" ? 0.35 : 0);
  if (rider) {
    m.box([0, 1.5, -0.08], [1, 0, 0], [0, 0, 1], 0.5, 0.05, 0.6, f);
    for (const s of [-1, 1]) loft(m, [[s * 0.1, 1.62, -0.05, 0.1], [s * 0.27, 1.5, 0.12, 0.09], [s * 0.34, 1.32, 0.26, 0.08], [s * 0.35, 0.98, 0.14, 0.065], [s * 0.35, 0.8, 0.14, 0.05], [s * 0.36, 0.77, 0.3, 0.035]], f, 7);
    const t = new MeshBuilder();
    loft(t, [[0, 0.88, -0.02, 0.2, 0.17], [0, 1.08, 0.005, 0.155, 0.12], [0, 1.27, 0.015, 0.19, 0.135], [0, 1.41, 0, 0.2, 0.115], [0, 1.475, -0.01, 0.13, 0.085], [0, 1.51, -0.015, 0.07]], f, 11);
    const [re, rh] = p.right ?? [[-0.29, 1.13, 0], [-0.13, 1.03, 0.26]], [le, lh] = p.left ?? [[0.29, 1.13, 0], [0.1, 1.03, 0.28]];
    limb(t, [-0.2, 1.41, 0], re, rh, 0.062, f); limb(t, [0.2, 1.41, 0], le, lh, 0.062, f); head(t, 1.665, 0.01, f, p); p.extra?.(t, f);
    m.add(t, [0, 0.68, -0.08]);
  }
  return m;
}
