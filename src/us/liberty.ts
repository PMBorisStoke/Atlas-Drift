import { ball, brick3, letters, limb, skin, type Put } from "./carve";
import type { House } from "./place";
import { linear, pane, type Sink, type V } from "./sculpt";

/** Liberty Enlightening the World, to the National Park Service's measurements: 33.9 m from heel to crown, 46 m to the tip of the
 *  flame, tablet 7.19 by 4.14 m, head 5.26 m from chin to crown and 3.05 m wide, waist 10.7 m through. Folds and face are by eye.
 *  Carved in her own frame: x to her left, y up from the heel, z ahead. */
export function liberty(m: Sink, b: House, low: number): void {
  const turn = (Number(b.tags.turn) * Math.PI) / 180, fx = Math.sin(turn), fz = -Math.cos(turn), base = low + 46.9, green = linear("86ab99"), dark = linear("5b7a6e"), gold = linear("e0ac3c"), stone = linear("b9b094"), shade = linear("4a4539");
  const put: Put = ([x, y, z]) => [b.cx + fz * -x + fx * z, base + y, b.cz + fx * x + fz * z];
  const G = (x: number, s: number) => Math.exp(-((x / s) ** 2));
  // Robe and mantle: how far the cloth lies from the middle, all the way round and all the way up.
  const S: [number, number, number, number, number][] = [[0, 5.5, 5.1, 0, 0], [2, 5.35, 4.9, 0, 0], [6, 5.1, 4.6, 0, 0], [10, 5.05, 4.5, 0, 0.1], [14, 5.3, 4.6, 0, 0.1], [18, 5.05, 4.3, 0, 0.1], [21, 4.7, 3.9, 0, 0.15], [23.5, 4.75, 3.6, 0, 0.1], [25.3, 4.6, 2.9, 0, 0], [26.2, 3.9, 2.4, 0, 0], [26.9, 2.15, 1.8, 0, 0.05], [27.5, 1.5, 1.45, 0, 0.12], [28.6, 1.3, 1.3, 0, 0.25], [30, 1.3, 1.3, 0, 0.35]];
  const at = (y: number) => { let i = 0; while (i < S.length - 2 && y > S[i + 1][0]) i++; const t = (y - S[i][0]) / (S[i + 1][0] - S[i][0]), e = t * t * (3 - 2 * t); return S[i].map((v, k) => v + (S[i + 1][k] - v) * (k ? e : t)); };
  const N = 64, rows: V[][] = [], fold: number[][] = [], H = 62;
  for (let i = 0; i <= H; i++) {
    const y = i < H - 8 ? (i / (H - 8)) * 26 : 26 + ((i - H + 8) / 8) * 4, [, rx, rz, , cz] = at(y), row: V[] = [], f: number[] = [];
    for (let j = 0; j < N; j++) {
      const a = (j / N) * Math.PI * 2, X = Math.cos(a), Z = Math.sin(a); // X toward her left, Z ahead
      const up = Math.max(0, Math.min(1, (26.5 - y) / 6));
      // The mantle hangs from her left shoulder, crosses to the right hip and falls in a slanting hem.
      const hem = 8.5 + 5.5 * (0.5 - 0.5 * X) + 1.2 * Math.sin(a * 2 + 0.6), over = 1 / (1 + Math.exp(-(y - hem) * 5)), neck = 18.5 + 6.5 * (0.5 - 0.5 * X) + (Z > 0 ? 0 : 5), bare = 1 / (1 + Math.exp((neck - y) * 3)), cloth = over * (1 - bare);
      const long = Math.sin(a * 15 + 0.7 * Math.sin(y * 0.22) + 2 * Math.sin(a * 2)), sharp = Math.sign(long) * Math.abs(long) ** 0.7, slant = Math.sin(a * 4 * (Z > 0 ? 1 : 1.4) - y * 1.05 + 0.6 * Math.sin(a * 3)), fine = Math.sin(a * 22 + y * 0.25);
      let k = (1 - over) * sharp * 0.32 + cloth * (0.36 + slant * 0.27) + bare * up * fine * 0.07;
      // The right knee pushes forward under the cloth, the left leg carries her weight.
      k += 0.75 * G(y - 8.5, 4.5) * G(X + 0.45, 0.35) * (Z > 0 ? Z : 0) - 0.3 * G(y - 5, 5) * G(X - 0.05, 0.18) * (Z > 0 ? 1 : 0);
      k += bare * 0.42 * (G(X - 0.42, 0.26) + G(X + 0.42, 0.26)) * (Z > 0 ? 1 : 0) * G(y - 22.6, 1.5) + (y > 19 && y < 20 ? -0.1 : 0) * bare;
      row.push([X * (rx + k), y, cz + Z * (rz + k)]); f.push(k);
    }
    rows.push(row); fold.push(f);
  }
  const dip = (i: number, j: number) => { const v = fold[i], k = v[j] - (v[(j + 3) % N] + v[(j + N - 3) % N]) / 2; return Math.max(0.6, Math.min(1.14, 1 + k * 0.75)) * (i < 2 ? 0.8 : 1); };
  skin(m, put, rows, green, dip);
  brick3(m, put, [0, -0.35, 0], [5.9, 0.4, 5.6], green);
  ball(m, put, [-2, 0.5, 5.2], [0.9, 0.55, 1.5], green); ball(m, put, [2.2, 0.5, 4.6], [0.9, 0.55, 1.4], green);
  // Head: a skull with brow, eyes, nose, lips and chin pressed out of it.
  const hy = 31.25, hz = 0.45, hr: V[][] = [], ht: number[][] = [];
  for (let i = 0; i <= 26; i++) {
    const t = (i / 26 - 0.5) * Math.PI, y = Math.sin(t), r = Math.cos(t), row: V[] = [], c: number[] = [];
    for (let j = 0; j < 32; j++) {
      const a = (j / 32) * Math.PI * 2, X = Math.cos(a), Z = Math.sin(a), F = Math.max(0, Z), x = X * r, jaw = y < 0 ? 1 - 0.3 * y * y : 1;
      const eye = G(Math.abs(x) - 0.36, 0.17) * G(y - 0.06, 0.1) * F, d = 0.42 * G(x, 0.13) * G(y + 0.12 + 0.04, 0.2) * F + 0.16 * G(y - 0.2, 0.09) * G(x, 0.7) * F - 0.26 * eye + 0.17 * G(x, 0.24) * G(y + 0.46, 0.055) * F + 0.15 * G(x, 0.2) * G(y + 0.56, 0.05) * F - 0.08 * G(x, 0.28) * G(y + 0.51, 0.025) * F + 0.24 * G(x, 0.24) * G(y + 0.8, 0.14) * F;
      row.push([x * 1.52 * jaw, hy + y * 2.63, hz + Z * r * 1.85 * jaw + d]); c.push(1 - 0.42 * eye - 0.3 * G(x, 0.3) * G(y + 0.51, 0.03) * F);
    }
    hr.push(row); ht.push(c);
  }
  skin(m, put, hr, green, (i, j) => ht[i][j]);
  // Waved hair drawn back to a knot, with locks on the neck.
  for (const s of [-1, 1]) for (let k = 0; k < 2; k++) limb(m, put, Array.from({ length: 8 }, (_, i): [number, number, number, number] => { const t = i / 7, a = 0.3 + k * 0.2 + t * 2.1, drop = Math.max(0, Math.sin(a - 0.35)); return [s * Math.sin(a) * (1.5 - k * 0.02), 32.3 - k * 0.22 - drop * (0.6 + k * 0.42) + 0.06 * Math.sin(i * 2.3 + k), hz + Math.cos(a) * (1.72 + (k ? 0 : 0.05)), 0.27]; }), green, 6, (i) => 0.86 + 0.12 * (i % 2));
  ball(m, put, [0, 30.4, hz - 2.3], [0.9, 0.8, 0.8], green); for (const s of [-1, 1]) limb(m, put, [[s * 1.2, 30, hz - 0.9, 0.35], [s * 1.5, 28.8, hz - 0.6, 0.32], [s * 1.9, 27.4, 0, 0.26], [s * 1.8, 26.3, 0.9, 0.16]], green, 6);
  // The crown: a band with twenty-five windows under seven rays.
  const ring = (r: number, y: number): V[] => Array.from({ length: 28 }, (_, j): V => { const a = (j / 28) * Math.PI * 2; return [Math.cos(a) * r * 0.92, y + Math.sin(a) * 0.32, hz - 0.1 + Math.sin(a) * r]; });
  skin(m, put, [ring(1.95, 32.0), ring(2.25, 32.1), ring(2.42, 33.1), ring(2.5, 33.25), ring(1.7, 33.3)], green);
  for (let k = 0; k < 25; k++) { const a = ((k / 24) * 200 - 10) * (Math.PI / 180), X = Math.cos(a), Z = Math.sin(a); brick3(m, put, [X * 2.35 * 0.92, 32.6 + Z * 0.32, hz - 0.1 + Z * 2.35], [0.16, 0.24, 0.06], dark, Math.atan2(X, Z)); }
  for (let k = 0; k < 7; k++) { const a = (90 + (k - 3) * 27) * (Math.PI / 180), X = Math.cos(a), up = 0.62 + 0.38 * Math.sin(a), l = 2.75, o: V = [X * 1.9, 33 + 0.3 * Math.sin(a), hz + 0.4 * Math.sin(a)], d: V = [X * 0.98, up, 0.3 * Math.sin(a)], q = Math.hypot(...d); limb(m, put, [[o[0], o[1], o[2], 0.34], [o[0] + (d[0] / q) * l * 0.5, o[1] + (d[1] / q) * l * 0.5, o[2] + (d[2] / q) * l * 0.5, 0.24], [o[0] + (d[0] / q) * l, o[1] + (d[1] / q) * l, o[2] + (d[2] / q) * l, 0.03]], green, 4); }
  // The right arm lifts the torch; its sleeve has slipped to the shoulder.
  const creased = (i: number, j: number) => 0.92 + 0.12 * Math.sin(i * 2.6 + j * 0.9);
  limb(m, put, [[-2.6, 24.2, 0, 2.1], [-3.9, 25.4, 0.05, 2.15], [-4.6, 26.8, 0.1, 1.95], [-5, 28.2, 0.15, 1.85], [-5.15, 28.9, 0.2, 1.45]], green, 14, creased);
  limb(m, put, [[-5, 28, 0.15, 1.4], [-5.3, 30.2, 0.3, 1.3], [-5.5, 32, 0.45, 1.15], [-5.45, 34, 0.7, 1.12], [-5.3, 35.8, 0.9, 0.9], [-5.2, 37, 1, 0.68], [-5.2, 37.7, 1.05, 0.72]], green, 14);
  const T = (y: number): [number, number] => [-5.15 - (y - 38) * 0.02, 1.15];
  ball(m, put, [-5.15, 38.4, 0.8], [0.8, 1.05, 0.75], green, 10, 6); for (let k = 0; k < 4; k++) limb(m, put, [[-5.75, 37.85 + k * 0.38, 0.8, 0.22], [-5.7, 37.9 + k * 0.38, 1.6, 0.22], [-5.05, 37.95 + k * 0.38, 1.85, 0.2], [-4.6, 38 + k * 0.38, 1.55, 0.14]], green, 6);
  const spun = (l: [number, number][], c: V, n = 16) => skin(m, put, l.map(([r, y]) => { const [x, z] = T(y); return Array.from({ length: n }, (_, j): V => { const a = (j / n) * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; }); }), c, (i) => (i % 2 ? 0.92 : 1));
  spun([[0.02, 35.6], [0.28, 35.9], [0.34, 37], [0.4, 39.2], [0.62, 39.7], [0.5, 40], [1.1, 40.6], [1.75, 40.95], [1.8, 41.1], [0.9, 41.12]], green);
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, [x, z] = T(41.5); limb(m, put, [[x + Math.cos(a) * 1.7, 41.05, z + Math.sin(a) * 1.7, 0.05], [x + Math.cos(a) * 1.7, 41.9, z + Math.sin(a) * 1.7, 0.05]], green, 4); }
  spun([[1.64, 41.85], [1.78, 41.9], [1.76, 42], [1.64, 41.98]], green); spun([[0.85, 41.1], [0.8, 41.7], [1.15, 42]], green);
  // The flame, gilded.
  const F: V[][] = Array.from({ length: 12 }, (_, i) => { const t = i / 11, y = 41.9 + t * 4.15, r = 1.2 * Math.sin(Math.PI * (0.22 + t * 0.78)) ** 0.8 * (1 - t * 0.35), [x, z] = T(y); return Array.from({ length: 16 }, (_, j): V => { const a = (j / 16) * Math.PI * 2, w = 1 + 0.2 * Math.sin(a * 4 + t * 5); return [x + Math.cos(a) * r * w + 0.3 * Math.sin(t * 3), y, z + Math.sin(a) * r * w]; }); });
  skin(m, put, F, gold, (i, j) => 0.92 + 0.16 * Math.sin((j / 16) * Math.PI * 8 + (i / 11) * 5));
  // The left arm, wrapped in the mantle, holds the tablet of the law.
  limb(m, put, [[3, 24.6, 0, 1.9], [4.3, 24, 0.2, 1.9], [5.1, 21.8, 0.6, 1.75], [5.5, 19.6, 1.1, 1.7], [5.4, 18.4, 2, 1.45], [5.1, 18.1, 3.2, 1.15], [4.8, 18.2, 3.9, 0.9]], green, 14, creased);
  limb(m, put, [[4.8, 18.2, 3.6, 0.7], [4.55, 18.1, 4.7, 0.62], [4.2, 18, 5.4, 0.6]], green, 10); for (let k = 0; k < 4; k++) limb(m, put, [[4.5 - k * 0.42, 17.75, 5.1, 0.2], [4.4 - k * 0.42, 17.8, 5.9, 0.2], [4.3 - k * 0.42, 18.5, 6.05, 0.17]], green, 6);
  // Cloth falling from the forearm.
  for (let k = 0; k < 6; k++) limb(m, put, Array.from({ length: 6 }, (_, i): [number, number, number, number] => [5.6 + 0.35 * Math.sin(k * 2.1) - i * 0.06, 19 - i * 2.05 - (k % 3) * 0.5, 0.2 + k * 0.52, 0.52 - i * 0.03]), green, 7, (i, j) => 0.86 + 0.16 * Math.sin(j * 1.8 + i));
  const lean = 0.2, face = 0.42, cT = Math.cos(face), sT = Math.sin(face), slab: Put = ([u, v, w]) => { const y = v * Math.cos(lean) + w * Math.sin(lean), d = -v * Math.sin(lean) + w * Math.cos(lean); return put([4.3 + u * cT + d * sT, 21.4 + y, 5 - u * sT + d * cT]); };
  brick3(m, slab, [0, 0, 0], [2.07, 3.6, 0.3], green); brick3(m, slab, [0, 0, 0.32], [1.8, 3.3, 0.03], linear("7b9f8e"));
  const o = slab([0, 0, 0]), nn: V = [0, 1, 2].map((k) => slab([0, 0, 1])[k] - o[k]) as V;
  (["JULY", "IV", "MDCC", "LXXVI"] as const).forEach((s, i) => letters(m, (u, v) => slab([-u, v, 0.37]), nn, s, 0, 1.7 - i * 1.2, 0.8, 3.1, dark));
  // The pedestal's open gallery on every side: a dark hall behind four square piers, a balcony below, shields along the foot.
  for (let q = 0; q < 4; q++) {
    const t = turn + (q * Math.PI) / 2, nx = Math.sin(t), nz = -Math.cos(t), half = q % 2 ? 7.62 : 7.9, P = (u: number, y: number, w: number): V => [b.cx - nz * u + nx * (half + w), low + y, b.cz + nx * u + nz * (half + w)], n: V = [nx, 0, nz];
    pane(m, (u, y) => P(u, y, 0.05), n, -4.4, 4.4, 33.4, 41, shade);
    const box = (u: number, y: number, h: number, v: number, d: number, c: V) => brick3(m, ([x, a, z]) => P(x, a, z), [u, y, d / 2], [h, v, d / 2], c);
    for (const u of [-4.7, -1.6, 1.6, 4.7]) box(u, 37.2, 0.5, 3.9, 0.45, stone);
    box(0, 41.6, 5.6, 0.55, 0.6, stone); box(0, 33, 5.6, 0.4, 0.95, stone); box(0, 34.2, 5.4, 0.12, 0.9, stone); for (let u = -5; u < 5.1; u += 0.5) box(u, 33.75, 0.1, 0.4, 0.75, stone);
    for (const u of [-6.6, 6.6]) for (let y = 25; y < 45; y += 1.5) box(u, y, 0.85, 0.6, 0.22, stone);
    pane(m, (u, y) => P(u, y, 0.05), n, -1.1, 1.1, 25, 29, shade);
  }
}
