import type { Wall } from "./place";
import { linear, type Sink, type V } from "./sculpt";
import type { Front } from "./fronts";
import type { Stop } from "./fronts3";

/** Masada, Herod's fortress over the Dead Sea. The edge of the rock, the gates, the synagogue, the church, the bathhouse and the three terraces of the northern palace lie where the map has them;
 *  the rim wall is two walls four metres apart with rooms between, about 1,400 m round, as published. Colours and masonry after photographs in the Library of Congress (G. Eric and Edith Matson; American Colony).
 *  By eye: the rooms of the storehouses and of the western palace, and how high each wall still stands. Metres east and north of this point: */
export const ROCK = { lat: 31.3157, lon: 35.3537 };
type P = [number, number];
/** The edge of the rock, clockwise from the north-west. */
export const EDGE: P[] = [[18, 240], [75, 247], [79, 180], [87, 159], [84, 143], [87, 125], [105, 97], [135, 69], [149, -21], [147, -58], [129, -97], [69, -198], [35, -241], [13, -248], [-6, -270], [-30, -288], [-59, -317], [-80, -329], [-84, -342], [-104, -348], [-113, -336], [-113, -321], [-103, -311], [-102, -282], [-101, -251], [-114, -221], [-120, -175], [-135, -132], [-125, -117], [-141, -78], [-133, -48], [-119, -27], [-104, 7], [-101, 68], [-109, 88], [-97, 106], [-78, 151], [-69, 189], [-53, 204], [-43, 219], [-36, 233], [-9, 229]];
/** A closed line drawn in by so many metres. */
function inset(r: P[], d: number): P[] {
  const n = r.length; return r.map((p, i) => { const a = r[(i + n - 1) % n], b = r[(i + 1) % n], u = (x: P, y: P): P => { const l = Math.hypot(y[0] - x[0], y[1] - x[1]) || 1; return [(y[1] - x[1]) / l, -(y[0] - x[0]) / l]; }, q = u(a, p), w = u(p, b), k = 1 + q[0] * w[0] + q[1] * w[1], g = d / Math.max(0.5, k); return [p[0] + (q[0] + w[0]) * g, p[1] + (q[1] + w[1]) * g]; });
}
const hash = (a: number, b: number): number => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5453; return s - Math.floor(s); };
/** Every wall: its line, height and thickness. */
function plan(): { l: P[]; h: number; t: number }[] {
  const out: { l: P[]; h: number; t: number }[] = [], add = (h: number, t: number, ...l: P[]): void => { out.push({ l, h, t }); }, box = (h: number, t: number, x0: number, y0: number, x1: number, y1: number): void => { const g = x0 + (x1 - x0) * 0.3; add(h, t, [g + 0.9, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0], [g - 0.9, y0]); };
  const gates: P[] = [[94, 101], [-98, 56], [-101, -262], [-8, 226]], open = (p: P): boolean => gates.some((g) => Math.hypot(p[0] - g[0], p[1] - g[1]) < 3.2);
  // The rim wall: outer wall, inner wall, and the rooms in between; a tower every forty metres or so.
  const o = inset(EDGE, 2.2), i = inset(EDGE, 6.4); let walked = 0, room = 0;
  for (let e = 1; e < EDGE.length; e++) { const f = (e + 1) % EDGE.length, L = Math.hypot(o[f][0] - o[e][0], o[f][1] - o[e][1]), n = Math.max(1, Math.round(L / 5)), at = (r: P[], t: number): P => [r[e][0] + (r[f][0] - r[e][0]) * t, r[e][1] + (r[f][1] - r[e][1]) * t];
    if (o[e][0] > 15 && o[e][1] > 200 && e < 2) continue;
    for (let k = 0; k < n; k++) { const a = k / n, b = (k + 1) / n, m = at(o, (a + b) / 2); walked += L / n; if (open(m)) continue; const r = hash(e, k); add(1.5 + r * 1.3, 1.4, at(o, a), at(o, b)); if (r > 0.22) add(1 + hash(k, e) * 1.1, 1, at(i, a), at(i, b - (k % 3 === 1 ? 0.25 : 0)));
      if (walked - room > 9 + r * 7) { room = walked; add(1.1 + r, 0.7, at(o, a), at(i, a)); } } }
  // Storehouses: eleven long halls south of a corridor and four north of it, each with its door to the corridor.
  for (let k = 0; k <= 11; k++) add(2.5 + hash(k, 3) * 0.7, 0.85, [18 + k * 4.95, 182], [18 + k * 4.95, 209]); add(2.7, 0.85, [18, 182], [72.4, 182]); for (let k = 0; k < 11; k++) { const x = 18 + k * 4.95; add(2.4, 0.85, [x, 209], [x + 1.75, 209]); add(2.4, 0.85, [x + 3.2, 209], [x + 4.95, 209]); }
  for (let k = 0; k <= 4; k++) add(2.4 + hash(k, 8) * 0.6, 0.85, [48.5 + k * 5.6, 214], [48.5 + k * 5.6, 234]); add(2.6, 0.85, [48.5, 234], [70.9, 234]); for (let k = 0; k < 4; k++) { const x = 48.5 + k * 5.6; add(2.3, 0.85, [x, 214], [x + 2, 214]); add(2.3, 0.85, [x + 3.5, 214], [x + 5.6, 214]); }
  // The great bathhouse: court, and four rooms of which the hot one is largest.
  add(3.2, 1, [24, 228], [22, 218], [30, 216.3]); add(3.2, 1, [32, 215.8], [40, 214], [43, 224], [26, 228]); add(2.8, 0.8, [31, 216], [33.3, 226.4]); add(2.8, 0.8, [33, 222.5], [36.5, 221.6]); add(2.8, 0.8, [38.3, 221.1], [42.2, 220]); add(2.6, 0.8, [25, 228], [28.5, 240.5], [41, 238], [44, 233], [42.5, 227]);
  // The house of the officers, rooms round a court.
  box(2.2, 0.8, 24, 150, 56, 176); add(2, 0.7, [24, 168], [34, 168]); add(2, 0.7, [36, 168], [50, 168], [50, 158]); add(2, 0.7, [50, 156], [50, 150]); add(2, 0.7, [31, 150], [31, 160]); add(2, 0.7, [31, 162], [31, 168]); for (const x of [32, 40, 48]) add(1.9, 0.7, [x, 168], [x, 176]); for (const y of [156, 162]) add(1.9, 0.7, [24, y], [31, y]);
  // The western palace: the king's rooms round a court in the south-east, workshops in the north-east, storerooms to the west.
  add(2.6, 1, [-76, -25], [-49, -25], [-49, 3]); add(2.6, 1, [-49, 5], [-49, 32], [-62, 32]); add(2.6, 1, [-64.5, 32], [-94, 35], [-94, 3], [-107, -15], [-105, -25], [-76, -25]); add(3.1, 0.9, [-76, -25], [-76, -9]); add(3.1, 0.9, [-76, -6.5], [-76, 3], [-63, 3]); add(3.1, 0.9, [-60.5, 3], [-49, 3]); box(1.3, 0.7, -67, -13, -57, -5); add(3.2, 0.9, [-67, -15], [-72, -15]); add(3.2, 0.9, [-57, -16], [-49, -16]); add(3.2, 0.9, [-66, -25], [-66, -17]); add(3.2, 0.9, [-57, -25], [-57, -18]); add(2.9, 0.8, [-54, -13], [-54, -1]);
  add(1.6, 0.8, [-64.2, 24], [-72, 24], [-72, 10], [-63, 10]); add(1.6, 0.8, [-60.5, 10], [-57, 10], [-57, 24], [-62.2, 24]); for (const y of [9, 16, 23]) add(1.8, 0.7, [-57, y], [-51, y]); for (const x of [-71, -66.5, -57]) add(1.8, 0.7, [x, 24], [x, 31]); add(2.2, 0.8, [-82, 33.5], [-82, 5]); add(2.2, 0.8, [-82, 2], [-82, -22]); for (const y of [-16, -8, 0, 8, 16, 25]) add(1.7, 0.7, [-82, y], [Math.max(-93, y < 3 ? -98 : -93), y]);
  // Byzantine church with its round apse to the east, and the three rooms on its north side.
  add(3.9, 0.9, [-45, 66], [-45, 69], [-29, 69]); add(3.9, 0.9, [-45, 64], [-45, 61], [-29, 61]); add(3.4, 0.9, [-29, 61], [-29, 62.6], [-27.6, 63.1], [-26.8, 64.1], [-26.6, 65], [-26.8, 65.9], [-27.6, 66.9], [-29, 67.4], [-29, 69]); add(2.3, 0.7, [-46, 78], [-23, 79], [-24, 50]); add(2.3, 0.7, [-40, 69], [-40, 74], [-36, 74], [-36, 69]); add(2, 0.7, [-46, 66], [-46, 78]);
  // Synagogue, built into the rim wall.
  add(3, 1, [-39.5, 184.8], [-44, 182], [-55, 197], [-45, 205], [-33.5, 191.5]); add(3, 1, [-33, 191], [-36.6, 188.4]); add(2, 0.8, [-45, 205], [-33, 231], [-18, 224], [-27, 202]); add(1.8, 0.7, [-29, 223], [-39, 202], [-32, 192], [-29, 198]);
  // Dovecote tower on the western rim, and the round one on the south side, where ashes may have been kept.
  box(3.6, 0.9, -90, 112, -83.5, 118.5); add(3, 0.7, [-86.7, 112], [-86.7, 116]); { const r = 3.9, c: P = [33, -211]; add(1.8, 0.8, ...Array.from({ length: 15 }, (_, k): P => [c[0] + Math.sin(0.3 + k * 0.4) * r, c[1] + Math.cos(0.3 + k * 0.4) * r])); }
  // Small palaces and dwellings elsewhere, as mapped.
  box(1.7, 0.8, 21, -97, 41, -77); add(1.5, 0.7, [27, -77], [27, -86]); add(1.5, 0.7, [34, -97], [34, -86]); box(1.6, 0.8, -28, -68, -12, -55); add(1.4, 0.7, [-20, -65], [-20, -57]);
  // Northern palace. Top: living rooms behind the half round balcony. Middle: two round walls. Bottom: the square terrace.
  add(2.6, 0.9, [44, 266], [44, 282]); add(2.6, 0.9, [68, 266], [68, 282]); add(2.9, 1, [44, 266], [54, 266]); add(2.9, 1, [57, 266], [68, 266]); add(2.5, 0.8, [51, 266], [51, 274]); add(2.5, 0.8, [51, 276], [51, 282]); add(2.5, 0.8, [61, 266], [61, 274]); add(2.5, 0.8, [61, 276], [61, 282]); add(2.5, 0.8, [44, 274], [51, 274]); add(2.5, 0.8, [61, 274], [68, 274]);
  for (const [cx, cy, r, h, a, b] of [[56, 283, 8.8, 0.9, -90, 90], [56, 283, 5.6, 0.45, -90, 90], [67, 303.5, 7.5, 1, 0, 360], [67, 303.5, 4.9, 1.2, 0, 360]]) add(h, 0.9, ...Array.from({ length: 21 }, (_, k): P => { const t = ((a + ((b - a) * k) / 20) * Math.PI) / 180; return [cx + Math.sin(t) * r, cy + Math.cos(t) * r]; }));
  add(5.4, 0.9, [62.2, 320.4], [76.8, 320.4]);
  return out;
}
/** The walls in one square of the map, and whether something else the map has there should give way. */
export function masada(x: number, y: number, size: number): { walls: Wall[]; gone: (a: number, b: number) => boolean } | null {
  const k = 2 ** 14, x0 = (((ROCK.lon + 180) / 360) * k - x) * size, z0 = ((0.5 - Math.asinh(Math.tan((ROCK.lat * Math.PI) / 180)) / (2 * Math.PI)) * k - y) * size; if (Math.abs(x0 - size / 2) > size || Math.abs(z0 - size / 2) > size) return null;
  const sets: [number, number, number, number][] = [[-110, -27, -48, 37], [-50, 48, -20, 82], [-58, 180, -16, 233], [-8, 148, 74, 246], [40, 262, 82, 340], [-113, 86, -80, 120], [20, -98, 42, -76], [-30, -70, -11, -54], [28, -217, 40, -206]];
  return { walls: plan().map((w) => ({ line: Float64Array.from(w.l.flatMap(([e, n]) => [x0 + e, z0 - n])), kind: "wall", h: w.h, thick: w.t, rgb: "a8835c", rubble: true })), gone: (a, b) => { const e = a - x0, n = z0 - b; return sets.some((s) => e > s[0] && n > s[1] && e < s[2] && n < s[3]); } };
}
const TONES = ["a48c6e", "b39b7c", "947b60", "bfa98a", "8b7359", "ab9476"].map(linear), JOINT = linear("6d5a45");
/** A stretch of wall laid of rough stones, each a little different; its top is broken. Ends, half thickness, foot, tops. */
export function rubble(m: Sink, ax: number, az: number, bx: number, bz: number, half: number, y0: number, ya: number, yb: number): void {
  const L = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux, cols = Math.max(1, Math.round(L / 0.85)), rows = Math.max(1, Math.round((Math.max(ya, yb) - y0) / 0.48)), seed = Math.floor(ax * 13.7 + az * 7.1);
  const quad = (p: V[], n: V, c: V): void => { const v = p.map((q) => m.v(q[0], q[1], q[2], n, 2, c[0], c[1], c[2])); m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
  const top = (t: number): number => { const c = Math.min(cols - 1, Math.max(0, Math.floor(t * cols))); return ya + (yb - ya) * ((c + 0.5) / cols) - hash(seed, c) * 0.42; };
  for (const s of [1, -1]) for (let c = 0; c < cols; c++) { const H = top((c + 0.5) / cols) - y0; for (let j = 0; j < rows; j++) {
    // Each stone fills its place loosely; the dark of the joints is the wall behind.
    const e = c + (j % 2 ? 0.45 : 0) - 0.02, r = (i: number): number => hash(seed + c * 3 + i, j * 5 + s), g = (q: number, v: number, i: number): V => { const t = Math.max(0, Math.min(1, (e + q + (r(i) - 0.5) * 0.14) / cols)) * L, o = (half + 0.02 + r(9) * 0.07) * s, y = y0 + H * Math.max(0, Math.min(1, (j + v + (r(i + 4) - 0.5) * 0.18) / rows)); return [ax + ux * t + nx * o, y, az + uz * t + nz * o]; };
    const q = [g(0.05, 0.07, 0), g(0.95, 0.07, 1), g(0.93, 0.95, 2), g(0.07, 0.95, 3)], w = (r(6) - 0.5) * 0.3, n: V = [nx * s + ux * w, 0.1 + r(7) * 0.15, nz * s + uz * w], l = Math.hypot(...n); quad(s > 0 ? q : [q[1], q[0], q[3], q[2]], [n[0] / l, n[1] / l, n[2] / l], TONES[Math.floor(r(8) * TONES.length)]); }
    const H0 = y0 + H, t0 = (c / cols) * L, t1 = ((c + 1) / cols) * L, o = half * s, B: V[] = [[ax + ux * t0 + nx * o, y0, az + uz * t0 + nz * o], [ax + ux * t1 + nx * o, y0, az + uz * t1 + nz * o], [ax + ux * t1 + nx * o, H0, az + uz * t1 + nz * o], [ax + ux * t0 + nx * o, H0, az + uz * t0 + nz * o]]; quad(s > 0 ? B : [B[1], B[0], B[3], B[2]], [nx * s, 0, nz * s], JOINT); }
  for (let c = 0; c < cols; c++) { const t0 = (c / cols) * L, t1 = ((c + 1) / cols) * L, y = top((c + 0.5) / cols), at = (t: number, o: number, h: number): V => [ax + ux * t + nx * o, h, az + uz * t + nz * o], T = TONES[Math.floor(hash(seed, c * 5) * TONES.length)]; quad([at(t0, half, y), at(t1, half, y), at(t1, -half, y), at(t0, -half, y)], [0, 1, 0], T); if (c + 1 < cols) { const z = top((c + 1.5) / cols); if (Math.abs(z - y) > 0.03) { const d = z < y ? 1 : -1, a = at(t1, half * d, Math.max(y, z)), b = at(t1, -half * d, Math.max(y, z)), e = at(t1, -half * d, Math.min(y, z)), f = at(t1, half * d, Math.min(y, z)); quad([a, b, e, f], [ux * d, 0, uz * d], T); } } }
  for (const [x, z, y, s] of [[ax, az, top(0), -1], [bx, bz, top(0.999), 1]]) quad([[x + nx * half * s, y0, z + nz * half * s], [x - nx * half * s, y0, z - nz * half * s], [x - nx * half * s, y, z - nz * half * s], [x + nx * half * s, y, z + nz * half * s]], [ux * s, 0, uz * s], TONES[2]);
}

const PLASTER = "d9c19a", STONE = "b8946b";
/** The synagogue's four tiers of plastered benches and its columns. Front to the south-east, where the door is. */
export function masadaBenches(f: Front): void {
  for (let i = 0; i < 4; i++) { const y = (i + 1) * 0.36, d = 0.42 * (4 - i); f.block(-6.4, 6.4, y - 0.37, y, -5.9, -5.9 + d, i % 2 ? PLASTER : "cfb58c"); for (const s of [-1, 1]) f.block(s > 0 ? 6.4 - d : -6.4, s > 0 ? 6.4 : -6.4 + d, y - 0.37, y, -5.9, 4.2, i % 2 ? PLASTER : "cfb58c"); }
  f.block(-6.4, 6.4, -0.3, 0.02, -5.9, 5.6, "c3a57c"); for (const [u, w, h] of [[-2.7, -2.6, 1.5], [0, -2.6, 0.7], [2.7, -2.6, 1.9], [-2.7, 1.9, 1.1], [2.7, 1.9, 1.3]]) for (let y = 0, k = 0; y < h; y += 0.38, k++) f.body(u + (k % 2) * 0.03, w, [[0.3, y], [0.33, y + 0.05], [0.33, y + 0.33], [0.3, y + 0.37], [0, y + 0.375]], k % 2 ? STONE : "c2a079", 14);
}
export const BENCH_STOPS = (): Stop[] => [[-6.4, -4.4, 6.4, -4.4, 0.1, 1.4], ...[-1, 1].map((s): Stop => [s * 4.9, -5.9, s * 4.9, 4.2, 0.1, 1.4]), ...[[-2.7, -2.6], [0, -2.6], [2.7, -2.6], [-2.7, 1.9], [2.7, 1.9]].map(([u, w]): Stop => [u, w, u + 0.05, w, 0.36, 2])];
/** The lowest terrace of the northern palace: fluted half columns of plaster against the rock and between them panels painted to look like marble. Looks north. */
export function masadaLow(f: Front): void {
  f.block(-7.6, 7.6, -6, 0.05, -6.4, 6.4, "b39064"); f.block(-7.2, 7.2, 0, 5.2, -6.4, -5.7, STONE); f.side(2).flat(-7.2, 7.2, -6, 5.2, 6.41, STONE); const M = ["a8543c", "6f7d5a", "c9a24e", "8d5f4a", "b8863c"];
  for (let i = 0; i < 6; i++) { const u = -6 + i * 2.4; f.block(u - 0.42, u + 0.42, 0, 0.35, -5.75, -5.05, PLASTER); f.body(u, -5.5, [[0.42, 0.35], [0.36, 0.5], [0.35, 3.9], [0.44, 4], [0.36, 4.1], [0.5, 4.5]], "e2d3b4", 16); for (let k = 0; k < 7; k++) { const a = (k / 6 - 0.5) * 2.6; f.block(u + Math.sin(a) * 0.355 - 0.018, u + Math.sin(a) * 0.355 + 0.018, 0.55, 3.85, -5.5 + Math.cos(a) * 0.355 - 0.02, -5.5 + Math.cos(a) * 0.355 + 0.012, "b9a57f"); } f.block(u - 0.5, u + 0.5, 4.5, 4.7, -5.9, -4.95, PLASTER);
    if (i < 5) { const c = u + 1.2; f.flat(c - 0.76, c + 0.76, 0.1, 1.9, -5.68, PLASTER); f.flat(c - 0.68, c + 0.68, 0.45, 1.75, -5.67, M[i]); f.flat(c - 0.6, c + 0.6, 0.53, 1.67, -5.66, ["c4745a", "87966f", "dbb968", "a5755c", "cc9c52"][i]); for (let k = 0; k < 5; k++) f.flat(c - 0.55 + k * 0.23, c - 0.5 + k * 0.23, 0.55 + (k % 2) * 0.2, 1.3 + (k % 3) * 0.15, -5.65, M[i]); f.flat(c - 0.76, c + 0.76, 0.1, 0.38, -5.67, "5b4a3a"); } }
  for (const [u, w, h] of [[-4.2, 3.2, 3.4], [-1.4, 3.2, 1.6], [1.4, 3.2, 2.7], [4.2, 3.2, 0.9], [-4.2, -0.6, 1.2], [4.2, -0.6, 2.9], [-4.2, -3.2, 2.2], [4.2, -3.2, 1.1]]) { f.block(u - 0.42, u + 0.42, 0, 0.3, w - 0.42, w + 0.42, PLASTER); f.body(u, w, [[0.36, 0.3], [0.33, 0.42], [0.32, h], [0, h + 0.02]], "d9c8a6", 16); }
  for (const s of [-1, 1]) f.block(s > 0 ? 7.1 : -7.6, s > 0 ? 7.6 : -7.1, -0.2, 0.9, -5.7, 6.4, STONE); f.block(-7.6, 7.6, -0.2, 0.8, 5.9, 6.4, STONE);
}
export const LOW_STOPS = (): Stop[] => [[-7.2, -5.3, 7.2, -5.3, 0.3, 5], [-7.3, -5.7, -7.3, 6.2, 0.2, 2], [7.3, -5.7, 7.3, -1.5, 0.2, 2], [7.3, 1, 7.3, 6.2, 0.2, 2], [-7.3, 6.15, 7.3, 6.15, 0.2, 2], ...[[-4.2, 3.2], [-1.4, 3.2], [1.4, 3.2], [4.2, 3.2], [-4.2, -0.6], [4.2, -0.6], [-4.2, -3.2], [4.2, -3.2]].map(([u, w]): Stop => [u, w, u + 0.05, w, 0.4, 2])];
