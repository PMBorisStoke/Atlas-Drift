import { Look, type Build, type V } from "./hall";

/** Small helpers for walls, steps and ledges, shared by the buildings. */
const rad = Math.PI / 180;
export type D = [number, number]; export type Flat = (u: number, w: number, y: number) => V;
/** A place before a wall that faces the middle: turned by `a` degrees, `s` across, `w` beyond the wall at distance `r`. */
export const wallAt = (a: number, r: number): Flat => { const S = Math.sin(a * rad), C = Math.cos(a * rad); return (u, w, y) => [S * (r + w) + C * u, y, -C * (r + w) + S * u]; };
export const between = (p: D, q: D): [Flat, number] => { const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L; return [(u, w, y) => [p[0] + ux * u + uz * w, y, p[1] + uz * u - ux * w], L]; }; // w lies to the left of the way from p to q
export function line(b: Build, P: Flat, u0: number, w0: number, u1: number, w1: number): void { const a = P(u0, w0, 0), c = P(u1, w1, 0); b.wall(a[0], a[2], c[0], c[2]); }
export function block(b: Build, P: Flat, u0: number, u1: number, y0: number, y1: number, o: number, col: string, look: Look = Look.Plain, from = 0): void {
  b.quad(P(u0, -o, y0), P(u1, -o, y0), P(u1, -o, y1), P(u0, -o, y1), col, look); for (const u of [u0, u1]) b.quad(P(u, from, y0), P(u, -o, y0), P(u, -o, y1), P(u, from, y1), col, look);
  b.quad(P(u0, from, y1), P(u1, from, y1), P(u1, -o, y1), P(u0, -o, y1), col, look, [0, 1, 0]); if (y0 > 0.1) b.quad(P(u0, from, y0), P(u1, from, y0), P(u1, -o, y0), P(u0, -o, y0), col, look, [0, -1, 0]);
}
export const fill = (b: Build, P: Flat, u0: number, u1: number, y0: number, y1: number, col = "ddd3bc", look: Look = Look.Plain, w = 0): void => { if (u1 - u0 > 0.01 && y1 - y0 > 0.01) b.quad(P(u0, w, y0), P(u1, w, y0), P(u1, w, y1), P(u0, w, y1), col, look); };
