import { ball, brick3, engrave, limb, skin } from "./carve";
import type { Front } from "./fronts";
import type { Stop } from "./fronts3";
import { linear, type V } from "./sculpt";

/** The Great Sphinx: 73.5 m long and 20.2 m high, cut from living rock in soft and hard beds, its lower parts faced with small blocks since antiquity.
 *  Frame: u north, y up, w east, from the middle of its mapped outline. Lengths, widths and heights are the published and mapped ones; the modelling between them is by eye. */
const ROCK = linear("c6a97a"), HEAD = linear("b9a07c"), CLAD = linear("cdb48b"), GRANITE = "a48c7c";
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** A value between the entries of a table that is ordered by its first column. */
const lie = (t: number[][], x: number, k: number): number => { if (x <= t[0][0]) return t[0][k]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) { const a = t[i - 1], b = t[i], s = (x - a[0]) / (b[0] - a[0]), q = s * s * (3 - 2 * s); return a[k] + (b[k] - a[k]) * q; } return t[t.length - 1][k]; };
const wave = (a: number, b: number) => Math.sin(a * 1.7 + Math.sin(b * 0.9)) * 0.5 + Math.sin(a * 0.61 + b * 1.3) * 0.5;
const bump = (x: number, y: number, a: number, b: number) => Math.exp(-(x * x) / (a * a) - (y * y) / (b * b));
/** The beds of the rock, by height: how far the wind has eaten into each, 0 for the hard ones. */
const BEDS: number[][] = [[0, 0.2], [3.4, 0.25], [4.2, 0.75], [4.9, 0.15], [5.5, 0.8], [6.2, 0.1], [6.7, 0.7], [7.3, 0.12], [7.9, 0.75], [8.5, 0.1], [9.1, 0.6], [9.6, 0], [10.4, 0.15], [11, 0.85], [11.7, 0.3], [12.3, 0.8], [12.9, 0.1], [13.4, 0]];
const eaten = (y: number, along: number) => lie(BEDS, y + wave(along * 0.35, 2) * 0.16, 1) * (0.75 + 0.25 * wave(along * 0.8, y));

/** Along the body: place, half width, height. */
const BODY: number[][] = [[-36.3, 3.4, 5.5], [-35.6, 4.8, 9], [-34, 5.7, 11.2], [-30, 6, 12], [-22, 5.9, 11.9], [-12, 5.6, 10.9], [-2, 5.6, 10.6], [6, 6, 10.9], [12, 6.3, 11.4], [16, 5.4, 11.2], [18, 4.5, 9.8], [19.4, 3.6, 8]];
export function sphinx(f: Front): void {
  const m = f.sink, put = (p: V): V => f.at(p[0], p[1], p[2]);
  // --- The body, bed upon bed.
  const rows: V[][] = [], cut: number[][] = [], up = 30, across = 10;
  for (let i = 0; i <= 74; i++) {
    const w = -36.3 + (55.7 * i) / 74, half = lie(BODY, w, 1), top = lie(BODY, w, 2) - (Math.abs(w + 9.5) < 0.9 ? 0.5 : 0), side: [number, number, number][] = [], row: V[] = [], c: number[] = [];
    for (let j = 0; j <= up; j++) { const y = (top * 0.96 * j) / up, k = y / top, e = eaten(y, w); side.push([half * (1 - 0.1 * k - 0.34 * clamp((k - 0.62) / 0.38) ** 2.2) - e * 0.72 + wave(w * 1.6, y * 1.4) * 0.09, y, 1.07 - e * 0.36]); }
    for (const [u, y, t] of side) { row.push([u, y - 0.3 * (y < 0.01 ? 1 : 0), w]); c.push(t); }
    const edge = side[up][0]; for (let j = 1; j < across; j++) { const u = edge * (1 - (2 * j) / across); row.push([u, top * 0.96 + top * 0.04 * (1 - (u / edge) ** 2) + wave(w * 0.9, u) * 0.12, w]); c.push(1.04 + 0.05 * wave(w * 0.7, u * 1.5)); }
    for (const [u, y, t] of side.slice().reverse()) { row.push([-u, y - 0.3 * (y < 0.01 ? 1 : 0), w]); c.push(t); }
    rows.push(row); cut.push(c);
  }
  // Rump and chest close in a rounded face.
  const shut = (r: V[], w: number): V[] => r.map(([u, y]): V => [u * 0.5, y * 0.86, w]), nought = (r: V[], w: number): V[] => r.map(([, y]): V => [0, y * 0.7, w]);
  const all = [nought(rows[0], -36.9), shut(rows[0], -36.75), ...rows, shut(rows[74], 19.9), nought(rows[74], 20)], cc = [cut[0], cut[0], ...cut, cut[74], cut[74]];
  skin(m, put, all, ROCK, (i, j) => cc[i][j], true);
  // Facing of small blocks, ragged along its top.
  for (const s of [1, -1]) {
    const shell: V[][] = []; for (let i = 0; i <= 110; i++) { const w = -34.4 + (53 * i) / 110, half = lie(BODY, w, 1), h = 4.4 + 0.44 * Math.round(1.6 * wave(Math.floor(i / 3) * 1.9, 3)) + (w < -30 ? 2.2 : 0), r: V[] = [-0.3, h * 0.35, h * 0.7, h, h].map((y, k): V => [s * (half + 0.28 - 0.1 * (y / h) - (k === 4 ? 1.1 : 0)), y, w]); shell.push(s > 0 ? r : r.reverse()); }
    skin(m, put, shell, CLAD, (i, j) => 1 + 0.06 * wave(i * 2.1, j), true, 3);
  }
  // --- Haunches, folded beneath, each with a paw along the flank.
  const THIGH: number[][] = [[-35.4, 5.4, 1.5], [-33.6, 7.4, 5.4], [-30, 8.9, 7.6], [-26, 9.5, 8.3], [-22, 9.6, 7.5], [-18, 9.2, 5.4], [-14.6, 8.2, 3], [-12, 6.6, 1.6]];
  for (const s of [1, -1]) {
    const l: V[][] = []; for (let i = 0; i <= 30; i++) { const w = -35.4 + (23.4 * i) / 30, out = lie(THIGH, w, 1), h = lie(THIGH, w, 2), r: V[] = Array.from({ length: 13 }, (_, j): V => { const a = (j / 12) * Math.PI * 0.5; return [s * (4.4 + (out - 4.4) * Math.cos(a) ** 0.55), h * Math.sin(a) ** 0.75 - (j ? 0 : 0.3), w]; }); l.push(s > 0 ? r : r.reverse()); }
    skin(m, put, l, CLAD, (i, j) => 1 + 0.07 * wave(i * 1.3, j * 1.1), true, 3);
    paw(f, s * 8.5, 1.5, -25, -8.2, 2, 2);
  }
  // --- Forelegs: 15 m of paw before the chest, out of broad shoulders.
  const ARM: number[][] = [[6, 0.4, 0.8, 5], [9, 1.9, 0.5, 8], [12, 2.7, 0.7, 7.7], [15, 2.7, 0.3, 6.3], [18, 2.5, 0, 4.9], [21, 2.35, 0, 4.2]];
  for (const [mid, half] of [[4.9, 2.35], [-5.3, 2.5]]) {
    const s = Math.sign(mid), l: V[][] = []; for (let i = 0; i <= 18; i++) { const w = 6 + (15 * i) / 18; l.push(arch(mid + s * lie(ARM, w, 2), lie(ARM, w, 1), lie(ARM, w, 3), w)); }
    skin(m, put, l, CLAD, (i, j) => 1 + 0.06 * wave(i, j), true, 3); paw(f, mid, half, 21, 39.2, 4.2, 3.6);
  }
  limb(m, put, [[-2.5, 1, -36.9, 0.6], [-6.5, 0.8, -36, 0.55], [-9.6, 0.7, -32, 0.5], [-10.5, 0.7, -26, 0.48], [-10.5, 0.9, -20, 0.46], [-9.8, 1.9, -15.5, 0.42], [-9, 2.2, -13.6, 0.5]], CLAD, 9);
  // Masonry boxes of Roman or older date against the flanks.
  for (const [u, w, h, a, b] of [[-7, 3.2, 3.4, 1.5, 2.1], [-6.9, -4, 2.2, 1.2, 1.5], [6.9, -2.2, 2.4, 1.2, 1.5], [7.1, 4.6, 1.8, 1, 1.2]]) brick3(m, put, [u, h / 2, w], [a, h / 2, b], CLAD);
  // --- The Dream Stela of Thutmose IV and the low walls of its small open chapel.
  { const R = 1.6, y0 = 3.6 - R, edge: [number, number][] = [[-1.09, 0], ...Array.from({ length: 17 }, (_, i): [number, number] => { const a = (i / 16 - 0.5) * 2 * Math.asin(1.09 / R); return [Math.sin(a) * R, y0 + Math.cos(a) * R]; }), [1.09, 0]];
    f.tri(edge.slice().reverse(), 21.4, GRANITE); skin(m, put, [edge.map(([u, y]): V => [u, y, 21.4]), edge.map(([u, y]): V => [u, y, 20.7])], linear(GRANITE), () => 0.92, true);
    // Its scene and text as Lepsius's draughtsman copied them in the 1840s; the lower third is lost.
    engrave(m, put, "dream", [[-1.09, 1.09].map((u): V => [u, 3.6, 21.41]), [-1.09, 1.09].map((u): V => [u, 3.6 - 2.18 * (1270 / 1024), 21.41])]); }
  for (const s of [-1, 1]) { f.block(s < 0 ? -2.5 : 1.3, s < 0 ? -1.3 : 2.5, 0, 1.5, 20.6, 21.2, "c4a97e"); f.block(s < 0 ? -2.6 : 2.2, s < 0 ? -2.2 : 2.6, 0, 1.1, 21.2, 24.6, "c4a97e"); }
  head(f);
}
const arch = (u: number, half: number, h: number, w: number): V[] => Array.from({ length: 19 }, (_, j): V => { const a = (j / 18) * Math.PI, c = Math.cos(a); return [u + half * Math.sign(c) * Math.abs(c) ** 0.45, h * Math.sin(a) ** 0.5 - (j % 18 ? 0 : 0.3), w]; });
/** A lion's paw lying forward: `h0` high at the wrist, `h1` over the toes. */
function paw(f: Front, u: number, half: number, w0: number, w1: number, h0: number, h1: number): void {
  const put = (p: V): V => f.at(p[0], p[1], p[2]), rows: V[][] = [], n = 20, toe = Math.min(2.6, (w1 - w0) * 0.2), groove = (j: number) => Math.abs(Math.cos((Math.cos((j / 18) * Math.PI) * 0.5 + 0.5) * Math.PI * 4)) ** 5;
  for (let i = 0; i <= n; i++) {
    const s = i / n, w = w0 + (w1 - toe - w0) * s, wide = half * (1 - 0.06 * Math.sin(s * Math.PI) + 0.06 * s);
    rows.push(arch(u, wide, h0 + (h1 - h0) * s, w));
  }
  for (let i = 1; i <= 8; i++) { const a = (i / 8) * Math.PI * 0.5, d = Math.sin(a), k = Math.cos(a); rows.push(arch(u, half * (1 - 0.12 * d ** 4), h1 * Math.max(0.02, k ** 0.6), 0).map(([x, y], j): V => [x, y * (1 - 0.1 * groove(j)), w1 - toe + toe * d - toe * 0.3 * groove(j) * d])); }
  skin(f.sink, put, rows, CLAD, (i, j) => (i > n - 2 ? 1 - 0.4 * groove(j) : 1) + 0.05 * wave(i * 1.7, j), true, 3);
}

/** The head: too small for the body, of harder stone, in the royal headcloth. Nose and beard are gone. */
const CLOTH: number[][] = [[9.6, 4.2, 3, 4.8], [11.2, 3.75, 2.9, 4.3], [12.3, 3.8, 2.6, 4.2], [12.7, 3.95, 2.3, 4.1], [13.4, 4.3, 1.1, 4], [14.6, 4.85, 0.9, 4.1], [16, 4.8, 0.8, 4.2], [17.2, 4.35, 1.3, 4.2], [17.9, 4, 4.1, 4.1], [18.6, 3.75, 3.95, 3.95], [19.3, 3.15, 3.3, 3.4], [19.85, 2.1, 2.2, 2.4], [20.2, 0.05, 0.05, 0.05]];
function head(f: Front): void {
  const m = f.sink, put = (p: V): V => f.at(p[0], p[1], p[2]), W = 13.3, n = 56, rows: V[][] = [], tone: number[][] = [];
  for (let i = 0; i <= 64; i++) {
    const y = 9.6 + (10.6 * i) / 64, a = lie(CLOTH, y, 1), fr = lie(CLOTH, y, 2), b = lie(CLOTH, y, 3), t: number[] = [];
    rows.push(Array.from({ length: n }, (_, j): V => {
      const q = (j / n) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q), p = 0.72, e = y < 13 ? eaten(y, q * 5) * 0.5 : 0, pleat = y > 13.2 && y < 19.6 ? Math.abs(Math.sin((y + 0.25 * Math.abs(c)) * Math.PI * 2.1)) ** 0.7 * 0.055 : 0; t.push(1 - e * 0.35 - (pleat ? 0.12 - pleat * 2.1 : 0));
      const k = 1 - e / 4 + pleat / 4 + wave(q * 3, y * 1.2) * 0.008; return [Math.sign(c) * Math.abs(c) ** p * a * k, y, W + Math.sign(s) * Math.abs(s) ** p * (s > 0 ? fr : b) * k];
    })); tone.push(t);
  }
  skin(m, put, rows, HEAD, (i, j) => tone[i][j]);
  // --- The face, 4 m broad, looking level to the east.
  const F: V[][] = [], shade: number[][] = [], y0 = 12.9, y1 = 18.15, X = 2.75, nx = 44, ny = 52;
  for (let i = 0; i <= ny; i++) {
    const y = y0 + ((y1 - y0) * i) / ny, r: V[] = [], t: number[] = [], jaw = 0.8 + 0.2 * clamp((y - y0) / 1.7) ** 0.7;
    for (let j = 0; j <= nx; j++) {
      const s = (j / nx) * 2 - 1, x = s * X * jaw, ax = Math.abs(x);
      let d = 3.55 * (1 - Math.abs(s) ** 2.6) ** 0.55 + 0.1 * clamp((y - 13) / 2) - 0.9 * clamp((13.35 - y) / 0.45) ** 2, k = 1;
      const socket = bump(ax - 1.08, y - 16.72, 0.62, 0.36), eye = bump(ax - 1.06, y - 16.68, 0.4, 0.2), lid = bump(ax - 1.06, y - 16.93 + (ax - 1.06) ** 2 * 0.25, 0.55, 0.07), brow = bump(ax - 1.05, y - 17.4 + (ax - 1.05) ** 2 * 0.2, 0.75, 0.13), line = bump(ax - 1.08, y - 16.45 - (ax - 1.06) ** 2 * 0.2, 0.5, 0.06);
      d += -0.34 * socket + 0.25 * eye + 0.1 * lid + 0.13 * brow; k -= 0.2 * socket + 0.22 * line - 0.12 * eye;
      // What is left of the nose: the root between the eyes, then a broken scar.
      d += 0.3 * bump(x, y - 16.9, 0.32, 0.6) + 0.12 * bump(ax - 0.42, y - 15.65, 0.2, 0.55) - 0.12 * bump(x, y - 15.75, 0.32, 0.5); k -= 0.2 * bump(x, y - 15.8, 0.42, 0.6) + 0.12 * bump(ax - 0.3, y - 15.35, 0.14, 0.12);
      const lip = 0.03 * (ax / 0.9) ** 2; d += 0.22 * bump(x, y - 14.98 - lip, 0.85, 0.15) + 0.2 * bump(x, y - 14.6 - lip, 0.75, 0.16) - 0.12 * bump(x, y - 14.79 - lip, 0.95, 0.05); k -= 0.34 * bump(x, y - 14.79 - lip, 0.95, 0.055) + 0.1 * bump(x, y - 14.3, 0.6, 0.12);
      d += 0.14 * bump(ax - 1.35, y - 15.6, 0.65, 0.6) + 0.14 * bump(x, y - 13.75, 0.75, 0.4) + wave(y * 5, x * 3) * 0.025; k += 0.05 * wave(y * 3.3, x * 1.6);
      r.push([x, y, W + 1.05 + Math.max(0, d)]); t.push(k);
    }
    F.push(r.reverse()); shade.push(t.reverse());
  }
  F.unshift(F[0].map(([x, y]): V => [x * 0.96, y - 0.12, W + 1])); shade.unshift(shade[0].map(() => 0.72));
  // Rows climb here, so they must run the other way round to face out.
  skin(m, put, F.map((r) => r.slice().reverse()), HEAD, (i, j) => shade[i][nx - j], true);
  for (const s of [-1, 1]) { // ears stand out before the cloth
    skin(m, put, Array.from({ length: 9 }, (_, i): V[] => { const a = (i / 8) * Math.PI, r = Math.sin(a), y = 16.35 - Math.cos(a) * 0.85; return Array.from({ length: 10 }, (_, j): V => { const b = (j / 10) * Math.PI * 2; return [s * (3 + Math.cos(b) * 0.42 * r), y, W + 1.75 + Math.sin(b) * 0.26 * r]; }); }), HEAD);
    ball(m, put, [s * 3.02, 16.45, W + 1.97], [0.2, 0.42, 0.08], [HEAD[0] * 0.66, HEAD[1] * 0.66, HEAD[2] * 0.66]);
  }
  // The band across the brow and the stump of the royal cobra.
  skin(m, put, [17.72, 17.8, 18.12, 18.2].map((y, i) => Array.from({ length: 25 }, (_, j): V => { const a = (j / 24) * Math.PI, o = i === 0 || i === 3 ? 0 : 0.14; return [-Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.72 * (4.02 + o), y, W + Math.sin(a) ** 0.72 * (4.12 + o)]; })), HEAD, () => 1.06, true);
  ball(m, put, [0, 18.55, W + 4], [0.24, 0.5, 0.3], HEAD);
}

const AROUND: [number, number][] = [[7.4, 39.2], [7.3, 17], [8.6, 12], [6.6, 6], [6.2, -6.4], [9.9, -7.6], [9.8, -31], [5, -36.8], [-5.4, -36.8], [-10.8, -31], [-10.8, -7.6], [-6.2, -6.4], [-6.6, 6], [-8.8, 12], [-7.8, 17], [-7.9, 39.2], [-2.7, 39.2], [-2.6, 20.8], [2.4, 20.8], [2.5, 39.2]];
export const SPHINX_STOPS = (): Stop[] => [...AROUND.map((p, i): Stop => { const q = AROUND[(i + 1) % AROUND.length]; return [p[0], p[1], q[0], q[1], 0.1, i < 1 || i > 13 ? 3.6 : 9]; }), [-7, 1.2, -7, 5.2, 1.5, 3.4], [-1, 21, 1, 21, 0.4, 3.6]];
/** Hollows the quarrymen left, and the levelled ground of the two temples before it: corners in metres east and north of its middle, and the height of the floor above the sea. */
export const HOLLOW = { lat: 29.97526, lon: 31.13758, floors: [{ y: 20.6, ring: [-43, -15, -20, -21, 43, -25, 43, 26, -20, 27, -43, 18] }, { y: 19.2, ring: [43.5, -86, 94, -86, 94, 23, 43.5, 23] }] };
