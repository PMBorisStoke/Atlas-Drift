import { pierce } from "./ancient";
import type { Front } from "./fronts";
import { portico, row, span } from "./fronts2";
import { engrave, letters, skin } from "./carve";
import { linear, type V } from "./sculpt";
import { luxor, LUXOR_STOPS } from "./luxor";
import { EDFU_STOPS, edfu, PHILAE_STOPS, philae } from "./ptolemy";
import { NEFERTARI_STOPS, nefertari, ramesses, SIMBEL_STOPS } from "./simbel";
import { papyrus as reed, wall } from "./nile";
import { PILLARS, valley } from "./hewn";
import { sphinx, SPHINX_STOPS } from "./sphinx";
import { spasskaya, SPAS_STOPS } from "./spasskaya";
import { familia, FAMILIA_STOPS } from "./familia";
import { himeji, HIMEJI_STOPS, kinkaku, KINKAKU_STOPS, osaka, OSAKA_STOPS, prayer, PRAYER_FLOORS, PRAYER_STOPS } from "./castles";
import { chapel, CHAPEL_STOPS } from "./chapel";
import { terminal, TERMINAL_FLOORS, TERMINAL_STOPS } from "./terminal";
import { RAIL_STOPS, railings, victoria, VICTORIA_FLOORS, VICTORIA_STOPS } from "./victoria";
import { capitol, CAPITOL_FLOORS, CAPITOL_STOPS } from "./capitol";
import { persepolis, PERSEPOLIS_FLOORS, PERSEPOLIS_STOPS } from "./persepolis";
import { sepulchreFront, SEP_FLOORS, SEP_STOPS } from "./sepfront";
import { beule, BEULE_STOPS, ERECHTHEION_FLOORS, ERECHTHEION_STOPS, erechtheion, nike, NIKE_STOPS, propylaea, PROPYLAEA_FLOORS, PROPYLAEA_STOPS } from "./acropolis";
import { hozo, HOZO_STOPS, kaminari, KAMI_STOPS, tower5, TOWER5_STOPS } from "./sensoji";
import { hagia, HAGIA_STOPS } from "./hagia";
import { berniniNorth, berniniSouth, BERNINI_N_STOPS, BERNINI_S_STOPS, cupola, piazza, PIAZZA_STOPS } from "./vatican";
import { congress, cityhall, CITY_FLOORS, CITY_STOPS, CONGRESS_FLOORS, CONGRESS_STOPS } from "./congress";
import { beatitudes, BEATITUDES_FLOORS, BEATITUDES_STOPS, peterhouse, PETERHOUSE_STOPS, synagogue, SYNAGOGUE_FLOORS, SYNAGOGUE_STOPS } from "./galilee";
import { BENCH_STOPS, LOW_STOPS, masadaBenches, masadaLow } from "./masada";
import { indhall, INDHALL_FLOORS, INDHALL_STOPS } from "./indhall";
import { edinburgh, EDIN_STOPS } from "./edinburgh";
import { angkor, angkorBook, angkorGate, ANGKOR_FLOORS, ANGKOR_STOPS, BOOK_STOPS, GATE_FLOORS, GATE_STOPS } from "./angkor";
import { harbour, HARBOUR_STOPS, operaStair, OPERA_FLOORS } from "./harbour";
import { basil, BASIL_STOPS } from "./basil";
import { kotel } from "./kotel";
import { michel, MICHEL_FLOORS, MICHEL_STOPS } from "./michel";

/** Great monuments put together whole from published measurements: the Colosseum, and Karnak with its hall of 134 columns.
 *  Same frame as in fronts.ts: u to the visitor's right, y up, w toward the visitor. */
type Draw = (f: Front) => void;
type P2 = [number, number];
/** What stops a walker: both ends in u and w, half thickness, top. */
export type Stop = [number, number, number, number, number, number];
const shade = (c: V, k: number): V => [c[0] * k, c[1] * k, c[2] * k];
/** Steady but irregular numbers from 0 to 1. */
const rnd = (i: number, j = 0): number => { const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return v - Math.floor(v); };

// ---- The Colosseum. An ellipse of 189 by 154 m fitted to its mapped outline, turned 18.7 degrees; eighty arches a storey.
const COL = { a: 94.6, b: 77.2, t: (18.71 * Math.PI) / 180, n: 80 };
/** A place on the ellipse, `t` counted from the eastern end toward the north, `i` metres in from the outer wall. */
const col = (t: number, i: number): P2 => { const x = Math.cos(t) * (COL.a - i), y = Math.sin(t) * (COL.b - i), c = Math.cos(COL.t), s = Math.sin(COL.t); return [x * c + y * s, x * s - y * c]; };
/** The outer wall still stands from bay 1 to bay 37, on the north side; the four ways in lie on the axes. */
const tall = (i: number): boolean => i >= 1 && i <= 37;
const wayIn = (i: number): boolean => i % 20 === 0;
const bay = (i: number, inset: number): [P2, P2] => { const s = (Math.PI * 2) / COL.n; return [col((i - 0.5) * s, inset), col((i + 0.5) * s, inset)]; };
const RING = 13, WALL = 2.4;
const COLOSSEUM: Draw = (f) => {
  const m = f.sink, low = f.foot, trav = linear("d3c4a2"), pale = "ddd0b1", tuff = linear("b99d78"), brick = linear("b08a69"), seat = linear("b49270"), dark = shade(tuff, 0.6), G = (p: P2): P2 => { const q = f.at(p[0], 0, p[1]); return [q[0], q[2]]; };
  const put = (p: V, n: V, c: V) => m.v(p[0], p[1], p[2], n, 2, c[0], c[1], c[2]);
  const quad = (a: V, b: V, c: V, d: V, k: V) => { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n: V = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(...n) || 1, N: V = [n[0] / l, n[1] / l, n[2] / l], v = [a, b, c, d].map((p) => put(p, N, k)); m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
  const top = (t0: number, t1: number, i0: number, i1: number, y0: number, y1: number, k: V) => { const [a, b, c, d] = [G(col(t0, i0)), G(col(t0, i1)), G(col(t1, i1)), G(col(t1, i0))]; quad([a[0], low + y0, a[1]], [d[0], low + y0, d[1]], [c[0], low + y1, c[1]], [b[0], low + y1, b[1]], k); };
  const wall = (i: number, inset: number, y0: number, y1: number, thick: number, c: V, hole: [number, number, number] | null, cap = false) => { const [a, b] = bay(i, inset + thick / 2).map(G); pierce(m, b, a, low + y0, low + y1, thick, c, hole && { w: hole[0], y0: low + hole[1], y1: low + hole[2] - hole[0] / 2, rise: hole[0] / 2 }, cap); };
  const ring = (i: number, inset: number, y: number, h: number, out: number, c: V) => { const [a, b] = bay(i, inset - out / 2).map(G); pierce(m, b, a, low + y, low + y + h, out + 0.5, c, null); };
  const S = (Math.PI * 2) / COL.n, L = [0, 10.5, 22.3, 33.9, 48.5];
  for (let i = 0; i < COL.n; i++) {
    const t0 = (i - 0.5) * S, t1 = (i + 0.5) * S;
    // The sides of the four ways in, from the passage to the seats.
    if (wayIn(i)) for (const [t, turn] of [[t0, 0], [t1, 1]]) { const g = G(col(t, RING + 8.6)), h = G(col(t, RING + 13)), v: V[] = [[g[0], low - 3, g[1]], [h[0], low - 3, h[1]], [h[0], low + 20.2, h[1]], [g[0], low + 20.2, g[1]]], k = shade(tuff, 0.85); if (turn) quad(v[1], v[0], v[3], v[2], k); else quad(v[0], v[1], v[2], v[3], k); }
    if (tall(i)) {
      // Doric, Ionic and Corinthian half columns frame the arches; the attic has flat pilasters and a window in every other bay.
      for (let j = 0; j < 3; j++) { const y = L[j], e = L[j + 1]; wall(i, 0, y - (j ? 0 : 2), e, WALL, j === 1 && i % 9 === 4 ? shade(trav, 0.94) : trav, [4.2, j ? y + 1.5 : -0.2, j ? y + 7.95 : 7.05]); if (j) { const [a, b] = bay(i, 0.5).map(G); pierce(m, b, a, low + y + 0.4, low + y + 1.5, 0.5, shade(trav, 1.04), null); } ring(i, 0, e - 2.1, 0.5, 0.35, shade(trav, 1.05)); ring(i, 0, e - 0.55, 0.55, 0.75, shade(trav, 1.08)); }
      wall(i, 0, L[3], L[4] - 1.2, 1.9, trav, null); ring(i, 0, L[4] - 1.2, 1.2, 0.9, shade(trav, 1.06)); const mid = i * S;
      if (i % 2) { const [a, b] = bay(i, -0.03).map(G), at = (k: number, y: number): V => [b[0] + (a[0] - b[0]) * k, low + y, b[1] + (a[1] - b[1]) * k]; quad(at(0.38, L[3] + 4.4), at(0.62, L[3] + 4.4), at(0.62, L[3] + 6.5), at(0.38, L[3] + 6.5), linear("3a332b")); quad(at(0.62, L[3] + 4.4), at(0.38, L[3] + 4.4), at(0.38, L[3] + 6.5), at(0.62, L[3] + 6.5), linear("3a332b")); }
      // Brackets that once held the masts of the great awning, three to a bay.
      for (const k of [-0.28, 0, 0.28]) { const p = col(mid + k * S, -0.35); f.block(p[0] - 0.35, p[0] + 0.35, L[3] + 8.6, L[3] + 9.4, p[1] - 0.35, p[1] + 0.35, pale); }
    }
    const p = col(t1, -0.12); if (tall(i) || tall(i + 1)) { for (let j = 0; j < 3; j++) { f.block(p[0] - 0.75, p[0] + 0.75, L[j], L[j] + (j ? 1.4 : 0.5), p[1] - 0.75, p[1] + 0.75, pale); f.column(p[0], p[1], L[j] + (j ? 1.4 : 0.5), L[j + 1] - 2.1, 0.58, pale, 9); } f.block(p[0] - 0.5, p[0] + 0.5, L[3] + 0.3, L[4] - 1.2, p[1] - 0.5, p[1] + 0.5, pale); }
    // The ring behind it, bare on the south since the earthquakes and the quarrymen.
    for (let j = 0; j < 2; j++) { wall(i, RING, L[j] - (j ? 0 : 2), L[j + 1], 2, i % 7 === 3 ? shade(tuff, 1.06) : tuff, [3.9, j ? L[j] + 1.1 : -0.2, L[j] + 7.2]); ring(i, RING, L[j + 1] - 0.6, 0.6, 0.4, shade(trav, 0.97)); }
    if (!tall(i)) { const q = col(t1, RING - 0.1); for (let j = 0; j < 2; j++) f.block(q[0] - 0.55, q[0] + 0.55, L[j], L[j + 1] - 0.6, q[1] - 0.55, q[1] + 0.55, "c6b28c"); }
    // The upper gallery, of brick, set further in and broken at the top.
    const ruin = tall(i) ? 32 : 27.5 + rnd(i) * 5; wall(i, RING + 7.5, 20, ruin, 1.8, brick, i % 3 ? [1.9, 24, 26.8] : null, true);
    // Brick buttresses of 1807 and 1827 hold up both ends of the outer wall.
    if (i === 0 || i === 37) { const t = i ? t1 : t1, [a, b] = [G(col(t, 0.4)), G(col(t, RING + 1.4))], n = 7; for (let s = 0; s < n; s++) { const at = (k: number): P2 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], y = 47.5 - s * 2.9; for (let j = 0; j < 3; j++) { const lo = low + L[j] - (j ? 0 : 2), hi = low + Math.min(L[j + 1], y), wide = s === 1 || s === 4; pierce(m, at(s / n), at((s + 1) / n), lo, hi, 2.2, linear("b78e6b"), wide ? { w: 1.4, y0: low + L[j] - 0.2, y1: low + L[j] + 5, rise: 0.7 } : null, false); } pierce(m, at(s / n), at((s + 1) / n), low + L[3], low + Math.max(L[3] + 0.2, y), 2.2, linear("b78e6b"), null); } }
    // Vaults over the passages, the terrace on them, and the slope where fifty thousand people sat.
    if (tall(i)) for (const y of [L[1] - 0.4, L[2] - 0.4]) { top(t0, t1, 1.2, RING + 1, y, y, shade(trav, 0.9)); top(t1, t0, 1.2, RING + 1, y - 1.5, y - 1.5, dark); }
    top(t0, t1, RING + 1, RING + 8, L[2], L[2], shade(brick, 0.95)); top(t0, t1, RING + 9, RING + 13, 20.4, 20.4, shade(brick, 0.9)); if (!wayIn(i)) top(t1, t0, RING + 2, RING + 9, 8.4, 8.4, dark);
    if (!wayIn(i)) {
      const N = 9, from = RING + 13, to = 47; for (let r = 0; r < N; r++) { const i0 = from + ((to - from) * r) / N, i1 = from + ((to - from) * (r + 1)) / N, y = 19.4 - (r * 16.4) / N - rnd(i, r) * 0.9, z = r + 1 < N ? 19.4 - ((r + 1) * 16.4) / N - rnd(i, r + 1) * 0.9 : -3; const k = shade(r === N - 1 ? trav : seat, 0.88 + rnd(r, i) * 0.12); top(t0, t1, i0, i1, y, y - 0.5, k); const a = G(col(t0, i1)), b = G(col(t1, i1)); quad([a[0], low + z, a[1]], [b[0], low + z, b[1]], [b[0], low + y - 0.5, b[1]], [a[0], low + y - 0.5, a[1]], shade(k, 0.75)); for (const [t, turn] of [[t0, 0], [t1, 1]]) if (wayIn(turn ? i + 1 : i - 1)) { const g = G(col(t, i0)), h = G(col(t, i1)), v: V[] = [[g[0], low - 3, g[1]], [h[0], low - 3, h[1]], [h[0], low + y - 0.5, h[1]], [g[0], low + y, g[1]]]; if (turn) quad(v[0], v[1], v[2], v[3], shade(tuff, 0.8)); else quad(v[1], v[0], v[3], v[2], shade(tuff, 0.8)); } }
      wall(i, RING + 8.6, -2, 20, 1.2, shade(tuff, 0.85), null);
      const a = G(col(t0, from)), b = G(col(t1, from)); quad([a[0], low + 19.4, a[1]], [b[0], low + 19.4, b[1]], [b[0], low + 20.4, b[1]], [a[0], low + 20.4, a[1]], shade(brick, 0.8));
    }
  }
};
const colosseumStops = (): Stop[] => {
  const out: Stop[] = [], pier = (i: number, inset: number, wide: number) => { const [a, b] = bay(i, inset), l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = (l - wide) / 2 / l, at = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; for (const [p, q] of [[a, at(k)], [at(1 - k), b]]) out.push([...p, ...q, 0.8, 20]); };
  for (let i = 0; i < COL.n; i++) { if (tall(i)) pier(i, 1.2, 4.2); pier(i, RING + 1, 3.9); if (!wayIn(i)) { const [a, b] = bay(i, RING + 9.2), [c, d] = bay(i, 46.9); out.push([...a, ...b, 0.6, 20], [...c, ...d, 0.2, 5]); } else for (const e of [-0.5, 0.5]) { const t = ((i + e) * Math.PI * 2) / COL.n; out.push([...col(t, RING + 9.2), ...col(t, 46.9), 0.2, 20]); } }
  return out;
};

// ---- Egypt.
/** A king striding forward in sunk relief, cut into a wall face `out` metres before the front. `k` = 1 looks right, -1 left. */
export function king(f: Front, u: number, y: number, h: number, out: number, c: string, k: 1 | -1, smite = false, crown = 0): void {
  const p = (l: [number, number][]) => { const q = l.map(([a, b]): [number, number] => [u + a * k * h, y + b * h]); f.tri(k > 0 ? q : q.reverse(), out, c); };
  p([[-0.17, 0], [-0.04, 0], [0.02, 0.3], [-0.06, 0.32]]); p([[0.13, 0], [0.25, 0], [0.09, 0.32], [0.01, 0.3]]); p([[-0.1, 0.27], [0.14, 0.25], [0.07, 0.46], [-0.05, 0.46]]); p([[-0.05, 0.45], [0.06, 0.45], [0.14, 0.7], [-0.13, 0.7]]); p([[-0.03, 0.69], [0.03, 0.69], [0.05, 0.76], [0.09, 0.79], [0.05, 0.86], [-0.05, 0.86], [-0.06, 0.74]]);
  if (crown) p([[-0.06, 0.85], [0.05, 0.85], [0.03, 0.94], [0.01, 1.04], [-0.04, 1.04], [-0.05, 0.94]]); else { p([[-0.07, 0.85], [0.06, 0.85], [0.05, 0.89], [-0.11, 0.97]]); }
  if (smite) { p([[-0.12, 0.7], [-0.09, 0.66], [-0.27, 0.86], [-0.3, 0.84]]); p([[-0.34, 0.78], [-0.31, 0.76], [-0.2, 1.02], [-0.24, 1.03]]); p([[0.12, 0.69], [0.1, 0.62], [0.33, 0.5], [0.35, 0.54]]); p([[0.31, 0.12], [0.45, 0], [0.5, 0], [0.42, 0.3], [0.37, 0.54], [0.31, 0.5]]); }
  else { p([[0.11, 0.7], [0.09, 0.64], [0.3, 0.62], [0.31, 0.66]]); p([[-0.12, 0.7], [-0.08, 0.7], [-0.09, 0.44], [-0.13, 0.44]]); p([[0.3, 0], [0.32, 0], [0.32, 0.8], [0.3, 0.8]]); }
}
/** One tower of a gateway: walls that lean in, a rounded edge, a hollow cornice where the top survives, broken courses where it does not. */
export function towerBlock(f: Front, u0: number, u1: number, d0: number, d1: number, h: number, c: string, whole = true): void {
  const lean = h * 0.075, k = linear(c), m = f.sink, N = whole ? 1 : Math.max(3, Math.round((u1 - u0) / 5));
  const face = (a: V, b: V, e: V, g: V, col = k) => { const p = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [g[0] - a[0], g[1] - a[1], g[2] - a[2]], n: V = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...n) || 1, v = [a, b, e, g].map((w) => m.v(w[0], w[1], w[2], [n[0] / l, n[1] / l, n[2] / l], 2, col[0], col[1], col[2])); m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
  let last = 0; for (let i = 0; i < N; i++) {
    const hh = whole ? h : h * (0.62 + 0.38 * rnd(i, Math.round(u0))), a = u0 + ((u1 - u0) * i) / N, b = u0 + ((u1 - u0) * (i + 1)) / N, l = lean * (hh / h), at = (u: number, w: number, y: number) => f.at(u, y, w), a1 = i ? a : a + l, b1 = i < N - 1 ? b : b - l, F = -d0 + 0.6, B = -d1 - 0.6;
    face(at(a, F, -3), at(b, F, -3), at(b1, F - l, hh), at(a1, F - l, hh)); face(at(b, B, -3), at(a, B, -3), at(a1, B + l, hh), at(b1, B + l, hh)); face(at(a1, F - l, hh), at(b1, F - l, hh), at(b1, B + l, hh), at(a1, B + l, hh), shade(k, 0.95));
    if (!i || last < hh) face(at(a, B, i ? last * 0.9 : -3), at(a, F, i ? last * 0.9 : -3), at(a1, F - l, hh), at(a1, B + l, hh), shade(k, 0.9)); if (i === N - 1) face(at(b, F, -3), at(b, B, -3), at(b1, B + l, hh), at(b1, F - l, hh), shade(k, 0.9)); else { const nx = h * (0.62 + 0.38 * rnd(i + 1, Math.round(u0))); if (nx < hh) face(at(b, F, nx * 0.9), at(b, B, nx * 0.9), at(b1, B + l, hh), at(b1, F - l, hh), shade(k, 0.9)); } last = hh;
    if (whole) { const w = -d0 + 0.6 - l; f.block(a1 - 0.35, b1 + 0.35, hh, hh + 0.5, B + l - 0.35, w + 0.35, c); for (let s = 0; s < 4; s++) f.block(a1 - 0.2 - s * 0.24, b1 + 0.2 + s * 0.24, hh + 0.5 + s * 0.42, hh + 0.92 + s * 0.42, B + l - 0.2 - s * 0.24, w + 0.2 + s * 0.24, c); }
  }
  // Courses of great blocks, weathered.
  for (let y = 1.6; y < h - 1; y += 1.9) for (let i = 0; i < N; i++) { const hh = whole ? h : h * (0.62 + 0.38 * rnd(i, Math.round(u0))); if (y > hh - 0.5) continue; const a = u0 + ((u1 - u0) * i) / N, b = u0 + ((u1 - u0) * (i + 1)) / N, w = -d0 + 0.63 - lean * (y / h); f.flat(a + (i ? 0 : lean * (y / h)), b - (i < N - 1 ? 0 : lean * (y / h)), y, y + 0.07, w, "a08a63"); }
}
/** Columns shaped like papyrus: a bundle bound under a closed bud, or the open bloom of the middle aisle. */
export function papyrus(f: Front, u: number, w: number, h: number, r: number, open: boolean, c: string, n = 12): void {
  const t = (k: number) => h * k; f.body(u, w, [[r * 1.45, 0], [r * 1.45, 0.45], [r * 0.7, 0.5]], "bda67a", n);
  if (open) f.body(u, w, [[r * 0.86, 0.5], [r, 1.6], [r, t(0.3)], [r * 0.9, t(0.72)]], c, n); else f.body(u, w, [[r * 0.84, 0.5], [r, 1.5], [r, t(0.25)], [r * 0.82, t(0.7)]], c, n);
  f.body(u, w, [[r * 0.93, t(0.7)], [r * 0.93, t(0.76)]], "b98d5c", n); // bands under the head
  if (open) f.body(u, w, [[r * 0.88, t(0.76)], [r * 0.95, t(0.82)], [r * 1.2, t(0.89)], [r * 1.62, t(0.945)], [0, t(0.945)]], "cfb485", n); else f.body(u, w, [[r * 0.86, t(0.76)], [r * 1.12, t(0.81)], [r * 1.06, t(0.87)], [r * 0.78, t(0.95)], [0, t(0.95)]], "cdb183", n);
  f.block(u - r * 0.8, u + r * 0.8, t(0.945), h, w - r * 0.8, w + r * 0.8, c);
  // Scenes of offering in their three rings.
  for (const [a, b, k] of [[0.33, 0.335, "9c8358"], [0.47, 0.475, "9c8358"], [0.61, 0.615, "9c8358"], [0.12, 0.125, "9c8358"]] as [number, number, string][]) { const q = t(a), R = open ? (a < 0.3 ? r : r * (1 - 0.1 * (a - 0.3) / 0.42)) : a < 0.25 ? r : r * (1 - 0.18 * (a - 0.25) / 0.45); f.body(u, w, [[R * 1.008, q], [R * 1.008, t(b)]], k, n); }
}
const HALL = { c: -1.2, d: 134.3, near: 5.7 };
const pillars = (): { u: number; d: number; big: boolean }[] => { const out: { u: number; d: number; big: boolean }[] = []; for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) out.push({ u: HALL.c + s * HALL.near, d: HALL.d + (i - 2.5) * 8.1, big: true }); for (let r = 0; r < 7; r++) { const n = r ? 9 : 7; for (let i = 0; i < n; i++) out.push({ u: HALL.c + s * (12.6 + r * 5.95), d: HALL.d + (i - (n - 1) / 2) * (r ? 5.6 : 6.6), big: false }); } } return out; };
const KARNAK: Draw = (f) => {
  const s = "cbb283", cut = "a98f62", d = "3a3124";
  // First gateway: never finished, its south tower the taller. Slots for the flagpoles, windows above them.
  towerBlock(f, -58.9, -3.7, 0, 11, 21.7, s, false); towerBlock(f, 3.7, 54.1, 0, 11, 29.5, s);
  for (const [u, h] of [[-47, 13], [-35, 13], [-23, 13], [-11, 13], [13, 20], [23, 20], [35, 20], [45, 20]]) { f.block(u - 0.75, u - 0.6, 0, h * 0.8, -1.2, 0.66, cut); f.flat(u - 0.6, u + 0.6, 0, h * 0.8, 0.64, "8f7850"); if (u > 0) f.flat(u - 0.8, u + 0.8, h, h + 1.7, -0.75, d); }
  for (const q of [-1, 1]) f.block(Math.min(q * 3.4, q * 5.6), Math.max(q * 3.4, q * 5.6), 0, 19, -11.6, 0.3, "c4aa7b");
  // The avenue of ram-headed sphinxes, each with a small king between its paws.
  for (const q of [-1, 1]) for (let i = 0; i < 20; i++) { const w = 9 + i * 2.7, k = -q, a = (x: number, y: number, z: number, x1: number, y1: number, z1: number, c = "c3a877") => { const p = q * 7.4 + k * x, r = q * 7.4 + k * x1; f.block(Math.min(p, r), Math.max(p, r), y, y1, w + z, w + z1, c); }; a(-1.9, 0, -0.62, 1.9, 1.15, 0.62, "b99e6e"); a(-1.7, 1.15, -0.45, 0.9, 1.85, 0.45); a(-1.7, 1.15, -0.52, -0.7, 1.95, 0.52); a(0.4, 1.15, -0.5, 1.75, 1.42, -0.2); a(0.4, 1.15, 0.2, 1.75, 1.42, 0.5); if (i % 7 !== 5) { a(0.45, 1.7, -0.32, 1.1, 2.5, 0.32); a(1.1, 2, -0.2, 1.5, 2.36, 0.2); a(0.6, 1.95, -0.46, 1.05, 2.4, 0.46, "b3986a"); } a(1.05, 1.42, -0.14, 1.3, 1.95, 0.14, "d0b688"); }
  // One column of Taharqa's kiosk still stands in the court, and Pinedjem's giant beside the second gate.
  papyrus(f, 6.2, -58, 19.6, 1.5, true, s, 14); f.block(4.4, 8, 0, 0.8, -59.8, -56.2, "bda67a"); f.row(4, -46, -79, (w, i) => { if (Math.abs(w + 58) > 3) f.body(6.2, w, [[1.5, 0], [1.5, 1 + (i % 3) * 0.9], [0, 1 + (i % 3) * 0.9]], "bda67a", 12); }); f.row(5, -46, -79, (w, i) => f.body(-7.4, w, [[1.5, 0], [1.5, 0.8 + (i % 2) * 1.2], [0, 0.8 + (i % 2) * 1.2]], "bda67a", 12));
  const g = "bfa888"; f.block(-14, -10.6, 0, 1.4, -93, -89.4, g); f.block(-13.2, -12.4, 1.4, 6, -91.8, -90.6, g); f.block(-12.2, -11.4, 1.4, 6, -91.6, -90.4, g); f.block(-13.4, -11.2, 5.4, 7.2, -91.9, -90.5, g); f.block(-13.3, -11.3, 7.2, 8, -91.7, -90.7, g); f.block(-13.7, -10.9, 8, 10.1, -91.8, -90.6, g); f.block(-13.9, -13.3, 6.6, 10, -91.6, -90.8, g); f.block(-11.3, -10.7, 6.6, 10, -91.6, -90.8, g); f.body(-12.3, -91.1, [[0.45, 10.1], [0.78, 10.6], [0.8, 11.6], [0.5, 12], [0.62, 12.3], [0.6, 13.4], [0.3, 14.6], [0, 14.8]], g, 10); f.block(-12.7, -11.9, 1.4, 4.2, -90.6, -90, g);
  // Second gateway, much fallen, its doorway tall; then the hall.
  towerBlock(f, -56.4, -7, 95.4, 106, 17, s, false); towerBlock(f, 4.6, 42, 96.6, 107, 20, s, false); for (const u of [-6.6, 4]) f.block(u - 1.5, u + 1.5, 0, 22, -107, -94.4, "c9b080"); for (const q of [-1, 1] as const) for (let i = 0; i < 4; i++) king(f, HALL.c + q * 5.3, 1.5 + i * 4.8, 4, -94.36, cut, q > 0 ? -1 : 1, false, i % 2);
  const put = (p: V): V => f.at(p[0], p[1], p[2]), P = pillars();
  // Scenes of offering from two of the hall's own columns, Lepsius III plate 125; ribbons of names between them.
  P.forEach((p, i) => { const g = (i * 5) % 7 / 7; reed(f.sink, put, [p.u, -p.d], 0, p.big ? 21 : 13, p.big ? 1.72 : 1.35, linear(p.big ? "d2b98b" : s), p.big ? "open" : "bud", p.big ? [["kar-col1", 5.4, 8.7, 3, g], ["kar-col2", 9.6, 12.7, 2.6, g], ["lux-band", 4.4, 5.1, 0.5, g], ["lux-band", 13.2, 13.9, 0.5, g]] : [[i % 2 ? "kar-col1" : "kar-col2", 3.5, 6.3, i % 2 ? 3 : 2.25, g], ["lux-band", 2.7, 3.2, 0.5, g], ["lux-band", 6.8, 7.3, 0.45, g]]); });
  // Beams that still join the columns, and stone window grilles that lit the middle aisle.
  P.forEach((p, i) => { const q = P[i + 1]; if (!q || q.u !== p.u || (!p.big && rnd(i, 3) < 0.22)) return; const y = p.big ? 21 : 13, r = p.big ? 1.15 : 0.95, t = p.big ? 2 : 1.7; f.block(p.u - r, p.u + r, y, y + t, -q.d - r, -p.d + r, "c7ad7e"); });
  for (const q of [-1, 1]) for (let i = 0; i < 6; i++) { if (q < 0 && i > 1 && i < 5) continue; const u = HALL.c + q * 12.6, w = -(HALL.d - 19.8 + i * 6.6), k = 3.3; f.block(u - 0.8, u + 0.8, 14.7, 22.6, w - 0.8, w + 0.8, s); f.block(u - 0.8, u + 0.8, 14.7, 22.6, w - 6.6 - 0.8, w - 6.6 + 0.8, s); f.block(u - 0.8, u + 0.8, 22.6, 23.6, w - 7.4, w + 0.8, "c7ad7e"); for (let j = 0; j < 9; j++) f.block(u - 0.2, u + 0.2, 16, 21.6, w - 1.2 - j * 0.53 - 0.12, w - 1.2 - j * 0.53 + 0.12, "bfa576"); f.block(u - 0.22, u + 0.22, 18.6, 19.1, w - 2 * k + 0.8, w - 0.8, "bfa576"); f.block(u - 0.4, u + 0.4, 14.7, 16, w - 6, w - 0.8, s); }
  // Outer walls of the hall with the wars of Seti I on the north and Ramses II on the south.
  for (const [u, o] of [[-52.4, -1], [50, 1]]) for (const [a, b] of [[107, 131.6], [137, 161]]) {
    const top = a < 120 ? 12.4 : 11.2, near = a < 120; wall(f.sink, put, [u, -a], [u, -b], 2.2, -1, top + 1, linear(s));
    // A drawing on the outer or inner face between two distances from the front, `lo` to `hi` high.
    const art = (out: boolean, d0: number, d1: number, lo: number, hi: number, name: string) => { const e = u + (out ? o : -o) * 1.13, first = e < u ? d1 : d0, last = e < u ? d0 : d1; engrave(f.sink, put, name, [hi, lo].map((y) => [first, last].map((d): V => [e, y, -d]))); };
    // The wars of Seti I on the north, Lepsius III plates 129 and 130; Ramesses II before the gods on the south, plate 147; the hall's own west wall inside, plate 124.
    if (o < 0) { const door = near ? b - 0.6 : a + 0.6, k = near ? -1 : 1, S = (m: number, n: number): [number, number] => [Math.min(door + k * m, door + k * n), Math.max(door + k * m, door + k * n)]; art(true, ...S(0, 11.3), 1, 10.2, "kar-smite"); art(true, ...S(11.7, 23.4), 1, 5.7, "kar-war2"); art(true, ...S(11.7, 23.4), 5.9, 10.7, "kar-war1"); }
    else for (const [y, n] of [[1, "ram-offer"], [5.1, "ram-offer"]] as [number, string][]) for (let i = 0; i < 2; i++) art(true, a + 0.4 + i * 11.9, a + 12.2 + i * 11.9, y, y + 3.93, n);
    for (let i = 0; i < 2; i++) for (const y of [1, 6]) art(false, a + 0.4 + i * 11.9, a + 12.1 + i * 11.9, y, Math.min(top - 0.2, y + 4.9), i !== +(y > 2) ? "kar-west" : "ram-offer2");
  }
  // Third gateway, a stump.
  towerBlock(f, -49, -5, 162, 170, 9, s, false); towerBlock(f, 3, 43, 163, 171, 8, s, false);
};
const box = (u0: number, u1: number, d0: number, d1: number, top: number): Stop[] => [[u0, -d0, u1, -d0, 0.03, top], [u1, -d0, u1, -d1, 0.03, top], [u1, -d1, u0, -d1, 0.03, top], [u0, -d1, u0, -d0, 0.03, top]];
const karnakStops = (): Stop[] => [...box(-58.9, -3.4, -0.6, 11.6, 20), ...box(3.4, 54.1, -0.6, 11.6, 20), ...box(-56.4, -5.1, 94.9, 106.6, 14), ...box(2.5, 42, 96.1, 107.5, 14), ...box(-49, -5, 161.4, 170.6, 6), ...box(3, 43, 162.4, 171.6, 6), ...pillars().map((p): Stop => [p.u, -p.d, p.u + 0.05, -p.d, p.big ? 1.75 : 1.4, 13]), ...[[-52.4, 107, 131.6], [-52.4, 137, 161], [50, 107, 131.6], [50, 137, 161]].map(([u, a, b]): Stop => [u, -a, u, -b, 1.1, 11]),
  ...[-1, 1].map((q): Stop => [q * 7.4, 9, q * 7.4, 60.3, 0.9, 1.2]), [6.2, -58, 6.25, -58, 1.8, 15], ...box(-14, -10.6, 89.4, 93, 14)];

// ---- Saint Isaac's in Saint Petersburg, after Montferrand: 101.5 m to the cross, four porches of red granite columns 17 m high.
const ISAAC: Draw = (f) => {
  const s = "b3afa7", l = "c4c0b7", red = "93594a", bz = "5b6a5c", gold = "dba93a", k = "2f3338";
  for (let i = 0; i < 6; i++) { const o = (5 - i) * 0.5, y = i * 0.42; f.block(-47.5 - o, 47.5 + o, y - (i ? 0 : 2), y + 0.42, -25.6 - o, 25.6 + o, "a59f96"); f.block(-20 - o, 20 + o, y - (i ? 0 : 2), y + 0.42, -41.6 - o, 41.6 + o, "a59f96"); }
  f.block(-32, 32, 2.5, 33, -25, 25, s); f.block(-45.6, 45.6, 2.5, 26.4, -16.8, 16.8, s); f.block(-18.4, 18.4, 2.5, 26.4, -31, 31, s);
  for (let i = 0; i < 4; i++) {
    const q = f.side(i), long = i % 2 === 0, half = long ? 32 : 25, o = long ? 25 : 32, W = long ? 17.6 : 16.4, D = long ? 40.6 : 47;
    // The great order all round, its beam, and the attic over it.
    q.block(-half - 0.4, half + 0.4, 22.6, 26, o - 0.4, o + 0.5, l); q.block(-half - 1, half + 1, 26, 26.8, o - 0.4, o + 1.1, l); q.block(-half - 0.6, half + 0.6, 32.2, 33, o - 0.4, o + 0.7, l);
    for (const e of [-1, 1]) for (const u of long ? [20.4, 24.6, 30.6] : [18.6, 23.6]) q.block(e * u - 0.85, e * u + 0.85, 2.5, 22.6, o, o + 0.55, l);
    for (const e of [-1, 1]) { const u = e * (long ? 27.6 : 21.1), w = long ? 3.4 : 2.6; q.hole(u, w + 1.4, 6, 17.6, o + 0.05, [l]); q.hole(u, w, 6.6, 16.8, o + 0.09, [bz, k]); q.block(u - w, u + w, 18, 18.6, o, o + 0.8, l); q.gable(u, w * 2, 18.6, 1.4, o + 0.8, l); }
    // Eight columns to a porch; on the long sides a second row behind them.
    const at = span(8, W); row(q, at, D - 1.4, 2.5, 19.6, 0.92, red); for (const u of at) { q.block(u - 1.25, u + 1.25, 2.5, 3.3, D - 2.7, D - 0.1, bz); q.body(u, D - 1.4, [[0.86, 17.6], [1.35, 19.2], [1.35, 19.7]], bz, 10); } if (long) row(q, [at[0], at[2], at[5], at[7]], D - 7.2, 2.5, 19.6, 0.92, red);
    q.block(-W - 1.6, W + 1.6, 19.6, 22.8, o - 6, D, l); q.block(-W - 2.3, W + 2.3, 22.8, 23.6, o - 6, D + 0.8, l);
    q.tri([[-W - 1.6, 23.6], [W + 1.6, 23.6], [0, 30.4]], D - 0.5, bz); for (let j = -5; j < 6; j++) { const h = 1.4 + (5.6 - Math.abs(j)) * 0.72; q.statue(j * 2.1, 23.7, D - 0.25, h, "6d7c6a"); } for (const e of [-1, 1]) q.tri(e > 0 ? [[W + 2.6, 23.6], [W - 1, 23.6], [0, 30.2], [0, 31.6]] : [[-W - 2.6, 23.6], [-W + 1, 23.6], [0, 30.2], [0, 31.6]], D + 0.75, l);
    const g = linear("6f7f78"), m = q.sink; for (const e of [-1, 1]) { const a = q.at(e * (W + 2.3), 23.7, o - 6), b = q.at(e * (W + 2.3), 23.7, D + 0.7), c = q.at(0, 31.7, D + 0.7), d = q.at(0, 31.7, o - 6), n: V = [q.at(e, 0, 0)[0] - q.at(0, 0, 0)[0], 3, q.at(e, 0, 0)[2] - q.at(0, 0, 0)[2]], v = [a, b, c, d].map((p) => m.v(p[0], p[1], p[2], [n[0] / 3.16, 0.95, n[2] / 3.16], 2, g[0], g[1], g[2])); if (e > 0) m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); }
    for (const [u, y] of [[-W - 1, 23.6], [0, 31.5], [W + 1, 23.6]]) q.statue(u, y, D - 0.6, 3.6, bz);
    for (const u of [-2.4, 2.4, 0]) q.flat(u - (u ? 1.2 : 2.6), u + (u ? 1.2 : 2.6), 2.5, u ? 9 : 13.4, (long ? 31 : 45.6) + 0.06 + (u ? 0.03 : 0), u ? "6b5a3c" : l);
    // A bell tower at every corner, with angels.
    const p = f.at(0, 0, 0), t = f.at((i < 2 ? 1 : -1) * 25.4, 0, (i % 3 ? 1 : -1) * 18.4), T = (r: [number, number][], c: string, n = 20) => f.body((i < 2 ? 1 : -1) * 25.4, (i % 3 ? 1 : -1) * 18.4, r, c, n); void p; void t; T([[5.2, 33], [5.2, 35.4], [0, 35.4]], s); T([[3.2, 35.4], [3.2, 43]], k); for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2 + 0.39; f.column((i < 2 ? 1 : -1) * 25.4 + Math.cos(a) * 4.1, (i % 3 ? 1 : -1) * 18.4 + Math.sin(a) * 4.1, 35.4, 43, 0.42, l, 8); } T([[4.8, 43], [4.8, 44.2], [5.2, 44.5], [5.2, 44.9], [3.9, 45]], l); T([[4, 45], [3.9, 46.6], [3.3, 48.6], [2, 50.2], [0.6, 50.8], [0.5, 52.4], [0.1, 52.8], [0.08, 55], [0, 55]], gold);
  }
  // The drum with its 24 columns, a balustrade with as many angels, and the gilded dome.
  f.body(0, 0, [[19.4, 33], [19.4, 37.8], [18.4, 38], [18.4, 40], [12.6, 40.1], [12.6, 55]], s, 48); for (let i = 0; i < 24; i++) { f.side(i / 6).column(0, 16.6, 40, 54, 0.78, red, 10); const q = f.side((i + 0.5) / 6); if (i % 2) { q.hole(0, 2.7, 42.5, 52, 12.75, [l, k]); } f.side(i / 6).statue(0, 57.6, 16.9, 3.4, bz); q.block(-1.8, 1.8, 57, 58.1, 16.6, 16.9, l); }
  f.body(0, 0, [[17.6, 54], [17.6, 56], [18.6, 56.5], [18.6, 57.2], [13, 57.6], [13, 65.4], [13.8, 65.8], [13.8, 66.6], [12.9, 66.7]], l, 48); for (let i = 0; i < 24; i++) { const q = f.side((i + 0.5) / 6); q.hole(0, 1.7, 59.4, 64.2, 13.1, [l, k]); f.side(i / 6).block(-0.4, 0.4, 57.6, 65.4, 12.9, 13.4, l); }
  f.body(0, 0, Array.from({ length: 11 }, (_, i): P2 => { const a = (i / 10) * 1.33; return [13 * Math.cos(a), 66.7 + 15.6 * Math.sin(a)]; }), gold, 48); for (let i = 0; i < 24; i++) for (let j = 0; j < 9; j++) { const a = (j / 10) * 1.33, b = ((j + 1) / 10) * 1.33, q = f.side(i / 6); q.block(-0.16, 0.16, 66.7 + 15.6 * Math.sin(a), 66.7 + 15.6 * Math.sin(b), 13 * Math.cos(b) - 0.2, 13 * Math.cos((a + b) / 2) + 0.2, "e8bd57"); }
  f.body(0, 0, [[3.4, 81.6], [3.4, 82.6], [2.2, 82.7], [2.2, 90.4], [3, 90.8], [3, 91.4], [2.3, 91.6], [2, 93.4], [0.7, 94.8], [0.5, 96.4], [0.8, 96.9], [0.4, 97.6], [0.1, 97.8]], gold, 20); for (let i = 0; i < 8; i++) f.side(i / 2).column(0, 2.8, 82.6, 90.4, 0.24, "ead9a6", 7); f.block(-0.14, 0.14, 97.6, 101.5, -0.14, 0.14, gold); f.block(-1.1, 1.1, 99.6, 99.9, -0.12, 0.12, gold);
};
/** The copper-clad dome of the Library of Congress with the Torch of Learning, 59 m above the ground, and the paired columns of the middle front. */
const LOC: Draw = (f) => {
  const s = "dcd8cd", l = "e9e5db", g = "6f9a86", gold = "dcae45", k = "3a4047"; f.body(0, 0, [[21, 18], [21, 27], [22, 27.6], [22, 28.4], [17.4, 28.6]], s, 8); for (let i = 0; i < 8; i++) { const q = f.side((i + 0.5) / 2); for (const u of [-4.6, 0, 4.6]) q.hole(u, 3.2, 19.6, 26.2, 19.5, [l, k]); }
  f.body(0, 0, Array.from({ length: 11 }, (_, i): P2 => { const a = (i / 10) * 1.32; return [17.4 * Math.cos(a), 28.6 + 16.4 * Math.sin(a)]; }), g, 32); for (let i = 0; i < 16; i++) for (let j = 0; j < 9; j++) { const a = (j / 10) * 1.32, b = ((j + 1) / 10) * 1.32; f.side(i / 4).block(-0.2, 0.2, 28.6 + 16.4 * Math.sin(a), 28.6 + 16.4 * Math.sin(b), 17.4 * Math.cos(b) - 0.2, 17.4 * Math.cos((a + b) / 2) + 0.24, "86ad9a"); }
  f.body(0, 0, [[4.6, 44], [4.6, 45.6], [3.2, 45.8], [3.2, 51], [4, 51.4], [4, 52], [2.4, 53.6], [0.9, 54.6]], l, 16); for (let i = 0; i < 8; i++) f.side(i / 2).hole(0, 1.2, 46.2, 50.4, 3.25, [k]); f.body(0, 0, [[0.5, 54.4], [0.5, 55.6], [1.2, 56.2], [1.3, 57.2], [0.7, 58.4], [0, 59.4]], gold, 10);
};
/** The states of 1865, in order of joining, cut over the columns with their years, and the 48 of 1922 around the attic: which side each is on follows a photographed list. Ohio's year is wrong by one on the building, and so it is here. */
const UNION = "DELAWARE 1787,PENNSYLVANIA 1787,NEW JERSEY 1787,GEORGIA 1788,CONNECTICUT 1788,MASSACHUSETTS 1788,MARYLAND 1788,SOUTH CAROLINA 1788,NEW HAMPSHIRE 1788,VIRGINIA 1788,NEW YORK 1788,NORTH CAROLINA 1789,RHODE ISLAND 1790,VERMONT 1791,KENTUCKY 1792,TENNESSEE 1796,OHIO 1802,LOUISIANA 1812,INDIANA 1816,MISSISSIPPI 1817,ILLINOIS 1818,ALABAMA 1819,MAINE 1820,MISSOURI 1821,ARKANSAS 1836,MICHIGAN 1837,FLORIDA 1845,TEXAS 1845,IOWA 1846,WISCONSIN 1848,CALIFORNIA 1850,MINNESOTA 1858,OREGON 1859,KANSAS 1861,WEST VIRGINIA 1863,NEVADA 1864,NEBRASKA,COLORADO,NORTH DAKOTA,SOUTH DAKOTA,MONTANA,WASHINGTON,IDAHO,WYOMING,UTAH,OKLAHOMA,NEW MEXICO,ARIZONA".split(",").map((s) => { const m = /^(.*?)(?: (\d+))?$/.exec(s)!; return [m[1].replace(/U/g, "V"), Number(m[2] ?? 0)] as const; });
const roman = (n: number): string => { let o = ""; for (const [v, r] of [[1000, "M"], [500, "D"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]] as const) while (n >= v) { o += r; n -= v; } return o; };
/** The Lincoln Memorial. Measures of the National Park Service: 36 columns 44 feet high and 7 feet 5 inches thick, building 189 by 118 feet, terrace 257 by 187 feet and 14 high, three great steps of 8 feet together. By eye: the stair's landings, mouldings, wreaths. */
const LINCOLN: Draw = (f) => {
  const s = "e7e4da", l = "efece3", d = "bdb9ad", g = "c4beb0", k = "3c3f42", cut = linear("6f6c63"), pink = "c9a99a", FL = 6.7, TOP = 20.1, put = (q: Front) => ([u, y, w]: V): V => q.at(u, y, w);
  const shaft = (q: Front, u: number, w: number, y0: number, y1: number) => { const r = 1.13, n = 40, row = (y: number, r0: number): V[] => Array.from({ length: n }, (_, i): V => { const a = (i / n) * Math.PI * 2, e = r0 * (i % 2 ? 0.945 : 1); return [u + Math.cos(a) * e, y, w + Math.sin(a) * e]; }); skin(q.sink, put(q), [row(y0, r), row(y0 + (y1 - y0) * 0.4, r * 0.955), row(y1 - 1.5, r * 0.8)], linear(l), (_, j) => (j % 2 ? 0.86 : 1.03)); q.body(u, w, [[r * 0.8, y1 - 1.5], [r * 0.82, y1 - 1.35], [r * 0.8, y1 - 1.2], [r * 1.2, y1 - 0.62]], l, 20); q.block(u - r * 1.24, u + r * 1.24, y1 - 0.62, y1, w - r * 1.24, w + r * 1.24, l); };
  // Granite terrace, the three great steps and the floor of the colonnade.
  f.block(-39.2, 39.2, -2, 4.05, -28.5, 28.5, g); for (let i = 0; i < 4; i++) { const q = f.side(i), h = i % 2 ? 28.5 : 39.2, o = i % 2 ? 39.2 : 28.5; q.block(-h - 0.25, h + 0.25, 4.05, 4.45, o - 0.9, o + 0.25, "d0cabc"); for (let y = 0.6; y < 4; y += 0.62) q.flat(-h, h, y, y + 0.035, o + 0.012, "9d978a"); for (let u = -h + 1; u < h; u += 1.9) for (let j = 0; j < 6; j++) q.flat(u + (j % 2) * 0.95, u + (j % 2) * 0.95 + 0.03, j * 0.62 + 0.02, j * 0.62 + 0.6, o + 0.012, "9d978a"); }
  f.flat(-0.01, 0.01, 0, 0.01, 0, s); for (const [e, y0, y1] of [[2.3, 4.05, 5.08], [1.3, 5.08, 5.89], [0.35, 5.89, FL]]) f.block(-28.9 - e, 28.9 + e, y0, y1, -18.05 - e, 18.05 + e, s);
  // The stair to the east, between low walls that carry two marble tripods.
  const steps = (n: number, w0: number, w1: number, y0: number, y1: number) => { for (let i = 0; i < n; i++) f.block(-17.5, 17.5, -1, y0 + ((y1 - y0) * (i + 1)) / n, w0 + ((w1 - w0) * (i + 1)) / n - 1, w0 + ((w1 - w0) * i) / n, i % 2 ? "ddd9ce" : s); };
  steps(20, 37.5, 31.5, 0, 3.05); f.block(-17.5, 17.5, -1, 3.05, 27.5, 31.52, s); steps(24, 28.5, 20.4, 3.05, FL); f.block(-17.5, 17.5, 0, FL, 17, 20.42, s);
  for (const e of [-1, 1]) { const a = Math.min(e * 17.5, e * 20.2), b = Math.max(e * 17.5, e * 20.2); f.block(a, b, -1, 5.3, 19, 30.6, s); f.block(a - 0.15, b + 0.15, 5.3, 5.65, 19, 30.8, l); f.block(a, b, -1, 1.7, 30.6, 38.2, g); f.block(a - 0.15, b + 0.15, 1.7, 2, 30.6, 38.4, "d0cabc");
    const u = e * 18.85, w = 28.9; f.block(u - 0.8, u + 0.8, 5.65, 6.05, w - 0.8, w + 0.8, pink); for (let i = 0; i < 3; i++) { const t = (i / 3) * Math.PI * 2 + 0.5; f.body(u + Math.cos(t) * 0.6, w + Math.sin(t) * 0.6, [[0.2, 6.05], [0.13, 6.3], [0.12, 7.9], [0.2, 8.05]], pink, 8); } f.body(u, w, [[0.3, 6.05], [0.42, 6.5], [0.16, 6.9], [0.2, 7.7], [0.78, 8.1], [0.86, 8.4], [0.8, 8.5], [0.62, 8.55], [0.3, 9]], pink, 18); }
  // The walls of the hall, open to the east between two columns, with the seated figure far within.
  const A = 20.5, W = 12.1, o = 6.75; for (const i of [1, 2, 3]) { const q = f.side(i), h = i % 2 ? W : A, r = i % 2 ? A : W; q.block(-h, h, FL, TOP, r - 1.2, r, s); for (let y = FL + 1.1; y < TOP; y += 0.98) q.flat(-h, h, y, y + 0.03, r + 0.012, d); }
  for (const e of [-1, 1]) { f.block(Math.min(e * o, e * A), Math.max(e * o, e * A), FL, TOP, W - 1.2, W, s); for (let y = FL + 1.1; y < TOP; y += 0.98) f.flat(Math.min(e * o, e * A), Math.max(e * o, e * A), y, y + 0.03, W + 0.012, d); f.flat(Math.min(e * o, e * (o + 0.5)), Math.max(e * o, e * (o + 0.5)), FL, TOP, W + 0.02, l); }
  f.block(-o, o, 18.9, TOP, W - 1.2, W, s); f.flat(-A + 1, A - 1, FL, TOP, -W + 1.3, "8d897f"); for (const e of [-1, 1]) f.block(e * o - 0.3, e * o + 0.3, FL, TOP, -W + 1.3, W - 1.2, "a5a196"); for (const u of [-2.45, 2.45]) shaft(f, u, W - 0.4, FL, 18.9); f.block(-A, A, FL - 0.1, FL + 0.02, -W, W, "b8b1a4");
  { const m = "f1efe8", z = -7; f.block(-2.4, 2.4, FL, FL + 3.1, z - 2.6, z + 2.6, l); f.block(-2.2, 2.2, FL + 3.1, FL + 4.9, z - 2.2, z + 0.9, m); for (const e of [-1, 1]) { f.block(e * 1.9 - 0.42, e * 1.9 + 0.42, FL + 3.1, FL + 5.7, z - 1.8, z + 1.2, m); f.body(e * 0.8, z + 1.3, [[0.5, FL + 3.1], [0.42, FL + 5.2], [0, FL + 5.5]], m, 10); f.body(e * 1.25, z - 0.3, [[0.45, FL + 5.6], [0.5, FL + 7], [0.2, FL + 7.6]], m, 9); } f.body(0, z - 0.6, [[1.1, FL + 4.9], [1.15, FL + 6.8], [0.9, FL + 7.4], [0.36, FL + 7.7], [0.42, FL + 8], [0.58, FL + 8.5], [0.52, FL + 8.9], [0, FL + 9.15]], m, 14); }
  // Colonnade, beam with the 36 states, cornice, and the attic with the 48.
  let n = 0, t = 0; const at = (h: number, c: number) => span(c, h);
  for (let i = 0; i < 4; i++) {
    const q = f.side(i), long = i % 2 === 0, h = long ? 27.7 : 16.85, r = long ? 16.85 : 27.7, c = long ? 12 : 8, us = at(h, c), H = h + 1.05, R = r + 1.05; for (const u of us.slice(0, -1)) shaft(q, u, r, FL, TOP);
    q.block(-H, H, TOP, TOP + 1.5, R - 2.1, R, s); q.block(-H - 0.08, H + 0.08, TOP + 1.42, TOP + 1.6, R - 2, R + 0.08, l); q.block(-H + 0.04, H - 0.04, TOP + 1.6, TOP + 3.4, R - 2, R - 0.04, s); q.block(-H - 0.35, H + 0.35, TOP + 3.4, TOP + 3.75, R - 2, R + 0.35, l); q.block(-H - 0.75, H + 0.75, TOP + 3.75, TOP + 4.2, R - 3, R + 0.75, l); q.row(Math.round(H * 1.7), -H, H, (u) => q.block(u - 0.16, u + 0.16, TOP + 4.2, TOP + 4.6, R + 0.35, R + 0.62, l)); q.row(Math.round(H * 3), -H, H, (u) => q.block(u - 0.12, u + 0.12, TOP + 3.2, TOP + 3.4, R - 0.04, R + 0.18, l));
    for (let j = 0; j + 1 < c; j++) { const u = (us[j] + us[j + 1]) / 2, [name, year] = UNION[n++], p = (a: number, b: number): V => q.at(a, b, R + 0.005); letters(q.sink, p, q.N, name, u, TOP + 2.62, 0.52, 3.3, cut); letters(q.sink, p, q.N, roman(year), u, TOP + 2.02, 0.36, 2.9, cut); }
    for (const u of us) for (const e of [-0.3, 0.3]) { q.disc(u + e, TOP + 2.5, 0.42, R + 0.03, l, 16); q.disc(u + e, TOP + 2.5, 0.27, R + 0.05, d, 14); }
    const ah = long ? 22 : 13.9, ar = long ? 13.9 : 22, y = TOP + 4.2; q.flat(-H, H, y - 0.02, y, R, l); q.block(-ah, ah, y, 28.9, ar - 1, ar, s); q.block(-ah - 0.15, ah + 0.15, y, y + 0.5, ar - 1, ar + 0.15, l); q.block(-ah - 0.4, ah + 0.4, 29.6, 30.2, ar - 2, ar + 0.4, l); q.block(-ah - 0.1, ah + 0.1, 28.9, 29.6, ar - 1, ar + 0.1, s);
    const m = long ? 15 : 9, first = i === 0 ? 24 : i === 1 ? 39 : i === 2 ? 0 : 15; for (let j = 0; j < m; j++) { const u = -ah + 1 + ((2 * ah - 2) * (j + 0.5)) / m, w = (2 * ah - 2) / m; letters(q.sink, (a, b) => q.at(a, b, ar + 0.02), q.N, UNION[(first + j) % 48][0], u, 26.1, 0.42, w * 0.86, cut);
      // Palm garlands hung from eagles' wings.
      for (let v = 0; v < 8; v++) { const x = -1 + (v + 0.5) / 4, yy = 27.75 - (1 - x * x) * 0.55; q.block(u + x * w * 0.4 - w * 0.055, u + x * w * 0.4 + w * 0.055, yy - 0.16, yy + 0.16, ar, ar + 0.14, l); } q.tri([[u - w / 2 - 0.55, 28.35], [u - w / 2, 27.35], [u - w / 2 + 0.55, 28.35], [u - w / 2, 28.05]], ar + 0.12, l); }
    void t; void k;
  }
  f.block(-28.6, 28.6, TOP + 4.0, TOP + 4.15, -17.8, 17.8, g); f.block(-21.8, 21.8, 29.7, 30, -13.7, 13.7, g); f.block(-26, 26, TOP - 0.05, TOP + 0.05, -15.5, 15.5, l);
};
/** The Elizabeth Tower with Big Ben: 96.3 m, four dials 6.9 m across whose hands show the time in London when the visitor arrives. */
const BIGBEN: Draw = (f) => {
  const s = "cdb07c", l = "dcc494", d = "a98d5e", k = "3a3f46", gold = "d9ab3e", iron = "59636e", blue = "27406e", B = 6.1;
  f.block(-B - 0.5, B + 0.5, -2, 1.4, -B - 0.5, B + 0.5, l); f.block(-B + 0.3, B - 0.3, 0, 51, -B + 0.3, B - 0.3, s);
  const now = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", minute: "numeric", hour12: false }).format(new Date()).split(":").map(Number), min = now[1] / 60, hr = ((now[0] % 12) + min) / 12;
  for (let i = 0; i < 4; i++) {
    const q = f.side(i);
    // Corner buttresses and slim shafts run the whole height; seven tiers of paired lights between them.
    for (const u of [-B + 0.6, B - 0.6]) { q.block(u - 0.75, u + 0.75, 0, 51, B - 0.5, B + 0.35, l); } for (const u of [-2.9, 0, 2.9]) q.block(u - 0.2, u + 0.2, 6, 50, B - 0.35, B + 0.05, l); for (const u of [-3.85, -1.95, -0.95, 0.95, 1.95, 3.85]) q.block(u - 0.07, u + 0.07, 6, 50, B - 0.32, B - 0.12, l);
    for (let t = 0; t < 8; t++) { const y = 6 + t * 5.55; q.block(-B - 0.1, B + 0.1, y - 0.45, y, B - 0.4, B + 0.25, l); for (const u of [-4.35, -1.45, 1.45, 4.35]) for (const o of [-0.5, 0.5]) { q.hole(u + o * 0.95, 0.62, y + 0.9, y + 4.7, B - 0.26, [d, k], 1.4); } q.flat(-4.6, 4.6, y + 0.12, y + 0.62, B - 0.27, d); }
    q.hole(0, 1.7, 1.4, 4.4, B - 0.22, [l, "5a4330"], 1.3); q.block(-B - 0.3, B + 0.3, 49.8, 50.6, B - 0.5, B + 0.55, l); q.row(14, -B, B, (u) => q.block(u - 0.2, u + 0.2, 48.9, 49.8, B - 0.3, B + 0.35, l));
    // The clock stage stands out over the shaft.
    const C = 6.7; q.block(-C, C, 50.6, 60.6, 0, C, s); for (const u of [-C + 0.5, C - 0.5]) q.block(u - 0.7, u + 0.7, 50.6, 60.6, C, C + 0.35, l); q.flat(-4.5, 4.5, 51.2, 60.2, C + 0.03, gold); q.flat(-4.3, 4.3, 51.4, 60, C + 0.05, s);
    const y = 55.7, R = 3.45; q.disc(0, y, R + 0.5, C + 0.08, gold, 40); q.disc(0, y, R + 0.3, C + 0.1, blue, 40); q.disc(0, y, R, C + 0.12, "f3efdf", 40); q.disc(0, y, R * 0.66, C + 0.13, blue, 40); q.disc(0, y, R * 0.64, C + 0.14, "f3efdf", 40);
    const stick = (a: number, r0: number, r1: number, w: number, o: number, c: string) => { const x = Math.sin(a), z = Math.cos(a); q.tri([[x * r0 - z * w, y + z * r0 + x * w], [x * r0 + z * w, y + z * r0 - x * w], [x * r1 + z * w * 0.6, y + z * r1 - x * w * 0.6], [x * r1 - z * w * 0.6, y + z * r1 + x * w * 0.6]].reverse() as P2[], C + o, c); };
    for (let h = 0; h < 12; h++) { const a = (h / 12) * Math.PI * 2; stick(a, R * 0.7, R * 0.88, h % 3 ? 0.13 : 0.2, 0.16, blue); stick(a + Math.PI / 12, R * 0.1, R * 0.62, 0.03, 0.16, "b9b49f"); } for (let h = 0; h < 60; h++) stick((h / 60) * Math.PI * 2, R * 0.92, R * 0.985, 0.03, 0.16, blue);
    stick(hr * Math.PI * 2, -0.5, 1.95, 0.24, 0.2, blue); stick(min * Math.PI * 2, -0.8, 3.1, 0.15, 0.24, blue); q.disc(0, y, 0.28, C + 0.26, gold, 14);
    for (const u of [-3.75, 3.75]) for (const v of [-3.75, 3.75]) q.disc(u, y + v, 0.42, C + 0.09, gold, 8); q.flat(-4.2, 4.2, 51.25, 51.75, C + 0.07, gold);
    q.block(-C - 0.3, C + 0.3, 60.6, 61.4, 0, C + 0.45, l); q.row(18, -C, C, (u) => q.block(u - 0.18, u + 0.18, 61.4, 62.3, C - 0.1, C + 0.2, l));
    // The belfry, then the iron roofs with their gilded dormers and lantern.
    q.block(-C + 0.7, C - 0.7, 61.4, 66.6, 0, C - 1.2, k); q.row(8, -C + 1.1, C - 1.1, (u) => q.block(u - 0.22, u + 0.22, 61.4, 66.2, C - 1.2, C - 0.5, l)); q.row(7, -4.8, 4.8, (u) => q.hole(u, 1.1, 61.6, 66, C - 1.15, [k], 1.5)); q.block(-C + 0.1, C - 0.1, 66.2, 67.4, 0, C - 0.2, gold);
    const roof = (y0: number, r0: number, y1: number, r1: number, c: string) => { const a = q.at(-r0, y0, r0), b = q.at(r0, y0, r0), e = q.at(r1, y1, r1), g = q.at(-r1, y1, r1), L = Math.hypot(y1 - y0, r0 - r1), n: V = [q.N[0] * (y1 - y0) / L, (r0 - r1) / L, q.N[2] * (y1 - y0) / L], m = q.sink, w = linear(c), v = [a, b, e, g].map((p) => m.v(p[0], p[1], p[2], n, 2, w[0], w[1], w[2])); m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
    roof(67.4, 6.4, 77.2, 3.1, iron); for (const [y0, w, n] of [[69, 5.86, 5], [72.4, 4.7, 3]] as [number, number, number][]) q.row(n, -w * 0.62, w * 0.62, (u) => { q.block(u - 0.4, u + 0.4, y0, y0 + 1.1, w - 1.4, w + 0.15, gold); q.gable(u, 1.1, y0 + 1.1, 0.8, w + 0.18, gold); q.flat(u - 0.24, u + 0.24, y0 + 0.15, y0 + 1, w + 0.2, k); });
    q.block(-3.2, 3.2, 77.2, 77.9, 0, 3.2, gold); q.block(-2.2, 2.2, 77.9, 81.6, 0, 2.2, k); q.row(6, -2.5, 2.5, (u) => q.block(u - 0.16, u + 0.16, 77.9, 81.4, 2.2, 2.6, gold)); q.block(-3, 3, 81.4, 82.2, 0, 3, gold); roof(82.2, 2.8, 93, 0.12, iron);
    for (const u of [-C + 0.3]) q.body(u, C - 0.3, [[0.55, 61], [0.55, 65.4], [0.8, 65.6], [0.08, 69.4], [0, 69.6]], l, 6);
  }
  f.body(0, 0, [[0.14, 92.6], [0.45, 93.2], [0.12, 93.8], [0.1, 95.2], [0.35, 95.5], [0, 96.3]], gold, 8);
};
export const WHOLE: Record<string, Draw> = { MASADABENCH: masadaBenches, MASADALOW: masadaLow, SYNAGOGUE: synagogue, PETERHOUSE: peterhouse, BEATITUDES: beatitudes, CONGRESS: congress, CITYHALL: cityhall, COLOSSEUM, KARNAK, ISAAC, LOC, LINCOLN, BIGBEN, SEPULCHRE: sepulchreFront, CAPITOL: capitol, CHAPEL: chapel, TERMINAL: terminal, PERSEPOLIS: persepolis, PROPYLAEA: propylaea, NIKE: nike, BEULE: beule, ERECHTHEION: erechtheion, VICTORIA: victoria, RAILINGS: railings, HIMEJI: himeji, OSAKA: osaka, KINKAKU: kinkaku, PRAYER: prayer, HOZO: hozo, KAMI: kaminari, TOWER5: tower5, HAGIA: hagia, BERNINI_S: berniniSouth, BERNINI_N: berniniNorth, PIAZZA: piazza, CUPOLA: cupola, MICHEL: michel, KOTEL: kotel, BASIL: basil, HARBOUR: harbour, OPERA: operaStair, EDIN: edinburgh, INDHALL: indhall, ANGKOR: angkor, ANGKORGATE: angkorGate, ANGKORBOOK: angkorBook, FAMILIA: familia, SPAS: spasskaya, LUXOR: luxor, EDFU: edfu, PHILAE: philae, SIMBEL: ramesses, NEFERTARI: nefertari, SPHINX: (f) => { sphinx(f); const o = f.at(-2.3, 0, 0); valley(f.sink, o[0], f.foot - 1.4, o[2]); } };
const round = (u: number, w: number, r: number, top: number): Stop[] => Array.from({ length: 12 }, (_, i): Stop => { const a = (i / 12) * Math.PI * 2, b = ((i + 1) / 12) * Math.PI * 2; return [u + Math.cos(a) * r, w + Math.sin(a) * r, u + Math.cos(b) * r, w + Math.sin(b) * r, 0.05, top]; });
const post = (u: number, w: number, r: number, top: number): Stop => [u, w, u + 0.05, w, r, top];
const STOPS: Record<string, () => Stop[]> = { MASADABENCH: BENCH_STOPS, MASADALOW: LOW_STOPS, SYNAGOGUE: SYNAGOGUE_STOPS, PETERHOUSE: PETERHOUSE_STOPS, BEATITUDES: BEATITUDES_STOPS, CONGRESS: CONGRESS_STOPS, CITYHALL: CITY_STOPS, SEPULCHRE: SEP_STOPS, CAPITOL: CAPITOL_STOPS, CHAPEL: CHAPEL_STOPS, TERMINAL: TERMINAL_STOPS, PERSEPOLIS: PERSEPOLIS_STOPS, PROPYLAEA: PROPYLAEA_STOPS, NIKE: NIKE_STOPS, BEULE: BEULE_STOPS, ERECHTHEION: ERECHTHEION_STOPS, VICTORIA: VICTORIA_STOPS, RAILINGS: RAIL_STOPS, HIMEJI: HIMEJI_STOPS, OSAKA: OSAKA_STOPS, KINKAKU: KINKAKU_STOPS, PRAYER: PRAYER_STOPS, HOZO: HOZO_STOPS, KAMI: KAMI_STOPS, TOWER5: TOWER5_STOPS, HAGIA: HAGIA_STOPS, BERNINI_S: BERNINI_S_STOPS, BERNINI_N: BERNINI_N_STOPS, PIAZZA: PIAZZA_STOPS, MICHEL: MICHEL_STOPS, BASIL: BASIL_STOPS, HARBOUR: HARBOUR_STOPS, EDIN: EDIN_STOPS, INDHALL: INDHALL_STOPS, ANGKOR: ANGKOR_STOPS, ANGKORGATE: GATE_STOPS, ANGKORBOOK: BOOK_STOPS, FAMILIA: FAMILIA_STOPS, SPAS: SPAS_STOPS, KOTEL: () => [[-29.9, 0, 29.9, 0, 0.42, 19]], COLOSSEUM: colosseumStops, KARNAK: karnakStops,
  ISAAC: () => [...box(-32, 32, -25, 25, 30), ...box(-45.6, 45.6, -16.8, 16.8, 26), ...box(-18.4, 18.4, -31, 31, 25), ...[-1, 1].flatMap((e) => [...span(8, 17.6).map((u) => post(u, e * 39.2, 1, 19)), ...span(8, 16.4).map((u) => post(e * 45.6, u, 1, 19))])],
  LINCOLN: () => [...span(12, 27.7).flatMap((u) => [post(u, 16.85, 0.95, 20), post(u, -16.85, 0.95, 20)]), ...span(8, 16.85).slice(1, -1).flatMap((w) => [post(27.7, w, 0.95, 20), post(-27.7, w, 0.95, 20)]), ...box(-20.5, 20.5, -12.1, 12.1, 20),
    ...[-1, 1].flatMap((e): Stop[] => [[e * 17.5, 20.6, e * 17.5, 30.6, 0.05, 5.6], [e * 20.2, 28.5, e * 20.2, 30.6, 0.05, 5.6], [e * 17.5, 30.6, e * 20.2, 30.6, 0.05, 5.6], [e * 17.5, 30.6, e * 17.5, 38.3, 0.05, 1.95], [e * 20.2, 30.6, e * 20.2, 38.3, 0.05, 1.95], [e * 17.5, 38.3, e * 20.2, 38.3, 0.05, 1.95], [e * 20.2, 28.6, e * 39.3, 28.6, 0.05, 4], [e * 39.3, 28.6, e * 39.3, -28.6, 0.05, 4], [e * 20.2, 20.4, e * 31.2, 20.4, 0.05, 6.4], [e * 31.2, 20.4, e * 31.2, -20.4, 0.05, 6.4], [e * 20.2, 20.4, e * 20.2, 28.6, 0.05, 5.6]]), [-39.3, -28.6, 39.3, -28.6, 0.05, 4], [-31.2, -20.4, 31.2, -20.4, 0.05, 6.4]],
  LUXOR: LUXOR_STOPS, EDFU: EDFU_STOPS, PHILAE: PHILAE_STOPS, SIMBEL: SIMBEL_STOPS, NEFERTARI: NEFERTARI_STOPS, SPHINX: () => [...SPHINX_STOPS(), ...PILLARS.map(([e, n]) => post(n - 2.3, e, 0.55, 3))], BIGBEN: () => box(-6.4, 6.4, -6.4, 6.4, 90),
  PISA: () => round(0, 0, 8.1, 50), CAMPANILE: () => box(-7, 7, -7, 7, 90), SENSO: () => [[-20, -19, -20, 19, 0.1, 2.9], [20, -19, 20, 19, 0.1, 2.9], [-20, -19, 20, -19, 0.1, 2.9], [-20, 19, -11.4, 19, 0.1, 2.9], [11.4, 19, 20, 19, 0.1, 2.9], ...[-11.4, 11.4].map((u): Stop => [u, 19, u, 23.6, 0.3, 3.4]), ...box(-15.6, 15.6, -13, 14.4, 13), ...[-1, 1].flatMap((e) => [...span(8, 17.2).map((u) => post(u, e * 15.6, 0.45, 12)), ...span(8, 15).map((u) => post(e * 17.2, u, 0.45, 12))])], CHRIST: () => box(-4.9, 4.9, -4.9, 4.9, 38),
  WH_SOUTH: () => [...round(0, 0, 5.6, 17), ...Array.from({ length: 6 }, (_, i) => { const a = ((-72 + 28.8 * i) * Math.PI) / 180; return post(Math.sin(a) * 7.9, Math.cos(a) * 7.9, 0.65, 15); })], WH_NORTH: () => box(-9, 9, -11.6, 0, 1.6),
};
/** Columns of a temple front named by its measures stop a walker one by one. */
const portStops = (form: string): Stop[] => { const [, n, half, y0, y1, r, d] = form.split(":").map(Number); const e = half + r * 2; return [...span(n, half).map((u) => post(u, d - r * 1.5, r * 0.95, y1)), ...[-e, e].map((u): Stop => [u, 0, u, d + 0.4, 0.1, y0 - 0.1])]; };
export const stopsOf = (form: string): Stop[] => STOPS[form]?.() ?? (form.startsWith("PORT:") ? portStops(form) : []);
/** Floors and steps to walk on: from u to u, from w to w, and the height at both of the latter. */
/** From u0 to u1 and w0 to w1, its height at the one end and the other; with a 1 at the end it climbs along u. */
export type Floor = [number, number, number, number, number, number, number?];
const FLOORS: Record<string, Floor[]> = { SYNAGOGUE: SYNAGOGUE_FLOORS, BEATITUDES: BEATITUDES_FLOORS, CONGRESS: CONGRESS_FLOORS, CITYHALL: CITY_FLOORS, MICHEL: MICHEL_FLOORS, TERMINAL: TERMINAL_FLOORS, SEPULCHRE: SEP_FLOORS, CAPITOL: CAPITOL_FLOORS, PERSEPOLIS: PERSEPOLIS_FLOORS, PROPYLAEA: PROPYLAEA_FLOORS, ERECHTHEION: ERECHTHEION_FLOORS, VICTORIA: VICTORIA_FLOORS, PRAYER: PRAYER_FLOORS, OPERA: OPERA_FLOORS, ANGKOR: ANGKOR_FLOORS, INDHALL: INDHALL_FLOORS, ANGKORGATE: GATE_FLOORS,
  LINCOLN: [[-29.25, 29.25, -18.4, 18.4, 6.7, 6.7], [-17.5, 17.5, 18.4, 20.4, 6.7, 6.7], [-17.5, 17.5, 20.4, 28.5, 6.7, 3.05], [-17.5, 17.5, 28.5, 31.5, 3.05, 3.05], [-17.5, 17.5, 31.5, 37.5, 3.05, 0], [-39.2, 39.2, -28.5, -18.4, 4.05, 4.05], [-39.2, -29.25, -18.4, 18.4, 4.05, 4.05], [29.25, 39.2, -18.4, 18.4, 4.05, 4.05], [-39.2, -20.2, 18.4, 28.5, 4.05, 4.05], [20.2, 39.2, 18.4, 28.5, 4.05, 4.05]],
  SENSO: [[-20, 20, -19, 19, 3, 3], [-11, 11, 19, 23.4, 3, 0]],
  ISAAC: [-1, 1].flatMap((e): Floor[] => [[-20, 20, e * 31, e * 41.6, 2.52, 2.52], [-20, 20, e * 41.6, e * 44.1, 2.52, 0], [-47.5, 47.5, e * 16.8, e * 25.6, 2.52, 2.52], [-47.5, 47.5, e * 25.6, e * 28.1, 2.52, 0], [Math.min(e * 45.6, e * 47.5), Math.max(e * 45.6, e * 47.5), -25.6, 25.6, 2.52, 2.52], ...[0, 1, 2, 3, 4].map((i): Floor => { const a = e * (47.5 + i * 0.5), b = a + e * 0.5, y = 2.1 - i * 0.42; return [Math.min(a, b), Math.max(a, b), -25.6, 25.6, y, y]; })]),
};
export function floorsOf(form: string): Floor[] { if (!form.startsWith("PORT:")) return FLOORS[form] ?? []; const [, , half, y0, , r, d] = form.split(":").map(Number), e = half + r * 2; return [[-e, e, 0, d + 0.4, y0, y0], [-half, half, d + 0.4, d + 3.4, y0, 0]]; }
