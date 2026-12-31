import { ball, brick3, cross, engrave, limb, skin, sub, unit, type Put } from "./carve";
import { linear, type Sink, type V } from "./sculpt";

/** What Egyptian temples are made of: papyrus columns, battered pylons, obelisks, kings of stone. Everything stands at `o` in the frame of `put`: u right, y up, w toward the visitor. */
export type P2 = [number, number];
const shade = (c: V, k: number): V => [c[0] * k, c[1] * k, c[2] * k];
const ring = (o: P2, y: number, r: number, n: number, lobes = 0, deep = 0.12): V[] => Array.from({ length: n }, (_, j): V => { const a = (j / n) * Math.PI * 2, q = r * (lobes ? 1 - deep + deep * Math.abs(Math.cos((a * lobes) / 2)) ** 0.6 : 1); return [o[0] + Math.sin(a) * q, y, o[1] + Math.cos(a) * q]; });
/** Pictures wound about a column: name, height of its foot and head, how much of the drawing goes round, and where it starts. */
export type Wound = [string, number, number, number, number];
/** A papyrus column. `kind`: a closed bud, a bundle of stems, or the open umbel. */
export function papyrus(m: Sink, put: Put, o: P2, y: number, h: number, r: number, c: V, kind: "bud" | "bundle" | "open" | "flower", wound: Wound[] = []): void {
  const lobes = kind === "bundle" ? 8 : 0, n = lobes ? 24 : 14, bloom = kind === "flower", block = kind === "open" ? 1.05 : bloom ? 1.02 : 1.12, ab = h * (bloom ? 0.1 : 0.055), H = h - ab;
  skin(m, put, [[0, 1.42], [0.3, 1.42], [0.34, 1.3]].map(([t, k]) => ring(o, y + t, r * k, n)).concat([ring(o, y + 0.34, 0.02, n)]), c);
  const line: [number, number][] = bloom ? [[0.02, 0.96], [0.05, 1], [0.7, 0.93], [0.76, 0.93], [0.79, 1.04], [0.84, 1.1], [0.845, 1.2], [0.9, 1.3], [0.905, 1.42], [0.97, 1.72], [1, 1.74]] : kind === "open" ? [[0.02, 0.9], [0.1, 1], [0.6, 0.93], [0.8, 0.86], [0.83, 0.9], [0.88, 1.02], [0.94, 1.32], [0.985, 1.66], [1, 1.7]] : [[0.02, 0.86], [0.08, 0.98], [0.2, 1], [0.66, 0.86], [0.7, 0.86], [0.705, 0.98], [0.74, 1.02], [0.8, 1], [1, 0.76]];
  const N = bloom ? 32 : n; skin(m, put, [...line.map(([t, k]) => ring(o, y + H * t, r * k, N, bloom && t > 0.77 ? 8 : lobes, bloom ? 0.2 : 0.12)), ring(o, y + H, 0.02, N)], c, (i, j) => (bloom ? (i > 3 && j % 4 === 2 ? 0.78 : i === 4 || i === 6 ? 0.88 : 1) : i === 4 ? 0.8 : 1) * (0.96 + 0.05 * Math.sin(j * 2.1 + o[0])));
  if (kind !== "open") for (let i = 0; i < 4; i++) skin(m, put, [0, 0.02, 0.07, 0.09].map((d, k) => ring(o, y + H * (bloom ? 0.715 : 0.665) + i * h * 0.0105 + d * h * 0.09, r * ((k % 3 ? 0.91 : 0.86) + (bloom ? 0.07 : 0)), n, lobes)), c, () => 0.9);
  brick3(m, put, [o[0], y + H + ab / 2, o[1]], [r * block, ab / 2, r * block], c);
  for (const [name, a, b, much, from] of wound) { const at = (t: number) => { let i = 1; while (i < line.length - 1 && line[i][0] < t) i++; const p = line[i - 1], q = line[i]; return p[1] + ((q[1] - p[1]) * (t - p[0])) / (q[0] - p[0]); }; engrave(m, put, name, [b, (a + b) / 2, a].map((v) => Array.from({ length: n + 1 }, (_, j): V => { const t = (j / n) * Math.PI * 2, R = r * at(v / H) * 1.004 + 0.012; return [o[0] + Math.sin(t) * R, y + v, o[1] + Math.cos(t) * R]; })), [from, 0, from + much, 1]); }
}
/** Four corners given from the lower left the way a clock's hands do not go, in courses of cut stone. */
export function face(m: Sink, put: Put, q: V[], c: V, mat = 3): void { const p = q.map(put), n = unit(cross(sub(p[1], p[0]), sub(p[2], p[0]))), v = p.map((a) => m.v(a[0], a[1], a[2], n, mat, c[0], c[1], c[2])); m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); }
/** A wall from place to place, `t` thick and `h` high from `y`; pictures on its left and right side as one walks along: name, foot, head, width over height. */
export function wall(m: Sink, put: Put, a: P2, b: P2, t: number, y: number, h: number, c: V, left?: [string, number, number, number], right = left, mat = 3): void {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], k: P2 = [d[1] * t * 0.5, -d[0] * t * 0.5], P = (s: number, e: number, Y: number): V => [a[0] + d[0] * l * s + k[0] * e, Y, a[1] + d[1] * l * s + k[1] * e], y0 = y - 1, y1 = y + h;
  // `k` points to the left of the way.
  face(m, put, [P(1, 1, y0), P(0, 1, y0), P(0, 1, y1), P(1, 1, y1)], c, mat); face(m, put, [P(0, -1, y0), P(1, -1, y0), P(1, -1, y1), P(0, -1, y1)], c, mat); face(m, put, [P(0, 1, y0), P(0, -1, y0), P(0, -1, y1), P(0, 1, y1)], c, mat); face(m, put, [P(1, -1, y0), P(1, 1, y0), P(1, 1, y1), P(1, -1, y1)], c, mat); face(m, put, [P(0, 1, y1), P(0, -1, y1), P(1, -1, y1), P(1, 1, y1)], shade(c, 1.06), 2);
  for (const [s, g] of [[1, left], [-1, right]] as const) if (g) { const [name, f0, f1, wide] = g, e = s * (1 + 0.03 / t), n = l / ((f1 - f0) * wide), from = Math.abs(Math.round(a[0] + a[1])) % 3 / 3; engrave(m, put, name, [f1, f0].map((v) => (s > 0 ? [1, 0] : [0, 1]).map((q) => P(q, e, y + v))), [from, 0, from + n, 1]); }
}
/** One tower of a pylon between `u0` and `u1`, its front at `w`, with leaning faces and slots for flag masts; a picture may cover its front. */
export function tower(m: Sink, put: Put, u0: number, u1: number, w: number, deep: number, y: number, h: number, c: V, art: [string, number, number, number, number][] = [], masts: number[] = [], rear: [string, number, number, number, number][] = []): void {
  const lean = 0.075, P = (s: number, v: number, f: number): V => { const k = v * lean; return [s < 0 ? u0 + k * 0.55 : u1 - k * 0.55, y + v, f > 0 ? w - k : w - deep + k]; }, b = -1;
  face(m, put, [P(-1, b, 1), P(1, b, 1), P(1, h, 1), P(-1, h, 1)], c); face(m, put, [P(1, b, -1), P(-1, b, -1), P(-1, h, -1), P(1, h, -1)], c); face(m, put, [P(1, b, 1), P(1, b, -1), P(1, h, -1), P(1, h, 1)], c); face(m, put, [P(-1, b, -1), P(-1, b, 1), P(-1, h, 1), P(-1, h, -1)], c); face(m, put, [P(-1, h, 1), P(1, h, 1), P(1, h, -1), P(-1, h, -1)], shade(c, 1.05), 2);
  const at = (u: number, v: number, o: number): V => [u, y + v, w - v * lean + o];
  // The round moulding at the corners.
  for (const s of [-1, 1]) limb(m, put, [0, 0.5, 1].map((t): [number, number, number, number] => { const p = P(s, h * t, 1); return [p[0], p[1], p[2], 0.32]; }), c, 8);
  for (const [name, a0, a1, v0, v1] of art) engrave(m, put, name, [v1, (v0 + v1) / 2, v0].map((v) => [a0, (a0 + a1) / 2, a1].map((u) => at(u, v, 0.03))));
  for (const [name, a0, a1, v0, v1] of rear) engrave(m, put, name, [v1, (v0 + v1) / 2, v0].map((v) => [a1, (a0 + a1) / 2, a0].map((u): V => [u, y + v, w - deep + v * lean - 0.03])));
  for (const u of masts) { skin(m, put, [0, h * 0.72].map((v) => [-1.05, -0.8, 0.8, 1.05].map((x): V => at(u + x, v, 0.06))), shade(c, 0.4), (_, j) => (j % 3 ? 0.55 : 1), true); }
}
/** A cavetto cornice over a round moulding, along a front from `a` to `b`. */
export function cornice(m: Sink, put: Put, a: P2, b: P2, y: number, h: number, c: V): void {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], o: P2 = [-d[1], d[0]], n = Math.max(2, Math.round(l / (h * 0.22)));
  limb(m, put, [[a[0], y, a[1], h * 0.13], [b[0], y, b[1], h * 0.13]], c, 8);
  skin(m, put, [[0.1, 0], [0.4, 0.03], [0.65, 0.12], [0.82, 0.3], [0.84, 0.34], [1, 0.34], [1, -0.6]].map(([t, e]) => Array.from({ length: n + 1 }, (_, i): V => [a[0] + (d[0] * l * i) / n + o[0] * e * h, y + t * h, a[1] + (d[1] * l * i) / n + o[1] * e * h])), c, (i, j) => (i < 4 && j % 2 ? 0.8 : 1), true);
}
export function obelisk(m: Sink, put: Put, o: P2, y: number, h: number, wide: number, c: V, art?: string): void {
  const sq = (Y: number, r: number): V[] => ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as P2[]).map(([a, b]): V => [o[0] + a * r, Y, o[1] + b * r]), r = wide / 2, t = y + h - wide * 1.25;
  for (const [y0, r0, y1, r1] of [[y - 1, r * 1.5, y + 1.6, r * 1.5], [y + 1.6, r, t, r * 0.68], [t, r * 0.68, y + h, 0.02]]) { const a = sq(y0, r0), b = sq(y1, r1); for (let i = 0; i < 4; i++) face(m, put, [a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]], c, 2); }
  face(m, put, sq(y + 1.6, r * 1.5), c, 2);
  if (art) for (let i = 0; i < 4; i++) for (const s of [-0.3, 0.3]) { const a = sq(y + 2.2, r + 0.02), b = sq(t, r * 0.68 + 0.02), k = i, q = (i + 1) % 4, P = (p: V[], x: number): V => [p[k][0] + (p[q][0] - p[k][0]) * (0.5 + x), p[k][1], p[k][2] + (p[q][2] - p[k][2]) * (0.5 + x)]; const up = (e: number, f: number): V => { const g = P(a, e), h2 = P(b, e); return [g[0] + (h2[0] - g[0]) * f, g[1] + (h2[1] - g[1]) * f, g[2] + (h2[2] - g[2]) * f]; }; const N = 5; for (let z = 0; z < N; z++) engrave(m, put, art, [(z + 0.97) / N, z / N].map((f) => [s - 0.15, s + 0.15].map((e) => up(e, f))), [(((z + i) * 3) % 5) * 0.004, 0, (((z + i) * 3) % 5) * 0.004 + 0.052, 1]); }
}
/** A king of the New Kingdom in his pleated kilt, broad collar and royal headcloth, enthroned or striding, `h` high to the top of his crown. */
export function king(m: Sink, base: Put, h: number, c: V, how: "seated" | "standing", crown = true): void {
  const S = h / (how === "seated" ? (crown ? 14.4 : 11.9) : crown ? 15 : 12.4), put: Put = (p) => base([p[0] * S, p[1] * S, p[2] * S]), d = shade(c, 0.78), B = (x: number, y: number, z: number, a: number, b: number, e: number, k = c) => brick3(m, put, [x, y, z], [a, b, e], k), up = how === "seated" ? 3.1 : 5.1;
  const at = (y: number, a: number, f: number, b: number, z = 0, n = 20): V[] => Array.from({ length: n }, (_, j): V => { const t = (j / n) * Math.PI * 2, s = Math.sin(t), k = Math.cos(t); return [Math.sign(s) * Math.abs(s) ** 0.8 * a, y, z + Math.sign(k) * Math.abs(k) ** 0.8 * (k > 0 ? f : b)]; });
  if (how === "seated") {
    B(0, 0.4, 0.8, 2.9, 0.4, 4.3); B(0, 2.2, -0.9, 2.3, 1.5, 2.2); B(0, 5.6, -2.9, 1.5, 4.8, 0.5);
    for (const s of [-1, 1]) {
      limb(m, put, [[s * 1.05, 4.05, -1, 1.05], [s * 1.05, 4.05, 1.2, 1], [s * 1.05, 4, 2.5, 0.88]], c, 12); limb(m, put, [[s * 1.05, 4.5, 2.35, 0.5], [s * 1.05, 3.9, 2.55, 0.92], [s * 1.05, 2.9, 2.35, 0.82], [s * 1.05, 1.5, 2.2, 0.58], [s * 1.05, 0.8, 2.2, 0.6]], c, 12);
      B(s * 1.05, 1.05, 3.05, 0.55, 0.25, 1.35); limb(m, put, [[s * 2.3, 8.1, -1.1, 0.78], [s * 2.5, 6.6, -1, 0.62], [s * 2.3, 5.35, -0.6, 0.56], [s * 1.6, 5.1, 1, 0.46], [s * 1.2, 5.05, 2, 0.38]], c, 10);
    }
    skin(m, put, [[4.98, 1.9, 2.9], [4.2, 2.05, 2.95], [3.1, 1.95, 2.8]].map(([y, a, z]) => [-1, -0.5, 0, 0.5, 1].map((x): V => [x * a, y, z + 0.42 * (1 - x * x)])), c, (_, j) => (j % 2 ? 0.86 : 1), true); // the kilt between the knees
  } else {
    B(0, -0.35, 0.4, 2.1, 0.35, 2.7); B(0, 4.6, -1.5, 1.1, 4.6, 0.6);
    for (const [s, z] of [[-1, -0.3], [1, 1.1]]) { limb(m, put, [[s * 0.8, 4.4, z * 0.4, 1], [s * 0.8, 2.9, z * 0.8, 0.72], [s * 0.8, 1.6, z, 0.6], [s * 0.8, 0.4, z, 0.42], [s * 0.8, 0.1, z, 0.44]], c, 10); B(s * 0.8, 0.2, z + 0.65, 0.4, 0.2, 1); limb(m, put, [[s * 1.95, 8.1 - 0.3, -0.2, 0.62], [s * 2.15, 6.4, -0.2, 0.52], [s * 2.05, 5, 0, 0.42], [s * 1.9, 4.2, 0.2, 0.42]], c, 9); }
    skin(m, put, [[5.5, 1.35, 1.1, 0.9], [5, 1.6, 1.3, 1], [3.1, 2, 1.95, 1], [3, 1.9, 1.85, 0.9]].map(([y, a, f, b]) => at(y, a, f, b, 0, 28)), c, (_, j) => (j % 2 ? 0.86 : 1));
  }
  const z = how === "seated" ? -1.2 : -0.2;
  skin(m, put, [[0, 1.55, 1.15, 1.2], [1, 1.35, 1.05, 1.1], [2.6, 1.85, 1.25, 1.1], [3.7, 2.15, 1.15, 1], [4.2, 1.8, 0.85, 0.9], [4.5, 0.9, 0.7, 0.8], [5.2, 0.75, 0.65, 0.7]].map(([y, a, f, b]) => at(up + y + (how === "seated" ? 1.4 : 0), a, f, b, z)), c);
  const Y = up + (how === "seated" ? 1.4 : 0);
  // Broad collar in rows of beads.
  for (let i = 0; i < 4; i++) skin(m, put, [0, 0.16].map((k) => Array.from({ length: 13 }, (_, j): V => { const t = (j / 12 - 0.5) * 2.5, r = 0.75 + i * 0.27 + k; return [Math.sin(t) * r * 1.25, Y + 4.25 - Math.cos(t) * r * 0.75, z + 1.02 + 0.27 * Math.cos(t) * (1 - i * 0.05) - i * 0.01]; })), i % 2 ? d : c, () => 1, true);
  const q = Y + 4.75; // the chin
  skin(m, put, [[-0.1, 0.5, 0.65], [0.15, 0.75, 0.95], [0.7, 0.92, 1.08], [1.3, 0.95, 1.05], [1.75, 0.9, 0.98]].map(([y, a, f]) => at(q + y, a, f, 0.6, z)), c);
  for (const s of [-1, 1]) { ball(m, put, [s * 0.4, q + 1.18, z + 0.93], [0.24, 0.1, 0.12], shade(c, 0.6), 8, 4); ball(m, put, [s * 0.4, q + 1.38, z + 0.95], [0.3, 0.05, 0.1], c, 8, 4); ball(m, put, [s * 1.04, q + 1, z + 0.35], [0.14, 0.36, 0.22], c, 7, 4); }
  limb(m, put, [[0, q + 1.3, z + 1, 0.09], [0, q + 0.95, z + 1.16, 0.14], [0, q + 0.82, z + 1.1, 0.16]], c, 6); ball(m, put, [0, q + 0.5, z + 1.02], [0.34, 0.08, 0.13], shade(c, 0.86), 8, 4); limb(m, put, [[0, q + 0.05, z + 0.8, 0.24], [0, q - 1.05, z + 1, 0.3]], c, 7);
  // Headcloth: wide behind the ears, two lappets on the breast.
  skin(m, put, [[-1.2, 1.2, 0.1, 1], [-0.3, 1.75, 0.15, 1.05], [0.6, 1.72, 0.15, 1.2], [1.3, 1.4, 0.3, 1.25], [1.62, 1.12, 1.12, 1.2], [2.1, 1, 1.02, 1.1], [2.45, 0.62, 0.7, 0.8], [2.55, 0.05, 0.05, 0.05]].map(([y, a, f, b]) => at(q + y, a, f, b, z, 24)), c, (i, j) => (j % 2 ? 0.84 : 1));
  for (const s of [-1, 1]) skin(m, put, [[-0.3, 1], [-1.9, 1.12]].map(([y, w]) => [-0.42, -0.14, 0.14, 0.42].map((x): V => [s * 1.05 + x, q + y, z + w])), c, (_, j) => (j % 2 ? 0.84 : 1), true);
  limb(m, put, [[0, q + 1.75, z + 1.12, 0.1], [0, q + 2.15, z + 1.22, 0.16], [0, q + 2.35, z + 1.1, 0.08]], c, 6);
  if (crown) skin(m, put, [[2, 1.02, 1.02], [2.9, 1.12, 1.12], [3, 0.95, 0.95], [3.8, 0.82, 0.82], [4.5, 0.55, 0.55], [4.75, 0.62, 0.62], [5.05, 0.4, 0.4], [5.15, 0.05, 0.05]].map(([y, a, f]) => at(q + y, a, f, a, z - 0.05)), c);
}
/** Horus as a falcon with the crowns of both lands, `h` high. */
export function falcon(m: Sink, base: Put, h: number, c: V): void {
  const S = h / 5, put: Put = (p) => base([p[0] * S, p[1] * S, p[2] * S]), d = shade(c, 0.8);
  brick3(m, put, [0, 0.12, 0], [0.85, 0.12, 1.5], c);
  skin(m, put, [[0.3, 0.3, 0.5, -0.5], [0.8, 0.62, 0.75, -0.55], [1.7, 0.78, 0.85, -0.35], [2.5, 0.72, 0.8, -0.05], [2.9, 0.5, 0.7, 0.05], [3.1, 0.42, 0.62, 0.15], [3.5, 0.45, 0.66, 0.2], [3.85, 0.3, 0.45, 0.15], [3.95, 0.05, 0.05, 0.15]].map(([y, a, f, z]) => Array.from({ length: 16 }, (_, j): V => { const t = (j / 16) * Math.PI * 2; return [Math.sin(t) * a, y, z + Math.cos(t) * f]; })), c);
  for (const s of [-1, 1]) { skin(m, put, [[2.6, 0.55, 0.25], [1.7, 0.86, -0.2], [0.9, 0.62, -0.75], [0.35, 0.2, -1.2]].map(([y, a, z]) => [-0.45, -0.15, 0.15, 0.45].map((e): V => [s * (a + 0.03 - Math.abs(e) * 0.12), y, z + e * 1.3])), d, (_, j) => (j % 2 ? 0.88 : 1), true); limb(m, put, [[s * 0.3, 1, 0.2, 0.28], [s * 0.3, 0.45, 0.42, 0.2], [s * 0.3, 0.3, 0.8, 0.14]], c, 7); ball(m, put, [s * 0.4, 3.52, 0.5], [0.07, 0.12, 0.13], shade(c, 0.45), 7, 4); }
  limb(m, put, [[0, 3.5, 0.75, 0.22], [0, 3.42, 1, 0.13], [0, 3.22, 1.06, 0.04]], d, 7);
  skin(m, put, [[3.75, 0.46, 0.5], [4.1, 0.5, 0.52], [4.15, 0.4, 0.42], [4.6, 0.34, 0.34], [4.85, 0.2, 0.2], [5, 0.16, 0.16], [5.05, 0.02, 0.02]].map(([y, a, f]) => Array.from({ length: 12 }, (_, j): V => { const t = (j / 12) * Math.PI * 2; return [Math.sin(t) * a, y, 0.1 + Math.cos(t) * f]; })), c);
}
/** A queen in a long pleated sheath, wig to the breast, with the horns, sun and tall feathers of Hathor, `h` high to their tips; or without them. */
export function queen(m: Sink, base: Put, h: number, c: V, crown = true): void {
  const S = h / (crown ? 13 : 9.6), put: Put = (p) => base([p[0] * S, p[1] * S, p[2] * S]), d = shade(c, 0.78);
  const at = (y: number, a: number, f: number, b: number, z = 0, n = 20): V[] => Array.from({ length: n }, (_, j): V => { const t = (j / n) * Math.PI * 2, k = Math.cos(t); return [Math.sin(t) * a, y, z + (k > 0 ? k * f : k * b)]; });
  brick3(m, put, [0, -0.3, 0.2], [1.5, 0.3, 1.7], c); brick3(m, put, [0, 4.4, -1], [0.8, 4.4, 0.4], c);
  for (const [s, z] of [[-1, 0.3], [1, 0.8]]) brick3(m, put, [s * 0.42, 0.14, z], [0.3, 0.14, 0.75], c);
  skin(m, put, [[0.25, 0.95, 0.85, 0.7], [1.2, 0.92, 0.72, 0.7], [2.6, 0.98, 0.68, 0.7], [4.1, 1.2, 0.75, 0.75], [5.2, 0.92, 0.66, 0.65], [6.2, 1.1, 0.82, 0.65], [6.9, 1.42, 0.66, 0.6], [7.25, 1.1, 0.5, 0.5], [7.45, 0.42, 0.4, 0.4], [7.9, 0.36, 0.36, 0.36]].map(([y, a, f, b]) => at(y, a, f, b)), c, (i, j) => (i < 4 && j % 2 ? 0.88 : 1));
  // One arm hangs, the other holds a sistrum to the breast.
  limb(m, put, [[-1.4, 6.9, 0, 0.32], [-1.55, 5.4, 0, 0.28], [-1.42, 4, 0.15, 0.22], [-1.38, 3.5, 0.2, 0.2]], c, 8); limb(m, put, [[1.4, 6.9, 0, 0.32], [1.6, 5.5, 0.1, 0.28], [0.9, 5.6, 0.75, 0.22], [0.2, 5.9, 0.9, 0.2]], c, 8); limb(m, put, [[0.15, 5.2, 1, 0.07], [0.15, 6.7, 0.98, 0.09]], d, 6);
  const q = 7.7; skin(m, put, [[-0.05, 0.3, 0.45], [0.15, 0.48, 0.62], [0.6, 0.6, 0.7], [1.1, 0.62, 0.66], [1.4, 0.5, 0.5]].map(([y, a, f]) => at(q + y, a, f, 0.5)), c);
  for (const s of [-1, 1]) { ball(m, put, [s * 0.25, q + 0.85, 0.6], [0.16, 0.06, 0.09], shade(c, 0.6), 8, 4); skin(m, put, [[1.2, 0.62, 0.42], [0.4, 0.85, 0.5], [-0.6, 0.8, 0.62], [-1.5, 0.72, 0.78]].map(([y, x, z]) => [-0.32, -0.1, 0.1, 0.32].map((e): V => [s * (x + e * 0.9), q + y, z - Math.abs(e) * 0.2])), d, (_, j) => (j % 2 ? 0.84 : 1), true); }
  ball(m, put, [0, q + 0.62, 0.7], [0.09, 0.2, 0.12], c, 6, 4); ball(m, put, [0, q + 0.33, 0.64], [0.2, 0.05, 0.08], shade(c, 0.86), 8, 4);
  skin(m, put, [[-1.2, 0.95, -0.1, 0.65], [0, 0.95, 0, 0.75], [0.9, 0.85, 0.2, 0.8], [1.35, 0.7, 0.66, 0.72], [1.75, 0.45, 0.45, 0.5], [1.85, 0.03, 0.03, 0.03]].map(([y, a, f, b]) => at(q + y, a, f, b)), d, (_, j) => (j % 2 ? 0.88 : 1));
  if (crown) { skin(m, put, [[1.7, 0.5], [2.2, 0.55], [2.22, 0.02]].map(([y, r]) => at(q + y, r, r, r)), c); skin(m, put, [0.12, -0.12].map((z) => Array.from({ length: 16 }, (_, j): V => { const t = (j / 16) * Math.PI * 2; return [Math.sin(t) * 0.62, q + 2.85 + Math.cos(t) * 0.62, z]; })), c); ball(m, put, [0, q + 2.85, 0.02], [0.6, 0.6, 0.2], c, 10, 5);
    for (const s of [-1, 1]) { limb(m, put, [[s * 0.2, q + 2.15, 0, 0.14], [s * 0.75, q + 2.6, 0, 0.13], [s * 0.88, q + 3.4, 0, 0.1], [s * 0.62, q + 4.2, 0, 0.04]], c, 6); skin(m, put, [[3.2, 0.3], [4.4, 0.36], [5, 0.3], [5.3, 0.1]].map(([y, r]) => [[-r, 0.05], [r, 0.05], [r, -0.12], [-r, -0.12]].map(([x, z]): V => [s * 0.34 + x, q + y, z])), c); } }
}
