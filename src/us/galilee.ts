import { corinth } from "./capitol";
import type { Front } from "./fronts";
import type { Floor, Stop } from "./fronts3";
import { slab } from "./indhall";
import { around, octa } from "./octa";

/** Three places by the Sea of Galilee.
 *  Capernaum's white synagogue: hall 18.65 m wide, sixteen columns on three sides, courtyard with porticoes to the east, porch along the south with steps at both ends, as published;
 *  the standing north end after photographs of the Matson collection (Library of Congress, public domain). By eye: how high each other wall stands, and which columns.
 *  Saint Peter's memorial: outline from the map, the two rings of the old octagon 16.5 and 8 m wide as published, heights by eye.
 *  Church of the Beatitudes, Antonio Barluzzi, 1938: front measured from a photograph of the Matson collection; the other three sides are taken to match it. */
const WHITE = ["e6dfcd", "ddd4be", "d6ccb4", "e9e3d4"], LIME = "e2dac6", EDGE = "c9bea4", BAS = ["5b5956", "65625e", "524f4c", "6c6964"];
const rnd = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** A wall of squared blocks between two ends, broken off where `top` says; openings as [from, to, height]. */
function blocks(f: Front, u0: number, u1: number, w0: number, w1: number, y0: number, top: (u: number) => number, seed: number, tint = WHITE, holes: [number, number, number][] = [], course = 0.62): void {
  for (let j = 0, y = y0; y < y0 + 9; j++, y += course) for (let u = u0 - (j % 2 ? 0.55 : 0), i = 0; u < u1 - 0.05; i++) {
    const l = 0.95 + rnd(i + seed, j) * 0.6; let a = Math.max(u0, u), b = Math.min(u1, u + l); u += l; for (const [p, q, h] of holes) if (y < y0 + h - 0.1) { if (a < p && b > p) b = p; else if (b > q && a < q) a = q; else if (a >= p && b <= q) a = b; }
    if (b - a < 0.06 || y + course * 0.6 > top((a + b) / 2)) continue; const o = rnd(i, j + seed) * 0.03; f.block(a + 0.008, b - 0.008, y + 0.006, y + course - 0.006, w0 + o, w1 - o, tint[Math.floor(rnd(i * 3 + seed, j * 7) * tint.length)]);
    slab(f, [[b - 0.008, y + 0.006, w0 + o], [a + 0.008, y + 0.006, w0 + o], [a + 0.008, y + course - 0.006, w0 + o], [b - 0.008, y + course - 0.006, w0 + o]], tint[Math.floor(rnd(i * 5 + seed, j * 3) * tint.length)]);
  }
}
const paving = (f: Front, u0: number, u1: number, w0: number, w1: number, y: number): void => { f.block(u0, u1, y - 0.2, y, w0, w1, WHITE[1]); for (let w = w0, j = 0; w < w1 - 0.2; w += 1.1, j++) { f.block(u0, u1, y, y + 0.006, w, w + 0.03, EDGE); for (let u = u0 + rnd(j, 5) * 1.4; u < u1; u += 1.2 + rnd(j, Math.round(u * 5)) * 1.1) f.block(u, u + 0.03, y, y + 0.006, w, Math.min(w1, w + 1.1), EDGE); } };

// ---- The synagogue: u east, w south, y from the street.
const F = 1.3, A = 9.33, B = 11.55, E = 22.3, NAVE = 4.35, N0 = -7.6, GAP = 2.75, COL = 5.4;
function pillar(f: Front, u: number, w: number, high: number, seed: number): void {
  f.block(u - 0.5, u + 0.5, F, F + 0.2, w - 0.5, w + 0.5, LIME); f.block(u - 0.4, u + 0.4, F + 0.2, F + 0.72, w - 0.4, w + 0.4, WHITE[seed % 4]); f.block(u - 0.49, u + 0.49, F + 0.72, F + 0.86, w - 0.49, w + 0.49, LIME);
  if (high <= 1) return; f.body(u, w, [[0.44, F + 0.86], [0.46, F + 0.94], [0.37, F + 1.02], [0.42, F + 1.1], [0.34, F + 1.16]], LIME, 14); if (high >= COL) corinth(f, u, w, F + 1.1, F + COL, 0.33); else { f.body(u, w, [[0.34, F + 1.16], [0.325, F + high], [0, F + high + 0.02]], WHITE[(seed + 1) % 4], 14); }
}
/** A six or five pointed star in a ring, as carved on the frieze. */
function star(f: Front, u: number, y: number, r: number, w: number, points: number): void { f.disc(u, y, r * 1.25, w + 0.01, EDGE, 20); f.disc(u, y, r * 1.12, w + 0.02, LIME, 20); const p = Array.from({ length: points }, (_, i): [number, number] => { const a = (i / points) * Math.PI * 2; return [u + Math.sin(a) * r, y + Math.cos(a) * r]; }), skip = 2; for (let i = 0; i < points; i++) { const a = p[i], b = p[(i + skip) % points], l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (-(b[1] - a[1]) / l) * 0.03, z = ((b[0] - a[0]) / l) * 0.03; f.tri([[a[0] - x, a[1] - z], [b[0] - x, b[1] - z], [b[0] + x, b[1] + z], [a[0] + x, a[1] + z]], w + 0.035, "a8997a"); } }
export function synagogue(f: Front): void {
  const e = f.side(1), t = f.side(3), sE = e.at(0, 0, 0), sE1 = e.at(1, 0, 0), z = f.at(0, 0, 0), z1 = f.at(0, 0, 1), s = Math.sign((sE1[0] - sE[0]) * (z1[0] - z[0]) + (sE1[2] - sE[2]) * (z1[2] - z[2])), along = (a: number, b: number): [number, number] => (s > 0 ? [a, b] : [-b, -a]);
  void t;
  // The platform, and the porch with its steps at both ends.
  for (const g of [f, f.side(2)]) { const S = g === f; blocks(g, S ? -A - 0.15 : -E, S ? E : A + 0.15, S ? 15 : B - 0.5, S ? 15.7 : B + 0.15, -0.55, () => F + 0.1, 3); } f.block(-A, E - 0.1, -0.6, F - 0.05, -B, 15.1, EDGE);
  for (const [x, g] of [[E, e], [A + 0.15, t]] as [number, Front][]) { const [a, b] = g === e ? along(-B, 15.7) : along(-15.7, B).map((q) => q) as [number, number]; blocks(g, a, b, x - 0.6, x, -0.55, () => F + 0.1, 9); }
  paving(f, -A, E - 0.3, 11.7, 15.5, F + 0.02); paving(f, -A + 0.5, A, -B + 0.5, B - 0.4, F + 0.02); paving(f, A + 0.3, E - 0.4, -B + 0.5, B - 0.4, F + 0.02);
  for (let i = 0; i < 7; i++) { const y = (i + 1) * (F / 7); f.block(-A - 0.15 - (7 - i) * 0.32, -A, i ? y - F / 7 - 0.02 : -0.4, y, 12, 15.3, WHITE[i % 4]); f.block(E, E + (7 - i) * 0.32, i ? y - F / 7 - 0.02 : -0.4, y, 12, 15.3, WHITE[(i + 1) % 4]); }
  // North wall, standing to its full height behind the four columns set up again in the 1920s.
  blocks(f, -A, A, -B, -B + 0.7, F, (u) => (u < 5.3 ? F + 6.5 + (rnd(Math.round(u * 1.3), 2) > 0.6 ? 0.62 : 0) : F + Math.max(2.2, 6.4 - (u - 5.3) * 1.3)), 1);
  const west = (w: number): number => F + (w < -7 ? 6.4 - Math.max(0, w + 9.5) * 1.1 : w < -1 ? 2.6 : w < 5 ? 3.1 : 2.5), east = (w: number): number => F + (w < -9 ? 4 : w < 3 ? 1.9 : 2.5);
  { const [a, b] = along(-B, B), q = (u: number): number => u * s; blocks(t, -b, -a, A - 0.7, A, F, (u) => west(-q(u)), 21); blocks(e, a, b, A - 0.7, A, F, (u) => east(q(u)), 31, WHITE, [(s > 0 ? [-8.6, -7.3, 9] : [7.3, 8.6, 9])]); 
    blocks(e, a, b, E - 0.65, E, F, (u) => F + (q(u) < -6 ? 2.5 : 1.9), 41, WHITE, ([-6, 0, 6].map((c): [number, number, number] => [c - 0.6, c + 0.6, 9]))); 
    for (let w = -10.9; w < 11.6; w += 3.63) { const g = Math.min(west(w), F + 3.4); t.block(-q(w) - 0.42, -q(w) + 0.42, F - 0.1, F + 0.25, A - 0.1, A + 0.17, LIME); t.block(-q(w) - 0.34, -q(w) + 0.34, F + 0.25, g - 0.1, A - 0.1, A + 0.11, LIME); }
    // Two rows of stone benches along the sides of the hall.
    for (const [x, d] of [[-A + 0.7, 1], [A - 0.7, -1]]) for (const [h, l] of [[0.42, 0.85], [0.84, 0.42]]) f.block(Math.min(x, x + d * l), Math.max(x, x + d * l), F, F + h, d > 0 ? -B + 0.7 : -7, B - 2.2, WHITE[h > 0.5 ? 0 : 2]); }
  // South front with its three doors towards Jerusalem, and the two doors of the courtyard.
  blocks(f, -A, A, B - 0.7, B, F, (u) => F + (Math.abs(u) < 2 ? 3.2 : u < -6 ? 2.6 : 2.9 + (rnd(Math.round(u), 8) > 0.6 ? 0.62 : 0)), 51, WHITE, [[-6.75, -5.35, 9], [-0.9, 0.9, 9], [5.35, 6.75, 9]]); blocks(f, A, E, B - 0.65, B, F, (u) => F + (u > 17 ? 1.5 : 2.1), 61, WHITE, [[11.6, 13, 9], [18.2, 19.6, 9]]); blocks(f, A, E, -B, -B + 0.65, F, (u) => F + (u < 13 ? 3.1 : 2.3), 71);
  for (const [c, h, y] of [[-6.05, 0.7, 2.5], [0, 0.9, 3], [6.05, 0.7, 2.7]]) for (const g of [-1, 1]) { f.block(c + g * (h + 0.16) - 0.16, c + g * (h + 0.16) + 0.16, F, F + y, B - 0.72, B + 0.09, LIME); f.block(c + g * (h + 0.2) - 0.26, c + g * (h + 0.2) + 0.26, F, F + 0.22, B - 0.72, B + 0.14, WHITE[2]); }
  // Columns: low walls carry them on three sides of the nave; two joined shafts at each corner.
  for (const g of [-1, 1]) f.block(g * NAVE - 0.55, g * NAVE + 0.55, F, F + 0.05, N0, N0 + GAP * 6.3, WHITE[3]); f.block(-NAVE, NAVE, F, F + 0.05, N0 - 0.55, N0 + 0.55, WHITE[3]);
  for (const g of [-1, 1]) { pillar(f, g * NAVE, N0, COL, 1); pillar(f, g * (NAVE - 0.42), N0, COL, 2); pillar(f, g * NAVE, N0 + 0.42, COL, 3); pillar(f, (g * NAVE) / 3, N0, COL, 2); const left = g < 0 ? [COL, COL, 2.6, 3.9, 1, 1.9] : [COL, 3.6, COL, 1, 2.4, 1]; left.forEach((h, i) => pillar(f, g * NAVE, N0 + GAP * (i + 1), h, i)); }
  const y = F + COL; f.block(-NAVE - 0.5, NAVE + 0.5, y, y + 0.26, N0 - 0.33, N0 + 0.33, LIME); f.block(-NAVE - 0.5, NAVE + 0.5, y + 0.26, y + 0.5, N0 - 0.37, N0 + 0.37, WHITE[1]); f.block(-NAVE - 0.55, NAVE + 0.55, y + 0.5, y + 0.86, N0 - 0.44, N0 + 0.44, LIME); f.block(-NAVE - 0.7, NAVE + 0.7, y + 0.86, y + 1.04, N0 - 0.6, N0 + 0.6, WHITE[0]); for (let i = 0; i < 26; i++) { const u = -NAVE - 0.3 + (i * (NAVE * 2 + 0.6)) / 25; f.block(u - 0.07, u + 0.07, y + 0.76, y + 0.86, N0 - 0.54, N0 + 0.54, EDGE); }
  for (const u of [-NAVE, -NAVE / 3, NAVE / 3, NAVE]) f.block(u - 0.12, u + 0.12, y + 0.1, y + 0.34, -B + 0.6, N0 - 0.3, "8d8a84"); // the beams that tie them to the wall
  // Courtyard: stumps of its porticoes.
  const c0 = A + 3.2, c1 = E - 3.4; [[c0, -8], [c0 + 2.3, -8], [c0 + 4.6, -8], [c1, -8], [c1, -5], [c1, -2], [c1, 1], [c1, 4], [c1, 7.4], [c0 + 3.4, 7.4], [c0, 7.4]].forEach(([u, w], i) => pillar(f, u, w, [1, 2.1, 1, 3.2, 1, 1.6, 1, 2.7, 1, 1, 1.8][i], i));
  // Carved blocks of the frieze laid out beside the porch: a six pointed star, a five pointed star, and rosettes.
  [[-7.6, 6], [-5.9, 0], [-4.2, 5]].forEach(([u, p], i) => { f.block(u - 0.62, u + 0.62, -0.3, 0.62, 18.2, 18.8, WHITE[i]); f.block(u - 0.7, u + 0.7, 0.62, 0.76, 18.1, 18.9, LIME); if (p) star(f, u, 0.3, 0.2, 18.8, p); else for (const d of [-0.3, 0.3]) { f.disc(u + d, 0.3, 0.2, 18.81, EDGE, 16); for (let k = 0; k < 6; k++) f.disc(u + d + Math.sin(k * 1.047) * 0.11, 0.3 + Math.cos(k * 1.047) * 0.11, 0.05, 18.83, LIME, 8); } });
}
const posts: Stop[] = [[-NAVE, N0 + 0.42], [-NAVE + 0.42, N0], [NAVE, N0 + 0.42], [NAVE - 0.42, N0], [-NAVE / 3, N0], [NAVE / 3, N0], ...[1, 2, 3, 4, 5, 6].flatMap((i) => [[-NAVE, N0 + GAP * i], [NAVE, N0 + GAP * i]]), [A + 3.2, -8], [A + 5.5, -8], [A + 7.8, -8], ...[-8, -5, -2, 1, 4, 7.4].map((w) => [E - 3.4, w]), [A + 6.6, 7.4], [A + 3.2, 7.4]].map(([u, w]): Stop => [u - 0.05, w, u + 0.05, w, 0.48, F + 2]);
export const SYNAGOGUE_STOPS = (): Stop[] => { const h = F + 2, d = (a: number, b: number, w: number): Stop => [a, w, b, w, 0.25, h], v = (x: number, a: number, b: number): Stop => [x, a, x, b, 0.25, h]; return [d(-A, E, -B + 0.35), v(-A + 0.35, -B, B), v(A - 0.35, -B, -8.85), v(A - 0.35, -7.05, B), ...[[-B, -6.85], [-5.15, -0.85], [0.85, 5.15], [6.85, B]].map(([a, b]) => v(E - 0.33, a, b)), ...[[-A, -7], [-5.1, -1.15], [1.15, 5.1], [7, 11.35], [13.25, 17.95], [19.85, E]].map(([a, b]) => d(a, b, B - 0.35)), ...posts]; };
export const SYNAGOGUE_FLOORS: Floor[] = [[-A - 0.15, E, -B, 15.7, F + 0.03, F + 0.03], [-A - 2.4, -A - 0.15, 12, 15.3, 0, F + 0.03, 1], [E, E + 2.25, 12, 15.3, F + 0.03, 0, 1]];

// ---- The memorial over Saint Peter's house.
const T8 = Math.tan(Math.PI / 8);
export function peterhouse(f: Front): void {
  const C = "8b8880", K = "6f6c66";
  octa(f, [[9.6, 3.1], [12.4, 4.1], [12.9, 4.3], [12.9, 5.25]], C); octa(f, [[12.5, 5.2], [12.5, 6.3]], "2c3238"); octa(f, [[12.4, 6.25], [13.9, 6.25], [13.9, 7.05], [13.5, 7.1], [4.2, 8], [4.2, 8.6], [0, 9.1]], K); octa(f, [[3.9, 3.05], [9.6, 3.1]], K);
  for (const [i, g] of around(f).entries()) {
    for (const u of [-4.2, -2.1, 0, 2.1, 4.2]) g.block(u - 0.06, u + 0.06, 5.25, 6.28, 12.4, 12.62, K); const h = 12.9 * T8; g.block(-h, h, 5.12, 5.28, 12.5, 13.02, K); for (const u of [-3.4, -1.7, 0, 1.7, 3.4]) g.flat(u - 0.02, u + 0.02, 4.3, 5.12, 12.92, "77746c");
    g.shift(0).block(-0.55, 0.55, -0.5, 3.6, 9.6, 10.7, C); if (i % 2 === 0) g.block(-0.5, 0.5, 2.5, 3.2, 4, 10, C);
    // The old church: two rings of dark stone, and the walls of the house within.
    for (const [r, t, y] of [[8.25, 0.7, 0.62], [4, 0.6, 0.5]]) { const q = r * T8; blocks(g, -q, q, r - t, r, -0.3, () => y, i + r, BAS, [], 0.4); }
  }
  blocks(f, -3, 3, -2.9, -2.3, -0.3, () => 0.45, 4, BAS, [], 0.36); blocks(f, -3, 3, 2.3, 2.9, -0.3, () => 0.45, 5, BAS, [[-0.6, 0.6, 3]], 0.36); f.block(-7.6, 7.6, -0.2, 0.03, -7.6, 7.6, "a39a86");
}
export const PETERHOUSE_STOPS = (): Stop[] => { const r = 8.25 / Math.cos(Math.PI / 8), p = (i: number, k: number): [number, number] => [Math.sin(((i + 0.5) * Math.PI) / 4) * k, Math.cos(((i + 0.5) * Math.PI) / 4) * k]; return Array.from({ length: 8 }, (_, i): Stop[] => { const a = p(i, r), b = p(i + 1, r), c = (i * Math.PI) / 4; return [[a[0], a[1], b[0], b[1], 0.1, 0.9], [Math.sin(c) * 10.1, Math.cos(c) * 10.1, Math.sin(c) * 10.2, Math.cos(c) * 10.2, 0.6, 3]]; }).flat(); };

// ---- Church of the Beatitudes: w points to the hospice, away from the lake.
const G = "77746f", G2 = "6b6864", L = "e6dfcf", LEAD = "717679", INK = "2e2c2a", O = 10.2, I = 7.35;
/** A round arch through a wall between a and b: white band, wall above to `top`. */
function arch(f: Front, a: number, b: number, spring: number, r: number, top: number, w0: number, w1: number, band: number): void {
  const c = (a + b) / 2, n = 12, p = (t: number, k: number): [number, number] => [c + Math.cos(t) * k, spring + Math.sin(t) * k];
  for (let i = 0; i < n; i++) { const t0 = (Math.PI * i) / n, t1 = (Math.PI * (i + 1)) / n, [x0, y0] = p(t0, r), [x1, y1] = p(t1, r), [X0, Y0] = p(t0, r + band), [X1, Y1] = p(t1, r + band);
    for (const w of [w0, w1]) { slab(f, [[x0, y0, w], [x1, y1, w], [X1, Y1, w], [X0, Y0, w]], L); slab(f, [[X0, Y0, w], [X1, Y1, w], [X1, top, w], [X0, top, w]], G); } slab(f, [[x0, y0, w0], [x1, y1, w0], [x1, y1, w1], [x0, y0, w1]], L); }
  for (const [x, X] of [[c - r - band, a], [c + r + band, b]]) if (Math.abs(x - X) > 0.01) for (const w of [w0, w1]) slab(f, [[x, spring, w], [X, spring, w], [X, top, w], [x, top, w]], G);
}
const courses = (f: Front, a: number, b: number, y0: number, y1: number, w: number, c = "5d5a56"): void => { for (let y = y0 + 0.33, j = 0; y < y1; y += 0.33, j++) { f.flat(a, b, y, y + 0.018, w, c); for (let u = a + 0.3 + (j % 2) * 0.35; u < b - 0.05; u += 0.7) f.flat(u, u + 0.016, y - 0.33, y, w, c); } };
const lattice = (f: Front, u: number, y: number, h: number, w: number): void => { f.flat(u - h - 0.14, u + h + 0.14, y - h - 0.14, y + h + 0.14, w, L); f.flat(u - h, u + h, y - h, y + h, w + 0.02, INK); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) f.disc(u - h + ((i + 0.5) * h) / 2, y - h + ((j + 0.5) * h) / 2, h * 0.24, w + 0.04, L, 8); for (const e of [-1, 1]) for (const k of [-0.5, 0, 0.5]) { f.tri([[u - h, y + k * 2 * h * 0.9 - 0.03], [u + h, y - e * 0.4 * h + k * h - 0.03], [u + h, y - e * 0.4 * h + k * h + 0.03], [u - h, y + k * 2 * h * 0.9 + 0.03]].map(([x, z]) => [x, Math.max(y - h, Math.min(y + h, z))] as [number, number]), w + 0.05, L); } };
export function beatitudes(f: Front): void {
  f.block(-10.9, 10.9, -2.6, 0.16, -10.9, 10.9, "cfc7b4"); f.block(-I, I, 0.1, 6.15, -I, I, G); f.block(-I - 0.12, I + 0.12, 6.15, 6.3, -I - 0.12, I + 0.12, L);
  const ring = around(f, 4);
  for (const [q, g] of ring.entries()) {
    const main = q === 0, xs = [-7.5, -4.9, -2.2, 2.2, 4.9, 7.5]; courses(g, -I, I, 0.16, 4.5, I + 0.012); g.block(-I, I, 0.16, 0.34, I, I + 0.05, L);
    for (const u of xs) { g.block(u - 0.27, u + 0.27, 0.16, 0.34, O - 0.52, O + 0.02, L); g.body(u, O - 0.25, [[0.22, 0.34], [0.17, 0.44], [0.16, 2.2], [0.2, 2.26], [0.16, 2.34], [0.26, 2.52]], L, 12); g.block(u - 0.3, u + 0.3, 2.5, 2.72, O - 0.53, O + 0.03, L); }
    for (const e of [-1, 1]) { g.block(e > 0 ? O - 0.65 : -O, e > 0 ? O : -O + 0.65, 0.16, 2.5, O - 0.5, O, G); g.block(e > 0 ? O - 0.68 : -O - 0.03, e > 0 ? O + 0.03 : -O + 0.68, 2.5, 2.72, O - 0.53, O + 0.03, L); }
    const at = [-O + 0.38, ...xs, O - 0.38]; for (let i = 0; i < 7; i++) if (i !== 3) arch(g, at[i] - (i === 0 ? 0.38 : 0), at[i + 1] + (i === 6 ? 0.38 : 0), 2.72, 1.04, 4.5, O - 0.5, O, 0.22);
    // The lean-to roof of the walk, and the low wall with its slits above.
    const roof = (a: number, b: number): void => { slab(g, [[a, 4.62, O + 0.35], [b, 4.62, O + 0.35], [Math.sign(b) * Math.min(Math.abs(b), I), 5, I], [Math.sign(a) * Math.min(Math.abs(a), I), 5, I]], "b9b2a2"); }; g.block(-O - 0.2, main ? -2.5 : O + 0.2, 4.48, 4.64, O - 0.5, O + 0.3, L); if (main) g.block(2.5, O + 0.2, 4.48, 4.64, O - 0.5, O + 0.3, L);
    roof(-O - 0.35, main ? -2.5 : 0.001); roof(main ? 2.5 : 0.001, O + 0.35); for (const e of [-1, 1]) for (const u of [4.55, 6.05]) g.flat(e * u - 0.55, e * u + 0.55, 5.32, 5.82, I + 0.02, INK);
    if (!main) { arch(g, -2.2, 2.2, 2.72, 1.72, 4.5, O - 0.5, O, 0.1); round2(g, 0, 1.2, 0.4, 3.6, I + 0.02, INK); }
    // Curved buttresses on the three other sides.
    if (!main) { const P = Array.from({ length: 9 }, (_, i): [number, number] => { const t = (i / 8) * (Math.PI / 2); return [6.9 - Math.sin(t) * 2.3, 6.3 + (1 - Math.cos(t)) * 3.1]; }); for (const u of [-1.1, 1.1]) for (let i = 0; i < 8; i++) slab(g, [[u, 6.2, P[i][0]], [u, 6.2, P[i + 1][0]], [u, P[i + 1][1], P[i + 1][0]], [u, P[i][1], P[i][0]]], G); for (let i = 0; i < 8; i++) slab(g, [[-1.15, P[i][1], P[i][0]], [1.15, P[i][1], P[i][0]], [1.15, P[i + 1][1], P[i + 1][0]], [-1.15, P[i + 1][1], P[i + 1][0]]], L); g.block(-1.1, 1.1, 6.2, 9.4, 3.9, 4.6, G); g.block(-1.3, 1.3, 9.4, 9.6, 3.8, 4.95, L); }
  }
  // The portal.
  for (const e of [-1, 1]) { const a = e > 0 ? 1.85 : -2.56, b = e > 0 ? 2.56 : -1.85; f.block(a, b, 2.72, 4.15, O - 0.5, O + 0.08, G); f.block(e > 0 ? 1.85 : -2.2, e > 0 ? 2.2 : -1.85, 2.72, 4.15, O - 0.52, O + 0.1, L); f.block(e > 0 ? 2.3 : -2.56, e > 0 ? 2.56 : -2.3, 4.15, 6.05, I, O + 0.06, G); } arch(f, -2.56, 2.56, 4.15, 1.85, 6.4, O - 0.5, O + 0.08, 0.35);
  for (const w of [O + 0.08, O - 0.5]) f.tri([[-2.56, 6.05], [2.56, 6.05], [2.56, 6.2], [0, 6.98], [-2.56, 6.2]], w, G); for (const e of [-1, 1]) { slab(f, [[e * 2.66, 6.16, O + 0.16], [0, 6.98, O + 0.16], [0, 7.12, O + 0.16], [e * 2.66, 6.3, O + 0.16]], L); slab(f, [[e * 2.66, 6.3, O + 0.16], [0, 7.12, O + 0.16], [0, 7.12, 4.2], [e * 2.66, 6.3, 4.2]], "b9b2a2"); }
  f.hole(0, 3.3, 0.16, 5.75, I + 0.03, [L]); f.hole(0, 2.66, 0.16, 5.4, I + 0.05, [INK]); f.hole(0, 2, 2.9, 4.95, I + 0.07, ["c6a85a", "5c6f86"], 1, 0.1); f.block(-1.33, 1.33, 2.9, 3.1, I, I + 0.14, L); for (const e of [-1, 1]) { f.block(e * 0.5 - 0.46, e * 0.5 + 0.46, 0.18, 2.88, I, I + 0.12, "5f4630"); for (const y of [0.4, 1.25, 2.1]) f.flat(e * 0.5 - 0.3, e * 0.5 + 0.3, y, y + 0.62, I + 0.13, "4c3725"); }
  // Bell gable over the portal.
  f.block(-1.65, 1.65, 6.3, 9.75, 4, 4.75, G); for (const e of [-1, 1]) { const q = Array.from({ length: 7 }, (_, i): [number, number] => { const t = (i / 6) * (Math.PI / 2); return [e * (1.65 + (1 - Math.sin(t)) * 1), 6.7 + (1 - Math.cos(t)) * 1.5]; }); for (let i = 0; i < 6; i++) for (const w of [4, 4.75]) slab(f, [[e * 1.6, 6.5, w], [q[i][0], q[i][1], w], [q[i + 1][0], q[i + 1][1], w]], G); for (let i = 0; i < 6; i++) slab(f, [[q[i][0], q[i][1], 3.95], [q[i][0], q[i][1], 4.85], [q[i + 1][0], q[i + 1][1], 4.85], [q[i + 1][0], q[i + 1][1], 3.95]], L); }
  for (const w of [4.75]) f.tri([[-1.65, 9.75], [1.65, 9.75], [1.65, 10.05], [0, 10.75], [-1.65, 10.05]], w, G); f.block(-1.65, 1.65, 9.7, 10.05, 4, 4.75, G); for (const e of [-1, 1]) { slab(f, [[e * 1.8, 10.02, 4.9], [0, 10.78, 4.9], [0, 10.92, 4.9], [e * 1.8, 10.16, 4.9]], L); slab(f, [[e * 1.8, 10.16, 4.9], [0, 10.92, 4.9], [0, 10.92, 3.9], [e * 1.8, 10.16, 3.9]], L);
    f.hole(e * 0.6, 1.14, 7.75, 9.5, 4.77, [L]); f.hole(e * 0.6, 0.84, 7.75, 9.32, 4.79, [INK]); f.body(e * 0.6, 4.95, [[0.28, 8.15], [0.25, 8.22], [0.17, 8.5], [0.13, 8.72], [0, 8.78]], "7b6a3f", 12); f.block(e * 0.6 - 0.42, e * 0.6 + 0.42, 8.8, 8.88, 4.78, 5.02, "5a4a38"); for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) f.disc(e * 0.6 - 0.16 + i * 0.32, 6.95 + j * 0.2, 0.085, 4.77, INK, 8); }
  // Eight-sided drum, with a lattice window on each slanting side, then the small windows under the dome.
  octa(f, [[4.2, 6.2], [4.2, 9.35]], G2); octa(f, [[4.2, 9.35], [4.35, 9.4], [4.35, 9.58], [3.8, 9.62]], L); octa(f, [[3.8, 9.55], [3.8, 11]], G); octa(f, [[3.8, 10.95], [4.02, 11.05], [4.02, 11.28], [3.7, 11.32]], L);
  for (const [i, g] of around(f).entries()) { const h = 4.2 * T8; if (i % 2) { g.flat(-h, h, 8.6, 9.35, 4.215, L); for (const e of [-1, 1]) g.block(e * h - 0.16, e * h + 0.16, 6.3, 9.35, 4.05, 4.24, L); lattice(g, 0, 7.6, 0.58, 4.22); } const k = 3.8 * T8; for (const e of [-1, 1]) g.flat(e > 0 ? k - 0.3 : -k, e > 0 ? k : -k + 0.3, 9.6, 11, 3.812, L); round2(g, 0, 0.62, 9.95, 10.72, 3.815, L); round2(g, 0, 0.4, 10, 10.6, 3.83, INK); }
  const dome: [number, number][] = Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * 1.42; return [Math.cos(t) * 3.95, 11.3 + Math.sin(t) * 3.95]; }); f.body(0, 0, dome, LEAD, 36); for (const g of around(f, 24)) for (let i = 0; i < 12; i++) { const [a, y0] = dome[i], [b, y1] = dome[i + 1]; slab(g, [[-0.03, y0 + 0.02, a + 0.03], [0.03, y0 + 0.02, a + 0.03], [0.03, y1 + 0.03, b + 0.03], [-0.03, y1 + 0.03, b + 0.03]], "5c6164"); }
  f.body(0, 0, [[0.85, 15.05], [0.85, 15.3], [0.7, 15.34]], L, 8); f.body(0, 0, [[0.36, 15.3], [0.36, 16.5]], INK, 8); for (const g of around(f)) { const x = 0.62 * Math.sin(Math.PI / 8), v = 0.62 * Math.cos(Math.PI / 8); g.column(x, v, 15.32, 16.4, 0.07, L, 7); } f.body(0, 0, [[0.55, 16.38], [0.72, 16.42], [0.76, 16.58], [0.66, 16.6]], L, 8); f.body(0, 0, [[0.66, 16.6], [0.58, 16.9], [0.38, 17.15], [0, 17.28]], LEAD, 14);
  f.block(-0.035, 0.035, 17.2, 18.25, -0.035, 0.035, INK); f.block(-0.28, 0.28, 17.85, 17.92, -0.035, 0.035, INK);
}
const round2 = (f: Front, u: number, wide: number, y0: number, y1: number, w: number, c: string): void => f.hole(u, wide, y0, y1, w, [c]);
export const BEATITUDES_STOPS = (): Stop[] => [...[-1, 1].flatMap((e): Stop[] => [[-I, e * I, I, e * I, 0.1, 6], [e * I, -I, e * I, I, 0.1, 6]]), ...[-9.95, -7.5, -4.9, -2.2, 2.2, 4.9, 7.5, 9.95].flatMap((u) => [-1, 1].flatMap((e): Stop[] => [[u - 0.02, e * 9.95, u + 0.02, e * 9.95, 0.2, 4], [e * 9.95, u - 0.02, e * 9.95, u + 0.02, 0.2, 4]]))];
export const BEATITUDES_FLOORS: Floor[] = [[-10.9, 10.9, -10.9, 10.9, 0.17, 0.17]];
