import type { Sink, V } from "./sculpt";

/** Tools for carving: smooth skins over rows of points, limbs, small figures in relief, and cut letters. */
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V): V => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mixV = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Where a carved point ends up in the world. */
export type Put = (p: V) => V;

/** A smooth skin over rows of points that run round a body, or across a face when `open`. `tint` shades each point; `mat` 3 shows courses of cut stone. */
export function skin(m: Sink, put: Put, rows: V[][], c: V, tint: (i: number, j: number) => number = () => 1, open = false, mat = 2): void {
  const R = rows.length, C = rows[0].length, W = rows.map((r) => r.map(put)), N: V[][] = W.map((r) => r.map((): V => [0, 0, 0])), last = open ? C - 1 : C, q: [number, number, number, number, number, number][] = [];
  for (let i = 0; i + 1 < R; i++) for (let j = 0; j < last; j++) {
    const k = (j + 1) % C; q.push([i, j, i, k, i + 1, k]); q.push([i, j, i + 1, k, i + 1, j]);
  }
  // Which way is out: away from the middle of each row, or for an open skin the way its first corner turns.
  let out = 0;
  for (const [a, b, d, e, f, g] of q) { const n = cross(sub(W[d][e], W[a][b]), sub(W[f][g], W[a][b])); for (const [x, y] of [[a, b], [d, e], [f, g]]) for (let k = 0; k < 3; k++) N[x][y][k] += n[k]; if (!open) { const mid = W[a].reduce((s, p): V => [s[0] + p[0] / C, s[1] + p[1] / C, s[2] + p[2] / C], [0, 0, 0] as V), o = sub(W[a][b], mid); out += n[0] * o[0] + n[1] * o[1] + n[2] * o[2]; } }
  const s = open || out >= 0 ? 1 : -1, id = W.map((r, i) => r.map((p, j) => { const n = unit(N[i][j]), t = tint(i, j); return m.v(p[0], p[1], p[2], [n[0] * s, n[1] * s, n[2] * s], mat, c[0] * t, c[1] * t, c[2] * t); }));
  for (const [a, b, d, e, f, g] of q) if (s > 0) m.idx.push(id[a][b], id[d][e], id[f][g]); else m.idx.push(id[a][b], id[f][g], id[d][e]);
}
/** A limb through points with a radius at each: x, y, z, r. */
export function limb(m: Sink, put: Put, line: [number, number, number, number][], c: V, n = 8, tint: (i: number, j: number) => number = () => 1): void {
  let side: V = [1, 0, 0]; const rows: V[][] = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    if (!i) side = unit(cross(Math.abs(d[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0], d));
    const k = side[0] * d[0] + side[1] * d[1] + side[2] * d[2]; side = unit([side[0] - d[0] * k, side[1] - d[1] * k, side[2] - d[2] * k]); const up = cross(d, side);
    rows.push(Array.from({ length: n }, (_, j): V => { const t = (j / n) * Math.PI * 2, u = Math.cos(t) * p[3], v = Math.sin(t) * p[3]; return [p[0] + side[0] * u + up[0] * v, p[1] + side[1] * u + up[1] * v, p[2] + side[2] * u + up[2] * v]; }));
  });
  const cap = (i: number): V[] => rows[i].map(() => [line[i][0], line[i][1], line[i][2]]);
  skin(m, put, [cap(0), ...rows, cap(rows.length - 1)], c, (i, j) => tint(Math.max(0, Math.min(rows.length - 1, i - 1)), j));
}
export function ball(m: Sink, put: Put, o: V, r: V, c: V, n = 8, k = 5): void { skin(m, put, Array.from({ length: k + 1 }, (_, i) => { const t = (i / k - 0.5) * Math.PI; return Array.from({ length: n }, (_, j): V => { const a = (j / n) * Math.PI * 2; return [o[0] + Math.cos(t) * Math.cos(a) * r[0], o[1] + Math.sin(t) * r[1], o[2] + Math.cos(t) * Math.sin(a) * r[2]]; }); }), c); }
/** A block given by its middle, half sizes and a turn about the upright. */
export function brick3(m: Sink, put: Put, o: V, h: V, c: V, turn = 0): void {
  const s = Math.sin(turn), k = Math.cos(turn), P = (x: number, y: number, z: number): V => put([o[0] + x * h[0] * k + z * h[2] * s, o[1] + y * h[1], o[2] - x * h[0] * s + z * h[2] * k]), O = put(o);
  for (const [a, b, d, e] of [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[1, -1, -1], [1, -1, 1], [1, 1, 1], [1, 1, -1]], [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]] as V[][]) {
    const q = [a, b, d, e].map((p) => P(p[0], p[1], p[2])); let n = unit(cross(sub(q[1], q[0]), sub(q[2], q[0]))); const mid = mixV(q[0], q[2], 0.5), f = sub(mid, O), out = n[0] * f[0] + n[1] * f[1] + n[2] * f[2] > 0; if (!out) n = [-n[0], -n[1], -n[2]];
    const v = q.map((p) => m.v(p[0], p[1], p[2], n, 2, c[0], c[1], c[2])); if (out) m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]);
  }
}

/** Roman capitals as strokes in a box one high: width, then lines of points. */
const O: [number, number][] = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [0.42 + Math.sin(a) * 0.42, 0.5 + Math.cos(a) * 0.5]; });
/** A C: from the upper right over the top and round to the lower right. */
const ROUND: [number, number][] = [2, 1, 0, 11, 10, 9, 8, 7, 6, 5, 4].map((i) => O[i]);
const bow = (x: number, y0: number, y1: number, w: number): [number, number][] => [[x, y1], [x + w * 0.6, y1], [x + w, y1 - (y1 - y0) * 0.25], [x + w, y0 + (y1 - y0) * 0.25], [x + w * 0.6, y0], [x, y0]];
const ABC: Record<string, [number, [number, number][][]]> = {
  A: [0.8, [[[0, 0], [0.4, 1], [0.8, 0]], [[0.15, 0.36], [0.65, 0.36]]]], B: [0.55, [[[0.05, 0], [0.05, 1]], bow(0.05, 0.52, 1, 0.38), bow(0.05, 0, 0.52, 0.48)]], C: [0.78, [ROUND]], D: [0.75, [[[0.05, 0], [0.05, 1]], bow(0.05, 0, 1, 0.68)]],
  E: [0.5, [[[0.48, 0], [0.05, 0], [0.05, 1], [0.48, 1]], [[0.05, 0.52], [0.42, 0.52]]]], F: [0.5, [[[0.05, 0], [0.05, 1], [0.48, 1]], [[0.05, 0.52], [0.42, 0.52]]]], G: [0.8, [[...ROUND, [0.78, 0.42], [0.56, 0.42]]]], H: [0.75, [[[0.05, 0], [0.05, 1]], [[0.7, 0], [0.7, 1]], [[0.05, 0.5], [0.7, 0.5]]]],
  I: [0.12, [[[0.06, 0], [0.06, 1]]]], J: [0.36, [[[0.3, 1], [0.3, 0.15], [0.16, 0], [0, 0.08]]]], L: [0.5, [[[0.05, 1], [0.05, 0], [0.48, 0]]]], M: [0.95, [[[0.02, 0], [0.12, 1], [0.47, 0.1], [0.82, 1], [0.93, 0]]]], N: [0.8, [[[0.05, 0], [0.05, 1], [0.75, 0], [0.75, 1]]]], O: [0.84, [O]],
  P: [0.52, [[[0.05, 0], [0.05, 1]], bow(0.05, 0.46, 1, 0.44)]], Q: [0.9, [O, [[0.48, 0.12], [0.95, -0.16]]]], R: [0.6, [[[0.05, 0], [0.05, 1]], bow(0.05, 0.5, 1, 0.42), [[0.28, 0.5], [0.6, 0]]]], S: [0.52, [[[0.46, 0.86], [0.28, 1], [0.08, 0.86], [0.08, 0.66], [0.26, 0.54], [0.46, 0.36], [0.46, 0.14], [0.26, 0], [0.04, 0.13]]]],
  T: [0.66, [[[0, 1], [0.66, 1]], [[0.33, 0], [0.33, 1]]]], U: [0.7, [[[0.05, 1], [0.05, 0.25], [0.2, 0], [0.5, 0], [0.65, 0.25], [0.65, 1]]]], V: [0.76, [[[0, 1], [0.38, 0], [0.76, 1]]]], W: [1.06, [[[0, 1], [0.27, 0], [0.53, 0.92], [0.79, 0], [1.06, 1]]]], K: [0.66, [[[0.05, 0], [0.05, 1]], [[0.6, 1], [0.05, 0.42]], [[0.22, 0.58], [0.66, 0]]]], Z: [0.6, [[[0.02, 1], [0.58, 1], [0.02, 0], [0.6, 0]]]], X: [0.72, [[[0, 0], [0.72, 1]], [[0, 1], [0.72, 0]]]], Y: [0.72, [[[0, 1], [0.36, 0.5], [0.72, 1]], [[0.36, 0.5], [0.36, 0]]]], "·": [0.12, [[[0.02, 0.5], [0.14, 0.5]]]],
};
const GAP = 0.2, wide = (s: string) => { let w = 0; for (const ch of s) w += ch === " " ? 0.3 : (ABC[ch]?.[0] ?? 0.5) + GAP; return w - GAP; };
/** Lettering in the plane of `at`: along, up. It is centred on `x`, with its foot at `y`, `h` high, and squeezed to at most `most`. */
export function letters(m: Sink, at: (u: number, v: number) => V, n: V, text: string, x: number, y: number, h: number, most: number, c: V): void {
  const w = wide(text) * h, k = Math.min(1, most / w); let u = x - (w * k) / 2; const t = h * 0.062;
  const p = at(0, 0), a = sub(at(1, 0), p), b = sub(at(0, 1), p), f = cross(a, b), front = f[0] * n[0] + f[1] * n[1] + f[2] * n[2] > 0;
  for (const ch of text) {
    if (ch === " ") { u += 0.3 * h * k; continue; }
    const g = ABC[ch]; if (!g) continue;
    for (const l of g[1]) for (let i = 1; i < l.length; i++) {
      const x0 = u + l[i - 1][0] * h * k, y0 = y + l[i - 1][1] * h, x1 = u + l[i][0] * h * k, y1 = y + l[i][1] * h, d = Math.hypot(x1 - x0, y1 - y0) || 1, s = t * (Math.abs(y1 - y0) > Math.abs(x1 - x0) * 0.4 ? 1 : 0.62), ox = (-(y1 - y0) / d) * s, oy = ((x1 - x0) / d) * s;
      const v = [[x0 - ox, y0 - oy], [x1 - ox, y1 - oy], [x1 + ox, y1 + oy], [x0 + ox, y0 + oy]].map(([q, r]) => { const e = at(q, r); return m.v(e[0], e[1], e[2], n, 2, c[0], c[1], c[2]); });
      if (front) m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]);
    }
    u += (g[0] + GAP) * h * k;
  }
}

/** Lays part of a drawing over an open patch of wall: `rows` of points from the top down, each from the drawing's left to its right; `box` is the part shown, left, top, right, bottom, from 0 to 1 (more repeats it). */
export function engrave(m: Sink, put: Put, name: string, rows: V[][], box = [0, 0, 1, 1], depth = 1): void {
  const s = m.carve?.(name); if (!s) return; const W = rows.map((r) => r.map(put)), R = W.length - 1, C = W[0].length - 1;
  const id = W.map((r, i) => r.map((p, j) => { const a = W[i][Math.min(C, j + 1)], b = W[i][Math.max(0, j - 1)], c = W[Math.max(0, i - 1)][j], d = W[Math.min(R, i + 1)][j]; return s.v(p[0], p[1], p[2], unit(cross(sub(a, b), sub(c, d))), box[0] + ((box[2] - box[0]) * j) / C, box[1] + ((box[3] - box[1]) * i) / R, depth, 0); }));
  for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) s.idx.push(id[i][j], id[i + 1][j], id[i + 1][j + 1], id[i][j], id[i + 1][j + 1], id[i][j + 1]);
}
