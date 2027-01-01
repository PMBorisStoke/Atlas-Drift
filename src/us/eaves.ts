import type { Front } from "./fronts";
import { beam, linear, turned, type Sink, type V } from "./sculpt";

/** Roofs of eastern Asia: wide eaves that lift at the corners, slopes that steepen toward the ridge, gables set into hips, and the posts and beams that carry them. */
export interface Style { /** posts, plaster, tiles, doors, ridge, stone */ post: string; wall: string; tile: string; door: string; ridge: string; stone: string; /** how far a corner lifts, in parts of the overhang */ lift: number; /** paint under the eaves */ under: string; round?: boolean }
export const STYLES: Record<string, Style> = {
  japan: { post: "5b4334", wall: "e9e3d5", tile: "62676b", door: "6b5040", ridge: "54585c", stone: "9b968c", lift: 0.26, under: "77604c" },
  red: { post: "b23a26", wall: "efe9dc", tile: "686c70", door: "8e3324", ridge: "585c60", stone: "a5a096", lift: 0.28, under: "b9452f" },
  china: { post: "8c2f22", wall: "8b8a86", tile: "6c6f6d", door: "7c2c21", ridge: "5f6260", stone: "b5b0a4", lift: 0.34, under: "2f6a66" },
  palace: { post: "97301f", wall: "9c3a28", tile: "d09c34", door: "8a2b1c", ridge: "c2882a", stone: "ddd8cc", lift: 0.3, under: "2b6a72" },
  castle: { post: "d9d5ca", wall: "f1eee6", tile: "7f858a", door: "5a4a3c", ridge: "d3d0c6", stone: "a39c8d", lift: 0.24, under: "e9e6de" },
  korea: { post: "8a3527", wall: "ded5c2", tile: "54585b", door: "4d7a63", ridge: "d5d1c6", stone: "aaa69b", lift: 0.34, under: "3c7a64" },
  south: { post: "8d3a26", wall: "dcc9a2", tile: "b5633d", door: "7a3526", ridge: "a65536", stone: "b0a898", lift: 0.5, under: "3f7a66" },
};
const TILE = 7;
type At = (u: number, y: number, w: number) => V;
const turn4 = (k: number, x: number, d: number): [number, number] => (k === 0 ? [x, d] : k === 1 ? [d, -x] : k === 2 ? [-x, -d] : [-d, x]);

/** One side of a roof: from an outer edge (half its length, distance from the middle) to an inner one. */
function slope(m: Sink, at: At, k: number, l0: number, l1: number, d0: number, d1: number, y: (s: number) => number, lift: number, c: V, mat: number, rows: number, cols: number, down = false): void {
  const g: V[][] = []; for (let j = 0; j <= rows; j++) { const s = j / rows, l = l0 + (l1 - l0) * s, d = d0 + (d1 - d0) * s, q: V[] = []; for (let i = 0; i <= cols; i++) { const t = (i / cols) * 2 - 1, e = Math.sign(t) * (1 - (1 - Math.abs(t)) ** 1.35), [u, w] = turn4(k, l * e, d); q.push(at(u, y(s) + lift * Math.abs(e) ** 5 * (1 - s) ** 2, w)); } g.push(q); }
  const id = g.map((q, j) => q.map((p, i) => { const a = g[j][Math.max(0, i - 1)], b = g[j][Math.min(cols, i + 1)], e = g[Math.max(0, j - 1)][i], f = g[Math.min(rows, j + 1)][i], x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], z = [f[0] - e[0], f[1] - e[1], f[2] - e[2]]; let n: V = [x[1] * z[2] - x[2] * z[1], x[2] * z[0] - x[0] * z[2], x[0] * z[1] - x[1] * z[0]]; const h = (Math.hypot(...n) || 1) * (n[1] > 0 === down ? -1 : 1); n = [n[0] / h, n[1] / h, n[2] / h]; return m.v(p[0], p[1], p[2], n, mat, c[0], c[1], c[2]); }));
  const A = g[0][0], B = g[0][cols], C = g[rows][cols >> 1], ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), flip = ny > 0 === down;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = id[j][i], b = id[j][i + 1], e = id[j + 1][i + 1], f = id[j + 1][i]; if (flip) m.idx.push(a, e, b, a, f, e); else m.idx.push(a, b, e, a, e, f); }
}
/** The edge of the eaves, and their painted underside back to the wall. */
function edge(m: Sink, at: At, a: number, b: number, aw: number, bw: number, e: number, lift: number, s: Style, thick: number, fine: boolean): void {
  const dark = linear(s.ridge), under = linear(s.under), n = fine ? 12 : 8;
  for (let k = 0; k < 4; k++) {
    const [l, d, lw, dw] = k % 2 ? [b, a, bw, aw] : [a, b, aw, bw]; slope(m, at, k, l - 0.05, lw, d - 0.05, dw, (t) => e - thick + t * (d - dw) * 0.16, lift, under, 2, 1, n, true);
    for (let i = 0; i < n; i++) { const q = (x: number, y: number) => { const t = (x / n) * 2 - 1, r = Math.sign(t) * (1 - (1 - Math.abs(t)) ** 1.35), [u, w] = turn4(k, l * r, d); return at(u, y + lift * Math.abs(r) ** 5, w); }, v = [q(i, e - thick), q(i + 1, e - thick), q(i + 1, e), q(i, e)], [nu, nw] = turn4(k, 0, 1), o = at(0, 0, 0), p = at(nu, 0, nw), id = v.map((z) => m.v(z[0], z[1], z[2], [p[0] - o[0], 0, p[2] - o[2]], 2, dark[0], dark[1], dark[2])); m.idx.push(id[0], id[1], id[2], id[0], id[2], id[3]); m.idx.push(id[0], id[2], id[1], id[0], id[3], id[2]); }
    if (fine) { const c = linear(s.post); const count = Math.round((l * 2) / 0.55); for (let i = 0; i < count; i++) { const x = -l + ((i + 0.5) * l * 2) / count, f = (x / l), up = lift * Math.abs(f) ** 5, [u0, w0] = turn4(k, x, d - 0.25), lim = Math.max(dw, d - (l - Math.abs(x))), [u1, w1] = turn4(k, x, lim); if (d - lim > 0.5) beam(m, at(u0, e - thick - 0.06 + up, w0), at(u1, e - thick - 0.06 + (d - lim) * 0.16 + up * 0.3, w1), 0.15, c); } }
  }
}
export interface Roof { a: number; b: number; /** half sizes of the walls beneath */ aw: number; bw: number; e: number; rise: number; kind?: "hipgable" | "hip" | "gable" | "skirt"; /** skirt: half sizes of the walls it leans on */ ai?: number; bi?: number; fine?: boolean; sag?: number }
/** A whole roof, or the skirt of one around a storey. */
export function roof(m: Sink, at: At, r: Roof, s: Style): void {
  const { a, b, e, rise, fine = false } = r, kind = r.kind ?? "hipgable", k = r.sag ?? 0.38, tile = linear(s.tile), ridge = linear(s.ridge), over = Math.min(a - r.aw, b - r.bw), lift = kind === "gable" ? over * 0.1 : s.lift * Math.max(0.6, over), S = (t: number) => e + rise * ((1 - k) * t + k * t * t), cols = fine ? 14 : 8, thick = Math.min(0.5, 0.16 + over * 0.1), bar = Math.min(0.75, 0.2 + b * 0.04);
  edge(m, at, a, b, r.aw, r.bw, e, lift, s, thick, fine);
  const hips = (a1: number, b1: number, y: (t: number) => number) => { for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const p = (t: number): V => at(x * (a + (a1 - a) * t), y(t) + lift * (1 - t) ** 2 + bar * 0.35, z * (b + (b1 - b) * t)); for (let i = 0; i < 4; i++) beam(m, p(i / 4), p((i + 1) / 4), bar, ridge); const q = p(0), o = p(0.04); beam(m, [q[0], q[1] + bar * 0.3, q[2]], [q[0] + (q[0] - o[0]) * 0.6, q[1] + bar * 1.3, q[2] + (q[2] - o[2]) * 0.6], bar * 0.9, ridge, bar * 0.3); } };
  if (kind === "skirt") { const ai = r.ai!, bi = r.bi!, y = (t: number) => S(t); for (let q = 0; q < 4; q++) q % 2 ? slope(m, at, q, b, bi, a, ai, y, lift, tile, TILE, 4, cols) : slope(m, at, q, a, ai, b, bi, y, lift, tile, TILE, 4, cols); hips(ai, bi, y); return; }
  const g = kind === "gable" ? 0 : kind === "hip" ? Math.min(a, b) : Math.min(b * 0.5, a * 0.42), t1 = g / b, a1 = a - g, b1 = b - g, y = (t: number) => S(t * t1), out = Math.min(0.9, over * 0.35) * (kind === "hip" ? 0 : 1), top = e + rise;
  if (g) { for (let q = 0; q < 4; q++) q % 2 ? slope(m, at, q, b, b1, a, a1, y, lift, tile, TILE, 4, cols) : slope(m, at, q, a, a1, b, b1, y, lift, tile, TILE, 4, cols); hips(a1, b1, y); }
  if (b1 > 0.05) {
    for (const q of [0, 2]) slope(m, at, q, a1 + out, a1 + out, b1, 0, (t) => S(t1 + (1 - t1) * t), kind === "gable" ? lift : 0, tile, TILE, 5, kind === "gable" ? 6 : 2);
    for (const sgn of [-1, 1]) {
      const x = sgn * (a1 - (kind === "gable" ? over * 0.6 : 0.1)), n = 5, c = linear(s.wall), p = (w: number): V => at(x, S(t1 + (1 - t1) * (1 - Math.abs(w))) - 0.06, w * b1), o = at(0, 0, 0), z = at(sgn, 0, 0), N: V = [z[0] - o[0], 0, z[2] - o[2]], lo = S(t1) - (kind === "gable" ? rise * 0.05 : 0.2);
      for (let i = -n; i < n; i++) { const v = [at(x, lo, (i / n) * b1), at(x, lo, ((i + 1) / n) * b1), p((i + 1) / n), p(i / n)].map((d) => m.v(d[0], d[1], d[2], N, 2, c[0], c[1], c[2])); if (sgn < 0) m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); }
      const board = linear(s.post), x2 = sgn * (a1 + out), lq = (w: number, dy: number): V => at(x2, S(t1 + (1 - t1) * (1 - Math.abs(w))) + dy, w * b1);
      for (let i = -n; i < n; i++) { beam(m, lq(i / n, -bar * 0.45), lq((i + 1) / n, -bar * 0.45), bar * 0.7, board); beam(m, lq(i / n, bar * 0.35), lq((i + 1) / n, bar * 0.35), bar * 0.8, ridge); }
      // Posts and a tie beam in the gable, and the pendant where the boards meet.
      const h = top - S(t1); if (b1 > 2) { beam(m, at(x + sgn * 0.06, S(t1) + h * 0.32, -b1 * 0.62), at(x + sgn * 0.06, S(t1) + h * 0.32, b1 * 0.62), 0.22, board); beam(m, at(x + sgn * 0.06, lo, 0), at(x + sgn * 0.06, top - 0.3, 0), 0.22, board); } beam(m, at(x2, top - bar, 0), at(x2, top - bar * 2.6, 0), bar * 0.8, board, bar * 0.3);
    }
  }
  const len = Math.max(0.1, a1 + out), th = bar * (kind === "hip" && a - b < 0.3 ? 0.1 : 1); beam(m, at(-len, top + th * 0.5, 0), at(len, top + th * 0.5, 0), th * 1.3, ridge); beam(m, at(-len, top + th * 1.2, 0), at(len, top + th * 1.2, 0), th * 0.8, ridge);
  if (len > 0.5) for (const sgn of [-1, 1]) { beam(m, at(sgn * (len - th * 0.4), top + th, 0), at(sgn * (len - th * 1.1), top + th * 3.6, 0), th * 1.5, ridge, th * 0.5); }
}
/** A storey on posts: bays of plaster, lattice doors in the middle bays, beams, and brackets under the eaves. Seen from all four sides. */
export function storey(f: Front, aw: number, bw: number, y0: number, y1: number, s: Style, o: { doors?: "front" | "all" | "none"; bay?: number; solid?: boolean; rail?: number; fine?: boolean } = {}): void {
  const H = y1 - y0, br = Math.min(H * 0.24, 1.5), yb = y1 - br, r = Math.min(0.42, 0.13 + H * 0.022), bay = o.bay ?? Math.max(2, Math.min(4.6, H * 0.72));
  f.block(-aw + 0.05, aw - 0.05, y0, y1, -bw + 0.05, bw - 0.05, s.wall);
  for (let k = 0; k < 4; k++) {
    const g = f.side(k), [l, d] = k % 2 ? [bw, aw] : [aw, bw], n = Math.max(1, Math.round((l * 2 - r * 2) / bay) | (k % 2 ? 0 : 1)), w = (l * 2 - r * 2) / n, x = (i: number) => -l + r + i * w;
    for (let i = k % 2 ? 1 : 0; i < n + (k % 2 ? 0 : 1); i++) { const p = g.at(x(i), 0, d - r * 0.2); turned(f.sink, p[0], f.foot, p[2], [[r, y0], [r, yb]], linear(s.post), o.fine ? 10 : 6); }
    for (const y of [y0 + 0.12, y0 + (yb - y0) * 0.72, yb - 0.1]) g.block(-l, l, y - 0.12, y + 0.12, d - 0.05, d + r * 0.55, s.post);
    const yt = y0 + (yb - y0) * 0.72 - 0.12; for (let i = 0; i < n; i++) { const u0 = x(i) + r, u1 = x(i + 1) - r, mid = Math.abs(i - (n - 1) / 2), door = o.doors === "all" || (o.doors ?? "front") === "front" && k === 0 && mid <= Math.max(0.5, n * (s === STYLES.palace || s === STYLES.korea ? 0.5 : 0.3)) || o.doors === "front" && k === 2 && mid < 0.6; 
      if (door) { g.flat(u0, u1, y0 + 0.24, yt, d + 0.03, s.door); const c = Math.max(2, Math.round((u1 - u0) / 0.5)); g.flat(u0 + 0.1, u1 - 0.1, y0 + (yt - y0) * 0.42, yt - 0.1, d + 0.045, "2c2622"); for (let j = 0; j <= c; j++) { const u = u0 + ((u1 - u0) * j) / c; g.flat(u - 0.045, u + 0.045, y0 + 0.24, yt, d + 0.06, s.post); } for (const q of [0.42, 0.62, 0.8]) g.flat(u0, u1, y0 + (yt - y0) * q - 0.04, y0 + (yt - y0) * q + 0.04, d + 0.065, s.post); }
      else if (s === STYLES.japan || s === STYLES.korea) { if (u1 - u0 > 1.4 && k !== 2) { const c = (u0 + u1) / 2, e = (u1 - u0) * 0.28; g.flat(c - e, c + e, y0 + H * 0.24, yt - 0.1, d + 0.03, "3a322b"); for (let j = -2; j <= 2; j++) g.flat(c + (e * j) / 2.4 - 0.035, c + (e * j) / 2.4 + 0.035, y0 + H * 0.24, yt - 0.1, d + 0.05, s.post); } } }
    if (/^(2f6a66|2b6a72|3c7a64|3f7a66)$/.test(s.under)) { g.flat(-l, l, yt + 0.24, yb - 0.2, d + 0.02, s.under); for (let i = 0; i < n; i++) { const c = (x(i) + x(i + 1)) / 2; g.flat(c - w * 0.16, c + w * 0.16, yt + 0.3, yb - 0.26, d + 0.035, i % 2 ? "c9a04a" : "3f8a6e"); } }
    // Brackets step outward over every post and between them.
    g.flat(-l, l, yb, y1, d + 0.02, s.wall); const nb = o.fine ? n * 2 : n; for (let i = 0; i <= nb; i++) { const u = -l + r + (i * (l * 2 - r * 2)) / nb; for (let j = 0; j < 3; j++) g.block(u - 0.16 - j * 0.16, u + 0.16 + j * 0.16, yb + (br * j) / 3, yb + (br * (j + 0.72)) / 3, d, d + 0.25 + j * 0.28 * Math.min(1.6, br), j === 1 ? s.under : s.post); }
    if (o.rail) { const e = o.rail; g.block(-l - e, l + e, y0 - 0.18, y0, d - 0.1, d + e, s.post); g.block(-l - e, l + e, y0 + 0.82, y0 + 0.94, d + e - 0.14, d + e, s.post); g.block(-l - e, l + e, y0 + 0.4, y0 + 0.48, d + e - 0.12, d + e - 0.02, s.post); const c = Math.round((l + e) / 0.9); for (let i = -c; i <= c; i++) { const u = ((l + e - 0.07) * i) / c; g.block(u - 0.06, u + 0.06, y0, y0 + 0.84, d + e - 0.13, d + e - 0.01, s.post); } }
  }
}
/** A tower of several storeys, each smaller than the one below, and the ringed spire on top. `half` is half the width of the lowest eaves. */
export function pagoda(f: Front, half: number, n: number, y0: number, H: number, s: Style, fine = false, spire = 0.27): void {
  const at: At = (u, y, w) => f.at(u, y, w), top = y0 + (H - y0) * (1 - spire), h = (top - y0) / (n + 0.3), e = (i: number) => half * (1 - (i * 0.34) / Math.max(4, n)), w = (i: number) => e(i) * 0.55;
  for (let i = 0; i < n; i++) { const yb = y0 + h * i + (i ? h * 0.28 : 0), ye = y0 + h * (i + 0.72) + (i ? 0 : h * 0.06), last = i === n - 1; storey(f, w(i), w(i), yb, ye + h * 0.1, s, { doors: i ? "none" : "all", bay: (w(i) * 2) / 3.2, rail: i ? w(i) * 0.14 : 0, fine }); roof(f.sink, at, { a: e(i), b: e(i), aw: w(i), bw: w(i), e: ye, rise: last ? h * 0.72 : h * 0.5, kind: last ? "hip" : "skirt", ai: w(i) * 1.04, bi: w(i) * 1.04, fine }, s); }
  const yt = y0 + h * (n - 0.28) + h * 0.72, L = H - yt, c = s === STYLES.red ? "b8893c" : "6d6a58"; f.block(-half * 0.09, half * 0.09, yt - 0.3, yt + L * 0.06, -half * 0.09, half * 0.09, c); f.body(0, 0, [[half * 0.02 + 0.06, yt], [0.05, H]], c, 8); f.body(0, 0, [[half * 0.085, yt + L * 0.06], [half * 0.07, yt + L * 0.12], [half * 0.03, yt + L * 0.14]], c, 12);
  for (let i = 0; i < 9; i++) { const y = yt + L * (0.18 + i * 0.065), r = half * (0.085 - i * 0.0045); f.body(0, 0, [[r, y], [r, y + L * 0.022], [r * 0.3, y + L * 0.022]], c, 12); f.body(0, 0, [[r * 0.3, y], [r, y]], c, 12); } f.body(0, 0, [[0.05, yt + L * 0.86], [half * 0.03, yt + L * 0.89], [0.05, yt + L * 0.93], [half * 0.025, yt + L * 0.96], [0, H]], c, 8);
}
/** A tall paper lantern with black rims. `text` is drawn in strokes on its front and back, top to bottom. */
const INK: Record<string, number[][]> = {
  雷: [[2, 9.6, 8, 9.6], [1, 8.2, 9, 8.2], [1, 8.2, 0.7, 6.7], [9, 8.2, 8.6, 6.8], [5, 9.6, 5, 5.4], [2.6, 7.3, 3.9, 7.1], [2.6, 6.2, 3.9, 6], [6.1, 7.3, 7.4, 7.1], [6.1, 6.2, 7.4, 6], [1.8, 4.6, 8.2, 4.6], [1.8, 4.6, 1.8, 0.2], [8.2, 4.6, 8.2, 0.2], [1.8, 0.3, 8.2, 0.3], [1.8, 2.4, 8.2, 2.4], [5, 4.6, 5, 0.3]],
  門: [[1, 9.7, 1, 0], [1, 9.6, 4.3, 9.6], [4.3, 9.7, 4.3, 5.8], [1, 7.8, 4.3, 7.8], [1, 5.9, 4.3, 5.9], [5.7, 9.6, 9, 9.6], [9, 9.7, 9, 0.2], [9, 0.2, 7.9, 0.7], [5.7, 9.7, 5.7, 5.8], [5.7, 7.8, 9, 7.8], [5.7, 5.9, 9, 5.9]],
  小: [[5, 9.7, 5, 0.3], [5, 0.3, 3.8, 1], [3, 6.8, 1, 2.8], [7, 6.8, 9, 2.8]],
  舟: [[5, 10, 4.2, 8.7], [2.4, 8.6, 2.2, 3], [2.2, 3, 0.9, 0.2], [2.4, 8.6, 7.8, 8.6], [7.8, 8.6, 7.8, 0.4], [7.8, 0.4, 6.7, 0.9], [0.4, 4.6, 9.6, 4.6], [4.6, 7.5, 5.3, 6.1], [4.6, 3.7, 5.3, 2.3]],
  町: [[0.6, 8.8, 4.6, 8.8], [4.6, 8.9, 4.6, 2.2], [0.6, 2.3, 4.6, 2.3], [0.6, 8.9, 0.6, 2.2], [0.6, 5.5, 4.6, 5.5], [2.6, 8.8, 2.6, 2.3], [5.3, 8.6, 9.9, 8.6], [7.7, 8.6, 7.7, 0.4], [7.7, 0.4, 6.4, 1]],
};
export function lantern(f: Front, u: number, w: number, y0: number, h: number, r: number, text: string, c = "c0281c", ink = "15110f"): void {
  const k = Math.min(0.16 * h, 0.5), R = (y: number) => { const t = Math.min(1, Math.max(0, (y - k) / (h - 2 * k))), e = Math.abs(t * 2 - 1); return r * (1 - 0.3 * e ** 4); }, list: [number, number][] = []; for (let i = 0; i <= 26; i++) { const y = k + ((h - 2 * k) * i) / 26; list.push([R(y) * (i % 2 ? 0.975 : 1), y0 + y]); }
  f.body(u, w, list, c, 28); for (const [a, b] of [[0, k], [h - k, h]]) f.body(u, w, [[r * 0.3, y0 + a], [r * 0.73, y0 + a], [r * 0.73, y0 + b], [r * 0.3, y0 + b]], "1d1916", 24); f.body(u, w, [[r * 0.1, y0 + h], [r * 0.1, y0 + h + 1.2]], "1d1916", 6);
  const n = text.length, size = Math.min((h - 2 * k) / n * 0.84, r * 1.15), lin = linear(ink); for (const back of [0, 2]) { const g = f.side(back), su = back ? -u : u, sw = back ? -w : w; [...text].forEach((ch, i) => { const yc = y0 + k + (h - 2 * k) * (1 - (i + 0.5) / n); for (const [x0, a0, x1, a1] of INK[ch] ?? []) { const p = (t: number): V => { const x = ((x0 + (x1 - x0) * t) / 10 - 0.5) * size, y = yc + ((a0 + (a1 - a0) * t) / 10 - 0.5) * size, rr = R(y - y0) + 0.02, an = x / rr; return g.at(su + Math.sin(an) * rr, y, sw + Math.cos(an) * rr); }; for (let j = 0; j < 4; j++) beam(f.sink, p(j / 4), p((j + 1.06) / 4), size * 0.1, lin); } }); }
}
