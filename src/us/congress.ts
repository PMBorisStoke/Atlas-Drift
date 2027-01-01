import type { Front } from "./fronts";
import type { Floor, Stop } from "./fronts3";
import { bricks, cornice, sash, slab } from "./indhall";
import { octa } from "./octa";

/** Congress Hall (1789, lengthened 1793) and its twin Old City Hall (1791), either side of Independence Hall. Sizes from the measured drawings of the
 *  Historic American Buildings Survey, PA-1431 and PA-1432 (Library of Congress, public domain). By eye: shades, the scrolls of the balcony, the back gables.
 *  Seen from Chestnut Street: u runs to the right; w towards the street; y from the pavement. */
const BRICK = "9a5846", RUB = "a9614a", TRIM = "ebe6d9", MARBLE = "dddad0", STONE = "a9a9a2", SHAKE = "857b6c", SHADE = "cfc8b8", GLASS = "2f363c", DARK = "3a3530", GOLD = "c8a24a", DOOR = "e2d9bd";
const H = 7.68, FLOOR = 1.1, BELT = 7.2, EAVE = 12.85, TOP = 17.1, B0 = 4.28, B1 = 1.53;
type P = [number, number, number];
interface Kind { D: number; bay: number; side: number[]; stacks: number[]; cup: number; back: number }
const CONGRESS: Kind = { D: 14.15, bay: 2.35, side: [-11.12, -7.15, -3.21, 0.47, 4.18, 7.92, 11.62], stacks: [-9.1, -1.45, 6.25], cup: 4.2, back: 1.5 };
const CITY: Kind = { D: 10.2, bay: 2.45, side: [-7.5, -3.77, 0, 3.77, 7.5], stacks: [-6.3, -1.85, 6], cup: 0, back: 4.2 };

/** A tall window with a round head: marble springers and keystone in an arch of rubbed brick, crossing bars in the head. */
function round(f: Front, u: number, y: number, wide: number, high: number, w: number): void {
  const h = wide / 2, s = y + high - h; f.hole(u, wide + 0.62, y + 0.9, y + high + 0.31, w + 0.015, [RUB]); f.block(u - h - 0.34, u + h + 0.34, y, s - 0.1, w - 0.02, w + 0.018, BRICK);
  f.hole(u, wide + 0.18, y - 0.06, y + high + 0.09, w + 0.03, [TRIM]); f.hole(u, wide, y, y + high, w + 0.045, [GLASS]); f.block(u - h - 0.2, u + h + 0.2, y - 0.2, y - 0.04, w, w + 0.14, MARBLE);
  for (const e of [-1, 1]) f.block(u + e * (h + 0.22) - 0.17, u + e * (h + 0.22) + 0.17, s - 0.14, s + 0.06, w, w + 0.06, MARBLE); f.tri([[u - 0.11, y + high - 0.02], [u + 0.11, y + high - 0.02], [u + 0.19, y + high + 0.48], [u - 0.19, y + high + 0.48]], w + 0.07, MARBLE);
  for (let i = 1; i < 4; i++) { const x = u - h + (wide * i) / 4; f.flat(x - 0.02, x + 0.02, y, s, w + 0.06, TRIM); } for (let i = 1; i <= 6; i++) { const e = y + ((s - y) * i) / 6, t = i === 3 || i === 6 ? 0.04 : 0.02; f.flat(u - h, u + h, e - t, e + t, w + 0.06, TRIM); } lace(f, u, s, h, w + 0.06);
}
/** Crossing arcs in a half round. */
function lace(f: Front, u: number, y: number, h: number, w: number): void {
  for (const e of [-1, 1]) for (let i = 1; i < 4; i++) { const c = u - e * (h - (2 * h * i) / 4) - e * h; let p: [number, number] | null = null; for (let k = 0; k <= 10; k++) { const t = (k / 10) * 1.5, x = c + e * Math.cos(t) * h + 0, z = y + Math.sin(t) * h; if (Math.hypot(x - u, z - y) > h) break; const q: [number, number] = [x, z]; if (p) f.tri([[p[0] - 0.018, p[1]], [p[0] + 0.018, p[1]], [q[0] + 0.018, q[1]], [q[0] - 0.018, q[1]]], w, TRIM); p = q; } }
}
function pediment(f: Front, half: number, y: number, rise: number, w: number): void {
  f.tri([[-half, y], [half, y], [0, y + rise]], w - 0.1, BRICK); const l = Math.hypot(half, rise), sn = rise / l, cs = half / l;
  for (const e of [-1, 1]) { const at = (d: number, n: number): [number, number] => [e * (half + 0.35 - d * cs) , y + d * sn - 0.18 * 0 + n]; for (const [n0, n1, o] of [[-0.1, 0.16, 0.22], [0.16, 0.34, 0.48]]) { const a = at(0, n0), b = at(l + 0.4, n0), c = at(l + 0.4, n1), d = at(0, n1); slab(f, [[a[0], a[1], w + o], [b[0], b[1], w + o], [c[0], c[1], w + o], [d[0], d[1], w + o]], TRIM); slab(f, [[a[0], a[1], w + o], [b[0], b[1], w + o], [b[0], b[1], w - 0.1], [a[0], a[1], w - 0.1]], SHADE); }
    for (let i = 1; i < 9; i++) { const q = at((l * i) / 9, -0.1); f.block(q[0] - 0.1, q[0] + 0.1, q[1] - 0.2, q[1] + 0.05, w - 0.1, w + 0.36, TRIM); } }
  f.hole(0, 2.15, y + 0.28, y + 0.28 + 1.07, w - 0.08, [RUB, TRIM, GLASS], 1, 0.1); lace(f, 0, y + 0.28, 0.86, w - 0.04); f.block(-1.2, 1.2, y + 0.16, y + 0.3, w - 0.1, w + 0.05, MARBLE); f.tri([[-0.1, y + 1.15], [0.1, y + 1.15], [0.17, y + 1.6], [-0.17, y + 1.6]], w - 0.02, MARBLE);
  const back = w - (rise / (TOP - EAVE)) * (H + 0.45) - 0.6; for (const e of [-1, 1]) slab(f, [[e * (half + 0.4), y + 0.16, w + 0.48], [0, y + rise + 0.5, w + 0.48], [0, y + rise + 0.5, back], [e * (half + 0.4), y + 0.16, w - 0.3]], SHAKE);
}
/** A wall between two points of the plan, seen from outside, as a view of its own. */
function face(f: Front, a: [number, number], b: [number, number]): [Front, number] { const C = f.constructor as new (...x: unknown[]) => Front, m = f.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2); return [new C(f.sink, m[0], m[1], m[2], f.turn + (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI), Math.hypot(b[0] - a[0], b[1] - a[1]) / 2]; }

function hall(f: Front, k: Kind): void {
  const D = k.D, back = f.side(2); bricks(f, -H, H, -0.5, EAVE - 0.3, -D, D, null);
  const skirt = (g: Front, a: number, b: number, w: number): void => { g.block(a, b, -0.6, FLOOR, w - 0.3, w + 0.09, STONE); g.block(a, b, FLOOR, FLOOR + 0.1, w - 0.2, w + 0.11, MARBLE); g.block(a, b, BELT, BELT + 0.24, w - 0.2, w + 0.08, MARBLE); };
  const grate = (g: Front, u: number, w: number): void => { g.flat(u - 0.68, u + 0.68, 0.16, 0.8, w + 0.1, DARK); for (let i = 0; i < 7; i++) g.flat(u - 0.6 + i * 0.2 - 0.02, u - 0.6 + i * 0.2 + 0.02, 0.16, 0.8, w + 0.115, STONE); };
  // Chestnut Street: the middle stands four inches forward under its pediment.
  const W = D + 0.1; bricks(f, -4.2, 4.2, -0.5, EAVE - 0.3, D - 0.5, W, null); skirt(f, -H - 0.05, H + 0.05, D); skirt(f, -4.25, 4.25, W);
  for (const e of [-1, 1]) for (const u of [2.8, 5.6]) { const w = u < 4 ? W : D; round(f, e * u, 2.6, 1.45, 3.4, w); sash(f, e * u, 8.9, 1.42, 2.55, w, 4, 6); if (u > 4) grate(f, e * u, w); }
  sash(f, 0, 7.95, 1.75, 3.5, W, 4, 8);
  f.hole(0, 2.95, FLOOR, 5.85, W + 0.02, [RUB]); f.hole(0, 2.5, FLOOR, 5.6, W + 0.05, [TRIM, SHADE, TRIM], 1, 0.07); f.hole(0, 1.84, 4.2, 5.28, W + 0.1, [GLASS]); lace(f, 0, 4.36, 0.92, W + 0.11); f.block(-1.25, 1.25, 4.12, 4.36, W, W + 0.2, TRIM); f.tri([[-0.13, 5.5], [0.13, 5.5], [0.21, 6.1], [-0.21, 6.1]], W + 0.1, MARBLE);
  for (const e of [-1, 1]) { f.block(e * 1.12 - 0.13, e * 1.12 + 0.13, FLOOR, 4.15, W, W + 0.17, TRIM); f.block(e * 0.47 - 0.45, e * 0.47 + 0.45, FLOOR, 4.12, W, W + 0.09, DOOR); for (const [y, h] of [[1.3, 0.75], [2.25, 0.95], [3.4, 0.55]]) for (const x of [0.25, 0.69]) f.flat(e * x - 0.15, e * x + 0.15, y, y + h, W + 0.1, "cbbf9f"); }
  for (let i = 0; i < 5; i++) { const o = (4 - i) * 0.34; f.block(-1.65 - o, 1.65 + o, i ? i * 0.22 - 0.02 : -0.5, (i + 1) * 0.22, D, W + 1 + o, MARBLE); }
  // The wrought iron balcony, painted cream.
  const y = 7.72, o = W + 1.25; f.block(-1.75, 1.75, y, y + 0.09, W, o, TRIM);
  const iron = (p: (t: number) => P, n: number): void => { for (let i = 0; i <= n; i++) { const q = p(i / n), r = i % 4 ? 0.014 : 0.03; f.block(q[0] - r, q[0] + r, y, y + (i % 4 ? 1.2 : 1.36), q[2] - r, q[2] + r, TRIM); } for (const v of [0.12, 0.72, 0.8, 1.18]) { const a = p(0), b = p(1); f.block(Math.min(a[0], b[0]) - 0.02, Math.max(a[0], b[0]) + 0.02, y + v, y + v + 0.035, Math.min(a[2], b[2]) - 0.02, Math.max(a[2], b[2]) + 0.02, TRIM); } };
  iron((t) => [-1.72 + t * 3.44, 0, o - 0.04], 24); for (const e of [-1, 1]) { iron((t) => [e * 1.72, 0, W + t * 1.2], 8); f.body(e * 1.72, o - 0.04, [[0, y + 1.34], [0.07, y + 1.41], [0, y + 1.48]], TRIM, 8); for (const x of [0.55, 1.72]) for (let i = 0; i < 5; i++) { const t = i / 5; f.block(e * x - 0.025, e * x + 0.025, y - 0.5 + t * 0.5, y - 0.4 + t * 0.5, W + t * 0.95, W + 0.24 + t * 0.95, TRIM); } }
  // Long sides.
  for (const q of [1, 3]) { const g = f.side(q), s = q === 1 ? 1 : -1, t = g.at(0, 0, 0), to = g.at(1, 0, 0), a = f.at(0, 0, 0), b = f.at(0, 0, 1), sg = Math.sign((to[0] - t[0]) * (b[0] - a[0]) + (to[2] - t[2]) * (b[2] - a[2])) || s;
    skirt(g, -D, D, H); cornice(g, -D, D, EAVE - 0.72, 0.72, H, 0.5); for (const z of k.side) { round(g, sg * z, 2.6, 1.45, 3.4, H); sash(g, sg * z, 8.9, 1.42, 2.55, H, 4, 6); grate(g, sg * z, H); }
    for (const e of [-1, 1]) g.block(e * (D - 0.35) - 0.06, e * (D - 0.35) + 0.06, 0.3, EAVE - 0.7, H + 0.02, H + 0.15, SHADE);
    for (const z of k.stacks) { bricks(g, sg * z - 0.65, sg * z + 0.65, EAVE - 0.2, 16.35, H - 0.75, H - 0.02, null); g.block(sg * z - 0.72, sg * z + 0.72, 16.3, 16.5, H - 0.82, H + 0.05, RUB); } }
  // Back: three sides of an octagon towards the garden.
  skirt(back, -H, -B0, D); skirt(back, B0, H, D); for (const e of [-1, 1]) { round(back, e * 5.98, 2.6, 1.3, 3.4, D); sash(back, e * 5.98, 8.9, 1.3, 2.55, D, 4, 6); }
  const e0 = D + k.bay, pts: [number, number][] = [[B0, -D], [B1, -e0], [-B1, -e0], [-B0, -D]], up = EAVE - 0.2; for (let i = 0; i < 3; i++) { const [g, h] = face(f, pts[i], pts[i + 1]); slab(g, [[-h, -0.5, 0], [h, -0.5, 0], [h, up, 0], [-h, up, 0]], BRICK, 5); skirt(g, -h, h, 0); round(g, 0, 2.6, 1.45, 3.4, 0); sash(g, 0, 8.9, 1.42, 2.55, 0, 4, 6); cornice(g, -h, h, EAVE - 0.72, 0.72, 0, 0.5); }
  const r = (z: number): number => EAVE + (z / (H + 0.5)) * (TOP - EAVE), L = D + 0.5, A = H + 0.5, far = e0 + 0.5; slab(f, [[-B0 - 0.2, EAVE, -L], [-B1 - 0.25, EAVE, -far], [B1 + 0.25, EAVE, -far], [B0 + 0.2, EAVE, -L], [B0, r(1), -D + 0.5], [-B0, r(1), -D + 0.5]], SHAKE);
  cornice(back, -H, -B0, EAVE - 0.72, 0.72, D, 0.5); cornice(back, B0, H, EAVE - 0.72, 0.72, D, 0.5);
  // Front cornice, hipped roof of cedar shingles.
  cornice(f, -H, H, EAVE - 0.72, 0.72, D, 0.5); cornice(f, -4.2, 4.2, EAVE - 0.72, 0.72, W, 0.5);
  const z0 = L - A; for (const e of [-1, 1]) { slab(f, [[e * A, EAVE, L], [e * A, EAVE, -L], [0, TOP, -z0], [0, TOP, z0]], SHAKE); slab(f, [[-A, EAVE, e * L], [A, EAVE, e * L], [0, TOP, e * z0]], SHAKE); }
  f.block(-A, A, EAVE - 0.06, EAVE, -L, L, TRIM); pediment(f, 4.2, EAVE, 2.55, W); if (k.back > 2) pediment(back, k.back, EAVE, 2.55, D);
  else { back.block(-1.35, 1.35, EAVE, 15.2, D - 3.2, D - 0.6, SHADE); back.hole(0, 1.9, EAVE + 0.3, 15.5, D - 0.58, [TRIM, GLASS], 1, 0.12); for (const x of [-0.42, 0, 0.42]) back.flat(x - 0.025, x + 0.025, EAVE + 0.3, 14.6, D - 0.5, TRIM); for (const v of [13.7, 14.2, 14.6]) back.flat(-0.8, 0.8, v, v + 0.05, D - 0.5, TRIM); back.tri([[-1.7, 15.15], [1.7, 15.15], [0, 16.3]], D - 0.57, TRIM); for (const e of [-1, 1]) slab(back, [[e * 1.8, 15.1, D - 0.3], [0, 16.4, D - 0.3], [0, 16.4, D - 7.2], [e * 1.8, 15.1, D - 4.6]], SHAKE); }
  // The cupola: eight arches under a shingled dome, and the weathervane.
  const C = f.constructor as new (...x: unknown[]) => Front, c = f.at(0, 0, k.cup), oct = (q: number): Front => new C(f.sink, c[0], c[1], c[2], f.turn + q * 45), b = k.cup, cu = oct(0);
  f.block(-1.86, 1.86, 16, 18.1, b - 1.86, b + 1.86, TRIM); f.block(-1.95, 1.95, 18.02, 18.2, b - 1.95, b + 1.95, TRIM); octa(cu, [[1.66, 18.2], [1.66, 18.75], [1.74, 18.78], [1.74, 18.9], [0, 18.9]], TRIM); octa(cu, [[1, 18.9], [1, 20.6]], "8f949a");
  for (let q = 0; q < 8; q++) { const g = oct(q), t = Math.PI / 8, v = Math.cos(t) * 1.56, x = Math.sin(t) * 1.56, S = 20.05, R = x - 0.16; g.column(x, v - 0.06, 18.9, S, 0.13, TRIM, 8); g.column(-x + 0.24, v - 0.02, 18.9, S, 0.07, TRIM, 6); g.column(x - 0.24, v - 0.02, 18.9, S, 0.07, TRIM, 6);
    for (let j = 0; j < 8; j++) { const a = (Math.PI * j) / 8, d = (Math.PI * (j + 1)) / 8; slab(g, [[Math.cos(a) * R, S + Math.sin(a) * R, v], [Math.cos(d) * R, S + Math.sin(d) * R, v], [Math.cos(d) * x * 1.02, 20.75, v], [Math.cos(a) * x * 1.02, 20.75, v]], TRIM); } for (const e of [-1, 1]) slab(g, [[e * R, S, v], [e * x, S, v], [e * x, 20.75, v]], TRIM); g.tri([[-0.06, S + R - 0.03], [0.06, S + R - 0.03], [0.1, S + R + 0.22], [-0.1, S + R + 0.22]], v + 0.05, SHADE); for (const u of [-0.45, -0.15, 0.15, 0.45]) g.block(u - 0.04, u + 0.04, 20.9, 21.04, v, v + 0.2, TRIM); }
  octa(cu, [[1.5, 20.7], [1.58, 20.86], [1.6, 21], [1.86, 21.06], [1.88, 21.2], [1.7, 21.24]], TRIM); f.body(0, b, [[1.72, 21.22], [1.5, 21.5], [1.36, 21.9], [1.16, 22.3], [0.8, 22.62], [0.52, 22.76]], SHAKE, 16); f.body(0, b, [[0.6, 22.72], [0.6, 22.86], [0.42, 22.95], [0.3, 23.2], [0.17, 23.5], [0.1, 23.85], [0.16, 23.95], [0.03, 24.05], [0.03, 27.5]], TRIM, 10); f.body(0, b, [[0, 24.62], [0.19, 24.7], [0.26, 24.9], [0.19, 25.1], [0, 25.18]], GOLD, 12); f.body(0, b, [[0.03, 27.3], [0.09, 27.45], [0, 27.83]], GOLD, 6);
  const m = oct(0); for (const d of [-0.02, 0.02]) m.tri([[-0.85, 26.5], [-0.55, 26.62], [0.75, 26.72], [1.05, 26.62], [0.75, 26.5], [-0.55, 26.58], [-0.85, 26.8]], d, GOLD);
}
export const congress = (f: Front): void => hall(f, CONGRESS), cityhall = (f: Front): void => hall(f, CITY);
const stops = (k: Kind) => (): Stop[] => { const D = k.D, e = D + k.bay; return [[-H, D, H, D, 0.2, 12], [-H, -D, -H, D, 0.2, 12], [H, -D, H, D, 0.2, 12], [-H, -D, -B0, -D, 0.2, 12], [B0, -D, H, -D, 0.2, 12], [-B0, -D, -B1, -e, 0.2, 12], [B0, -D, B1, -e, 0.2, 12], [-B1, -e, B1, -e, 0.2, 12]]; };
const floors = (D: number): Floor[] => [[-1.65, 1.65, D, D + 1.1, 1.1, 1.1], [-2.4, 2.4, D + 1.1, D + 2.6, 1.1, 0]];
export const CONGRESS_STOPS = stops(CONGRESS), CITY_STOPS = stops(CITY), CONGRESS_FLOORS = floors(CONGRESS.D), CITY_FLOORS = floors(CITY.D);
