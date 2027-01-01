import { Front } from "./fronts";
import { linear, type V } from "./sculpt";
import type { Stop } from "./fronts3";

/** The Spasskaya Tower of the Kremlin. Widths and heights of its tiers are mapped; stonework follows a colour print of about 1890 in the Library of Congress. The red star is that of 1937. By eye: the small ornament. The front looks at Red Square. */
const BRICK = "944837", DARK = "78392d", WHITE = "e9e2d3", ROOF = "2f5f50", GOLD = "d9ab3a", K = "1d1a1a";
const four = (f: Front, draw: (g: Front, i: number) => void): void => { for (let i = 0; i < 4; i++) draw(f.side(i), i); };
const eight = (f: Front, draw: (g: Front, i: number) => void): void => { const p = f.at(0, 0, 0); for (let i = 0; i < 8; i++) draw(new Front(f.sink, p[0], f.foot, p[2], f.turn + i * 45), i); };
const pin = (g: Front, u: number, w: number, y0: number, y1: number, r: number): void => { const m = y0 + (y1 - y0) * 0.5; g.block(u - r, u + r, y0, m, w - r, w + r, WHITE); g.block(u - r * 1.3, u + r * 1.3, m - 0.25, m, w - r * 1.3, w + r * 1.3, WHITE); g.body(u, w, [[r * 1.1, m], [0.05, y1]], WHITE, 4); };
/** One of the sloping sides of a steep roof with `n` sides. */
const slope = (g: Front, n: number, w: number, y0: number, y1: number, top: number, c: string): void => { const t = Math.tan(Math.PI / n), k = linear(c), L = Math.hypot(y1 - y0, w - top), a = (y1 - y0) / L, b = (w - top) / L, N: V = [g.N[0] * a, b, g.N[2] * a], v = [g.at(-w * t, y0, w), g.at(w * t, y0, w), g.at(top * t, y1, top), g.at(-top * t, y1, top)].map((p) => g.sink.v(p[0], p[1], p[2], N, 2, k[0], k[1], k[2])); g.sink.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
const lid = (f: Front, h: number, y: number, c: string): void => f.block(-h, h, y - 0.1, y, -h, h, c);

function clock(g: Front, y: number, w: number): void {
  g.disc(0, y, 3.3, w, GOLD, 40); g.disc(0, y, 3.08, w + 0.05, K, 40); g.disc(0, y, 2.2, w + 0.07, GOLD, 40); g.disc(0, y, 2.12, w + 0.09, K, 40);
  const bar = (a: number, r0: number, r1: number, t: number, out: number): void => { const s = Math.sin(a), c = Math.cos(a); g.tri([[s * r0 - c * t, y + c * r0 + s * t], [s * r0 + c * t, y + c * r0 - s * t], [s * r1 + c * t, y + c * r1 - s * t], [s * r1 - c * t, y + c * r1 + s * t]], out, GOLD); };
  // Roman numerals: as many strokes as each has.
  [3, 1, 2, 3, 3, 1, 2, 3, 4, 2, 1, 2].forEach((n, i) => { const a = (i / 12) * Math.PI * 2; for (let k = 0; k < n; k++) bar(a + (k - (n - 1) / 2) * 0.085, 2.32, 2.95, 0.055, w + 0.1); });
  bar((10 + 9 / 60) / 12 * Math.PI * 2, -0.5, 1.75, 0.12, w + 0.12); bar((9 / 60) * Math.PI * 2, -0.6, 2.7, 0.08, w + 0.14); g.disc(0, y, 0.24, w + 0.16, GOLD, 12);
}

export function spasskaya(f: Front): void {
  const B = 8.5;
  four(f, (g, i) => {
    // The great square body, closed but for slits, its white gallery with pinnacles, and the arches that rise into it.
    g.flat(-B, B, 0, 28.5, B, BRICK); for (const [a, b] of [[-6.2, 9], [6.2, 9], [-6.2, 16], [6.2, 16], [0, 21]]) g.hole(a, 0.7, b, b + 1.5, B + 0.02, [DARK, K], 1, 0.3);
    g.block(-B - 0.12, B + 0.12, 21.4 + 1.7, 23.5, B - 0.2, B + 0.25, WHITE); g.row(4, -B + 0.35, B - 0.35, (u) => g.column(u, B + 0.05, 23.5, 27.6, 0.3, WHITE, 8));
    for (const s of [-1, 1]) g.hole(s * 5.5, 3.6, 23.9, 27.2, B + 0.03, [WHITE, BRICK, DARK], 1.1, 0.14); g.hole(0, 4.6, 23.9, 28.3, B + 0.03, [WHITE, BRICK, WHITE, DARK], 1.35, 0.1);
    g.block(-B - 0.3, B + 0.3, 27.9, 28.5, B - 0.3, B + 0.5, WHITE); g.row(17, -B + 0.2, B - 0.2, (u) => g.block(u - 0.13, u + 0.13, 28.5, 29.6, B + 0.1, B + 0.3, WHITE)); g.block(-B - 0.2, B + 0.2, 29.6, 29.85, B, B + 0.4, WHITE);
    for (const u of [-B + 0.2, -4.4, 0, 4.4]) pin(g, u, B + 0.1, 28.5, u < -B + 1 ? 36 : 34.6, 0.5);
    // Second tier under the clock.
    g.flat(-5.4, 5.4, 28.5, 35, 5.4, BRICK); g.hole(0, 3.4, 29.4, 33.6, 5.43, [WHITE, BRICK, WHITE, K], 1.5, 0.14); for (const s of [-1, 1]) { g.block(s * 5.2 - 0.3, s * 5.2 + 0.3, 28.5, 35, 5.2, 5.65, WHITE); g.hole(s * 3.6, 1.1, 30, 33, 5.43, [WHITE, K], 1, 0.25); } g.block(-5.7, 5.7, 34.5, 35, 5.1, 5.8, WHITE);
    for (const s of [-1, 1]) pin(g, s * 5.3, 5.3, 35, 39.4, 0.34);
    // The clock on each side, in a square stage whose cornice bends over the dial.
    g.flat(-4.35, 4.35, 35, 41.9, 4.35, BRICK); for (const s of [-1, 1]) g.block(s * 4.1 - 0.3, s * 4.1 + 0.3, 35, 42, 4.1, 4.6, WHITE); g.flat(-3.9, 3.9, 35.2, 42.7, 4.42, WHITE, 3.9); g.flat(-3.6, 3.6, 35.2, 42.4, 4.45, BRICK, 3.6); clock(g, 38.5, 4.5); g.block(-4.6, 4.6, 41.5, 42, 4, 4.75, WHITE); void i;
  });
  lid(f, B, 28.5, ROOF); lid(f, 5.4, 35, ROOF); lid(f, 4.35, 42, ROOF);
  eight(f, (g, i) => {
    const w = 3.9, h = w * Math.tan(Math.PI / 8);
    g.flat(-h, h, 42, 47, w, BRICK); for (const s of [-1, 1]) g.block(s * h - 0.17, s * h + 0.17, 42, 51, w - 0.25, w + 0.12, i % 2 ? BRICK : WHITE); g.block(-h, h, 43.8, 44.1, w - 0.1, w + 0.2, WHITE); g.hole(0, 1.3, 44.3, 46.4, w + 0.03, [WHITE, BRICK, DARK], 1, 0.2); g.block(-h - 0.1, h + 0.1, 46.7, 47.1, w - 0.3, w + 0.35, WHITE);
    // The bells hang behind open arches.
    g.flat(-h, h, 47, 51, w - 1.3, K); for (const s of [-1, 1]) g.block(s * h - 0.42, s * h + 0.42, 47, 50, w - 0.6, w, BRICK); g.block(-h, h, 49.9, 51.2, w - 0.6, w, BRICK); g.hole(0, h * 1.5, 47.1, 50.5, w + 0.02, [WHITE], 1); g.hole(0, h * 1.24, 47.1, 50.2, w + 0.04, [K], 1); g.body(0, w - 0.25, [[0.42, 48.3], [0.34, 48.6], [0.2, 49], [0.05, 49.15]], "6d5a38", 10);
    g.gable(0, h * 2, 51, 1.7, w + 0.1, WHITE); g.tri([[-h * 0.72, 51.1], [h * 0.72, 51.1], [0, 52.3]], w + 0.14, ROOF); g.block(-h - 0.1, h + 0.1, 50.8, 51.1, w - 0.3, w + 0.25, WHITE);
    slope(g, 8, 3.3, 51, 66.6, 0.3, ROOF); if (!(i % 2)) { g.block(-0.35, 0.35, 54, 55.5, 2, 2.75, WHITE); g.flat(-0.2, 0.2, 54.15, 55.2, 2.78, K); g.gable(0, 1, 55.5, 0.6, 2.8, ROOF); }
  });
  // The ruby star on its staff, edged in gilt, set square to the walls.
  f.body(0, 0, [[0.35, 66.4], [0.5, 66.9], [0.16, 67.3], [0.1, 68]], GOLD, 10);
  const star = (r: number): [number, number][] => Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2, q = i % 2 ? r * 0.382 : r; return [Math.sin(a) * q, 69.4 + Math.cos(a) * q]; });
  for (const g of [f, f.side(2)]) { const fan = (r: number, w: number, c: string): void => { const p = star(r); p.forEach((a, i) => g.tri([[0, 69.4], p[(i + 1) % 10], a], w, c)); }; fan(1.88, 0.1, GOLD); fan(1.6, 0.16, "c3202a"); }
  // The gate tower in front, with its battlements and the archway.
  const q = f.at(0, 0, 11.9), a = new Front(f.sink, q[0], f.foot, q[2], f.turn), A = 5.2;
  four(a, (g, i) => { if (i === 2) return; g.flat(-A, A, 0, 14, A, BRICK); g.block(-A - 0.1, A + 0.1, 12.7, 13.1, A - 0.2, A + 0.25, WHITE); g.block(-A - 0.1, A + 0.1, 13.7, 14, A - 0.5, A + 0.2, WHITE); g.row(6, -A + 0.55, A - 0.55, (u) => { g.block(u - 0.5, u + 0.5, 14, 15.9, A - 0.55, A, BRICK); g.tri([[u - 0.5, 15.9], [u, 15.9], [u - 0.5, 16.5]], A, BRICK); g.tri([[u, 15.9], [u + 0.5, 15.9], [u + 0.5, 16.5]], A, BRICK); }); if (i) { g.hole(0, 1, 7, 9, A + 0.02, [WHITE, K], 1, 0.3); } });
  a.hole(0, 5.4, 0, 6.6, A + 0.05, [WHITE, BRICK, WHITE, DARK, K], 1, 0.1); for (const s of [-1, 1]) { a.column(s * 3.4, A + 0.3, 0, 7.1, 0.34, WHITE); } a.block(-4, 4, 7.1, 7.6, A - 0.1, A + 0.75, WHITE);
  // The icon of the Saviour over the gate in its white frame; the picture itself is only hinted at.
  a.hole(0, 2.8, 7.9, 12.3, A + 0.05, [WHITE, GOLD, "31507a"], 1, 0.16); a.block(-A, A, 13.9, 14, -A, A, ROOF); four(a, (g) => slope(g, 4, 4.2, 14, 17, 0.2, ROOF));
}
export const SPAS_STOPS = (): Stop[] => [[-8.5, 8.5, 8.5, 8.5, 0.2, 30], [-8.5, -8.5, 8.5, -8.5, 0.2, 30], [-8.5, -8.5, -8.5, 8.5, 0.2, 30], [8.5, -8.5, 8.5, 8.5, 0.2, 30], [-5.2, 8.5, -5.2, 17.1, 0.2, 15], [5.2, 8.5, 5.2, 17.1, 0.2, 15], [-5.2, 17.1, 5.2, 17.1, 0.2, 15]];
