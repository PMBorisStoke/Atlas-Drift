import { Front } from "./fronts";
import type { House } from "./place";
import { linear, type Sink, type V } from "./sculpt";

/** Egypt's pyramids as they stand robbed of their casing: course upon course of rough blocks. Base and height are mapped; the Great Pyramid keeps 201 courses, the lowest about a metre and a half high.
 *  Courses of the others, and the shade of each block, are by eye. Lean is the published slope. */
interface Known { courses: number; whole: number; cap?: number; skirt?: number; khufu?: boolean }
const KNOWN: Record<string, Known> = {
  "237cb317": { courses: 201, whole: 146.6, khufu: true },
  // Khafre's keeps its smooth casing at the top; Menkaure's its granite at the foot.
  "958040b6": { courses: 190, whole: 138, cap: 101 }, "f6a23c9e": { courses: 78, whole: 65.5, skirt: 9 }, "c606ac60": { courses: 150, whole: 105 },
};
const noise = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export function courses(m: Sink, b: House, low: number): void {
  const k = KNOWN[b.id.slice(0, 8)] ?? { courses: Math.max(8, Math.round(b.h / 0.85)), whole: b.h + 0.6 }, R = Math.sqrt(b.area) / 2, H = b.h, r = (y: number) => R * (1 - y / k.whole), l = b.ring;
  let turn = 0, far = 0; for (let i = 0; i < l.length; i += 2) { const j = (i + 2) % l.length, x = l[j] - l[i], z = l[j + 1] - l[i + 1], d = Math.hypot(x, z); if (d > far) { far = d; turn = (Math.atan2(z, x) * 180) / Math.PI; } }
  turn -= Math.round(turn / 90) * 90; // the same four sides, whichever the map began with
  const f = new Front(m, b.cx, low, b.cz, turn), stone = linear("c9ad7f"), pale = linear("d9c7a2"), rose = linear("9a7462");
  // Heights of the courses: tallest at the foot, with a few thick ones on the way up.
  const raw = Array.from({ length: k.courses }, (_, i) => 1 + 1.1 * Math.exp(-i / 5) + (noise(i, 3) > 0.9 ? 0.5 : 0) + noise(i, 7) * 0.25), sum = raw.reduce((a, c) => a + c, 0), ys = [0]; for (const c of raw) ys.push(ys[ys.length - 1] + (c / sum) * H);
  for (let s = 0; s < 4; s++) {
    const g = f.side(s), up = 0.52, N = ((n: V): V => { const q = Math.hypot(...n); return n.map((v) => v / q) as V; }), riser = N([g.N[0], up * 0.75, g.N[2]]), tread = N([g.N[0], 1.6, g.N[2]]);
    const quad = (u0: number, u1: number, y0: number, w0: number, v0: number, v1: number, y1: number, w1: number, n: V, c: V) => { const p = [g.at(u0, y0, w0), g.at(u1, y0, w0), g.at(v1, y1, w1), g.at(v0, y1, w1)].map((t) => m.v(t[0], t[1], t[2], n, 2, c[0], c[1], c[2])); m.idx.push(p[0], p[1], p[2], p[0], p[2], p[3]); };
    if (s === 0 || s) quad(-r(0), r(0), -6, r(0), -r(0), r(0), 0, r(0), riser, stone);
    for (let i = 0; i + 1 < ys.length; i++) {
      const y0 = ys[i], y1 = ys[i + 1], a = r(y0), c = r(y1);
      if (k.cap && y0 > k.cap + noise(i, 1) * 1.5) { quad(-a - 0.5, a + 0.5, y0, a + 0.5, -r(H) - 0.1, r(H) + 0.1, H, r(H) + 0.1, N([g.N[0], 0.62, g.N[2]]), pale); break; }
      const clad = k.skirt && y0 < k.skirt, parts = Math.max(1, Math.round(a / 7)), band = 0.94 + 0.12 * noise(i, 11);
      for (let j = 0; j < parts; j++) {
        const t0 = j ? -1 + (2 * (j + noise(i, j + s * 40) * 0.5 - 0.25)) / parts : -1, t1 = j + 1 < parts ? -1 + (2 * (j + 1 + noise(i, j + 1 + s * 40) * 0.5 - 0.25)) / parts : 1, tone = band * (0.86 + 0.26 * noise(i * 3 + s, j + 5)), col = (clad && noise(i, s + 2) > 0.25 ? rose : stone).map((v) => v * tone) as V;
        quad(t0 * a, t1 * a, y0, a, t0 * a, t1 * a, y1, a, riser, col); quad(t0 * a, t1 * a, y1, a, t0 * c, t1 * c, y1, c, tread, col.map((v) => v * 1.12) as V);
      }
    }
    if (s === 0) { const c = r(H); if (c > 0.3) { const p = [g.at(-c, H, c), g.at(c, H, c), g.at(c, H, -c), g.at(-c, H, -c)].map((t) => m.v(t[0], t[1], t[2], [0, 1, 0], 2, stone[0], stone[1], stone[2])); m.idx.push(p[0], p[1], p[2], p[0], p[2], p[3]); } }
  }
  if (k.khufu) door(f.side(2), r);
}
/** North side of the Great Pyramid: the king's entrance under its double gable of huge blocks, a little east of the middle, and below it the tunnel cut by robbers, by which visitors go in. */
function door(f: Front, r: (y: number) => number): void {
  const S = "c4a87b", L = "d2b88d", K = "1d1813", u = -7.3, w = r(15.4);
  f.block(u - 6.2, u + 6.2, 12.4, 23.4, r(24) - 1, w, S); f.flat(u - 1.1, u + 1.1, 12.6, 14.6, w + 0.03, K);
  for (const [y, e, h, o] of [[15.2, 3.7, 1.5, 1.1], [17.6, 4.6, 1.7, 0.7]] as [number, number, number, number][]) for (const s of [-1, 1]) {
    const p: [number, number][] = [[u, y + e * 0.72], [u + s * e, y], [u + s * e, y + h], [u, y + e * 0.72 + h]]; f.tri(s > 0 ? [p[0], p[1], p[2], p[3]] : [p[1], p[0], p[3], p[2]], w + o, L);
    const q = (a: [number, number], b: [number, number]) => { const k = linear(S), v = [f.at(a[0], a[1], w), f.at(a[0], a[1], w + o), f.at(b[0], b[1], w + o), f.at(b[0], b[1], w)], n: V = [0, a[1] > y + h * 0.9 ? 1 : -1, 0], i = v.map((t) => f.sink.v(t[0], t[1], t[2], n, 2, k[0], k[1], k[2])); f.sink.idx.push(i[0], i[1], i[2], i[0], i[2], i[3], i[0], i[2], i[1], i[0], i[3], i[2]); };
    q(p[0], p[1]); q(p[3], p[2]);
  }
  const t = r(5.6); f.block(-2.6, 2.6, 5, 9.2, t - 3, t + 0.3, S); f.hole(0, 2, 5.4, 8.3, t + 0.33, [S, K], 1);
}
