import { Look, type Build } from "./hall";
import { limb, type P2 } from "./parts";

/** Someone lying at rest: middle, height of the bed, direction from head to feet. */
export function effigy(b: Build, x: number, z: number, y: number, f: P2, col: string, look: Look = Look.Marble, k = 1): void {
  const P = (a: number, h: number, o: number, r: number, q = r): [number, number, number, number, number] => [x + f[0] * a * k - f[1] * o * k, y + h * k, z + f[1] * a * k + f[0] * o * k, r * k, q * k];
  limb(b, [P(-0.62, 0.14, 0, 0.1, 0.08), P(-0.45, 0.16, 0, 0.25, 0.13), P(-0.1, 0.17, 0, 0.23, 0.15), P(0.5, 0.15, 0, 0.21, 0.13), P(0.98, 0.17, 0, 0.17, 0.14), P(1.05, 0.12, 0, 0.1, 0.1)], col, look, 10);
  const h = P(-0.8, 0.19, 0, 0.1); b.lump([h[0], h[1], h[2]], 0.11 * k, 0.12 * k, 0.14 * k, f, col, look); const c = P(-0.85, 0.05, 0, 0); b.slab(c[0], c[2], f, 0.25 * k, y, y + 0.1 * k, -0.2 * k, 0.2 * k, col, look);
  for (const s of [-1, 1]) limb(b, [P(-0.42, 0.2, s * 0.24, 0.065), P(-0.15, 0.24, s * 0.22, 0.06), P(-0.2, 0.36, s * 0.05, 0.045), P(-0.26, 0.42, s * 0.02, 0.03)], col, look, 6);
}
/** A tomb chest with arched panels, one or more figures on top, and if wanted a canopy on posts. */
export function tomb(b: Build, x: number, z: number, f: P2, o: { len?: number; wide?: number; high?: number; col: string; fig: string; figLook?: Look; two?: boolean; canopy?: number; cols?: string; roof?: string; solid?: boolean }): void {
  const L = (o.len ?? 2.6) / 2, W = (o.wide ?? 1.1) / 2, H = o.high ?? 1.2, y = o.canopy; b.slab(x, z, f, W + 0.15, 0, 0.18, -L - 0.15, L + 0.15, o.col, Look.Marble); b.slab(x, z, f, W, 0.18, H - 0.12, -L, L, o.col, Look.Marble); b.slab(x, z, f, W + 0.1, H - 0.12, H, -L - 0.1, L + 0.1, o.col, Look.Marble);
  const n = Math.max(3, Math.round(L * 2.4)); for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = -L + ((i + 0.5) * 2 * L) / n, q: P2 = [x + f[0] * a - f[1] * s * (W + 0.012), z + f[1] * a + f[0] * s * (W + 0.012)], w = L / n - 0.07, d = b.dim; b.dim = d * 0.6; b.sheet(6, 1, (u, v) => { const t = u * 2 - 1, top = H - 0.3 - Math.abs(t) ** 1.6 * w * 0.9; return [q[0] + f[0] * t * w, 0.3 + (top - 0.3) * v, q[1] + f[1] * t * w]; }, o.col); b.dim = d; }
  for (const s of o.two ? [-0.28, 0.28] : [0]) effigy(b, x - f[1] * s, z + f[0] * s, H, f, o.fig, o.figLook ?? Look.Marble, Math.min(1.05, L / 1.15));
  if (y) { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const a = (i - 1) * (L + 0.05); b.turned(x + f[0] * a - f[1] * s * (W + 0.18), z + f[1] * a + f[0] * s * (W + 0.18), [[0.12, 0], [0.12, 0.25], [0.075, 0.35], [0.07, y - 0.25], [0.13, y - 0.05], [0.13, y]], o.cols ?? o.col, Look.Marble, 8); }
    const R = o.roof ?? o.col; b.slab(x, z, f, W + 0.38, y, y + 0.35, -L - 0.25, L + 0.25, R, Look.Marble); b.slab(x, z, f, W + 0.5, y + 0.35, y + 0.47, -L - 0.38, L + 0.38, R, Look.Marble); b.slab(x, z, f, W + 0.05, y + 0.47, y + 1.05, -L * 0.7, L * 0.7, R, Look.Marble); }
  if (o.solid !== false) { const c = (a: number, s: number): P2 => [x + f[0] * a - f[1] * s, z + f[1] * a + f[0] * s], A = c(-L, -W), B = c(L, -W), C = c(L, W), D = c(-L, W); b.wall(...A, ...B); b.wall(...B, ...C); b.wall(...C, ...D); b.wall(...D, ...A); }
}
