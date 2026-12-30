import type { Build } from "./piece";

/** The gates of Fushimi Inari: rows along the paths, with the numbers counted on the spot by the map community (382 and 396 small ones; the large ones are spaced by eye), and the mapped single gates. */
export interface Row { line: [number, number][]; n: number; /** height to the top beam, clear width, radius of a column, metres */ h: number; w: number; r: number }
const UP_PATH: [number, number][] = [[34.9669792, 135.7747503], [34.9668807, 135.7748356], [34.9666696, 135.7750087], [34.9666073, 135.7750744], [34.9665611, 135.7751356], [34.9665164, 135.7752721], [34.9665135, 135.7754135]];
const DOWN_PATH: [number, number][] = [[34.9665336, 135.7754142], [34.9665306, 135.7753193], [34.9665432, 135.7752511], [34.9666279, 135.7751644], [34.9667375, 135.7750927], [34.966819, 135.7749744], [34.9669321, 135.7748251], [34.9669792, 135.7747503]];
const BIG = { n: 1, h: 6, w: 4.4, r: 0.26 }, one = (lat: number, lon: number, to: [number, number], o: Partial<Row> = {}): Row => ({ line: [[lat, lon], to], ...BIG, ...o });
export const ROWS: Row[] = [
  { line: UP_PATH, n: 382, h: 2.35, w: 1.35, r: 0.075 }, { line: DOWN_PATH, n: 396, h: 2.35, w: 1.35, r: 0.075 },
  { line: [[34.9671605, 135.7740253], [34.9671643, 135.7742391], [34.9671376, 135.7743705], [34.9670012, 135.7747119]], n: 74, h: 4.3, w: 2.7, r: 0.16 },
  // The great gate at the head of the main approach, across from the station.
  one(34.967046, 135.77113, [34.96705, 135.7712], { h: 9, w: 7.6, r: 0.42 }),
  one(34.9674428, 135.7735001, [34.9674, 135.7736]), one(34.9673621, 135.7737376, [34.9673, 135.7738]), one(34.9672193, 135.7739626, [34.9672, 135.7740]),
];
type V = [number, number, number];
const RED: V = [0.74, 0.1, 0.025], BLACK: V = [0.022, 0.02, 0.02];

export function gates(m: Build, local: (lat: number, lon: number) => [number, number], land: (x: number, z: number) => number, mine: (x: number, z: number) => boolean, bars: number[]): void {
  for (const row of ROWS) {
    const p = row.line.map(([a, b]) => local(a, b));
    if (!p.some(([x, z]) => x > -200 && z > -200 && x < 800 && z < 800)) return;
    const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const L = s[s.length - 1]; let from: [number, number, number, number] | null = null;
    for (let k = 0; k < row.n; k++) {
      const d = row.n === 1 ? 0 : (L * (k + 0.5)) / row.n; let i = 1; while (i < s.length - 1 && s[i] < d) i++;
      const t = (d - s[i - 1]) / (s[i] - s[i - 1] || 1), x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t;
      // Gates turn gradually where the path bends.
      const e = (j: number) => { const a = Math.max(1, Math.min(p.length - 1, j)), l = s[a] - s[a - 1] || 1; return [(p[a][0] - p[a - 1][0]) / l, (p[a][1] - p[a - 1][1]) / l]; }, o = e(i), f = t > 0.5 ? e(i + 1) : e(i - 1), g = Math.abs(t - 0.5), dx = o[0] * (1 - g) + f[0] * g, dz = o[1] * (1 - g) + f[1] * g, len = Math.hypot(dx, dz) || 1;
      const here = mine(x, z);
      if (here) gate(m, x, z, dx / len, dz / len, land(x, z), row, 0.8 + ((k * 7) % 5) * 0.07);
      const ux = -dz / len, uz = dx / len, w = row.w / 2 + row.r, q: [number, number, number, number] = [x + ux * w, z + uz * w, x - ux * w, z - uz * w], top = land(x, z) + row.h;
      if (row.n > 1) { if (!here) { if (from) bars.push(from[0], from[1], q[0], q[1], 0.06, top, from[2], from[3], q[2], q[3], 0.06, top); from = null; } else if (!from) from = q; else if (Math.hypot(q[0] - from[0], q[1] - from[1]) > 1.6 || k === row.n - 1) { bars.push(from[0], from[1], q[0], q[1], 0.06, top, from[2], from[3], q[2], q[3], 0.06, top); from = q; } }
      else if (here) bars.push(q[0], q[1], q[0] + 0.05, q[1], row.r, top, q[2], q[3], q[2] + 0.05, q[3], row.r, top);
    }
  }
}
/** One gate across a path that runs along (dx, dz). */
function gate(m: Build, x: number, z: number, dx: number, dz: number, y: number, { h, w, r }: Row, tone: number): void {
  const ux = -dz, uz = dx, at = (u: number, v: number, d: number): V => [x + ux * u + dx * d, y + v, z + uz * u + dz * d], small = r < 0.1, n = small ? 5 : 8;
  const tube = (u: number, v0: number, v1: number, q: number, c: V) => {
    const ring = (v: number) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, p = at(u + Math.cos(a) * q, v, Math.sin(a) * q); return m.v(p[0], p[1], p[2], [ux * Math.cos(a) + dx * Math.sin(a), 0, uz * Math.cos(a) + dz * Math.sin(a)], 2, ...c); }), a = ring(v0), b = ring(v1);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.idx.push(a[i], b[j], a[j], a[i], b[i], b[j]); }
  };
  /** A beam across, bending up by `lift` at its ends. */
  const beam = (half: number, v: number, tall: number, d: number, lift: number, c: V) => {
    const us = lift ? [-half, -half * 0.55, half * 0.55, half] : [-half, half], up = (u: number) => (Math.abs(u) > half * 0.6 ? lift : 0);
    const face = (q: V[], k: V) => { const e = q.map((p) => m.v(p[0], p[1], p[2], k, 2, ...c)), a = [0, 1, 2].map((i) => q[1][i] - q[0][i]), b = [0, 1, 2].map((i) => q[2][i] - q[0][i]), o = (a[1] * b[2] - a[2] * b[1]) * k[0] + (a[2] * b[0] - a[0] * b[2]) * k[1] + (a[0] * b[1] - a[1] * b[0]) * k[2]; if (o > 0) m.idx.push(e[0], e[1], e[2], e[0], e[2], e[3]); else m.idx.push(e[0], e[2], e[1], e[0], e[3], e[2]); };
    for (let i = 1; i < us.length; i++) {
      const a = us[i - 1], b = us[i], va = v + up(a), vb = v + up(b);
      for (const s of [1, -1]) face([at(a, va, d * s), at(b, vb, d * s), at(b, vb + tall, d * s), at(a, va + tall, d * s)], [dx * s, 0, dz * s]);
      face([at(a, va + tall, -d), at(b, vb + tall, -d), at(b, vb + tall, d), at(a, va + tall, d)], [0, 1, 0]); face([at(a, va, -d), at(b, vb, -d), at(b, vb, d), at(a, va, d)], [0, -1, 0]);
    }
    for (const s of [1, -1]) face([at(half * s, v + up(half), -d), at(half * s, v + up(half), d), at(half * s, v + up(half) + tall, d), at(half * s, v + up(half) + tall, -d)], [ux * s, 0, uz * s]);
  };
  const c = w / 2 + r, red = RED.map((v) => v * tone) as V;
  for (const s of [1, -1]) { tube(c * s, h * 0.09, h * 0.93, r, red); tube(c * s, -0.4, h * 0.09, r * 1.18, BLACK); }
  beam(c + r * 3.4, h * 0.74, r * 1.7, r * 0.55, 0, red);
  beam(c + r * 5, h * 0.905, r * 1.5, r * 0.8, small ? 0 : r * 0.7, red); beam(c + r * 5.6, h * 0.905 + r * 1.5, r * 0.75, r * 1.15, small ? 0 : r * 0.8, BLACK);
  if (!small) tube(0, h * 0.74 + r * 1.7, h * 0.91, r * 0.45, red);
}
