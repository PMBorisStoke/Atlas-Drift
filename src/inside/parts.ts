import { Look, type Build, type V } from "./hall";

/** Walls with openings, window bars, floors and beams that the interiors share. */
export type P2 = [number, number];
const WALL = "d6cdb9", WOOD = "6d4d31", DARKWOOD = "4a3421";
/** Along a wall: u metres on, y up, w off its face. */
export type Face = (u: number, y: number, w?: number) => V;
export const face = (a: P2, c: P2): [Face, number] => { const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L; return [(u, y, w = 0) => [a[0] + ux * u - uz * w, y, a[1] + uz * u + ux * w], L]; };
/** A wall with round-headed or square openings: middle, half width, foot, top. */
export function wall(b: Build, a: P2, c: P2, y0: number, y1: number, holes: [number, number, number, number, boolean?][] = [], thick = 0.6, col = WALL, look: Look = Look.Plain): void {
  const [P, L] = face(a, c), W = [-thick / 2, thick / 2]; let u = 0;
  const flat = (p: number, q: number, lo: number, hi: number) => { if (q - p < 0.01 || hi - lo < 0.01) return; const n = Math.max(1, Math.ceil((q - p) / 3)); for (const w of W) for (let i = 0; i < n; i++) { const s = p + ((q - p) * i) / n, e = p + ((q - p) * (i + 1)) / n; b.quad(P(s, lo, w), P(e, lo, w), P(e, hi, w), P(s, hi, w), col, look); } };
  for (const [m, h, foot, top, square] of holes) {
    flat(u, m - h, y0, y1); u = m + h; flat(m - h, m + h, y0, foot); const spring = square ? top : top - h, up = (x: number) => spring + (square ? 0 : Math.sqrt(Math.max(0, h * h - x * x)));
    for (const w of W) b.sheet(square ? 1 : 14, 1, (i, v) => { const x = (i * 2 - 1) * h, y = up(x); return P(m + x, y + (y1 - y) * v, w); }, col, look, [h * 2, y1 - spring]);
    b.dim = 0.85; b.sheet(square ? 1 : 14, 1, (i, v) => { const x = (i * 2 - 1) * h; return P(m + x, up(x), W[0] + thick * v); }, col); for (const s of [-h, h]) b.quad(P(m + s, foot, W[0]), P(m + s, foot, W[1]), P(m + s, spring, W[1]), P(m + s, spring, W[0]), col); b.quad(P(m - h, foot, W[0]), P(m + h, foot, W[0]), P(m + h, foot, W[1]), P(m - h, foot, W[1]), col); b.dim = 1;
  }
  flat(u, L, y0, y1);
}
/** Glass with its bars in an opening of `wall`. */
export function pane(b: Build, a: P2, c: P2, m: number, h: number, foot: number, top: number, square = false): void {
  const [P] = face(a, c), spring = square ? top : top - h; b.sheet(square ? 1 : 12, 1, (i, v) => { const x = (i * 2 - 1) * h; return P(m + x, foot + (spring + (square ? 0 : Math.sqrt(Math.max(0, h * h - x * x))) - foot) * v, 0.05); }, "ffffff", Look.Sky);
  for (const s of [-1, 1]) { for (const k of [-0.33, 0.33]) b.quad(P(m + k * h - 0.025, foot, s * 0.08), P(m + k * h + 0.025, foot, s * 0.08), P(m + k * h + 0.025, top - h * 0.08, s * 0.08), P(m + k * h - 0.025, top - h * 0.08, s * 0.08), DARKWOOD); for (let y = foot + 0.6; y < spring + 0.1; y += 0.6) b.quad(P(m - h, y, s * 0.08), P(m + h, y, s * 0.08), P(m + h, y + 0.05, s * 0.08), P(m - h, y + 0.05, s * 0.08), DARKWOOD); }
}
export const shut = (b: Build, l: P2[]) => { for (let i = 1; i < l.length; i++) b.wall(...l[i - 1], ...l[i]); };
export const floor = (b: Build, x0: number, z0: number, x1: number, z1: number, y = 0) => b.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], "ffffff", Look.Floor, [0, 1, 0]);
/** A beam from one point to another, square in section. */
export function beam(b: Build, p: V, q: V, w: number, h: number, col = WOOD): void {
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], f = Math.hypot(dx, dz) || 1, L = Math.hypot(f, dy), sx = (-dz / f) * w * 0.5, sz = (dx / f) * w * 0.5, ux = ((-dy * dx) / (f * L)) * h * 0.5, uy = (f / L) * h * 0.5, uz = ((-dy * dz) / (f * L)) * h * 0.5;
  const c = (o: V, a: number, d: number): V => [o[0] + sx * a + ux * d, o[1] + uy * d, o[2] + sz * a + uz * d];
  for (const [a, d, e, g] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) b.quad(c(p, a, d), c(q, a, d), c(q, e, g), c(p, e, g), col, Look.Plain);
}
/** Something round that follows a path and swells and thins: points with their radii across and up or along. */
export function limb(b: Build, path: [number, number, number, number, number?][], col: string, look: Look = Look.Marble, sides = 12): void {
  const n = path.length - 1, mix = (v: number) => { const g = Math.min(n - 1e-6, Math.max(0, v * n)), i = Math.floor(g), t = g - i, A = path[i], B = path[i + 1], P = path[Math.max(0, i - 1)], Q = path[Math.min(n, i + 2)]; const c = (k: number) => { const p0 = P[k] ?? P[3], p1 = A[k] ?? A[3], p2 = B[k] ?? B[3], p3 = Q[k] ?? Q[3]; return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); }; return [c(0), c(1), c(2), Math.max(0.001, c(3)), Math.max(0.001, c(4))]; };
  // One frame carried along the path, so that it never turns over at a bend.
  const N = 48, frames: V[] = [], dir = (v: number): V => { const a = mix(Math.max(0, v - 0.015)), e = mix(Math.min(1, v + 0.015)), d = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]) || 1; return [d[0] / l, d[1] / l, d[2] / l]; };
  for (let i = 0; i <= N; i++) { const t = dir(i / N), o: V = i ? frames[i - 1] : Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], k = o[0] * t[0] + o[1] * t[1] + o[2] * t[2], s: V = [o[0] - t[0] * k, o[1] - t[1] * k, o[2] - t[2] * k], l = Math.hypot(...s); frames.push([s[0] / l, s[1] / l, s[2] / l]); }
  b.sheet(sides, n * 4, (u, v) => {
    const q = mix(v), t = dir(v), g = Math.min(N - 1e-6, v * N), i = Math.floor(g), f = g - i, s = [0, 1, 2].map((k) => frames[i][k] * (1 - f) + frames[i + 1][k] * f), w = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]], a = u * Math.PI * 2, c = Math.cos(a) * q[3], h = Math.sin(a) * q[4];
    return [q[0] + s[0] * c + w[0] * h, q[1] + s[1] * c + w[1] * h, q[2] + s[2] * c + w[2] * h];
  }, col, look, [2, 4]);
}
/** A carved head, chin to crown `h` metres high, its middle at `c`, looking along `f` and bent forward by `nod`. */
export function head(b: Build, c: V, h: number, f: [number, number], col: string, look: Look, how: { beard?: number; hair?: number; nod?: number; lean?: number } = {}): void {
  const bump = (t: number, y: number, t0: number, y0: number, st: number, sy: number) => Math.exp(-(((t - t0) / st) ** 2) - (((y - y0) / sy) ** 2)), beard = how.beard ?? 0, hair = how.hair ?? 1, thin = how.lean ?? 0, cn = Math.cos(how.nod ?? 0), sn = Math.sin(how.nod ?? 0);
  const n = h > 0.7 ? 56 : h > 0.31 ? 30 : 18; b.sheet(n, Math.round(n * 0.86), (u, v) => {
    // angle from the front, and height from chin (-0.5) to crown (0.5)
    const t = (u - 0.5) * Math.PI * 2, a = Math.abs(t), y = -0.56 + v * 1.09, e = Math.sqrt(Math.max(0, 1 - ((y - 0.04) / 0.53) ** 2)), low = Math.max(0, -y - 0.05) * 1.1;
    let r = e ** 0.8 * (0.37 + 0.06 * Math.cos(t) ** 2 + (a > 1.6 ? 0.04 : 0)) * (1 - low * (a < 1.7 ? 0.42 : 0.7));
    r += 0.13 * bump(t, y, 0, -0.045, 0.13, 0.075) + 0.065 * bump(t, y, 0, 0.05, 0.1, 0.08); // nose
    for (const s of [-1, 1]) r += -0.05 * bump(t, y, s * 0.4, 0.065, 0.19, 0.045) + 0.022 * bump(t, y, s * 0.4, 0.06, 0.11, 0.025) + 0.03 * bump(t, y, s * 0.42, 0.135, 0.3, 0.03) + 0.022 * bump(t, y, s * 0.72, -0.03, 0.2, 0.06) - thin * 0.035 * bump(t, y, s * 0.72, -0.17, 0.24, 0.08) + 0.06 * bump(t, y, s * 1.55, 0.02, 0.09, 0.09);
    r += 0.024 * bump(t, y, 0, -0.17, 0.22, 0.016) + 0.026 * bump(t, y, 0, -0.215, 0.19, 0.02) - 0.018 * bump(t, y, 0, -0.193, 0.24, 0.009) + 0.035 * bump(t, y, 0, -0.36, 0.25, 0.08);
    const curl = 0.5 + 0.5 * Math.sin(t * 13 + y * 9 + 2 * Math.sin(y * 17)) * Math.sin(y * 23 + t * 5), jaw = a < 1.5 ? 1 / (1 + Math.exp((y + 0.2 - Math.max(0, a - 0.42) * 0.34) * 45)) : 0; r += beard * jaw * (0.055 + 0.03 * curl);
    const line = 0.27 - Math.max(0, a - 0.85) * 0.75, wig = 1 / (1 + Math.exp((Math.max(line, -0.34) - y) * 40)); r += hair * wig * (0.045 + 0.04 * curl) * (e > 0.05 ? 1 : 0.3);
    const X = Math.cos(t) * r * h, Z = Math.sin(t) * r * h * 0.93, Y = y * h, x1 = X * cn + Y * sn, y1 = Y * cn - X * sn; return [c[0] + f[0] * x1 - f[1] * Z, c[1] + y1, c[2] + f[1] * x1 + f[0] * Z];
  }, col, look, [2, 2]);
}
