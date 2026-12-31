import { brick3, cross, sub, unit } from "./carve";
import type { House } from "./place";
import { ears, linear, type Sink, type V } from "./sculpt";

type P2 = [number, number];
const hash = (a: number, b: number, c = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return s - Math.floor(s); };
/** The four-ton to hundred-ton blocks of an Egyptian temple core: the mapped walls filled solid, course on course, every block worn round at its edges. */
export function hewn(m: Sink, b: House, ring: P2[], low: number): void {
  let s = 0; ring.forEach((a, i) => { const q = ring[(i + 1) % ring.length]; s += a[0] * q[1] - q[0] * a[1]; });
  const r = s > 0 ? ring : [...ring].reverse(), c = linear(String(b.tags.facade_color ?? "#c2a67c").slice(1)), H = b.h, rows = Math.max(2, Math.round(H / 1.25)), step = H / rows, crown: P2[] = [];
  const rise = (x: number, z: number) => H - 0.75 * Math.max(0, Math.sin(x * 0.23 + z * 0.11) * 0.6 + Math.sin(z * 0.31 - x * 0.07) * 0.6) ** 1.4 * step;
  const shake = (x: number, y: number, z: number): V => [(hash(x, y, z) - 0.5) * 0.16, 0, (hash(z, x, y) - 0.5) * 0.16];
  r.forEach((a, e) => {
    const q = r[(e + 1) % r.length], l = Math.hypot(q[0] - a[0], q[1] - a[1]); if (l < 0.05) return; crown.push(a);
    const u: P2 = [(q[0] - a[0]) / l, (q[1] - a[1]) / l], o: P2 = [u[1], -u[0]], n = Math.max(1, Math.round(l / 2.3));
    for (let i = 1; i < n; i++) crown.push([a[0] + u[0] * (l * i) / n, a[1] + u[1] * (l * i) / n]);
    for (let k = -1; k < rows; k++) {
      const odd = k & 1 && n > 1, cuts = odd ? [0, ...Array.from({ length: n }, (_, i) => (i + 0.5) / n), 1] : Array.from({ length: n + 1 }, (_, i) => i / n);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const t0 = cuts[i] * l, t1 = cuts[i + 1] * l, tone = 0.86 + 0.26 * hash(e + i * 3.1, k, a[0]), worn = 0.1 + 0.16 * hash(i, k + 5, a[1]), G = [0, 0.12, 0.88, 1], g: V[][] = [];
        for (const y of G) g.push(G.map((x): V => { const t = t0 + (t1 - t0) * x, X = a[0] + u[0] * t, Z = a[1] + u[1] * t, top = k === rows - 1 && y === 1, Y = top ? rise(X, Z) : (k + y) * step, edge = (x === 0 || x === 1 ? 1 : 0) + (y === 0 || y === 1 ? 1 : 0), d = edge ? -worn * 0.5 : worn * 0.5, j = edge ? [0, 0, 0] : shake(X, Y, Z); return [X + o[0] * d + j[0], low + Y, Z + o[1] * d + j[2]]; }));
        const id = g.map((row, y) => row.map((p, x) => { const A = g[y][Math.min(3, x + 1)], B = g[y][Math.max(0, x - 1)], C = g[Math.min(3, y + 1)][x], D = g[Math.max(0, y - 1)][x]; let N = unit(cross(sub(C, D), sub(A, B))); if (N[0] * o[0] + N[2] * o[1] < 0) N = [-N[0], -N[1], -N[2]]; const v = tone * (x % 3 && y % 3 ? 1 : 0.7); return m.v(p[0], p[1], p[2], N, 2, c[0] * v, c[1] * v, c[2] * v); }));
        for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) m.idx.push(id[y][x], id[y + 1][x + 1], id[y][x + 1], id[y][x], id[y + 1][x], id[y + 1][x + 1]);
      }
    }
  });
  const v = crown.map(([x, z]) => { const t = 0.96 + 0.14 * hash(x, z); return m.v(x, low + rise(x, z), z, [0, 1, 0], 2, c[0] * t, c[1] * t, c[2] * t); }), t = ears(crown);
  for (let i = 0; i < t.length; i += 3) { const [p, q, w] = [crown[t[i]], crown[t[i + 1]], crown[t[i + 2]]], up = (q[0] - p[0]) * (w[1] - p[1]) - (q[1] - p[1]) * (w[0] - p[0]) < 0; m.idx.push(v[t[i]], v[t[up ? i + 1 : i + 2]], v[t[up ? i + 2 : i + 1]]); }
}

/** Khafre's Valley Temple: the sixteen square granite pillars of its T-shaped hall and the beams on them. Metres east and north of the Sphinx. */
export const PILLARS: P2[] = [...[-46, -50, -54, -62.6, -66.5, -70].map((n): P2 => [74, n]), ...[56.5, 60.4, 64.3, 68.2, 71].flatMap((e): P2[] => [[e, -56.4], [e, -60.6]])];
export function valley(m: Sink, x: number, y: number, z: number): void {
  const c = linear("a07e6e"), put = (p: V): V => [x + p[0], y + p[1], z - p[2]];
  for (const [e, n] of PILLARS) brick3(m, put, [e, 2.05, n], [0.52, 2.07, 0.52], c);
  for (const [n0, n1] of [[-46, -54], [-62.6, -70]]) brick3(m, put, [74, 4.65, (n0 + n1) / 2], [0.52, 0.52, Math.abs(n1 - n0) / 2 + 0.5], c);
  for (const n of [-56.4, -60.6]) brick3(m, put, [63.75, 4.65, n], [7.75, 0.52, 0.52], c);
}
