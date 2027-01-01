import { Front } from "./fronts";
import { linear, turned, type V } from "./sculpt";
import type { Stop } from "./fronts3";

/** The abbey on Mont-Saint-Michel. Outlines are mapped; heights and the places of tower, gables and pinnacles were measured from two open photographs taken below the south side
 *  (Panoramax, Licence Ouverte 2.0). The north side, out of their sight, follows its plan and the known order of its storeys: lancets and heights there are by eye.
 *  u runs east along the axis of the church from the middle of its tower, w south, y up from the floor of the church, 80 m above the sea. */
const S = "aa9d85", L = "c0b59d", D = "837863", K = "2c2f35", SLATE = "525a66", MOSS = "77745a", GREEN = "566b66", GOLD = "d8a93a", GLASS = "4b5560";
type P = [number, number];
const A = (18.5 * Math.PI) / 180, CA = Math.cos(A), SA = Math.sin(A);
/** From metres east and north of 48.63601, -1.51135, as the map gives them, to u and w. */
const q = ([e, n]: P): P => { const x = e + 9.55, y = n - 2.4; return [x * CA + y * SA, x * SA - y * CA]; };
const LOW = -40;

/** A wall from a to b, seen from outside with a on the left. */
function wall(f: Front, a: P, b: P): { w: Front; half: number } {
  const p = f.at(a[0], 0, a[1]), r = f.at(b[0], 0, b[1]), dx = r[0] - p[0], dz = r[2] - p[2];
  return { w: new Front(f.sink, (p[0] + r[0]) / 2, f.foot, (p[2] + r[2]) / 2, (Math.atan2(dz, dx) * 180) / Math.PI), half: Math.hypot(dx, dz) / 2 };
}
function face(f: Front, pts: [number, number, number][], c: string): void {
  const v = pts.map(([u, y, w]) => f.at(u, y, w)), k = linear(c), a = v[0], b = v[1], e = v[2], x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], z = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
  let n: V = [x[1] * z[2] - x[2] * z[1], x[2] * z[0] - x[0] * z[2], x[0] * z[1] - x[1] * z[0]]; const l = Math.hypot(...n) || 1, flip = n[1] < 0; n = n.map((t) => (t / l) * (flip ? -1 : 1)) as V;
  const i = v.map((t) => f.sink.v(t[0], t[1], t[2], n, 2, k[0], k[1], k[2])); for (let j = 1; j + 1 < i.length; j++) f.sink.idx.push(i[0], flip ? i[j + 1] : i[j], flip ? i[j] : i[j + 1]);
}
/** A long house on four corners: front left, front right, back right, back left, under a roof whose ridge runs along. */
function hall(f: Front, c: P[], foot: number, eave: number, ridge: number, stone: string, roof: string, dress?: (w: Front, half: number, side: number) => void): void {
  const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], R = mid(c[1], c[2]), l = mid(c[0], c[3]);
  for (let i = 0; i < 4; i++) { const { w, half } = wall(f, c[i], c[(i + 1) % 4]); w.flat(-half, half, foot, eave, 0, stone); w.block(-half - 0.15, half + 0.15, eave - 0.45, eave, -0.2, 0.22, L); if (i % 2) w.tri([[-half, eave], [half, eave], [0, ridge]], 0, stone); dress?.(w, half, i); }
  const o = 0.35, out = (a: P, b: P): P => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); return [a[0] + ((a[0] - b[0]) / d) * o, a[1] + ((a[1] - b[1]) / d) * o]; }, y = eave - 0.1;
  const C = [out(c[0], c[3]), out(c[1], c[2]), out(c[2], c[1]), out(c[3], c[0])];
  face(f, [[C[0][0], y, C[0][1]], [C[1][0], y, C[1][1]], [R[0], ridge, R[1]], [l[0], ridge, l[1]]], roof); face(f, [[C[2][0], y, C[2][1]], [C[3][0], y, C[3][1]], [l[0], ridge, l[1]], [R[0], ridge, R[1]]], roof);
}
const butt = (w: Front, u: number, wide: number, y0: number, y1: number, out: number, c = L): void => { w.block(u - wide / 2, u + wide / 2, y0, y1 - out * 1.1, -0.1, out, c); w.block(u - wide / 2, u + wide / 2, y1 - out * 1.1, y1, -0.1, out * 0.45, c); face(w, [[u - wide / 2, y1 - out * 1.1, out], [u + wide / 2, y1 - out * 1.1, out], [u + wide / 2, y1 - out * 0.5, out * 0.45], [u - wide / 2, y1 - out * 0.5, out * 0.45]], MOSS); };
const pane4 = (w: Front, u: number, y: number, wide = 1, tall = 1.9): void => { w.flat(u - wide / 2 - 0.22, u + wide / 2 + 0.22, y - 0.22, y + tall + 0.25, 0.03, L); w.flat(u - wide / 2, u + wide / 2, y, y + tall, 0.05, K); w.flat(u - 0.06, u + 0.06, y, y + tall, 0.07, L); w.flat(u - wide / 2, u + wide / 2, y + tall * 0.55, y + tall * 0.55 + 0.1, 0.07, L); };
/** A crocketed pinnacle on its pier. */
function pinnacle(f: Front, u: number, w: number, y0: number, y1: number, top: number, r: number): void {
  f.block(u - r, u + r, y0, y1, w - r, w + r, S); const rise = top - y1, p = f.at(u, 0, w);
  for (let i = 0; i < 4; i++) { const g = new Front(f.sink, p[0], f.foot, p[2], f.turn + i * 90); g.gable(0, r * 1.9, y1 - 0.3, r * 1.9, r + 0.08, L); g.flat(-r * 0.45, r * 0.45, y1 - 4.2, y1 - 0.9, r + 0.03, D, r * 0.6); for (const e of [-r, r]) turned(f.sink, g.at(e, 0, r)[0], f.foot, g.at(e, 0, r)[2], [[0.2, y1 - 1], [0.2, y1 + rise * 0.14], [0, y1 + rise * 0.38]], linear(L), 4); for (let k = 1; k < 7; k++) { const t = k / 7, R = r * 0.86 * (1 - t); g.block(-0.13, 0.13, y1 + rise * t, y1 + rise * t + 0.24, R - 0.1, R + 0.2, L); } }
  turned(f.sink, p[0], f.foot, p[2], [[r * 1.15, y1], [r * 0.95, y1 + 0.25], [0.1, top - 0.5], [0.26, top - 0.35], [0, top]], linear(L), 8);
}
/** A stone bow from a pier to the wall of the choir, along a line out from the middle (u, w), from r1 in to r0. */
function flyer(f: Front, u: number, w: number, dir: P, r0: number, r1: number, y0: number, y1: number): void {
  const N = 9, t = 0.34, n: P = [-dir[1] * t, dir[0] * t], at = (r: number): P => [u + dir[0] * r, w + dir[1] * r], low = (k: number) => y0 - 2.6 + (y1 - y0 + 0.6) * Math.sin((k * Math.PI) / 2), up = (k: number) => y0 + (y1 - y0) * k;
  for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N, p = at(r1 + (r0 - r1) * a), s = at(r1 + (r0 - r1) * b);
    face(f, [[p[0] + n[0], up(a), p[1] + n[1]], [s[0] + n[0], up(b), s[1] + n[1]], [s[0] - n[0], up(b), s[1] - n[1]], [p[0] - n[0], up(a), p[1] - n[1]]], L);
    for (const e of [-1, 1]) { const { w: g, half } = e > 0 ? wall(f, [p[0] + n[0], p[1] + n[1]], [s[0] + n[0], s[1] + n[1]]) : wall(f, [s[0] - n[0], s[1] - n[1]], [p[0] - n[0], p[1] - n[1]]); const l = e > 0 ? [low(a), low(b), up(b), up(a)] : [low(b), low(a), up(a), up(b)]; g.tri([[-half, l[0]], [half, l[1]], [half, l[2]], [-half, l[3]]], 0, S); } }
}

const ROUND = [L, D, K];
function church(f: Front): void {
  // Nave: four bays are left of seven. High wall, aisle and its lean-to roof, on both sides.
  const X0 = -28.6, X1 = -6.2, mid = (X0 + X1) / 2;
  for (const i of [0, 2]) {
    const g = f.side(i), sg = i ? -1 : 1, a = Math.min(sg * X0, sg * X1), b = Math.max(sg * X0, sg * X1);
    g.flat(a, b, 0, 23.3, 4.6, S); g.flat(a, b, -3, 13.5, 8.3, S); g.block(a, b, 12.9, 13.5, 8, 8.6, L); g.block(a, b, 17.6, 18.1, 4.4, 4.85, L); g.block(a, b, 22.7, 23.3, 4.3, 5, L);
    face(g, [[a, 13.4, 8.7], [b, 13.4, 8.7], [b, 17.7, 4.6], [a, 17.7, 4.6]], SLATE); face(g, [[a, 23.2, 5.1], [b, 23.2, 5.1], [b, 28.1, 0], [a, 28.1, 0]], SLATE);
    g.row(40, a + 0.3, b - 0.3, (u) => g.block(u - 0.13, u + 0.13, 22.2, 22.7, 4.5, 4.92, D)); g.row(40, a + 0.3, b - 0.3, (u) => g.block(u - 0.13, u + 0.13, 12.45, 12.9, 8.2, 8.5, D));
    for (let j = 0; j <= 4; j++) { const u = a + ((b - a) * j) / 4, v = Math.max(a + 0.4, Math.min(b - 0.4, u)); g.block(v - 0.4, v + 0.4, 17.6, 22.7, 4.5, 4.8, L); g.block(v - 0.55, v + 0.55, -3, 12.4, 8.2, 8.75, L); }
    for (let j = 0; j < 4; j++) { const u = a + ((b - a) * (j + 0.5)) / 4; g.hole(u, 1.9, 18.8, 21.9, 4.64, ROUND); g.hole(u, 2.5, 5.2, 10.9, 8.34, ROUND); }
  }
  // West front of 1780: three doors between columns, a gable above.
  const e = f.side(3), W = -X0; // faces west
  e.flat(-8.3, 8.3, 0, 13.5, W, S); e.flat(-4.9, 4.9, 13.5, 23.3, W, S); e.tri([[-4.9, 23.3], [4.9, 23.3], [0, 28.2]], W, S); for (const s of [-1, 1]) e.tri(s < 0 ? [[-8.3, 13.5], [-4.9, 13.5], [-4.9, 17.6]] : [[4.9, 13.5], [8.3, 13.5], [4.9, 17.6]], W, S);
  for (const u of [-5.6, 0, 5.6]) e.hole(u, u ? 2 : 2.6, 0, u ? 4.6 : 5.6, W + 0.04, [L, D, "4a3526"]); for (const u of [-7.6, -3.6, -2.2, 2.2, 3.6, 7.6]) e.column(u, W + 0.45, 0, 7.6, 0.42, L); e.block(-8.5, 8.5, 7.6, 8.8, W - 0.2, W + 1, L); e.block(-8.3, 8.3, 8.8, 9.1, W - 0.2, W + 0.6, D);
  e.hole(0, 2.6, 10.6, 16.4, W + 0.04, ROUND); for (const u of [-3.8, -2.3, 2.3, 3.8]) e.column(u, W + 0.4, 9.1, 16.6, 0.36, L); e.block(-4.9, 4.9, 16.6, 17.6, W - 0.2, W + 0.8, L); e.gable(0, 9.4, 17.6, 2.3, W + 0.5, L); e.block(-5.1, 5.1, 22.8, 23.3, W - 0.2, W + 0.35, L); e.hole(0, 1.3, 20.4, 22.4, W + 0.04, ROUND);
  // Transepts.
  for (const i of [0, 2]) {
    const g = f.side(i), T = i ? 19.5 : 20.4; hall(g, [[-5.6, 4], [-5.6, T], [5.6, T], [5.6, 4]], -8, 16.7, 23.7, S, SLATE); // ridge runs out from the crossing
    g.hole(0, 4.2, 14, 21, T + 0.05, [L, D, GLASS]); g.hole(-2.4, 1.7, 5.5, 11.5, T + 0.05, ROUND); g.hole(2.4, 1.7, 5.5, 11.5, T + 0.05, ROUND); for (const u of [-5.1, 0, 5.1]) g.block(u - 0.5, u + 0.5, -8, u ? 16 : 12.4, T - 0.1, T + 0.5, L); g.block(-5.7, 5.7, 12.4, 12.9, T - 0.1, T + 0.4, L);
    if (!i) { g.body(-6.4, 15, [[1.9, -8], [1.9, 22.2], [2.2, 22.4], [2.2, 22.8]], S, 14); g.body(-6.4, 15, [[2.3, 22.7], [0, 26.2]], SLATE, 14); }
  }
  // Tower over the crossing.
  f.block(-6.2, 6.2, 0, 40, -6.2, 6.2, S);
  for (let i = 0; i < 4; i++) { const g = f.side(i), B = 6.2;
    for (const u of [-B + 0.7, B - 0.7]) g.block(u - 0.7, u + 0.7, 17, 38.6, B - 0.1, B + 0.3, L); g.block(-B - 0.3, B + 0.3, 29, 29.6, B - 0.2, B + 0.42, L); g.block(-B - 0.3, B + 0.3, 24.3, 24.7, B - 0.2, B + 0.35, L); g.block(-B - 0.45, B + 0.45, 39.3, 40, B - 0.3, B + 0.55, L); g.row(16, -B, B, (u) => g.block(u - 0.16, u + 0.16, 38.6, 39.3, B - 0.1, B + 0.42, D));
    for (const u of [-3.1, 0, 3.1]) { g.hole(u, 2.5, 31.4, 38, B + 0.02, [L, S, D, K], 1, 0.13); g.hole(u, 2.2, 25.1, 28.4, B + 0.02, [L, D], 1, 0.16); } for (const u of [-4.65, -1.55, 1.55, 4.65]) g.column(u, B + 0.2, 31.2, 35.6, 0.2, L, 7);
    const r = [[6.75, 39.9], [4.3, 44.6], [2.6, 49.6], [1.75, 55.4]]; for (let j = 0; j < 3; j++) face(g, [[-r[j][0], r[j][1], r[j][0]], [r[j][0], r[j][1], r[j][0]], [r[j + 1][0], r[j + 1][1], r[j + 1][0]], [-r[j + 1][0], r[j + 1][1], r[j + 1][0]]], SLATE);
    g.block(-0.45, 0.45, 44.8, 45.9, 3.4, 4.5, SLATE); g.gable(0, 1.2, 45.9, 0.9, 4.5, SLATE); g.flat(-0.25, 0.25, 45, 45.7, 4.52, K);
  }
  spire(f); choir(f);
}
/** Copper fleche of 1897 with the archangel on top: 157 m above the shore. */
function spire(f: Front): void {
  const c = linear(GREEN), g = linear(GOLD), at = (r: number, a: number): P => [Math.cos(a) * r, Math.sin(a) * r], spin = (u: number, w: number, l: [number, number][], k: V, n: number) => { const p = f.at(u, 0, w); turned(f.sink, p[0], f.foot, p[2], l, k, n); };
  spin(0, 0, [[1.8, 55.2], [2.9, 56.2], [2.9, 56.5], [2.6, 56.5], [1.15, 56.6], [1.15, 62.4], [1.9, 62.8], [1.75, 63.2], [1.05, 63.6], [0.78, 69], [0.42, 75], [0.14, 81]], c, 8);
  spin(0, 0, [[1.95, 62.75], [1.98, 63.05], [1.5, 63.15]], g, 8); spin(0, 0, [[0.9, 66.4], [1.1, 66.7], [0.8, 66.9]], g, 8);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8, p = at(1.75, a), s = at(2.7, a); spin(p[0], p[1], [[0.15, 56.5], [0.15, 62.8], [0.24, 63.1], [0.05, 66.2], [0.14, 66.4], [0, 66.7]], c, 5); spin(s[0], s[1], [[0.1, 56.4], [0.1, 57.9], [0.18, 58], [0, 58.6]], c, 4); for (let k = 0; k < 9; k++) { const y = 64.6 + k * 1.7, R = 1 - ((y - 63.6) / 17.4) * 0.84, t = at(R + 0.1, a); spin(t[0], t[1], [[0, y], [0.13, y + 0.15], [0, y + 0.42]], k % 3 ? c : g, 4); } }
  for (let i = 0; i < 4; i++) { const p = at(3.1, (i * Math.PI) / 2 + Math.PI / 4); spin(p[0], p[1], [[0, 56.1], [0.22, 56.3], [0, 56.7]], c, 4); }
  // Saint Michael, sword raised, wings spread, on a ball.
  f.body(0, 0, [[0.28, 80.9], [0.34, 81.2], [0.2, 81.5], [0.42, 81.6], [0.34, 82.5], [0.46, 83.2], [0.36, 83.6], [0.13, 83.75], [0.2, 84], [0.16, 84.2], [0, 84.35]], GOLD, 8);
  for (const t of [0, 2]) { const s = f.side(t); s.tri([[-0.3, 83.4], [-0.35, 82.6], [-1.15, 82.9], [-1.5, 84.3], [-0.9, 84.1]].reverse() as P[], 0.02, GOLD); s.tri([[0.3, 83.4], [0.35, 82.6], [1.15, 82.9], [1.5, 84.3], [0.9, 84.1]] as P[], 0.02, GOLD); const u = t ? -0.42 : 0.42; s.flat(u - 0.06, u + 0.06, 83.4, 85.6, 0.05, GOLD); }
}
const C0 = 16.5;
function choir(f: Front): void {
  // High vessel: two straight bays and a seven-sided end; then the walk round it and the chapels, one step lower each.
  const ring = (r: number, n: number): P[] => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI / 2 - (i / n) * Math.PI; return [C0 + Math.cos(a) * r, Math.sin(a) * r]; });
  const shape = (r: number, n: number, from: number): P[] => [[from, r], ...(ring(r, n)), [from, -r]];
  const walls = (pts: P[], y0: number, y1: number, d: (w: Front, half: number, i: number) => void) => pts.slice(1).forEach((p, i) => { const { w, half } = wall(f, pts[i], p); w.flat(-half, half, y0, y1, 0, S); d(w, half, i); });
  const split = (pts: P[]): P[] => [pts[0], [(pts[0][0] + pts[1][0]) / 2, pts[0][1]], ...pts.slice(1, -1), [(pts[0][0] + pts[1][0]) / 2, -pts[0][1]], pts[pts.length - 1]];
  const rail = (w: Front, h: number, y: number) => { w.block(-h, h, y - 0.45, y, -0.3, 0.35, L); w.block(-h, h, y + 0.9, y + 1.05, 0, 0.22, L); w.row(Math.max(3, Math.round(h * 3.4)), -h + 0.1, h - 0.1, (u) => w.block(u - 0.07, u + 0.07, y, y + 0.9, 0.05, 0.17, L)); };
  const tracery = (w: Front, h: number, y0: number, y1: number) => { const r = Math.min(h - 0.55, 1.75); w.hole(0, r * 2 + 0.5, y0 - 0.2, y1 + 0.3, 0.02, [L, D], 1.35, 0.08); w.hole(0, r * 2 - 0.1, y0, y1, 0.07, [GLASS], 1.35); for (const u of [-0.5, 0, 0.5]) w.flat(u * r - 0.07, u * r + 0.07, y0, y1 - r * 1.5, 0.11, L); w.rose(0, y1 - r * 1.15, r * 0.34, 0.09, L, GLASS, 6); w.flat(-r + 0.1, r - 0.1, y0 + (y1 - y0) * 0.3, y0 + (y1 - y0) * 0.3 + 0.14, 0.11, L); };
  const high = split(shape(4.6, 7, 6.2)), walk = split(shape(9.3, 7, 6.2)), out = split(shape(13.2, 7, 6.2));
  walls(high, 12, 31.4, (w, h) => { tracery(w, h, 20.6, 30.3); w.row(3, -h * 0.6, h * 0.6, (u) => w.hole(u, h * 0.5, 15.9, 19.2, 0.02, [L, D, K], 1.3)); w.block(-h, h, 19.6, 20, 0, 0.3, L); rail(w, h, 31.4); });
  walls(walk, 8, 15.4, (w, h) => { rail(w, h, 15.4); });
  walls(out, LOW + 12, 12.6, (w, h) => { tracery(w, h, 3.6, 11.3); w.hole(0, 1.5, -7, -3, 0.03, ROUND, 1.2); w.block(-h, h, 2.4, 2.9, 0, 0.3, L); rail(w, h, 12.6); });
  const roof = (a: P[], b: P[], y0: number, y1: number, c: string) => { for (let i = 0; i + 1 < a.length; i++) face(f, [[a[i][0], y0, a[i][1]], [a[i + 1][0], y0, a[i + 1][1]], [b[i + 1][0], y1, b[i + 1][1]], [b[i][0], y1, b[i][1]]], c); };
  roof(out, walk, 12.5, 13.6, MOSS); roof(walk, high, 15.3, 16.2, MOSS); roof(high, high.map(([u]): P => [Math.min(u, C0), 0]), 31.5, 37.2, SLATE);
  // Piers, double bows and pinnacles.
  const piers: [number, number, P, number, number][] = [];
  for (const s of [-1, 1]) { for (const u of [9.6, 15.9]) piers.push([u, 0, [0, s], 23, 32.5]); for (const [a, t] of [[67.5, 37.4], [37.5, 32.2], [12.5, 32.2]]) piers.push([C0, 0, [Math.cos((a * Math.PI) / 180), (s * Math.sin((a * Math.PI) / 180))], t > 35 ? 27 : 23, t]); }
  for (const [u, w, d, y, t] of piers) { const r = 13.9, m = 9.2; pinnacle(f, u + d[0] * r, w + d[1] * r, LOW + 12, y, t, t > 35 ? 1.05 : 0.82); pinnacle(f, u + d[0] * m, w + d[1] * m, 12, 23.5, 29.5, 0.55); flyer(f, u, w, d, 4.7, m, 23, 29); flyer(f, u, w, d, m, r - 0.5, 19, 22.2); flyer(f, u, w, d, 4.7, m, 17.4, 21.6); }
}

// Below and around the church.
const PLATFORM: P[] = ([[-33.5, -14.5], [-50.1, -20.1], [-47.7, -25.6], [-39.8, -30.3], [-41, -37.4], [-63.1, -33.1], [-70.2, -33.5], [-71.4, -28], [-70.2, -23.6], [-73, -14.9], [-65.1, -7.8], [-67.9, 1.2], [-64.3, 5.2], [-61.1, 8.4], [-44.2, 11.5], [-39.4, 2.8]] as P[]).map(q);
const LOGIS: P[][] = ([[[-13.8, -32.7], [-4, -30.6], [-5.6, -23.4], [-14.2, -25]], [[-4, -29.6], [2.9, -28.2], [2.4, -21.2], [-4.9, -22.8]], [[2.9, -28.2], [15, -21.9], [10.2, -15.8], [2.4, -21.2]], [[16.8, -25.5], [29.2, -16.1], [22.2, -7.4], [11.6, -16]]] as P[][]).map((l) => l.map(q));
const WEST: P[] = ([[-43.4, -28.8], [-27.2, -28.9], [-31, -17], [-42.6, -21.6]] as P[]).map(q);
const ARCADE: P[] = ([[-27.2, -28.6], [-13.8, -28.2]] as P[]).map(q);
const CLOISTER: P[] = ([[-38.3, 15.1], [-9.4, 23.3], [-12.9, 44.6], [-39.4, 40.2]] as P[]).map(q);
const REFECTORY: P[] = ([[-7.1, 21], [24.1, 27], [28.1, 48.6], [-11, 43.4]] as P[]).map(q);
function below(f: Front): void {
  // West platform: retaining walls and parapet.
  PLATFORM.forEach((p, i) => { const n = PLATFORM[(i + 1) % PLATFORM.length], { w, half } = wall(f, n, p); if (i === PLATFORM.length - 1) return; w.flat(-half, half, LOW, 1, 0, S); w.block(-half, half, -0.1, 1, -0.5, 0, L); if (half > 3 && i > 2) { for (let u = -half + 1; u < half - 0.5; u += 4.6) butt(w, u, 1.4, LOW, -4, 1.6, S); for (let u = -half + 3.3; u < half - 2; u += 4.6) { w.hole(u, 3.4, -10.5, -1.6, 0.02, [L, S, D], 1, 0.07); w.hole(u, 1.3, -6.6, -3.8, 0.1, [L, K]); w.hole(u, 1.1, -15, -12.4, 0.03, [D, K]); } } });
  const c = PLATFORM.reduce((a, p) => [a[0] + p[0] / PLATFORM.length, a[1] + p[1] / PLATFORM.length], [0, 0]); PLATFORM.forEach((p, i) => { const n = PLATFORM[(i + 1) % PLATFORM.length]; face(f, [[c[0], 0.05, c[1]], [p[0], 0.05, p[1]], [n[0], 0.05, n[1]]], "9c9484"); });
  // Ruined west lodging, the arcade with the old hoist, and the abbot's lodgings.
  hall(f, WEST, LOW, 9.2, 11.6, S, MOSS, (w, h, i) => { if (i !== 0) return; for (const u of [-5.5, -2, 2.5, 5.5]) { pane4(w, u, 5.6, 0.9, 1.7); pane4(w, u, 1.4, 1, 2); w.hole(u, 1.5, -9, -4.4, 0.03, ROUND); } for (const u of [-h + 0.5, 0.3, h - 0.5]) butt(w, u, 1.3, LOW, 2, 1, S); });
  { const { w, half: h } = wall(f, ARCADE[0], ARCADE[1]); w.flat(-h, h, LOW, 5.3, 0, S); w.block(-h, h, 4.7, 5.3, -0.8, 0.25, L); const x = (i: number) => -h + ((i + 0.5) * 2 * h) / 3; for (let i = 0; i < 3; i++) w.hole(x(i), 4, LOW + 14, 3.2, 0.03, [L, D], i ? 1.25 : 1, 0.06); w.flat(x(0) - 0.2, x(0) + 1.3, -7.5, -2.6, 0.1, K); w.block(-h - 0.4, -h + 0.5, LOW, 5.3, 0, 0.7, L);
    // The ramp on which a treadwheel drew up goods.
    const a = x(0) + 0.5; for (const e of [-0.9, 0.9]) face(w, [[a + e - 0.28, -7.5, 0.1], [a + e + 0.28, -7.5, 0.1], [a + e + 0.28, -34, 15], [a + e - 0.28, -34, 15]], L); face(w, [[a - 0.7, -7.9, 0.1], [a + 0.7, -7.9, 0.1], [a + 0.7, -34.4, 15], [a - 0.7, -34.4, 15]], D); w.flat(a - 1.2, a + 1.2, -9.5, -7.6, 0.4, L); }
  LOGIS.forEach((b, j) => hall(f, b, LOW, [8.4, 7.9, 7.9, 7.6][j], [13, 12.8, 13, 12.9][j], S, SLATE, (w, h, i) => {
    if (i === 2 || (i === 1 && j !== 3) || (i === 3 && j && j < 3)) return; const n = Math.max(1, Math.round(h / 1.9));
    for (let k = 0; k < n; k++) { const u = -h + ((k + 0.5) * 2 * h) / n; pane4(w, u, 4.9, 1.1, 1.7); if ((k + j) % 2 === 0) { pane4(w, u + 0.3, 0.2, 0.8, 1.8); } pane4(w, u - 0.4, -5.6, 0.7, 1.5); if (k % 2) pane4(w, u, -11, 0.6, 1.2); }
    if (i === 0) { const m = j === 3 ? 4 : j === 2 ? 3 : 2; for (let k = 0; k < m; k++) { const u = -h + 0.7 + (k * (2 * h - 1.4)) / (m - 1); butt(w, u, 1.3, LOW, j === 3 ? 2.4 : j ? 0.5 : -6, j === 3 ? 1.5 : 1, S); } if (j === 3) for (let k = 0; k < 3; k++) { const u = -h + 0.7 + ((k + 0.5) * (2 * h - 1.4)) / 3; w.hole(u, 3.2, -6, 3.4, 0.02, [L, D], 1.3, 0.05); w.hole(u, 1, -1.5, 1.6, 0.1, [L, K], 1.3); } if (j === 1 || j === 2) w.row(Math.round(h * 2.2), -h, h, (u) => w.block(u - 0.15, u + 0.15, 3.5, 4.1, 0, 0.35, L)); }
  }));
  { const [u, w] = q([-4, -30.2]); f.body(u, w, [[0.3, -9.5], [1.5, -7], [1.5, 8.8], [1.75, 9.1]], S, 12); f.body(u, w, [[1.85, 9], [0, 12]], SLATE, 12); } for (const [e, n, y] of [[-12.4, -27.5, 14.8], [12.6, -19, 14.4], [26.6, -13.4, 13.4]]) { const [u, w] = q([e, n]); f.block(u - 0.5, u + 0.5, 8, y, w - 0.5, w + 0.5, L); }
  // The Merveille: cellar, knights' hall and cloister; almonry, guest hall and refectory. Buttresses stand the full height of the north side.
  CLOISTER.forEach((p, i) => { const n = CLOISTER[(i + 1) % 4], { w, half: h } = wall(f, p, n); w.flat(-h, h, LOW, 4, 0, S); w.block(-h, h, 3.5, 4, -0.3, 0.3, L); if (i === 2 || i === 3) { const m = i === 2 ? 5 : 4; for (let k = 0; k <= m; k++) butt(w, -h + 0.8 + (k * (2 * h - 1.6)) / m, 1.7, LOW, k % 2 && i === 2 ? -4 : -0.5, 2); for (let k = 0; k < m; k++) { const u = -h + 0.8 + ((k + 0.5) * (2 * h - 1.6)) / m; w.hole(u, 2.2, -12.5, -5, 0.03, ROUND, 1.2); w.hole(u, 1.3, -24, -18.5, 0.03, ROUND, 1.3); w.row(3, u - 1.3, u + 1.3, (v) => w.hole(v, 0.8, 0.8, 2.9, 0.03, [L, K], 1.3)); } } });
  {
    // Cloister: double rows of slim shafts round a garden, under lean-to roofs of slate.
    const cx = CLOISTER.reduce((a, p) => a + p[0], 0) / 4, cw = CLOISTER.reduce((a, p) => a + p[1], 0) / 4, inn = (p: P): P => { const du = cx - p[0], dw = cw - p[1], l = Math.hypot(du, dw), k = 5.6 / l; return [p[0] + du * k, p[1] + dw * k]; }, I = CLOISTER.map(inn);
    face(f, CLOISTER.map(([u, w]) => [u, 0.04, w]), "9c9484"); face(f, I.map(([u, w]) => [u, 0.1, w]), "6f8a4a");
    CLOISTER.forEach((p, i) => { const n = (i + 1) % 4; face(f, [[p[0], 5.6, p[1]], [CLOISTER[n][0], 5.6, CLOISTER[n][1]], [I[n][0], 3.2, I[n][1]], [I[i][0], 3.2, I[i][1]]], SLATE); const { w, half: h } = wall(f, I[n], I[i]), m = Math.round(h * 1.7); w.block(-h, h, 2.5, 3.3, -0.35, 0.1, L); w.block(-h, h, 0, 0.55, -0.35, 0.1, L); for (let k = 0; k <= m; k++) { const u = -h + (k * 2 * h) / m; w.column(u, k % 2 ? 0 : -0.25, 0.55, 2.2, 0.08, k % 2 ? "8c5b4b" : L, 6); if (k < m) w.tri([[u, 2.55], [u, 2.1], [u + h / m, 2.55]], 0.06, L); } });
  }
  hall(f, REFECTORY, LOW, 9.4, 17.5, S, SLATE, (w, h, i) => {
    if (i === 2) { for (let k = 0; k <= 6; k++) butt(w, -h + 0.9 + (k * (2 * h - 1.8)) / 6, 1.8, LOW, k % 3 ? -3.5 : 1, 2.2); w.row(26, -h + 2, h - 2, (u) => w.hole(u, 0.85, 1.6, 7.6, 0.03, [L, K], 1)); for (let k = 0; k < 6; k++) { const u = -h + 0.9 + ((k + 0.5) * (2 * h - 1.8)) / 6; for (const e of [-0.95, 0.95]) w.hole(u + e, 1.3, -13, -4.6, 0.03, ROUND, 1.25); w.hole(u, 1.1, -25, -19.5, 0.03, ROUND, 1.2); } w.block(-h, h, 0.3, 0.8, 0, 0.3, L); }
    if (i === 1) { for (const u of [-3.2, 0, 3.2]) w.hole(u, 1.9, 1.6, 9.4, 0.03, ROUND, 1.25); w.hole(0, 1.7, 11.4, 14.2, 0.03, ROUND, 1.25); for (const u of [-5, 0, 5]) w.hole(u, 1.4, -13, -6, 0.03, ROUND, 1.25); for (const u of [-h + 0.9, h - 0.9]) butt(w, u, 1.8, LOW, 1, 2); }
    if (i === 3) w.hole(0, 2, 10.5, 14.4, 0.03, ROUND, 1.25);
  });
  { const [u, w] = q([26.6, 50.2]); f.body(u, w, [[1.9, LOW], [1.9, 10.6], [2.2, 10.9], [2.2, 11.4]], S, 8); f.body(u, w, [[2.3, 11.3], [0, 17]], L, 8); }
}
export function michel(f: Front): void { below(f); church(f); }
export const MICHEL_STOPS = (): Stop[] => {
  const loop = (l: P[], top: number, skip = -1): Stop[] => l.flatMap((p, i): Stop[] => (i === skip ? [] : [[p[0], p[1], l[(i + 1) % l.length][0], l[(i + 1) % l.length][1], 0.15, top]]));
  const choir: P[] = [[6.2, 13.2], ...Array.from({ length: 8 }, (_, i): P => { const a = Math.PI / 2 - (i / 7) * Math.PI; return [C0 + Math.cos(a) * 13.2, Math.sin(a) * 13.2]; }), [6.2, -13.2]];
  return [...loop(PLATFORM, 1, PLATFORM.length - 1), ...LOGIS.flatMap((l) => loop(l, 8)), ...loop(WEST, 9), [ARCADE[0][0], ARCADE[0][1], ARCADE[1][0], ARCADE[1][1], 0.3, 5.3], ...loop(CLOISTER, 4), ...loop(REFECTORY, 9),
    ...loop([[-28.6, -8.3], [-28.6, 8.3], [-6, 8.3], [-6, 20.4], [5.6, 20.4], [5.6, 13.2], ...choir.slice(1, -1), [5.6, -13.2], [5.6, -19.5], [-5.6, -19.5], [-5.6, -8.3]], 13)];
};
/** The platform before the west door lies level, where the survey rounds off its edge. */
export const MICHEL_FLOORS: [number, number, number, number, number, number][] = [[-62, -28.6, -6, 8, 0.05, 0.05], [-60, -47, 8, 16, 0.05, 0.05], [-56, -28.6, -17, -6, 0.05, 0.05]];
