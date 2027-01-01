import { Front } from "./fronts";
import { linear, type V } from "./sculpt";
import type { Stop } from "./fronts3";

/** Saint Basil's on Red Square. Places, widths and heights of the ten churches are mapped; the pattern of each dome follows two colour prints of about 1890 in the Library of Congress, with the blue and white of the north dome as it is painted today.
 *  By eye: panels and gables on the walls, and the domes those prints hide (south, south-west, south-east). u runs east, w south. */
const BRICK = "a5452f", DARK = "7c3324", WHITE = "ece4d4", LIME = "4f8f5b", LEAF = "2f6b47", GOLD = "dcae3c", BLUE = "3d6fa8", K = "231f20";
type Paint = (a: number, t: number) => [string, number]; // round the dome, up the dome: colour, and how far it stands out
const ONION: [number, number][] = [[0.66, 0], [0.84, 0.055], [0.97, 0.14], [1, 0.22], [0.97, 0.31], [0.87, 0.41], [0.7, 0.51], [0.5, 0.61], [0.32, 0.7], [0.18, 0.79], [0.09, 0.88], [0.045, 1]];
const shape = (t: number): number => { for (let i = 0; i + 1 < ONION.length; i++) if (t <= ONION[i + 1][1]) { const [r0, y0] = ONION[i], [r1, y1] = ONION[i + 1]; return r0 + ((r1 - r0) * (t - y0)) / (y1 - y0); } return 0.045; };
function dome(f: Front, u: number, w: number, y0: number, top: number, r: number, paint: Paint, n: number, m = 22): void {
  const at = (i: number, j: number, out: number): V => { const t = j / m, a = (i / n) * Math.PI * 2, R = r * shape(t) * (1 + out); return f.at(u + Math.sin(a) * R, y0 + (top - y0) * t, w + Math.cos(a) * R); };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const [c, o] = paint((i + 0.5) / n, (j + 0.5) / m), k = linear(c), a = ((i + 0.5) / n) * Math.PI * 2, dr = (shape((j + 1) / m) - shape(j / m)) * r, dy = (top - y0) / m, l = Math.hypot(dr, dy), q = [f.at(0, 0, 0), f.at(Math.sin(a) * dy, 0, Math.cos(a) * dy)], N: V = [(q[1][0] - q[0][0]) / l, -dr / l, (q[1][2] - q[0][2]) / l];
    const v = [at(i, j, o), at(i + 1, j, o), at(i + 1, j + 1, o), at(i, j + 1, o)].map((p) => f.sink.v(p[0], p[1], p[2], N, 2, k[0], k[1], k[2])); f.sink.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  }
  f.body(u, w, [[0.1 + r * 0.02, top - 0.15], [r * 0.09 + 0.05, top + 0.2], [r * 0.1 + 0.05, top + 0.45], [0.04, top + 0.75], [0.04, top + 1]], GOLD, 8);
  const c = f.shift(u), g = top + 0.9, s = 0.55 + r * 0.16; c.block(-0.05, 0.05, g, g + s * 2, w - 0.05, w + 0.05, GOLD); c.block(-s * 0.55, s * 0.55, g + s * 1.1, g + s * 1.1 + 0.1, w - 0.05, w + 0.05, GOLD); c.block(-s * 0.28, s * 0.28, g + s * 1.55, g + s * 1.55 + 0.09, w - 0.05, w + 0.05, GOLD); c.block(-s * 0.3, s * 0.3, g + s * 0.45, g + s * 0.45 + 0.09, w - 0.05, w + 0.05, GOLD);
}
const ribs = (a: string, b: string, n: number): Paint => (x) => { const q = (x * n) % 1; return [q < 0.5 ? a : b, 0.035 * Math.sin(q * 2 * Math.PI * 2) ** 2]; };
const swirl = (a: string, b: string, n: number, turn: number): Paint => (x, t) => { const q = (((x + t * turn) * n) % 1 + 1) % 1; return [q < 0.5 ? a : b, 0.05 * Math.sin((q % 0.5) * 2 * Math.PI)]; };
const studs = (a: string, b: string, n: number): Paint => (x, t) => { const j = Math.floor(t * 22), i = Math.floor(x * n * 2); return [(i + j) % 2 ? a : b, (i + j) % 2 ? 0.055 : 0]; };
const waves = (a: string, b: string, n: number): Paint => (x, t) => { const z = Math.abs(((x * n) % 1) - 0.5) * 2, q = ((t * 6 + z * 0.9) % 1); return [q < 0.5 ? a : b, q < 0.5 ? 0.03 : 0]; };

const TILT = 25.4;
/** The eight sides of a tower `wide` across, each as a front of its own with its half width. */
function sides(f: Front, u: number, w: number, wide: number, draw: (g: Front, half: number, out: number, i: number) => void): void { const p = f.at(u, 0, w), o = new Front(f.sink, p[0], f.foot, p[2], f.turn + TILT); for (let i = 0; i < 8; i++) { const g = new Front(f.sink, p[0], f.foot, p[2], o.turn + i * 45); draw(g, (wide / 2) * Math.tan(Math.PI / 8), wide / 2, i); } }
function cap(f: Front, u: number, w: number, wide: number, y: number, c: string): void { sides(f, u, w, wide, (g, h, o) => { const k = linear(c), v = ([[-h, o], [h, o], [0, 0]] as [number, number][]).map(([a, b]) => { const p = g.at(a, y, b); return f.sink.v(p[0], p[1], p[2], [0, 1, 0], 2, k[0], k[1], k[2]); }); f.sink.idx.push(v[0], v[1], v[2]); }); }
/** Brick drum with white edges, a cornice, and tall white arrowheads round its windows. */
function drum(f: Front, u: number, w: number, wide: number, y0: number, y1: number, style: "arrow" | "panel" | "plain"): void {
  sides(f, u, w, wide, (g, h, o, i) => {
    g.flat(-h, h, y0, y1, o, BRICK); for (const s of [-1, 1]) { g.block(s * h - 0.16, s * h + 0.16, y0, y1, o - 0.1, o + 0.12, WHITE); }
    const H = y1 - y0; g.block(-h - 0.1, h + 0.1, y1 - 0.35, y1, o - 0.2, o + 0.34, WHITE); g.block(-h - 0.05, h + 0.05, y1 - 0.75, y1 - 0.35, o - 0.2, o + 0.2, LIME); g.block(-h - 0.05, h + 0.05, y0, y0 + 0.3, o - 0.2, o + 0.25, WHITE); g.row(6, -h + 0.2, h - 0.2, (x) => g.block(x - 0.07, x + 0.07, y1 - 1.05, y1 - 0.75, o, o + 0.16, WHITE));
    const e = h * 0.74, t = y1 - 1.3, b = y0 + 0.5;
    if (style === "arrow") { g.tri([[-e, b], [e, b], [0, t]], o + 0.05, WHITE); g.tri([[-e * 0.66, b + 0.05], [e * 0.66, b + 0.05], [0, t - H * 0.17]], o + 0.08, BRICK); g.hole(0, e * 0.5, b + 0.1, b + H * 0.42, o + 0.1, [WHITE, K], 1.1, 0.2); }
    if (style === "panel") { g.flat(-e, e, b, t, o + 0.04, WHITE); g.flat(-e + 0.14, e - 0.14, b + 0.14, t - 0.14, o + 0.06, i % 2 ? BRICK : DARK); g.hole(0, e * 0.72, b + 0.2, t - 0.25, o + 0.08, [WHITE, K], 1, 0.22); }
    if (style === "plain") g.hole(0, h * 0.62, b + 0.3, t, o + 0.04, [WHITE, K], 1, 0.22);
  });
}
/** Rows of round gables that climb inward, as the builders stacked them to carry a narrower drum. */
function gables(f: Front, u: number, w: number, w0: number, w1: number, y0: number, y1: number, rows: number): void {
  for (let k = 0; k < rows; k++) { const W = w0 + ((w1 - w0) * k) / rows, y = y0 + ((y1 - y0) * k) / rows, h1 = ((y1 - y0) / rows) * 1.25; sides(f, u, w, W, (g, h, o) => { const n = k % 2 ? 1 : 2, r = h / n; for (let j = 0; j < n; j++) { const x = n === 1 ? 0 : (j * 2 - 1) * r; [[1, LIME], [0.84, WHITE], [0.68, BRICK], [0.44, LEAF]].forEach(([s, c], q) => { const a = r * (s as number), top = h1 * (s as number); g.flat(x - a, x + a, y, y + Math.max(0.02, top - a * 0.9), o + 0.02 + q * 0.04, c as string, a * 0.9); }); } }); cap(f, u, w, W, y + h1 * 0.55, LEAF); }
}
const at = (e: number, n: number): [number, number] => [e, -n];

export function basil(f: Front): void {
  // Four great churches on the arms of the cross.
  const tall: [number, number, number, Paint, number, number][] = [[-8.05, 8.35, 0, ribs(BLUE, "eef0ee", 12), 48, 9], [10.5, 2.6, 0, swirl(LIME, "e3c04a", 9, 0.55), 54, 9], [4.2, -16.3, 0, waves("e0bd4c", "345a8c", 12), 96, 9], [-15.3, -10.8, 1.9, studs("b23a2e", "2f7a4c", 15), 30, 8.7]];
  for (const [e, n, up, paint, seg, wide] of tall) { const [u, w] = at(e, n); drum(f, u, w, 8.4, 3, 19, "plain"); drum(f, u, w, 8.5, 12.3, 19, "arrow"); gables(f, u, w, 8.9, 6.9, 19, 21.9, 2); drum(f, u, w, 6.1, 20.4, 26.5 + up, "arrow"); cap(f, u, w, 6.7, 26.5 + up, LIME); dome(f, u, w, 26.4 + up, 37 + up, wide / 2, paint, seg, seg > 90 ? 44 : 22); }
  // Four small ones between them.
  const low: [number, number, Paint, number][] = [[-13.2, -1.2, studs("3f8a55", "24563a", 11), 22], [2, 6.7, studs("35705a", "8a3b34", 11), 22], [8.8, -6.6, studs("4b8f57", "c9b04a", 10), 20], [-6.3, -14.3, swirl("3a7f58", "c5483a", 8, -0.4), 32]];
  for (const [e, n, paint, seg] of low) { const [u, w] = at(e, n); drum(f, u, w, 6.2, 3, 12.6, "plain"); gables(f, u, w, 6.6, 4.9, 12.5, 16.9, 3); drum(f, u, w, 4.3, 16, 20.6, "panel"); cap(f, u, w, 4.9, 20.6, LIME); dome(f, u, w, 20.5, 27.4, 2.65, paint, seg, 18); }
  // Basil's own chapel, added over his grave.
  { const [u, w] = at(8.8, 10.2); drum(f, u, w, 7, 1, 11.4, "plain"); gables(f, u, w, 6.4, 4.7, 11.3, 14.4, 2); drum(f, u, w, 4, 13.6, 17.1, "panel"); dome(f, u, w, 17, 22.6, 2.5, ribs(LIME, "e3c04a", 11), 44, 18); }
  // The Intercession in the middle, under its tent.
  { const [u, w] = at(-2.3, -3.8); drum(f, u, w, 14.6, 8, 22, "panel"); drum(f, u, w, 12.6, 21.8, 29.2, "arrow"); gables(f, u, w, 13.6, 9.9, 28.9, 35.4, 4); drum(f, u, w, 8.8, 33.6, 40.4, "panel"); gables(f, u, w, 9.6, 8.6, 40.2, 42.2, 1);
    sides(f, u, w, 9.2, (g, h, o) => { const y0 = 40.4, y1 = 53.4, r1 = 0.17; const k = linear(BRICK), L = Math.hypot(o * (1 - r1), y1 - y0), up = (o * (1 - r1)) / L, out = (y1 - y0) / L, N: V = [g.N[0] * out, up, g.N[2] * out], q = (x0: number, x1: number, t0: number, t1: number, lift: number, c: V) => { const p = (x: number, t: number) => { const s = 1 - t * (1 - r1); return g.at(x * h * s, y0 + (y1 - y0) * t, o * s + lift); }, v = [p(x0, t0), p(x1, t0), p(x1, t1), p(x0, t1)].map((z) => f.sink.v(z[0], z[1], z[2], N, 2, c[0], c[1], c[2])); f.sink.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
      q(-1, 1, 0, 1, 0, k); q(-1, -0.8, 0, 1, 0.06, linear(LIME)); q(0.8, 1, 0, 1, 0.06, linear(LIME)); q(-0.8, -0.7, 0, 1, 0.05, linear(WHITE)); q(0.7, 0.8, 0, 1, 0.05, linear(WHITE)); q(-0.4, 0.4, 0.06, 0.26, 0.05, linear(WHITE)); q(-0.27, 0.27, 0.09, 0.22, 0.08, linear(K)); for (const t of [0.34, 0.48, 0.6, 0.71]) q(-0.3, 0.3, t, t + 0.045, 0.06, linear(t > 0.5 ? GOLD : LIME)); });
    drum(f, u, w, 1.9, 52.9, 56, "plain"); dome(f, u, w, 55.8, 62.6, 2.15, () => [GOLD, 0], 20, 16); }
  // Bell tower: a square foot, an open stage and an eight-sided tent with small windows.
  { const [u, w] = at(24.7, -7.3), g0 = f.shift(u); g0.block(-3.6, 3.6, 0, 9.6, w - 3.6, w + 3.6, BRICK); for (let i = 0; i < 4; i++) { const p = f.at(u, 0, w), g = new Front(f.sink, p[0], f.foot, p[2], f.turn + i * 90); for (const y of [3.2, 6.4, 9.3]) g.block(-3.75, 3.75, y, y + 0.35, 3.5, 3.9, WHITE); for (const s of [-3.3, 3.3]) g.block(s - 0.35, s + 0.35, 0, 9.4, 3.5, 3.85, WHITE); g.hole(0, 1.5, 4.1, 6.2, 3.62, [WHITE, K]); }
    sides(f, u, w, 6.4, (g, h, o) => { g.flat(-h, h, 9.6, 16.2, o - 0.5, K); for (const s of [-h, h]) g.block(s - 0.38, s + 0.38, 9.6, 14.6, o - 0.6, o + 0.1, BRICK); g.block(-h, h, 14.4, 16.2, o - 0.6, o, BRICK); g.block(-h - 0.1, h + 0.1, 15.9, 16.3, o - 0.6, o + 0.3, WHITE); g.block(-h, h, 9.6, 10.6, o - 0.6, o + 0.05, WHITE);
      const y0 = 16.2, y1 = 29.4, k = linear(LEAF), L = Math.hypot(o, y1 - y0), N: V = [(g.N[0] * (y1 - y0)) / L, o / L, (g.N[2] * (y1 - y0)) / L], v = [g.at(-h * 1.04, y0, o * 1.04), g.at(h * 1.04, y0, o * 1.04), g.at(0.12, y1, 0.3), g.at(-0.12, y1, 0.3)].map((z) => f.sink.v(z[0], z[1], z[2], N, 2, k[0], k[1], k[2])); f.sink.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
      for (const t of [0.14, 0.38, 0.6]) { const r = o * (1 - t), y = y0 + (y1 - y0) * t, s = 0.5 * (1 - t * 0.6); g.block(-s, s, y, y + 1.5 * (1 - t * 0.4), r - 0.9, r + 0.06, WHITE); g.flat(-s * 0.6, s * 0.6, y + 0.15, y + 1.2 * (1 - t * 0.4), r + 0.09, K); g.gable(0, s * 2.3, y + 1.5 * (1 - t * 0.4), s, r + 0.1, LIME); } });
    dome(f, u, w, 29, 31.6, 0.8, () => [GOLD, 0], 12, 10); }
}
export const BASIL_STOPS = (): Stop[] => [[-15.3, 10.8, 5], [-8, -8.3, 5], [10.5, -2.6, 5], [4.2, 16.3, 5], [-2.3, 3.8, 8], [8.8, -10.2, 4], [24.7, 7.3, 3.8]].flatMap(([u, w, r]) => Array.from({ length: 8 }, (_, i): Stop => { const a = (i / 8) * Math.PI * 2, b = ((i + 1) / 8) * Math.PI * 2; return [u + Math.cos(a) * r, w + Math.sin(a) * r, u + Math.cos(b) * r, w + Math.sin(b) * r, 0.1, 20]; }));
