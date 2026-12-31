import type { House } from "./place";
import { beam, linear, pane, turned, type Sink, type V } from "./sculpt";

/** Gorges too narrow for any height survey. Their cliffs stand where the map has them (low ground on the right of the line).
 *  Place, reach in metres, and how high the walls rise: heights are set by eye, the lines are mapped. */
const GORGES: [number, number, number, number, string][] = [[30.3222, 35.4556, 760, 58, "bd8262"], [30.33805, 35.4311, 75, 50, "c3a27c"]];
const rad = Math.PI / 180;
export const gorge = (lat: number, lon: number): { h: number; rgb: string } | null => { for (const [a, b, r, h, rgb] of GORGES) if (Math.hypot((lat - a) * 111320, (lon - b) * 111320 * Math.cos(a * rad)) < r) return { h, rgb }; return null; };
export interface Cliff { line: Float64Array; h: number; rgb: string }

/** The two great fronts of Petra. Widths and heights are published; the place and the facing are mapped. */
export const TOMBS = [
  { id: "khazneh", lat: 30.322082, lon: 35.451564, name: "The Treasury", turn: 250, wide: 25.3, h: 39.1, rgb: "d09a78", instead: ["02a31c49-fdbc-438b-8db7-7d1917a1d192"] },
  { id: "deir", lat: 30.33818, lon: 35.430917, name: "The Monastery", turn: 58, wide: 47, h: 48.3, rgb: "cdae86", instead: ["369f826b-e848-4998-bb1a-2e526947c854"] },
];

/** A stretch of cliff: an upright, weathered face and rough ground behind that falls back to the survey's height. */
export function cliffs(m: Sink, list: Cliff[], land: (x: number, z: number) => number, mine: (x: number, z: number) => boolean, fronts: { x: number; z: number; turn: number; half: number; h: number }[], bars: number[]): void {
  const noise = (x: number, z: number, y: number) => Math.sin(x * 0.31 + y * 0.11 + 1.3) * Math.sin(z * 0.27 - y * 0.07) + 0.5 * Math.sin(x * 0.83 - z * 0.71 + y * 0.35) + 0.3 * Math.sin(y * 0.9 + x * 0.4 + z * 0.5);
  const segs = list.flatMap((c) => { const o: number[][] = []; for (let i = 2; i < c.line.length; i += 2) o.push([c.line[i - 2], c.line[i - 1], c.line[i], c.line[i + 1]]); return o; });
  for (const c of list) {
    const base = linear(c.rgb), p: number[][] = [];
    for (let i = 2; i < c.line.length; i += 2) { const ax = c.line[i - 2], az = c.line[i - 1], dx = c.line[i] - ax, dz = c.line[i + 1] - az, l = Math.hypot(dx, dz), n = Math.max(1, Math.round(l / 3)); if (l < 0.05) continue; for (let k = 0; k < n; k++) p.push([ax + (dx * k) / n, az + (dz * k) / n, dz / l, -dx / l]); if (i + 2 >= c.line.length) p.push([ax + dx, az + dz, dz / l, -dx / l]); }
    // Into the rock is to the left of the line; corners share the mean direction.
    const col: V[][] = [];
    for (let i = 0; i < p.length; i++) {
      const near = i > 0 && i + 1 < p.length ? [p[i - 1], p[i], p[i + 1]] : [p[i]], [x, z] = p[i]; let u = 0, w = 0; for (const q of near) { u += q[2]; w += q[3]; }
      const l = Math.hypot(u, w) || 1; u /= l; w /= l;
      if (![-1, 0, 1].some((k) => { const q = p[Math.max(0, Math.min(p.length - 1, i + k))]; return mine(q[0], q[1]); })) { col.push([]); continue; }
      let room = 130; for (const [ax, az, bx, bz] of segs) { const ex = bx - ax, ez = bz - az, k = u * ez - w * ex; if (Math.abs(k) < 1e-6) continue; const t = ((ax - x) * ez - (az - z) * ex) / k, s = ((ax - x) * w - (az - z) * u) / k; if (t > 1.5 && t < room && s >= -0.02 && s <= 1.02) room = t; }
      const y0 = land(x, z), h = c.h * (1 + 0.16 * Math.sin(x * 0.021 + z * 0.017) + 0.08 * Math.sin(x * 0.09 - z * 0.07)), front = fronts.find((f) => { const a = f.turn * rad, e = (x - f.x) * Math.cos(a) + (z - f.z) * Math.sin(a), o = -(x - f.x) * Math.sin(a) + (z - f.z) * Math.cos(a); return Math.abs(e) < f.half + 0.8 && Math.abs(o) < 9; });
      const r: V[] = [], rows = 12;
      for (let k = 0; k <= rows; k++) { const y = -4 + ((h + 4) * k) / rows, lean = 0.05 * y + 1.1 * (1 + noise(x, z, y)) * Math.min(1, 0.3 + y / 12), d = front && y < front.h + 2 ? 8 : Math.max(0, lean) * (front ? 0.2 : 1); r.push([x + u * d, y0 + y, z + w * d]); }
      const far = room < 130 ? room / 2 : 70, both = room < 130;
      for (const t of [0.12, 0.35, 0.7, 1]) { const X = x + u * (3 + (far - 3) * t), Z = z + w * (3 + (far - 3) * t), g = land(X, Z), top = y0 + h + 2.5 * noise(X * 0.6, Z * 0.6, 0) + 4 * t; r.push([X, both ? top : Math.max(g - 2, top + (g - 3 - top) * t ** 1.6), Z]); }
      col.push(r);
    }
    for (let i = 0; i + 1 < p.length; i++) {
      const a = col[i], b = col[i + 1]; if (!a.length || !b.length || !mine((p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2)) continue;
      for (let k = 0; k + 1 < a.length; k++) for (const t of [[a[k], b[k], b[k + 1]], [a[k], b[k + 1], a[k + 1]]]) {
        const [q, r, s] = t, e = [r[0] - q[0], r[1] - q[1], r[2] - q[2]], f = [s[0] - q[0], s[1] - q[1], s[2] - q[2]]; let n: V = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
        const out = k < 12 ? n[0] * -p[i][2] + n[2] * -p[i][3] > 0 : n[1] > 0; if (!out) n = [-n[0], -n[1], -n[2]];
        // Bands of rose, ochre and dark varnish, wavy as the beds are.
        const v = t.map((o) => { const s = o[1] * 0.42 + 1.6 * noise(o[0] * 0.5, o[2] * 0.5, 0), g = 0.9 + 0.12 * Math.sin(s) + 0.09 * Math.sin(s * 2.7 + 1) + (k < 12 ? 0.1 * noise(o[0] * 2, o[2] * 2, o[1] * 0.3) : 0.16); return m.v(o[0], o[1], o[2], n, 2, base[0] * g, base[1] * g * (0.96 + 0.06 * Math.sin(s * 0.7)), base[2] * g * (0.94 + 0.1 * Math.sin(s * 0.7 + 2))); });
        if (out) m.idx.push(v[0], v[1], v[2]); else m.idx.push(v[0], v[2], v[1]);
      }
      if (!fronts.some((f) => Math.hypot(p[i][0] - f.x, p[i][1] - f.z) < f.half - 1)) bars.push(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], 0.3, a[12][1]);
    }
  }
}

/** A front cut into the rock: columns below, and above them a round temple with an urn between two halves of a broken gable. */
export function tomb(m: Sink, b: House, low: number): void {
  const T = TOMBS.find((t) => t.id === b.id)!, big = T.id === "deir", a = T.turn * rad, ca = Math.cos(a), sa = Math.sin(a), sx = T.wide / 25.3, sy = T.h / 39.1, sr = big ? 1.55 : 1;
  const stone = linear(T.rgb), wall = stone.map((v) => v * 0.8) as V, shade = stone.map((v) => v * 0.45) as V, dark = linear("241a18"), N: V = [-sa, 0, ca], L: V = [-ca, 0, -sa], R: V = [ca, 0, sa];
  const at = (u: number, y: number, w: number): V => [b.cx + u * sx * ca - w * sa, low + y * sy, b.cz + u * sx * sa + w * ca];
  const slab = (u0: number, u1: number, y0: number, y1: number, w1: number, c: V, w0 = -3) => {
    pane(m, (u, y) => at(u, y, w1), N, u0, u1, y0, y1, c); pane(m, (w, y) => at(u0, y, w), L, w0, w1, y0, y1, c); pane(m, (w, y) => at(u1, y, w), R, w0, w1, y0, y1, c);
    pane(m, (u, w) => at(u, y1, w), [0, 1, 0], u0, u1, w0, w1, c); pane(m, (u, w) => at(u, y0, w), [0, -1, 0], u0, u1, w0, w1, c);
  };
  const drum = (u: number, w: number, list: [number, number][], c: V, n = 12) => { const p = at(u, 0, w); turned(m, p[0], low, p[2], list.map(([r, y]) => [r * sr, y * sy]), c, n); };
  const gable = (q: [number, number][], w: number, c: V) => { const v = q.map(([u, y]) => { const p = at(u, y, w); return m.v(p[0], p[1], p[2], N, 2, c[0], c[1], c[2]); }), s = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]); if (s > 0) m.idx.push(v[0], v[1], v[2], v[0], v[2], v[1]); else m.idx.push(v[0], v[2], v[1], v[0], v[1], v[2]); };
  const column = (u: number, w: number, y0: number, y1: number, r: number) => drum(u, w, [[r * 1.35, y0], [r * 1.3, y0 + 0.5], [r, y0 + 0.8], [r * 0.88, y1 - 1.7], [r * 1.05, y1 - 1.5], [r * 1.45, y1 - 0.2], [r * 1.45, y1]], stone);
  const figure = (u: number, y: number, w: number, h: number) => drum(u, w, [[h * 0.2, y], [h * 0.17, y + h * 0.35], [h * 0.2, y + h * 0.65], [h * 0.07, y + h * 0.8], [h * 0.09, y + h * 0.92], [0, y + h]], wall, 8);
  const W = 12.65;
  // The rock the front is cut from, and the sides and roof of the cut.
  slab(-W, W, 19, 41, -3, wall, -4); pane(m, (w, y) => at(-W - 0.1, y, w), R, -9, 1.6, -3, 41, wall); pane(m, (w, y) => at(W + 0.1, y, w), L, -9, 1.6, -3, 41, wall); pane(m, (u, w) => at(u, 41, w), [0, -1, 0], -W, W, -9, 1.8, shade);
  if (big) { slab(-W - 1.4, W + 1.4, -3, 40.8, -3.2, wall, -15); slab(-W, W, -3, 13.4, 0, wall, -4); pane(m, (u, y) => at(u, y, 0.05), N, -1.55, 1.55, 0.6, 7.4, dark); for (const s of [-1, 1]) slab(s * 1.8 - 0.3, s * 1.8 + 0.3, 0, 7.6, 0.35, stone, 0); slab(-2.2, 2.2, 7.5, 8.2, 0.5, stone, 0); gable([[-2.3, 8.2], [2.3, 8.2], [0, 9.4]], 0.4, stone); for (const s of [-1, 1]) { slab(s * 8.3 - 1, s * 8.3 + 1, 2.5, 8, 0.2, stone, 0); pane(m, (u, y) => at(u, y, 0.25), N, s * 8.3 - 0.65, s * 8.3 + 0.65, 2.9, 6.8, shade, 0.9); } }
  else {
    // The porch behind the four middle columns, with the great door and one at either end.
    for (const s of [-1, 1]) { slab(Math.min(s * 7.4, s * W), Math.max(s * 7.4, s * W), -3, 13.4, -0.5, wall, -6); pane(m, (u, y) => at(u, y, -0.45), N, s * 9.4 - 1.35, s * 9.4 + 1.35, 1.6, 8.2, shade); figure(s * 9.4, 2, -0.1, 5); drum(s * 9.7, -0.1, [[1.1, 2], [1.2, 3.6], [0.4, 4.4]], wall, 8); }
    slab(-7.4, 7.4, -3, 14, -5.5, shade, -6); pane(m, (u, w) => at(u, 1, w), [0, 1, 0], -7.4, 7.4, -5.5, 0.9, wall); pane(m, (u, w) => at(u, 13.4, w), [0, -1, 0], -7.4, 7.4, -5.5, 0, shade); pane(m, (u, y) => at(u, y, -5.4), N, -2, 2, 1, 9, dark); slab(-W, W, -3, 1, 1.1, stone, -0.6); slab(-2.4, 2.4, -1, 0.5, 2.2, stone, 1);
  }
  for (const u of big ? [-11.6, -8.3 - 2.2, -6, -3.2, 3.2, 6, 10.5, 11.6].filter((v) => Math.abs(v) !== 10.5).concat([-9.95, 9.95]) : [-11.5, -6.5, -2.65, 2.65, 6.5, 11.5]) column(u, big ? 0.3 : 0, 1, 13.4, big ? 0.72 : 0.82);
  slab(-W, W, 13.4, 14.5, 0.9, stone); slab(-W, W, 14.5, 15.6, 0.7, wall); slab(-W - 0.2, W + 0.2, 15.6, 16.2, 1.4, stone); slab(-W, W, 16.2, 19.4, 0.3, wall); slab(-W - 0.2, W + 0.2, 19.4, 20, 1.2, stone); slab(-W, W, 20, 21, 0.5, wall);
  if (!big) { gable([[-7.6, 16.2], [7.6, 16.2], [0, 19.6]], 0.9, wall); beam(m, at(-7.9, 16.3, 1), at(0, 19.8, 1), 0.7, stone); beam(m, at(7.9, 16.3, 1), at(0, 19.8, 1), 0.7, stone); for (let i = -11; i < 12; i++) drum(i * 1.05, 0.72, [[0.3, 14.8], [0.42, 15.05], [0.3, 15.3]], stone, 6); }
  // Above: a half gable on either side, open toward the round temple.
  for (const s of [-1, 1]) {
    const lo = Math.min(s * 7, s * W), hi = Math.max(s * 7, s * W);
    slab(lo, hi, 21, 30.4, -0.6, wall); for (const u of [7.8, 11.8]) column(s * u, 0, 21, 30.4, 0.68); if (!big) figure(s * 9.8, 21.6, -0.1, 5); else pane(m, (u, y) => at(u, y, -0.55), N, s * 9.8 - 0.8, s * 9.8 + 0.8, 22.5, 27, shade, 1);
    slab(lo - 0.2, hi + 0.2, 30.4, 32, 0.8, stone); slab(lo, hi, 32, 32.6, 0.4, wall);
    gable([[s * W, 32.6], [s * 7, 32.6], [s * 7, 35.2]], 0.5, wall); beam(m, at(s * (W + 0.2), 32.7, 0.4), at(s * 6.9, 35.4, 0.4), 0.7, stone); pane(m, (w, y) => at(s * 7, y, w), s > 0 ? L : R, -3, 0.5, 32, 35.2, wall);
    slab(Math.min(s * 4.6, s * 7), Math.max(s * 4.6, s * 7), 21, 30.4, -2.9, shade, -3.1);
  }
  const k = big ? 1.12 : 1; drum(0, -1.2, [[3 * k, 21], [3 * k, 30.4]], wall, 24); for (let i = 0; i < 5; i++) { const t = (i / 4) * Math.PI; column((-Math.cos(t) * 3.35 * k * sr) / sx, -1.2 + Math.sin(t) * 3.35 * k * sr, 21, 30.4, 0.62); }
  drum(0, -1.2, [[4 * k, 30.4], [4 * k, 31.4], [4.4 * k, 31.6], [4.4 * k, 32.2], [3.9 * k, 32.5], [2.4 * k, 33.9], [0.9, 35.4], [0.7, 35.6], [1.2, 36], [1.2, 36.2], [0.55, 36.5], [0.7, 36.7], [1.35, 37.4], [1.4, 37.9], [0.8, 38.5], [0.5, 38.7], [0.55, 38.9], [0, 39.1]], stone, 24);
  if (!big) figure(0, 21.6, 2.4, 5.2);
}
