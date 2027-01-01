import type { Front } from "./fronts";
import { linear, type V } from "./sculpt";
import type { Floor, Stop } from "./fronts3";

/** Independence Hall, the State House of Pennsylvania. Every size is taken from the measured drawings of the Historic American Buildings Survey, PA-1430, 1985 to 1990
 *  (Library of Congress, public domain): main block 106 ft 10½ in long, 168 ft 7¼ in to the tip. By eye: shades of brick and paint, and the small carving.
 *  Seen from Chestnut Street: u runs to the right, west; w north; y from the pavement. */
const BRICK = "9a5846", RUB = "a9614a", TRIM = "ebe6d9", MARBLE = "dddad0", SOAP = "9b9d98", SHAKE = "857b6c", PALE = "e6e1d3", SHADE = "cfc8b8", GLASS = "2f363c", COPPER = "8b9a90", GOLD = "c8a24a", DARK = "3a3530";
const H = 16.28, D = 6.77, T = 5.2, TS = -16.22; // half the length and depth of the main block, half the tower, and its south face
export function bricks(f: Front, u0: number, u1: number, y0: number, y1: number, w0: number, w1: number, top: string | null = SHAKE): void {
  const k = linear(BRICK), put = (p: [number, number, number][], a: [number, number, number]): void => { const o = f.at(0, 0, 0), q = f.at(...a), n: V = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], v = p.map((x) => { const s = f.at(...x); return f.sink.v(s[0], s[1], s[2], n, 5, k[0], k[1], k[2]); }); f.sink.idx.push(v[0], v[1], v[2], v[0], v[2], v[3], v[0], v[2], v[1], v[0], v[3], v[2]); };
  put([[u0, y0, w1], [u1, y0, w1], [u1, y1, w1], [u0, y1, w1]], [0, 0, 1]); put([[u0, y0, w0], [u1, y0, w0], [u1, y1, w0], [u0, y1, w0]], [0, 0, -1]);
  put([[u0, y0, w0], [u0, y0, w1], [u0, y1, w1], [u0, y1, w0]], [-1, 0, 0]); put([[u1, y0, w0], [u1, y0, w1], [u1, y1, w1], [u1, y1, w0]], [1, 0, 0]);
  if (top) f.block(u0, u1, y1 - 0.02, y1, w0, w1, top);
}
/** A flat-sided face given by its corners, both sides drawn. */
export function slab(f: Front, p: [number, number, number][], c: string, kind = 2): void {
  const k = linear(c), q = p.map((x) => f.at(...x)), a = q[0], b = q[1], d = q[2], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
  let n: V = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]; const l = Math.hypot(...n) || 1, s = n[1] < 0 ? -1 : 1; n = [(n[0] / l) * s, (n[1] / l) * s, (n[2] / l) * s];
  const v = q.map((x) => f.sink.v(x[0], x[1], x[2], n, kind, k[0], k[1], k[2])); for (let i = 1; i + 1 < v.length; i++) f.sink.idx.push(v[0], v[i], v[i + 1], v[0], v[i + 1], v[i]);
}
/** A sash window in its white frame, under a flat arch of rubbed brick with a marble keystone. */
export function sash(f: Front, u: number, y: number, wide: number, high: number, w: number, cols = 4, rows = 6, key = true): void {
  const h = wide / 2; f.flat(u - h - 0.12, u + h + 0.12, y - 0.1, y + high + 0.1, w + 0.02, TRIM); f.flat(u - h, u + h, y, y + high, w + 0.035, GLASS); f.block(u - h - 0.2, u + h + 0.2, y - 0.22, y - 0.08, w, w + 0.14, TRIM);
  for (let i = 1; i < cols; i++) { const x = u - h + (wide * i) / cols; f.flat(x - 0.02, x + 0.02, y, y + high, w + 0.05, TRIM); } for (let i = 1; i < rows; i++) { const e = y + (high * i) / rows, t = i * 2 === rows ? 0.045 : 0.02; f.flat(u - h, u + h, e - t, e + t, w + 0.05, TRIM); }
  if (!key) return; f.tri([[u - h - 0.1, y + high + 0.1], [u + h + 0.1, y + high + 0.1], [u + h + 0.38, y + high + 0.48], [u - h - 0.38, y + high + 0.48]], w + 0.03, RUB); f.tri([[u - 0.12, y + high + 0.1], [u + 0.12, y + high + 0.1], [u + 0.2, y + high + 0.58], [u - 0.2, y + high + 0.58]], w + 0.08, MARBLE);
}
export function cornice(f: Front, a: number, b: number, y: number, h: number, w: number, out: number, c = TRIM, mod = 0.62): void {
  f.block(a, b, y, y + h * 0.35, w - 0.3, w + out * 0.25, c); f.block(a - out * 0.6, b + out * 0.6, y + h * 0.6, y + h * 0.82, w - 0.3, w + out * 0.85, c); f.block(a - out * 0.75, b + out * 0.75, y + h * 0.82, y + h, w - 0.3, w + out, c);
  const n = Math.max(2, Math.round((b - a) / mod)); for (let i = 0; i < n; i++) { const u = a + ((i + 0.5) * (b - a)) / n; f.block(u - 0.11, u + 0.11, y + h * 0.36, y + h * 0.6, w, w + out * 0.72, c); }
}
function rail(f: Front, a: number, b: number, y: number, h: number, w: number, posts: number, c = TRIM): void {
  f.block(a, b, y, y + 0.14, w - 0.1, w + 0.1, c); f.block(a, b, y + h - 0.13, y + h, w - 0.12, w + 0.12, c); for (let i = 0; i <= posts; i++) { const u = a + ((b - a) * i) / posts; f.block(u - 0.16, u + 0.16, y, y + h + 0.05, w - 0.15, w + 0.15, c); }
  const n = Math.round((b - a) / 0.27); for (let i = 0; i < n; i++) f.body(a + ((i + 0.5) * (b - a)) / n, w, [[0.05, y + 0.14], [0.085, y + h * 0.35], [0.045, y + h * 0.55], [0.05, y + h - 0.13]], c, 5);
}
const urn = (f: Front, u: number, y: number, w: number, c = TRIM): void => f.body(u, w, [[0.17, y], [0.17, y + 0.16], [0.07, y + 0.26], [0.2, y + 0.52], [0.23, y + 0.68], [0.13, y + 0.78], [0.1, y + 0.9], [0.13, y + 1], [0, y + 1.24]], c, 8);
const pilaster = (f: Front, u: number, y0: number, y1: number, half: number, w: number, c: string): void => { f.block(u - half * 1.2, u + half * 1.2, y0, y0 + 0.3, w, w + 0.2, c); f.block(u - half, u + half, y0 + 0.3, y1 - 0.45, w, w + 0.14, c); f.block(u - half * 1.1, u + half * 1.1, y1 - 0.45, y1 - 0.1, w, w + 0.2, c); f.block(u - half * 1.3, u + half * 1.3, y1 - 0.1, y1, w, w + 0.26, c); };
const quoins = (f: Front, e: number, y0: number, y1: number, w: number): void => { for (let i = 0, y = y0; y < y1 - 0.2; i++, y += 0.44) { const l = i % 2 ? 0.42 : 0.68; f.block(e > 0 ? H - l : -H - 0.03, e > 0 ? H + 0.03 : -H + l, y + 0.015, y + 0.425, w - 0.4, w + 0.05, SOAP); } };
/** Eight sides, drawn as a stack of rings. */
const octagon = (f: Front, list: [number, number][], c: string, n = 8): void => { const o: [number, number][] = list, w = TS + T; f.body(0, w, o, c, n); };

function clock(f: Front, y: number, w: number, r = 1.35): void {
  f.disc(0, y, r + 0.32, w + 0.05, SHADE, 32); f.disc(0, y, r + 0.12, w + 0.09, DARK, 32); f.disc(0, y, r, w + 0.12, "efebdf", 32);
  const mark = (a: number, r0: number, r1: number, t: number, c: string, o: number): void => { const s = Math.sin(a), k = Math.cos(a); f.tri([[s * r0 - k * t, y + k * r0 + s * t], [s * r1 - k * t, y + k * r1 + s * t], [s * r1 + k * t, y + k * r1 - s * t], [s * r0 + k * t, y + k * r0 - s * t]].map(([a1, b1]) => [a1, b1] as [number, number]), o, c); };
  for (let i = 0; i < 12; i++) mark((i * Math.PI) / 6, r * 0.66, r * 0.92, 0.06, DARK, w + 0.14); f.disc(0, y, r * 0.58, w + 0.135, "e2ddcf", 28); mark((-60 * Math.PI) / 180, -0.2, r * 0.5, 0.06, GOLD, w + 0.17); mark((60 * Math.PI) / 180, -0.25, r * 0.85, 0.045, GOLD, w + 0.18);
}
/** One side of the tower above the eaves of the hall: brick storeys, then the wooden steeple of 1828. */
function side(f: Front): void {
  // First brick storey: pilasters, a round window and a pediment.
  const a = 4.85, b = 4.72; for (const u of [-a + 0.35, -2.55, 2.55, a - 0.35]) pilaster(f, u, 13, 16.2, 0.3, a, RUB);
  f.disc(0, 14.55, 1.2, a + 0.03, TRIM, 24); f.disc(0, 14.55, 1.02, a + 0.05, GLASS, 24); f.disc(0, 14.55, 0.34, a + 0.07, TRIM, 16); for (let i = 0; i < 8; i++) { const t = (i * Math.PI) / 4 + 0.39, s = Math.sin(t), c = Math.cos(t); f.tri([[s * 0.3 - c * 0.025, 14.55 + c * 0.3 + s * 0.025], [s * 1.04 - c * 0.025, 14.55 + c * 1.04 + s * 0.025], [s * 1.04 + c * 0.025, 14.55 + c * 1.04 - s * 0.025], [s * 0.3 + c * 0.025, 14.55 + c * 0.3 - s * 0.025]], a + 0.07, TRIM); }
  cornice(f, -a, a, 16.2, 0.45, a, 0.35); f.gable(0, 5.9, 16.65, 1.1, a + 0.3, TRIM); f.tri([[-2.3, 16.78], [2.3, 16.78], [0, 17.5]], a + 0.33, RUB);
  // Second brick storey with its window.
  for (const u of [-b + 0.35, -2.5, 2.5, b - 0.35]) pilaster(f, u, 17, 20.75, 0.3, b, RUB); sash(f, 0, 17.6, 1.5, 2.45, b, 4, 6); cornice(f, -b, b, 20.75, 0.85, b, 0.5); for (const u of [-b + 0.3, -2.45, 2.45, b - 0.3]) { f.block(u - 0.22, u + 0.22, 21.6, 21.85, b - 0.4, b, TRIM); urn(f, u, 21.85, b - 0.2); }
  // The clock storey, clapboarded.
  f.block(-3.58, 3.58, 22.1, 23.4, 3, 3.58, PALE); f.block(-3.7, 3.7, 23.3, 23.45, 3, 3.72, TRIM); for (const u of [-3.25, 3.25]) pilaster(f, u, 23.45, 28.1, 0.27, 3.45, TRIM); for (let y = 23.7; y < 28; y += 0.28) f.flat(-3.45, 3.45, y, y + 0.03, 3.46, SHADE);
  clock(f, 25.95, 3.46); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const t = Math.PI + s * (0.15 + i * 0.2), x = Math.sin(t) * 1.95, y = 25.95 + Math.cos(t) * 1.95; f.tri([[x - 0.2, y], [x, y - 0.28], [x + 0.2, y], [x, y + 0.28]], 3.5, TRIM); }
  cornice(f, -3.5, 3.5, 28.1, 0.75, 3.45, 0.5); rail(f, -3.4, 3.4, 28.9, 1.05, 3.4, 4); for (const u of [-3.4, 0, 3.4]) urn(f, u, 29.95, 3.4);
  // Base of the belfry with a bull's eye.
  for (let y = 29; y < 31.4; y += 0.28) f.flat(-2.6, 2.6, y, y + 0.03, 2.72, SHADE); f.disc(0, 30.35, 0.5, 2.74, TRIM, 18); f.disc(0, 30.35, 0.36, 2.76, GLASS, 18); cornice(f, -2.7, 2.7, 31.35, 0.3, 2.7, 0.2); for (const e of [-1, 1]) urn(f, e * 2.5, 31.65, 2.5);
}
function wing(f: Front): void { // to the right of the hall as one looks at it; the other is its mirror
  const a = 26.3, b = 41.5, n = 7.45, s = -2.15;
  bricks(f, a, b, -0.5, 5.8, s, n, null); for (const [g, w, l, r] of [[f, n, a, b], [f.side(2), -s, -b, -a]] as [Front, number, number, number][]) { cornice(g, l, r, 5.45, 0.45, w, 0.35, TRIM, 0.5); for (let i = 0; i < 7; i++) { const u = l + ((i + 0.5) * (r - l)) / 7; if (i === (g === f ? 0 : 6)) { g.flat(u - 0.6, u + 0.6, 0.1, 2.7, w + 0.04, TRIM); g.flat(u - 0.46, u + 0.46, 0.1, 2.5, w + 0.06, "5d6b66"); } else sash(g, u, 1, 1, 1.75, w, 3, 4); sash(g, u, 3.85, 1, 1.45, w, 3, 4); } g.block(l, r, 3.2, 3.32, w, w + 0.05, RUB); }
  const m = (n + s) / 2, r = (n - s) / 2, o = 0.35, e = 5.85, p = 8.95; for (const [x, y] of [[1, n + o], [-1, s - o]]) slab(f, [[a - o, e, y], [b + o, e, y], [b - r, p, m], [a + r, p, m]].map((q) => q as [number, number, number]), SHAKE), void x;
  slab(f, [[a - o, e, s - o], [a - o, e, n + o], [a + r, p, m]], SHAKE); slab(f, [[b + o, e, s - o], [b + o, e, n + o], [b - r, p, m]], SHAKE);
  for (const u of [b - 4.5, b - 9]) { bricks(f, u - 0.55, u + 0.55, 6, 11, s + 0.3, s + 1.2, SOAP); f.block(u - 0.65, u + 0.65, 10.7, 10.85, s + 0.2, s + 1.3, SOAP); }
  // The arcade between.
  const A = 6.05, B = 2.25; for (const [g, w, q] of [[f, A, 1], [f.side(2), -B, -1]] as [Front, number, number][]) for (let i = 0; i < 3; i++) {
    const c = q * (H + 1.67 + i * 3.34), R = 1.32, y = 3.3; const k = 12; for (const t of [-1, 1]) g.block(c + t * 1.67 - (t > 0 ? 0.35 : 0), c + t * 1.67 + (t < 0 ? 0.35 : 0), -0.4, y, w - 0.45, w, BRICK), g.block(c + t * 1.67 - (t > 0 ? 0.4 : 0), c + t * 1.67 + (t < 0 ? 0.4 : 0), y - 0.15, y, w - 0.48, w + 0.05, MARBLE);
    for (let j = 0; j < k; j++) { const t0 = Math.PI * (j / k), t1 = Math.PI * ((j + 1) / k), x0 = c + Math.cos(t0) * R, x1 = c + Math.cos(t1) * R, y0 = y + Math.sin(t0) * R, y1 = y + Math.sin(t1) * R; for (const d of [0, -0.45]) slab(g, [[x0, y0, w + d], [x1, y1, w + d], [x1, 5.3, w + d], [x0, 5.3, w + d]], BRICK, 5); slab(g, [[x0, y0, w], [x1, y1, w], [x1, y1, w - 0.45], [x0, y0, w - 0.45]], RUB); }
    for (const t of [-1, 1]) { const l = c + t * R, x = c + t * 1.67; slab(g, [[l, y, w], [x, y, w], [x, 5.3, w], [l, 5.3, w]], BRICK, 5); } g.tri([[c - 0.14, y + R - 0.05], [c + 0.14, y + R - 0.05], [c + 0.2, y + R + 0.42], [c - 0.2, y + R + 0.42]], w + 0.05, MARBLE); g.block(c - 1.67, c + 1.67, 5.3, 5.6, w - 0.3, w + 0.2, TRIM); }
  const M = (A + B) / 2; for (const w of [A + 0.3, B - 0.3]) slab(f, [[H, 5.6, w], [a, 5.6, w], [a, 7.5, M], [H, 7.5, M]], SHAKE); f.block(H, a, -0.3, 0.12, B - 0.1, A + 0.1, SOAP); f.block(H, a, 5.25, 5.3, B, A, TRIM);
}
export function indhall(f: Front): void {
  const back = f.side(2);
  bricks(f, -H, H, 0, 12.3, -D, D, null);
  // Street front: nine bays, with panels of marble between the storeys.
  f.block(-H - 0.06, H + 0.06, -0.5, 0.95, D - 0.5, D + 0.1, SOAP); const bays = [-13.7, -10.19, -6.68, -3.17, 0, 3.17, 6.68, 10.19, 13.7];
  for (const u of bays) { if (u) { sash(f, u, 2.05, 1.5, 3, D); f.hole(u, 1.7, -0.05, 0.75, D + 0.12, [MARBLE, DARK], 0.2, 0.12); } sash(f, u, 8.3, 1.5, 2.95, D); f.block(u - 0.98, u + 0.98, 6.42, 7.28, D, D + 0.05, RUB); f.block(u - 0.9, u + 0.9, 6.5, 7.2, D, D + 0.09, MARBLE); }
  for (const y of [5.6, 7.8]) f.block(-H, H, y, y + 0.16, D - 0.2, D + 0.1, MARBLE); quoins(f, -1, 0.95, 12.2, D); quoins(f, 1, 0.95, 12.2, D);
  f.flat(-1.02, 1.02, 1, 5.05, D + 0.03, TRIM); for (const s of [-1, 1]) { f.block(s * 0.42 - 0.38, s * 0.42 + 0.38, 1, 4.1, D, D + 0.07, "e0dac9"); for (const [y, h] of [[1.2, 0.75], [2.1, 0.75], [3, 0.85]]) f.flat(s * 0.42 - 0.24, s * 0.42 + 0.24, y, y + h, D + 0.09, SHADE); } f.flat(-0.8, 0.8, 4.3, 4.95, D + 0.06, GLASS); for (const x of [-0.4, 0, 0.4]) f.flat(x - 0.02, x + 0.02, 4.3, 4.95, D + 0.08, TRIM);
  f.tri([[-1.1, 5.1], [1.1, 5.1], [1.35, 5.5], [-1.35, 5.5]], D + 0.04, RUB); f.tri([[-0.14, 5.1], [0.14, 5.1], [0.22, 5.58], [-0.22, 5.58]], D + 0.12, MARBLE);
  for (let i = 0; i < 5; i++) { const o = (5 - i) * 0.36; f.block(-1.3 - o, 1.3 + o, i * 0.2 - (i ? 0.02 : 0.4), (i + 1) * 0.2, D, D + 1.15 + o, SOAP); }
  for (const u of [-15.5, -5, 5, 15.5]) { f.block(u - 0.07, u + 0.07, 0.8, 11.9, D + 0.02, D + 0.17, SHADE); f.block(u - 0.25, u + 0.25, 11.5, 11.95, D, D + 0.35, SHADE); }
  // South side, left and right of the tower.
  for (const s of [-1, 1]) for (const u of [7.1, 10.6, 14.1]) { sash(back, s * u, 1.95, 1.5, 2.9, D); sash(back, s * u, 8.15, 1.5, 2.9, D); }
  for (const s of [-1, 1]) back.block(s > 0 ? T : -H, s > 0 ? H : -T, 6, 6.14, D, D + 0.05, RUB);
  cornice(f, -H, H, 12.05, 0.85, D, 0.62); for (const [a, b] of [[-H, -T], [T, H]]) cornice(back, a, b, 12.05, 0.85, D, 0.62);
  // Roof: two slopes of cedar shingles up to a flat walk between balustrades, and gables of brick with chimneys joined in threes.
  for (const s of [-1, 1]) slab(f, [[-H, 12.9, s * (D + 0.5)], [H, 12.9, s * (D + 0.5)], [H, 15.35, s * 3], [-H, 15.35, s * 3]], SHAKE); f.block(-H, H, 15.2, 15.36, -3, 3, COPPER);
  rail(f, -H + 0.6, H - 0.6, 15.4, 1.25, 3, 9); for (const [a, b] of [[-H + 0.6, -T], [T, H - 0.6]]) rail(back, a, b, 15.4, 1.25, 3, 3);
  for (const s of [1, 3]) { // west and east ends
    const g = f.side(s), E = H; for (const d of [0.02, -0.45]) slab(g, [[-D - 0.1, 12.2, E + d], [D + 0.1, 12.2, E + d], [D + 0.1, 13.3, E + d], [3, 15.5, E + d], [-3, 15.5, E + d], [-D - 0.1, 13.3, E + d]], BRICK, 5);
    for (const e of [-1, 1]) { slab(g, [[e * (D + 0.15), 13.32, E + 0.08], [e * 3, 15.52, E + 0.08], [e * 3, 15.52, E - 0.55], [e * (D + 0.15), 13.32, E - 0.55]], SOAP); g.block(e * D - 0.3, e * D + 0.3, 12.9, 13.6, E - 0.5, E + 0.08, SOAP); }
    for (const u of [-2.55, -0.85, 0.85, 2.55]) bricks(g, u - 0.42, u + 0.42, 15.3, 18, E - 0.75, E, null); bricks(g, -2.97, 2.97, 18, 18.6, E - 0.75, E, SOAP); g.block(-3.05, 3.05, 18.55, 18.75, E - 0.83, E + 0.08, SOAP); for (const u of [-1.7, 0, 1.7]) for (const q of [-1, 1]) slab(g, [[u + q * 0.43, 17.5, E - 0.02], [u + q * 0.43, 18, E - 0.02], [u, 18, E - 0.02]], BRICK, 5);
    g.disc(0, 14, 0.62, E + 0.05, TRIM, 20); g.disc(0, 14, 0.46, E + 0.07, GLASS, 20);
  }
  // The tall case clock on the west wall, as it was from 1752, copied in the 1970s.
  const c = f.side(1); for (let i = 0; i < 16; i++) { const y = 0.9 + i * 0.56, h = y < 2.6 ? 1.35 : 0.98 + (i % 2) * 0.14; c.block(-h, h, y, y + 0.53, H, H + 0.55, MARBLE); } c.block(-1.35, 1.35, 9.8, 10.3, H, H + 0.8, SOAP); c.block(-1.75, 1.75, 10.3, 13.6, H, H + 1, PALE); clockAt(c, 11.95, H + 1); c.block(-2, 2, 13.5, 13.75, H, H + 1.2, TRIM); c.gable(0, 4, 13.75, 1.1, H + 1.2, TRIM);
  for (const s of [-1, 1]) sash(c, s * 2.55, 3.1, 1.25, 2.55, H, 3, 6);
  // The tower.
  bricks(f, -T, T, -0.5, 12.2, TS, -D, null); for (const q of [1, 2, 3]) { const p = f.at(0, 0, TS + T), t = moved(f, p).side(q); cornice(t, -T, T, 12.1, 0.85, T, 0.55); t.block(-T, T, 6, 6.15, T, T + 0.06, RUB); t.block(-T - 0.05, T + 0.05, -0.5, 0.55, T - 0.3, T + 0.07, SOAP); if (q !== 2) { sash(t, 0, 3.95, 1.55, 2.9, T); sash(t, 0, 8.1, 1.55, 3.1, T); } }
  const m = moved(f, f.at(0, 0, TS + T)), s = m.side(2); bricks(m, -4.85, 4.85, 12.9, 16.7, -4.85, 4.85, RUB); bricks(m, -4.72, 4.72, 16.7, 20.9, -4.72, 4.72, TRIM); m.block(-4.9, 4.9, 21.4, 21.65, -4.9, 4.9, COPPER); m.block(-3.45, 3.45, 21.6, 28.3, -3.45, 3.45, PALE); m.block(-3.6, 3.6, 28.7, 28.92, -3.6, 3.6, COPPER); m.block(-2.7, 2.7, 28.9, 31.5, -2.7, 2.7, PALE);
  for (let q = 0; q < 4; q++) side(m.side(q));
  // South door, and the great window of three lights over it.
  s.flat(-1, 1, 0.55, 4, T + 0.04, TRIM); for (const e of [-1, 1]) { s.block(e * 0.38 - 0.34, e * 0.38 + 0.34, 0.6, 3.1, T, T + 0.1, "e0dac9"); for (const [y, h] of [[0.8, 0.6], [1.55, 0.6], [2.3, 0.65]]) s.flat(e * 0.38 - 0.2, e * 0.38 + 0.2, y, y + h, T + 0.12, SHADE); s.column(e * 1.18, T + 0.26, 0.55, 3.75, 0.19, TRIM, 12); s.block(e * 1.18 - 0.27, e * 1.18 + 0.27, 0.2, 0.55, T, T + 0.55, SOAP); } cornice(s, -1.45, 1.45, 3.75, 0.75, T + 0.05, 0.6, TRIM, 0.3); s.flat(-0.7, 0.7, 3.2, 3.65, T + 0.08, GLASS);
  for (let i = 0; i < 3; i++) s.block(-1.5 - (3 - i) * 0.36, 1.5 + (3 - i) * 0.36, i * 0.18 - 0.3, (i + 1) * 0.18, T, T + 1 + (3 - i) * 0.36, SOAP);
  for (const e of [-1, 1]) { sash(s, e * 1.85, 5, 0.8, 2.5, T + 0.02, 2, 6, false); for (const x of [1.18, 2.5]) pilaster(s, e * x, 4.7, 7.95, 0.16, T, TRIM); cornice(s, e > 0 ? 1.05 : -2.72, e > 0 ? 2.72 : -1.05, 7.95, 0.45, T, 0.4, TRIM, 0.3); } s.hole(0, 2.3, 4.7, 10, T + 0.03, [TRIM, TRIM, GLASS], 1, 0.09); for (const x of [-0.5, 0, 0.5]) s.flat(x - 0.025, x + 0.025, 4.9, 9.5, T + 0.11, TRIM); for (let y = 5.3; y < 9; y += 0.48) s.flat(-0.92, 0.92, y, y + 0.035, T + 0.11, TRIM); s.tri([[-0.16, 9.9], [0.16, 9.9], [0.24, 10.4], [-0.24, 10.4]], T + 0.14, TRIM);
  // The belfry where the bell of 1828 hangs: eight arches, a dome, a lantern and the spire.
  const P = TS + T, oct = (r: number, y0: number, y1: number, col: string): void => octagon(f, [[r, y0], [r, y1]], col);
  oct(2.25, 31.5, 35.5, SHADE); oct(2.66, 31.5, 31.95, TRIM); for (let q = 0; q < 8; q++) { const t = turned45(m, q), R = 2.14; t.hole(0, 1.25, 32, 35.05, R + 0.04, [TRIM, "b9b4a4"], 1, 0.16); for (let y = 32.15; y < 34.5; y += 0.17) t.flat(-0.5, 0.5, y, y + 0.05, R + 0.1, TRIM); const z = Math.PI / 8, x = Math.sin(z) * 2.52, v = Math.cos(z) * 2.52; t.column(x, v, 31.95, 35.35, 0.15, TRIM, 8); }
  f.body(0, P, [[2.6, 35.35], [2.7, 35.75], [2.95, 35.95], [3, 36.2], [2.75, 36.3]], TRIM, 8); f.body(0, P, [[2.78, 36.3], [2.7, 36.9], [2.4, 37.65], [1.95, 38.3], [1.35, 38.75], [1.1, 38.85]], SHAKE, 24); f.body(0, P, [[1.3, 38.8], [1.3, 39], [1, 39.05], [0.95, 40.9], [1.2, 41], [1.22, 41.2], [1, 41.25]], TRIM, 8); for (let q = 0; q < 8; q++) turned45(m, q).hole(0, 0.42, 39.2, 40.7, 0.94, [TRIM, GLASS], 1, 0.2);
  f.body(0, P, [[1.02, 41.25], [0.95, 41.7], [0.72, 42.2], [0.5, 42.55], [0.48, 42.8], [0.36, 43.1], [0.13, 46.9], [0.18, 47], [0.05, 47.1], [0.045, 47.6]], TRIM, 12); f.body(0, P, [[0, 47.55], [0.26, 47.68], [0.37, 47.93], [0.26, 48.18], [0, 48.3]], GOLD, 14); f.body(0, P, [[0.04, 48.2], [0.03, 51]], DARK, 6); f.body(0, P, [[0, 50.3], [0.13, 50.45], [0, 50.7]], GOLD, 8); f.body(0, P, [[0.05, 50.9], [0, 51.38]], GOLD, 6);
  for (const d of [-0.02, 0.02]) m.flat(-1.1, 0.95, 49.15, 49.5, d, GOLD); m.tri([[0.95, 49], [1.4, 49.32], [0.95, 49.65]], 0, GOLD);
  wing(f); wing(mirrored(f));
}
/** The same view from another middle. */
function moved(f: Front, p: V): Front { const C = f.constructor as new (...a: unknown[]) => Front; return new C(f.sink, p[0], p[1], p[2], f.turn); }
function turned45(f: Front, q: number): Front { const C = f.constructor as new (...a: unknown[]) => Front, p = f.at(0, 0, 0); return new C(f.sink, p[0], p[1], p[2], f.turn + q * 45); }
/** Left for right. */
function mirrored(f: Front): Front {
  const o = Object.create(f) as Front; o.at = (u, y, w) => f.at(-u, y, w); Object.assign(o, { mirror: true });
  o.flat = (a, b, ...r) => f.flat(-b, -a, ...r); o.block = (a, b, ...r) => f.block(-b, -a, ...r); o.tri = (p, ...r) => f.tri(p.map(([x, y]) => [-x, y]), ...r); o.body = (u, ...r) => f.body(-u, ...r); o.disc = (u, ...r) => f.disc(-u, ...r);
  o.side = (q) => (q === 2 ? mirrored(f.side(2)) : f.side(q)); return o;
}
function clockAt(f: Front, y: number, w: number): void { clock(f, y, w, 1.2); }
export const INDHALL_STOPS = (): Stop[] => { const out: Stop[] = [[-H, D, H, D, 0.2, 12], [-H, -D, -T, -D, 0.2, 12], [T, -D, H, -D, 0.2, 12], [-H, -D, -H, D, 0.2, 12], [H, -D, H, D, 0.2, 12], [-T, -D, -T, TS, 0.2, 12], [T, -D, T, TS, 0.2, 12], [-T, TS, T, TS, 0.2, 12]]; for (const e of [-1, 1]) { out.push([e * 26.3, -2.15, e * 26.3, 7.45, 0.2, 6], [e * 41.5, -2.15, e * 41.5, 7.45, 0.2, 6], [e * 26.3, 7.45, e * 41.5, 7.45, 0.2, 6], [e * 26.3, -2.15, e * 41.5, -2.15, 0.2, 6]); for (let i = 1; i < 3; i++) for (const w of [5.82, 2.48]) out.push([e * (H + i * 3.34) - 0.1, w, e * (H + i * 3.34) + 0.1, w, 0.25, 6]); } return out; };
export const INDHALL_FLOORS: Floor[] = [[-2, 2, D, D + 1.15, 1, 1], [-3, 3, D + 1.15, D + 2.95, 1, 0], [-2, 2, TS - 1, TS, 0.54, 0.54], [-2.6, 2.6, TS - 2.1, TS - 1, 0, 0.54]];
