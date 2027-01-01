import { MORE, port } from "./fronts2";
import { floorsOf, stopsOf, WHOLE } from "./fronts3";
import { FRONTS } from "./frontlist";
import type { House } from "./place";
import type { Level } from "./terrace";
import { linear, pane, turned, type Sink, type V } from "./sculpt";

/** Carved fronts of famous churches, set before the plain walls the map gives. Widths and heights are published or mapped; the finer divisions follow photographs by eye.
 *  u runs along the front from its middle, y up, w out toward the visitor. */
type Draw = (f: Front) => void;
export class Front {
  readonly N: V; private L: V; private R: V; private ca: number; private sa: number;
  constructor(private m: Sink, private x: number, private y: number, private z: number, readonly turn: number) { const a = (turn * Math.PI) / 180; this.ca = Math.cos(a); this.sa = Math.sin(a); this.N = [-this.sa, 0, this.ca]; this.L = [-this.ca, 0, -this.sa]; this.R = [this.ca, 0, this.sa]; }
  at(u: number, y: number, w: number): V { return [this.x + u * this.ca - w * this.sa, this.y + y, this.z + u * this.sa + w * this.ca]; }
  get sink(): Sink { return this.m; }
  get foot(): number { return this.y; }
  /** The same middle seen a number of quarter turns further round, to the right. */
  side(quarters: number): Front { return new Front(this.m, this.x, this.y, this.z, this.turn - quarters * 90); }
  shift(u: number): Front { const p = this.at(u, 0, 0); return new Front(this.m, p[0], p[1], p[2], this.turn); }
  on(m: Sink): Front { return new Front(m, this.x, this.y, this.z, this.turn); }
  flat(u0: number, u1: number, y0: number, y1: number, w: number, c: string, arch = 0): void { pane(this.m, (u, y) => this.at(u, y, w), this.N, u0, u1, y0, y1, linear(c), arch); }
  block(u0: number, u1: number, y0: number, y1: number, w0: number, w1: number, c: string): void {
    const k = linear(c); pane(this.m, (u, y) => this.at(u, y, w1), this.N, u0, u1, y0, y1, k); pane(this.m, (w, y) => this.at(u0, y, w), this.L, w0, w1, y0, y1, k); pane(this.m, (w, y) => this.at(u1, y, w), this.R, w0, w1, y0, y1, k);
    pane(this.m, (u, w) => this.at(u, y1, w), [0, 1, 0], u0, u1, w0, w1, k); pane(this.m, (u, w) => this.at(u, y0, w), [0, -1, 0], u0, u1, w0, w1, k);
  }
  /** A small pediment, solid, seen from in front and from below. */
  gable(u: number, wide: number, y: number, rise: number, out: number, c: string): void { const k = linear(c), h = wide / 2, sl = Math.hypot(h, rise); this.tri([[u - h, y], [u + h, y], [u, y + rise]], out, c); for (const s of [-1, 1]) { const n = s * (rise / sl), a = this.N, N: V = [-a[2] * -n, h / sl, a[0] * -n], v = [this.at(u + s * h, y, 0), this.at(u + s * h, y, out), this.at(u, y + rise, out), this.at(u, y + rise, 0)].map((p) => this.m.v(p[0], p[1], p[2], N, 2, k[0], k[1], k[2])); if (s > 0) this.m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); else this.m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); } }
  /** A doorway or window: rings that step back from light to dark. `y1` is the crown, `point` how pointed (1 round). */
  hole(u: number, wide: number, y0: number, y1: number, w: number, rings: string[], point = 1, step = 0.09): void { rings.forEach((c, i) => { const k = 1 - i * step, r = (wide / 2) * k, rise = r * point, top = y0 + (y1 - y0) * (1 - i * step * 0.55); this.flat(u - r, u + r, y0, top - rise, w + i * 0.02, c, rise); }); }
  disc(u: number, y: number, r: number, w: number, c: string, n = 28): void { const k = linear(c), o = this.at(u, y, w), a = this.m.v(o[0], o[1], o[2], this.N, 2, k[0], k[1], k[2]), v = Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2, p = this.at(u + Math.cos(t) * r, y + Math.sin(t) * r, w); return this.m.v(p[0], p[1], p[2], this.N, 2, k[0], k[1], k[2]); }); v.forEach((p, i) => this.m.idx.push(a, p, v[(i + 1) % n])); }
  /** A wheel window: frame, glass and stone spokes. */
  rose(u: number, y: number, r: number, w: number, stone: string, glass: string, spokes = 12): void {
    this.disc(u, y, r * 1.18, w, stone); this.disc(u, y, r, w + 0.03, glass);
    for (let i = 0; i < spokes; i++) { const t = (i / spokes) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), h = r * 0.035; this.tri([[u + c * r * 0.2 - s * h, y + s * r * 0.2 + c * h], [u + c * r * 0.2 + s * h, y + s * r * 0.2 - c * h], [u + c * r + s * h, y + s * r - c * h], [u + c * r - s * h, y + s * r + c * h]], w + 0.06, stone); }
    this.disc(u, y, r * 0.24, w + 0.07, stone, 14); this.disc(u, y, r * 0.15, w + 0.09, glass, 12);
  }
  tri(p: [number, number][], w: number, c: string): void { const k = linear(c), v = p.map(([u, y]) => { const q = this.at(u, y, w); return this.m.v(q[0], q[1], q[2], this.N, 2, k[0], k[1], k[2]); }); let a = 0; p.forEach(([x, y], i) => { const q = p[(i + 1) % p.length]; a += x * q[1] - q[0] * y; }); for (let i = 1; i + 1 < v.length; i++) if (a > 0) this.m.idx.push(v[0], v[i], v[i + 1]); else this.m.idx.push(v[0], v[i + 1], v[i]); }
  column(u: number, w: number, y0: number, y1: number, r: number, c: string, n = 10): void { const p = this.at(u, 0, w); turned(this.m, p[0], this.y, p[2], [[r * 1.4, y0], [r * 1.3, y0 + r], [r, y0 + r * 1.4], [r * 0.87, y1 - r * 2.4], [r * 1.4, y1 - r * 0.4], [r * 1.4, y1]], linear(c), n); }
  body(u: number, w: number, list: [number, number][], c: string, n = 24): void { const p = this.at(u, 0, w); turned(this.m, p[0], this.y, p[2], list, linear(c), n); }
  statue(u: number, y: number, w: number, h: number, c: string): void { this.body(u, w, [[h * 0.17, y], [h * 0.15, y + h * 0.35], [h * 0.19, y + h * 0.64], [h * 0.06, y + h * 0.8], [h * 0.08, y + h * 0.92], [0, y + h]], c, 7); }
  row(n: number, from: number, to: number, f: (u: number, i: number) => void): void { for (let i = 0; i < n; i++) f(from + ((to - from) * i) / Math.max(1, n - 1), i); }
}

const NOTRE: Draw = (f) => {
  const s = "d6cbb4", l = "e0d6c1", d = "a3967e", k = "3a332d", g = "39455c";
  f.block(-21.7, 21.7, -2, 43, -5, 0, s);
  for (const u of [-21.4, -7.5, 7.5, 21.4]) { f.block(u - 1.3, u + 1.3, -2, 15.6, 0, 1.5, l); f.block(u - 1.2, u + 1.2, 15.6, 43, 0, 0.9, l); f.hole(u, 1.3, 8, 12.5, 1.52, [d, k], 1.6); }
  for (const [u, w, h] of [[0, 9.4, 14.2], [-14.4, 8.6, 13], [14.4, 8.6, 13]]) { f.hole(u, w, 0, h, 0.03, [l, d, s, d, s, d, "8e826c"], 1.45); f.flat(u - w * 0.2, u - 0.15, 0, 5.4, 0.2, "5b3a28"); f.flat(u + 0.15, u + w * 0.2, 0, 5.4, 0.2, "5b3a28"); }
  // The gallery of kings, 28 of them.
  f.block(-21.7, 21.7, 15.7, 16.3, 0, 1.2, l); f.flat(-20.2, 20.2, 16.3, 20, 0.05, d); f.row(29, -20.4, 20.4, (u) => f.column(u, 0.5, 16.3, 19.8, 0.13, l, 6)); f.row(28, -19.7, 19.7, (u) => f.statue(u, 16.4, 0.45, 3.1, l)); f.block(-21.7, 21.7, 19.8, 20.8, 0, 1.2, l); f.row(40, -21, 21, (u) => f.block(u - 0.12, u + 0.12, 20.8, 21.9, 0.9, 1.1, l)); f.block(-21.7, 21.7, 21.9, 22.1, 0.85, 1.15, l);
  f.rose(0, 29.6, 4.9, 0.04, l, g, 12); f.rose(0, 29.6, 2.4, 0.12, l, g, 12);
  for (const s2 of [-14.4, 14.4]) { f.hole(s2, 9.6, 22.6, 35.4, 0.03, [l, s], 1.1); for (const o of [-2.05, 2.05]) f.hole(s2 + o, 3.3, 22.8, 31.6, 0.1, [d, k], 1.5); f.disc(s2, 32.4, 1, 0.12, k, 14); }
  // The open arcade that ties the towers together, and its balustrade.
  f.block(-21.7, 21.7, 36, 36.7, 0, 0.9, l); f.flat(-21.5, 21.5, 36.7, 42.2, 0.04, k); f.row(41, -21.3, 21.3, (u) => f.column(u, 0.45, 36.7, 41, 0.14, l, 6)); f.row(20, -20.2, 20.2, (u) => f.disc(u, 41.1, 0.35, 0.5, l, 8)); f.block(-21.7, 21.7, 41.3, 42.3, 0, 0.7, l); f.block(-22, 22, 42.3, 43, 0, 1.3, l); f.row(44, -21.6, 21.6, (u) => f.block(u - 0.12, u + 0.12, 43, 44.2, 0.9, 1.1, l)); f.block(-22, 22, 44.2, 44.5, 0.85, 1.15, l);
  for (const c of [-15.1, 16]) { for (const o of [-2.9, 2.9]) f.hole(c + o, 3.7, 46.5, 64.5, -3.2, [l, d, k], 1.4); for (const o of [-7, 0, 7]) f.block(c + o - 0.8, c + o + 0.8, 44, 66.5, -3.4, -2.4, l); f.block(c - 8, c + 8, 66.5, 67.5, -3.4, -2.2, l); f.row(17, c - 7.6, c + 7.6, (u) => f.block(u - 0.12, u + 0.12, 67.5, 69.6, -2.6, -2.4, l)); f.block(c - 8, c + 8, 69.6, 69.9, -2.7, -2.3, l); }
};
const PETER: Draw = (f) => {
  const s = "dccfb4", l = "e8dcc4", d = "b3a387", k = "3b342c", m = "cdbb9c";
  f.block(-28, 28, -1, 30, -3, -1.3, s); for (const q of [-1, 1]) f.block(Math.min(q * 28, q * 57), Math.max(q * 28, q * 57), -1, 45.5, -3, 0.25, s);
  // Pilasters and half columns 27 m tall carry one great beam with the pope's name.
  for (const u of [-55, -45.5, -33, -29.6, 29.6, 33, 45.5, 55]) { f.block(u - 1.5, u + 1.5, 0, 3, 0.2, 0.9, l); f.block(u - 1.3, u + 1.3, 3, 27.5, 0.2, 0.75, l); f.block(u - 1.6, u + 1.6, 27.5, 30, 0.2, 1, l); }
  f.block(-57.3, 57.3, 30, 31.4, -1, 1.5, l); f.flat(-28, 28, 31.4, 33.8, 1.35, m); f.row(46, -26, 26, (u) => f.block(u - 0.28, u + 0.28, 32, 33.2, 1.35, 1.42, "6b5a42")); f.block(-57.3, 57.3, 31.4, 33.8, -1, 1.3, l); f.block(-57.6, 57.6, 33.8, 35, -1, 2.3, l);
  f.tri([[-15.5, 35], [15.5, 35], [0, 41.6]], 2.1, m); for (const q of [-1, 1]) f.tri([[q * 16.3, 35], [q * 15.2, 35], [0, 41.4], [0, 42.4]], 2.3, l); f.disc(0, 37.4, 1.6, 2.2, l, 16);
  // Doors and the loggias above them.
  for (const [u, w, h] of [[0, 6.6, 12.8], [-8.6, 4, 10], [8.6, 4, 10], [-22, 5.4, 12.8], [22, 5.4, 12.8]]) { f.flat(u - w / 2 - 0.6, u + w / 2 + 0.6, 0, h + 0.7, -1.25, l); f.flat(u - w / 2, u + w / 2, 0, h, -1.2, k); f.block(u - w / 2 - 0.9, u + w / 2 + 0.9, 14.6, 15.2, -1.3, 0, l); f.flat(u - w / 2 - 0.4, u + w / 2 + 0.4, 15.2, 24.6, -1.25, l); f.flat(u - w / 2 + 0.3, u + w / 2 - 0.3, 15.8, 22, -1.2, k, w / 2 - 0.4); f.tri([[u - w / 2 - 0.9, 25], [u + w / 2 + 0.9, 25], [u, 27.2]], -1.1, l); }
  for (const u of [-39.2, 39.2]) { f.flat(u - 2.4, u + 2.4, 3, 12, 0.3, d); f.flat(u - 2.6, u + 2.6, 15.4, 24, 0.3, l); f.flat(u - 2, u + 2, 15.8, 22, 0.35, k, 1.9); } for (const u of [-50.3, 50.3]) { f.hole(u, 7, 0, 14, 0.3, [l, d, k]); f.flat(u - 2.3, u + 2.3, 16, 23, 0.3, k); }
  // The attic, a balustrade, and thirteen statues: Christ among John the Baptist and the apostles.
  f.block(-57, 57, 35, 44, -1, 0.4, s); for (const u of [-50, -39, -31, -22.5, 22.5, 31, 39, 50]) { f.flat(u - 1.9, u + 1.9, 36.6, 41.4, 0.5, l); f.flat(u - 1.3, u + 1.3, 37.2, 40.8, 0.55, k); } f.block(-57.5, 57.5, 44, 45, -1, 1.2, l); f.block(-57.2, 57.2, 45, 46.4, 0, 0.6, l);
  f.row(13, -46, 46, (u, i) => f.statue(u, 46.4, 0.3, i === 6 ? 6.4 : 5.7, l)); for (const u of [-51.5, 51.5]) { f.block(u - 3.2, u + 3.2, 45, 52, -0.4, 0.8, l); f.disc(u, 48.6, 2.4, 0.9, "efe8d6", 24); f.disc(u, 48.6, 0.35, 0.95, k, 8); }
};
const iwan = (f: Front, u: number, w: number, y0: number, y1: number, c: string, out: number) => { f.flat(u - w / 2 - 0.7, u + w / 2 + 0.7, y0, y1 + 1.3, out, "b9b4aa"); f.flat(u - w / 2 - 0.45, u + w / 2 + 0.45, y0, y1 + 1, out + 0.03, "f4f1ea"); f.hole(u, w, y0, y1, out + 0.06, ["d9d4ca", "a9a49b", c], 1.15, 0.07); };
const TAJ_FACE: Draw = (f) => {
  f.block(-10.4, 10.4, 0, 33, -2, 1.1, "f4f1ea"); f.flat(-9.4, 9.4, 1, 32, 1.13, "8f8c86"); f.flat(-8.7, 8.7, 1, 31.3, 1.16, "f4f1ea"); iwan(f, 0, 13.4, 0.5, 25.4, "8a857d", 1.2); f.flat(-2.6, 2.6, 0.5, 8.4, 1.5, "f0ece4", 2.6); f.flat(-1.7, 1.7, 0.5, 7, 1.55, "4b4640", 1.7); f.flat(-2, 2, 13, 19, 1.5, "5d574f", 2);
  for (const u of [-15.6, 15.6]) { iwan(f, u, 6.2, 1, 12.4, "8a857d", 0.1); iwan(f, u, 6.2, 16.2, 27.4, "8a857d", 0.1); } f.block(-21, 21, 29.4, 30.8, -1, 0.35, "f4f1ea");
  for (const u of [-10.4, 10.4]) f.body(u, 1, [[0.45, 0], [0.4, 33], [0.6, 33.4], [0.5, 35.6], [0.05, 37.4], [0, 38]], "f4f1ea", 8);
};
const TAJ_CORNER: Draw = (f) => { iwan(f, 0, 6, 1, 12.4, "8a857d", 0.1); iwan(f, 0, 6, 16.2, 27.4, "8a857d", 0.1); f.block(-5, 5, 29.4, 30.8, -1, 0.3, "f4f1ea"); };
/** The great dome swells out above its drum and draws in to a lotus and a finial, 73 m above the river terrace's foot. */
const TAJ_DOME: Draw = (f) => f.body(0, 0, [[16.2, 30], [16.2, 40], [16.7, 40.4], [16.7, 41.2], [16.3, 41.6], [17.3, 44.5], [17.7, 47.5], [17.3, 50.6], [16.1, 53.6], [14, 56.6], [11, 59.4], [7.4, 61.8], [4.2, 63.4], [2.4, 64.4], [2.8, 64.8], [1.1, 65.6], [0.5, 66.2], [0.9, 67.2], [0.35, 68.2], [0.6, 69.2], [0.12, 70.4], [0, 73]], "f6f3ec", 40);
const FIORE: Draw = (f) => {
  const s = "e9e4d8", g = "5f7567", p = "c79f8c", k = "3a342f", d = "cfc8b8";
  f.block(-21.4, 21.4, -1, 31, -3, 0, s); f.block(-9.4, 9.4, 31, 46, -3, 0, s); f.tri([[-10.4, 46], [10.4, 46], [0, 50]], 0.1, s); f.tri([[-6, 46.5], [6, 46.5], [0, 49]], 0.15, "6d86a0");
  const panel = (u0: number, u1: number, y0: number, y1: number) => { f.flat(u0, u1, y0, y1, 0.04, g); f.flat(u0 + 0.22, u1 - 0.22, y0 + 0.22, y1 - 0.22, 0.06, s); f.flat(u0 + 0.7, u1 - 0.7, y0 + 0.7, y1 - 0.7, 0.08, p); f.flat(u0 + 0.9, u1 - 0.9, y0 + 0.9, y1 - 0.9, 0.1, s); };
  for (const [a, b] of [[-19.4, -18.2], [-11.8, -10.8], [-7.6, -5.2], [5.2, 7.6], [10.8, 11.8], [18.2, 19.4]]) for (const y of [1.5, 5.4, 9.3]) panel(a - 0.3, b + 0.3, y, y + 3.5);
  for (const u of [-20.6, -9.1, 9.1, 20.6]) { f.block(u - 1.15, u + 1.15, -1, Math.abs(u) > 15 ? 34 : 48, 0, 1.4, s); for (let y = 1; y < (Math.abs(u) > 15 ? 30 : 44); y += 4.2) { f.flat(u - 0.8, u + 0.8, y, y + 3.6, 1.43, g); f.flat(u - 0.6, u + 0.6, y + 0.2, y + 3.4, 1.46, y > 14 && y < 26 ? p : s); } f.body(u, 0.7, [[1.2, Math.abs(u) > 15 ? 34 : 48], [0.9, Math.abs(u) > 15 ? 37 : 51], [0, Math.abs(u) > 15 ? 41 : 55]], s, 8); }
  for (const [u, w, h] of [[0, 7.4, 11.6], [-14.8, 5.6, 9.4], [14.8, 5.6, 9.4]]) { f.tri([[u - w * 0.72, h - 1.6], [u + w * 0.72, h - 1.6], [u, h + 5.4]], 0.16, d); f.tri([[u - w * 0.52, h - 1], [u + w * 0.52, h - 1], [u, h + 3.9]], 0.18, g); f.hole(u, w, 0, h, 0.2, [s, d, p, d, "8b7f6d"], 1.2); f.flat(u - w * 0.27, u + w * 0.27, 0, h * 0.52, 0.34, "5d4a34"); }
  // Twelve apostles with Mary in the middle, above the doors, then the wheel windows.
  f.block(-21.4, 21.4, 18, 18.8, 0, 0.8, s); f.flat(-19.4, 19.4, 18.8, 22.6, 0.05, g); f.row(13, -18.3, 18.3, (u) => { f.flat(u - 0.95, u + 0.95, 18.8, 21.4, 0.08, d, 0.9); f.statue(u, 18.9, 0.4, 2.8, s); }); f.block(-21.4, 21.4, 22.6, 23.4, 0, 0.8, s);
  f.rose(0, 34, 4, 0.05, s, "35465f", 12); for (const u of [-14.8, 14.8]) f.rose(u, 26.6, 2.4, 0.05, s, "35465f", 8); f.block(-21.4, 21.4, 30, 31.4, 0, 0.9, s); f.row(26, -20.6, 20.6, (u) => { if (Math.abs(u) > 10) f.block(u - 0.15, u + 0.15, 31.4, 32.8, 0.4, 0.7, s); }); f.flat(-7.8, 7.8, 40.4, 44.4, 0.05, g); f.row(9, -7, 7, (u) => f.flat(u - 0.6, u + 0.6, 40.8, 43.2, 0.08, d, 0.6)); f.block(-9.6, 9.6, 44.8, 46.2, 0, 0.9, s); void k;
};
/** The Pantheon's doorway at the back of the porch: marble jambs, two bronze doors and a bronze grille over them. */
const PANTHEON_DOOR: Draw = (f) => {
  f.block(-5.6, 5.6, -1, 13.6, -4, 0, "b9ab92"); f.block(-3.7, -3, 0, 12.4, 0, 0.3, "ddd3c0"); f.block(3, 3.7, 0, 12.4, 0, 0.3, "ddd3c0"); f.block(-3.7, 3.7, 11.7, 12.6, 0, 0.45, "ddd3c0"); f.flat(-3, 3, 0, 11.7, 0.03, "3d3a2a"); f.block(-3, 3, 7.3, 7.8, 0, 0.2, "5a563c");
  for (const s of [-1.5, 1.5]) for (const y of [0.4, 2.7, 5]) f.flat(s - 1.2, s + 1.2, y, y + 2, 0.07, "57543b"); f.row(9, -2.7, 2.7, (u) => f.block(u - 0.06, u + 0.06, 7.8, 11.7, 0.02, 0.12, "5a563c"));
};
/** The west door of the Church of the Nativity, after the photographs in the survey of 1910: the great doorway of the sixth century under its long cornice, walled up to a crusader arch, and that walled up again to a door a person must bow to pass. A sloping buttress covers what lies to the left. */
const HUMILITY: Draw = (f) => {
  const s = "c9b994", l = "d8caa8", d = "a8987a", k = "0c0a08", j = "8f8166"; f.block(-1.4, 4.1, -1, 7.6, -0.6, 0.12, s);
  for (let r = 0; r < 15; r++) for (let i = 0; i < 6; i++) { const u = -1.4 + i * 0.95 + (r % 2) * 0.45, y = 0.02 + r * 0.5; f.flat(Math.max(-1.39, u), Math.min(4.09, u + 0.92), y, y + 0.47, 0.13, ["cdbd98", "c3b28c", "d2c4a2", "bfae8a"][(r * 5 + i * 3) % 4]); }
  f.block(-1.25, 2.6, 5.1, 5.32, 0.1, 0.34, l); f.block(-1.32, 2.7, 5.32, 5.5, 0.1, 0.48, d); f.block(-1.4, 2.8, 5.5, 5.75, 0.1, 0.62, l); f.block(1.95, 2.35, 4.4, 5.1, 0.1, 0.4, l); f.block(1.7, 1.78, 0, 5.1, 0.1, 0.17, j);
  f.hole(-0.38, 1.95, 0, 2.85, 0.14, [j, l], 1.25, 0.1); f.flat(-1.12, 0.36, 0, 1.75, 0.18, "cbbb96");
  f.block(-0.66, -0.4, 0, 1.2, 0.12, 0.28, l); f.block(0.4, 0.7, 0, 1.2, 0.12, 0.28, l); f.block(-0.78, 0.82, 1.2, 1.62, 0.12, 0.32, l); f.flat(-0.4, 0.4, -0.05, 1.2, 0.2, k); f.block(-0.4, 0.4, -0.2, 0.05, 0.1, 0.45, d);
  f.block(0.9, 4.1, -0.5, 0.48, 0.1, 0.55, l);
  // The buttress, in courses that step back.
  for (let i = 0; i < 20; i++) f.block(-7.9 + i * 0.03, -1.35, i ? i * 0.32 - 0.3 : -2, i * 0.32 + 0.02, 0, 2 - i * 0.092, ["c9b994", "c3b28c", "cdbd98", "bfae8a"][(i * 3) % 4]);
};
/** Prinsengracht 263: brick, three tall sash windows on each floor, and a dark wooden front along the street with the doors of the warehouse, the offices and the stairs. By eye. */
const ANNE: Draw = (q) => {
  const f = { block: (a: number, b: number, c: number, d: number, e: number, g: number, k: string) => q.block(a, b, c, d, e, g + 0.12, k), flat: (a: number, b: number, c: number, d: number, w: number, k: string) => q.flat(a, b, c, d, w + 0.12, k) }; // clear of the plain wall's own sills
  const brick = "6b3f31", k = "1d2622", c = "e9e4d6", g = "39444a", H = 12.9; f.block(-2.93, 2.93, 3.5, H, -0.3, 0.16, brick); f.block(-2.93, 2.93, -0.8, 3.5, -0.3, 0.3, k);
  f.block(-2.95, 2.95, 3.32, 3.55, 0.1, 0.46, k); f.block(-2.95, 2.95, H - 0.5, H - 0.12, 0.1, 0.34, c); f.block(-2.95, 2.95, H - 0.12, H + 0.1, 0.1, 0.52, c); f.block(-2.93, 2.93, -0.8, 0.18, 0.1, 0.36, "8b8d8a");
  for (const [y0, y1] of [[4.05, 6.35], [7.15, 9.35], [10.1, 11.9]]) for (const u of [-1.9, 0, 1.9]) { f.block(u - 0.62, u + 0.62, y0 - 0.12, y1 + 0.06, 0.1, 0.2, c); f.flat(u - 0.52, u + 0.52, y0, y1, 0.21, g); for (const v of [-0.18, 0.18]) f.flat(u + v - 0.02, u + v + 0.02, y0, y1, 0.225, c); for (let i = 1; i < 5; i++) { const y = y0 + ((y1 - y0) * i) / 5, t = i === 3 ? 0.045 : 0.02; f.flat(u - 0.52, u + 0.52, y - t, y + t, 0.225, c); } f.block(u - 0.68, u + 0.68, y0 - 0.22, y0 - 0.1, 0.1, 0.3, "b9b2a3"); }
  // Warehouse doors to the left as one faces the house, then the offices and the stairs.
  for (const [a, b] of [[-2.7, -1.6], [-1.55, -0.45], [0, 0.95], [1.5, 2.45]]) { f.flat(a, b, 0.18, 2.5, 0.31, "2f3b35"); for (const [y0, y1] of [[0.35, 1.2], [1.35, 2.35]]) f.flat(a + 0.12, b - 0.12, y0, y1, 0.325, y0 > 1 && a > -1 ? g : "26312c"); f.flat(a + 0.04, b - 0.04, 2.62, 3.2, 0.32, g); for (const t of [0.33, 0.66]) f.flat(a + (b - a) * t - 0.015, a + (b - a) * t + 0.015, 2.62, 3.2, 0.33, c); }
};
const FORMS: Record<string, Draw> = { ANNE, HUMILITY, NOTRE, PETER, TAJ_FACE, TAJ_CORNER, TAJ_DOME, FIORE, PANTHEON_DOOR };

export function front(m: Sink, b: House, low: number): void { const w = FRONTS.find((f) => f[0] === b.id), k = w?.[1] ?? "CHRIST"; (FORMS[k] ?? MORE[k] ?? WHOLE[k] ?? port(k))(new Front(m, b.cx, low, b.cz, w?.[4] ?? Number(b.tags.turn))); }
/** Walls of such a monument that stop a walker, as the square keeps them: two ends, half the thickness, top. */
export function frontStops(b: House, low: number): number[] { const w = FRONTS.find((f) => f[0] === b.id), t = ((w?.[4] ?? 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); return w ? stopsOf(w[1]).flatMap(([u0, w0, u1, w1, half, top]) => [b.cx + u0 * c - w0 * s, b.cz + u0 * s + w0 * c, b.cx + u1 * c - w1 * s, b.cz + u1 * s + w1 * c, half, low + top]) : []; }
/** Its floors and steps, as levels one can stand on. */
export function frontFloors(b: House, low: number): Level[] { const w = FRONTS.find((f) => f[0] === b.id), t = ((w?.[4] ?? 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); return w ? floorsOf(w[1]).map(([u0, u1, w0, w1, y0, y1, along]) => { const k = (y1 - y0) / ((along ? u1 - u0 : w1 - w0) || 1), at = (u: number, v: number): [number, number] => [b.cx + u * c - v * s, b.cz + u * s + v * c]; return { ring: Float64Array.from([at(u0, w0), at(u1, w0), at(u1, w1), at(u0, w1)].flat()), ...(along ? { a: low + y0 - k * u0 - k * (b.cx * c + b.cz * s), b: k * c, c: k * s } : { a: low + y0 - k * w0 + k * (b.cx * s - b.cz * c), b: -k * s, c: k * c }) }; }) : []; }
