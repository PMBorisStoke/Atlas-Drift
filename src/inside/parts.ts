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
