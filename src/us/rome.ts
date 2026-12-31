import { constantine } from "./constantine";
import { titus } from "./titus";
import type { Piece3 } from "./made";
import type { House } from "./place";
import { linear, pane, turned, type Sink, type V } from "./sculpt";

/** Triumphal arches: width, height and depth, the openings (middle, width, height to the crown), and columns before the piers. Sizes are published. */
interface Arch { w: number; h: number; d: number; holes: [number, number, number][]; columns: number[]; attic: number; rgb: string }
export const TRIUMPHS: Record<string, Arch> = {
  severus: { w: 23.3, h: 20.9, d: 9, holes: [[0, 7, 12.3], [-7.6, 3, 7.8], [7.6, 3, 7.8]], columns: [-10.6, -4.7, 4.7, 10.6], attic: 14.9, rgb: "ddd2bf" },
  titus: { w: 13.5, h: 15.4, d: 4.75, holes: [[0, 5.36, 8.3]], columns: [-6.1, -3.5, 3.5, 6.1], attic: 11, rgb: "e0d8c8" },
  constantine: { w: 25.9, h: 21, d: 7.4, holes: [[0, 6.5, 11.45], [-7.9, 3.36, 7.4], [7.9, 3.36, 7.4]], columns: [-11.5, -4.9, 4.9, 11.5], attic: 14.6, rgb: "ddd3c0" },
};
/** The stretches of an arch one cannot walk through. */
export function piers(id: string): [number, number][] { const T = TRIUMPHS[id], out: [number, number][] = []; let from = -T.w / 2; for (const [mid, wide] of [...T.holes].sort((p, q) => p[0] - q[0])) { out.push([from + 1, mid - wide / 2 - 1.2]); from = mid + wide / 2; } out.push([from + 1.2, T.w / 2 - 1]); return out.map(([a, b]) => (a > b ? [(a + b) / 2, (a + b) / 2] : [a, b])); }
const rad = Math.PI / 180;
export function triumph(m: Sink, b: House, low: number): void {
  const T = TRIUMPHS[b.id], a = Number(b.tags.turn) * rad, ca = Math.cos(a), sa = Math.sin(a), stone = linear(T.rgb), shade = stone.map((v) => v * 0.72) as V, D = T.d / 2, W = T.w / 2, N: V = [-sa, 0, ca], S: V = [sa, 0, -ca], L: V = [-ca, 0, -sa], R: V = [ca, 0, sa];
  const at = (u: number, y: number, w: number): V => [b.cx + u * ca - w * sa, low + y, b.cz + u * sa + w * ca];
  const box = (u0: number, u1: number, y0: number, y1: number, w: number, c: V) => {
    for (const [n, k] of [[N, w], [S, -w]] as const) pane(m, (u, y) => at(u, y, k), n, u0, u1, y0, y1, c);
    for (const [n, k] of [[L, u0], [R, u1]] as const) pane(m, (q, y) => at(k, y, q), n, -w, w, y0, y1, c);
    pane(m, (u, q) => at(u, y1, q), [0, 1, 0], u0, u1, -w, w, c); pane(m, (u, q) => at(u, y0, q), [0, -1, 0], u0, u1, -w, w, c);
  };
  // Piers between the openings, then the wall above each opening, following its curve.
  const holes = [...T.holes].sort((p, q) => p[0] - q[0]), top = T.attic; let from = -W;
  for (const [mid, wide, crown] of holes) {
    const r = wide / 2, spring = crown - r, n = 12;
    box(from, mid - r, -2, top, D, stone); from = mid + r;
    for (let i = 0; i < n; i++) {
      const t0 = Math.PI * (1 - i / n), t1 = Math.PI * (1 - (i + 1) / n), u0 = mid + Math.cos(t0) * r, u1 = mid + Math.cos(t1) * r, y0 = spring + Math.sin(t0) * r, y1 = spring + Math.sin(t1) * r;
      const quad = (q: V[], k: V, c: V) => { const v = q.map((p) => m.v(p[0], p[1], p[2], k, 2, c[0], c[1], c[2])), e = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], f = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]]; if ((e[1] * f[2] - e[2] * f[1]) * k[0] + (e[2] * f[0] - e[0] * f[2]) * k[1] + (e[0] * f[1] - e[1] * f[0]) * k[2] > 0) m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); };
      quad([at(u0, y0, D), at(u1, y1, D), at(u1, top, D), at(u0, top, D)], N, stone); quad([at(u0, y0, -D), at(u1, y1, -D), at(u1, top, -D), at(u0, top, -D)], S, stone);
      const c = (t0 + t1) / 2, k: V = [-Math.cos(c) * ca, -Math.sin(c), -Math.cos(c) * sa]; quad([at(u0, y0, D), at(u1, y1, D), at(u1, y1, -D), at(u0, y0, -D)], k, shade);
    }
    box(mid - r - 0.5, mid - r, spring - 0.5, spring, D + 0.15, shade); box(mid + r, mid + r + 0.5, spring - 0.5, spring, D + 0.15, shade);
  }
  box(from, W, -2, top, D, stone);
  if (b.id === "titus") { box(-W + 0.05, W - 0.05, top, T.h - 0.5, D - 0.1, stone); box(-W - 0.12, W + 0.12, T.h - 0.45, T.h, D + 0.3, stone); return titus(m, at, (o, rows, c, n) => turned(m, o[0], low, o[2], rows, c, n), a); }
  box(-W - 0.3, W + 0.3, top - 0.1, top + 0.5, D + 0.7, stone); box(-W + 0.2, W - 0.2, top + 0.5, T.h - 0.6, D - 0.2, stone); box(-W - 0.1, W + 0.1, T.h - 0.6, T.h, D + 0.25, stone);
  if (b.id === "constantine") return constantine(m, at, (o, rows, c, n) => turned(m, o[0], low, o[2], rows, c, n), a);
  for (const [n, k] of [[N, D - 0.15], [S, -D + 0.15]] as const) pane(m, (u, y) => at(u, y, k), n, -W * (holes.length > 1 ? 0.86 : 0.4), W * (holes.length > 1 ? 0.86 : 0.4), top + 1.3, T.h - 1.5, shade);
  // Free columns on pedestals, each under its own piece of cornice.
  const foot = T.attic * (holes.length > 1 ? 0.27 : 0.33), r = holes.length > 1 ? 0.45 : 0.34;
  for (const u of T.columns) for (const s of [-1, 1]) {
    const w = s * (D + 0.75), p = at(u, 0, w), block = (y0: number, y1: number, h: number) => { for (const [n, k] of [[N, w + h], [S, w - h]] as const) pane(m, (q, y) => at(q, y, k), n, u - h, u + h, y0, y1, stone); for (const [n, k] of [[L, u - h], [R, u + h]] as const) pane(m, (q, y) => at(k, y, q), n, w - h, w + h, y0, y1, stone); pane(m, (q, z) => at(q, y1, z), [0, 1, 0], u - h, u + h, w - h, w + h, stone); };
    block(-2, foot, 0.75); turned(m, p[0], low, p[2], [[r * 1.4, foot], [r * 1.4, foot + 0.4], [r, foot + 0.6], [r * 0.86, top - 2.7], [r * 1.5, top - 1.7]], stone, 12); block(top - 1.7, top + 0.5, 0.62);
  }
}

/** What still stands of temples in the Forum: columns at their places, with the beam they carry. `x` east and `n` north of the anchor. */
function stand(places: [number, number][], turn: number, foot: number, h: number, r: number, rgb: string, beams: [number, number, number, number][] = [], top = 1.8): Piece3[] {
  const b = (x: number, n: number, w: number, min: number, up: number, k: number, c = rgb): Piece3 => ({ x, z: -n, w, d: w, turn, min, top: up, rgb: c, n: k }), pale = "ddd5c4";
  return [...places.flatMap(([x, n]) => [b(x, n, r * 2.9, foot, foot + 0.5, 4, pale), b(x, n, r * 2, foot + 0.5, foot + h - r * 2.2, 14), b(x, n, r * 2.7, foot + h - r * 2.2, foot + h, 8, pale)]),
    ...beams.map(([x, n, w, d]): Piece3 => ({ x, z: -n, w, d, turn, min: foot + h, top: foot + h + top, rgb: pale }))];
}
const row = (x: number, n: number, dx: number, dn: number, count: number): [number, number][] => Array.from({ length: count }, (_, i) => [x + dx * i, n + dn * i]);
/** Temple of Saturn: eight columns of its porch. */
export const saturn = (): Piece3[] => [...stand([...row(-61.5, -19.5, -3.32, 2.38, 6), [-63.9, -22.9], [-80.5, -11]], 35.6, 5, 11, 0.7, "a99a90", [[-69.8, -13.55, 22, 1.5], [-62.7, -21.2, 1.5, 5.6], [-79.3, -9.3, 1.5, 5.6]]), { x: -71.5, z: 16, w: 23.5, d: 7, turn: 35.6, min: -3, top: 5, rgb: "b9ab95" }];
/** Temple of Antoninus and Faustina: the porch of ten columns before the church built into it. */
export const faustina = (): Piece3[] => [...stand([...row(126.3, -55.3, 3.04, -2, 6), [128.5, -52], [130.7, -48.6], [143.7, -62], [145.9, -58.6]], 33.4, 4.5, 17, 0.74, "a5ab9c", [[133.9, -60.3, 20, 1.6], [128.5, -52, 1.6, 9.5], [143.7, -62, 1.6, 9.5]], 2.3), { x: 136.2, z: 56.9, w: 21, d: 13, turn: 33.4, min: -3, top: 4.5, rgb: "b5a994" }];
/** The three columns of Castor and Pollux. Their exact place on the podium is worked out from its front. */
export const castor = (): Piece3[] => [...stand(row(62.9, -97.5, -1.62, -3.45, 3), 64.9, 7, 14.8, 0.72, "e2dac8", [[61.3, -101, 9.2, 1.6]], 2.6), { x: 61.3, z: 101, w: 11, d: 3.4, turn: 64.9, min: -3, top: 7, rgb: "b5a68d" }];
/** Column of Phocas, on its pedestal and steps. */
export const phocas = (): Piece3[] => [{ x: -12.5, z: 17.2, w: 7, d: 7, turn: 23, min: -2, top: 1.2, rgb: "c5b9a2" }, { x: -12.5, z: 17.2, w: 2.8, d: 2.8, turn: 23, min: 1.2, top: 4, rgb: "ddd5c4" }, ...stand([[-12.5, -17.2]], 23, 4, 13.6, 0.68, "e2dac8")];

/** The forum of Pompeii: 37 columns of the porches around it, each where the map records it, the base of the Temple of Jupiter with its steps, and the two brick arches beside it. How much of each stands is set by eye. */
export const pompeii = (): Piece3[] => {
  const t = -22.9, c = Math.cos((t * Math.PI) / 180), s = Math.sin((t * Math.PI) / 180), at = (u: number, v: number): [number, number] => [-16.25 + u * c - v * s, -83 + u * s + v * c], tufa = "b7ab94", brick = "a8816a";
  const b = (u: number, v: number, w: number, d: number, min: number, top: number, rgb = tufa, n = 4): Piece3 => { const [x, z] = at(u, v); return { x, z, w, d, turn: t, min, top, rgb, n, set: "t" }; };
  const list: [number, number][] = [[52.5, -35.7], [49.2, -37.2], [36.6, -42.7], [27.7, -46.6], [24.9, -47.8], [21.8, -49.2], [56.8, -33.8], [55.0, -29.8], [53.9, -27.3], [52.8, -24.7], [51.4, -21.5], [50.0, -18.2], [48.5, -14.8], [46.9, -11.3], [38.8, -3.8], [37.9, -1.7], [37.0, 0.5], [36.1, 2.5], [35.2, 4.7], [34.3, 6.8], [31.5, 13.2], [30.6, 15.2], [29.7, 17.5], [42.8, -13.0], [18.9, -41.7], [17.6, -38.8], [16.3, -35.8], [13.9, -30.1], [12.7, -27.5], [10.2, -21.8], [8.2, -17.2], [6.0, -12.1], [2.7, -4.6], [1.6, -2.1], [0.5, 0.4], [-0.6, 2.9], [20.1, -44.6]];
  const out = stand(list, t, 0, 3.9, 0.36, "d3c9b4").map((p, i): Piece3 => ({ ...p, set: `c${Math.floor(i / 3)}` })); // u across the temple, v along it toward the square
  for (let i = 0; i < 10; i++) out.push(b(0, 11.4 + (9 - i) * 0.42, 16.6 - i * 0.2, 0.44, -1, 0.3 * (i + 1)));
  out.push(b(0, -3, 17, 28.6, -1, 3), b(-7.2, -8.5, 0.7, 17, 3, 5.6, brick), b(7.2, -8.5, 0.7, 17, 3, 6.2, brick), b(0, -16.6, 15, 0.7, 3, 5.4, brick));
  for (let i = 0; i < 6; i++) { const u = -7.2 + i * 2.88, up = [6.2, 4.4, 5.1, 3.9, 5.8, 7.4][i]; out.push(b(u, 9.6, 1.7, 1.7, 3, 3.35), b(u, 9.6, 1.15, 1.15, 3.35, up, "d3c9b4", 14)); }
  for (const u of [-7.2, 7.2]) for (const v of [6.2, 2.9]) out.push(b(u, v, 1.15, 1.15, 3, 4.6 + (v > 5 ? 1.1 : 0), "d3c9b4", 14));
  const arch = (x: number, z: number, wide: number, deep: number, h: number, hole: number, turn: number) => { const k = (turn * Math.PI) / 180, set = `a${Math.round(x)}`; for (const q of [-1, 1]) out.push({ set, x: x + Math.cos(k) * q * (wide + hole) * 0.25, z: z + Math.sin(k) * q * (wide + hole) * 0.25, w: (wide - hole) / 2, d: deep, turn, min: -1, top: h * 0.72, rgb: brick, n: 4 }); out.push({ set, x, z, w: wide, d: deep, turn, min: h * 0.72, top: h, rgb: brick, n: 4 }); };
  arch(-21.3, -65.5, 5.7, 2, 5.8, 2.6, t); arch(-12.1, -102.8, 10.4, 2.6, 8.6, 4.6, t + 4);
  return out;
};
