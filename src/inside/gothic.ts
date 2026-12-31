import { Look, type Build, type V } from "./hall";
import type { P2 } from "./parts";

/** What vaulted churches have in common. Everything is laid between points of a measured plan, so that crooked bays stay crooked. */

/** Height of a pointed arch over its springing at `s` (-1 to 1 across), for a half span and a rise; round or flatter where the rise is no more than the half span. */
export function pointed(s: number, half: number, rise: number): number {
  const x = Math.min(1, Math.abs(s)) * half; if (rise <= half * 1.001) return rise * Math.sqrt(Math.max(0, 1 - (x / half) ** 2));
  const r = (half * half + rise * rise) / (2 * half); return Math.sqrt(Math.max(0, r * r - (x + r - half) ** 2));
}
export const mid = (a: P2, b: P2, t = 0.5): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export interface Style { stone: string; web: string; rib: string; look: Look }

/** A round bar along a line in space, for ribs and shafts. */
export function bar(b: Build, f: (t: number) => V, r: number, n: number, col: string, look: Look = Look.Plain, sides = 6): void {
  b.sheet(sides, n, (u, v) => {
    const p = f(v), a = f(Math.max(0, v - 0.01)), c = f(Math.min(1, v + 0.01)), d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = Math.hypot(...d) || 1, t = d.map((x) => x / l), h = Math.hypot(t[0], t[2]);
    const s = h > 0.05 ? [-t[2] / h, 0, t[0] / h] : [1, 0, 0], w = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]], g = u * Math.PI * 2, k = Math.cos(g) * r, m = Math.sin(g) * r; return [p[0] + s[0] * k + w[0] * m, p[1] + s[1] * k + w[1] * m, p[2] + s[2] * k + w[2] * m];
  }, col, look, [1, 4]);
}

/** A ribbed vault over any ring of supports: webs rise from each side's arch to the keystone. `edge` gives the rise of the arch over each side, 0 for a side left out. */
export function vault(b: Build, ring: P2[], spring: number, rise: number, edge: number | number[], st: Style, how: { key?: P2; rib?: number; edges?: number; sides?: number } = {}): void {
  const n = ring.length, key = how.key ?? ring.reduce<P2>((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]), rib = how.rib ?? 0.14, D = (t: number) => rise * Math.sqrt(Math.max(0, 1 - (1 - t) ** 2)) ** 1.02;
  for (let i = 0; i < n; i++) {
    const A = ring[i], B = ring[(i + 1) % n], E = typeof edge === "number" ? edge : edge[i], half = Math.hypot(B[0] - A[0], B[1] - A[1]) / 2;
    if (rib) bar(b, (t) => { const q = mid(A, key, t); return [q[0], spring + D(t) - rib * 0.6, q[1]]; }, rib, rib > 0.13 ? 9 : 6, st.rib, st.look === Look.Marble ? Look.Marble : Look.Plain, how.sides ?? (rib > 0.13 ? 5 : 4));
    if (!E) continue;
    const at = (u: number, t: number): V => { const s = u * 2 - 1, e = mid(A, B, u), q = mid(e, key, t), d = D(t), top = E + (rise - E) * t; return [q[0], spring + d + (top - d) * (pointed(s, half, E) / E), q[1]]; };
    const fine = rib > 0.13; b.sheet(fine ? 12 : 8, fine ? 7 : 4, at, st.web, Look.Plain, [half * 2, 5]);
    if (how.edges) bar(b, (t) => [A[0] + (B[0] - A[0]) * t, spring + pointed(t * 2 - 1, half, E) - how.edges! * 0.5, A[1] + (B[1] - A[1]) * t], how.edges, fine ? 14 : 8, st.rib, Look.Plain, fine ? 6 : 4);
  }
  if (rib) b.turned(key[0], key[1], [[0.02, spring + rise - rib * 3.4], [rib * 2.4, spring + rise - rib * 3], [rib * 2.6, spring + rise - rib]], st.rib, Look.Plain, 12);
}

/** An opening in a storey: where along the wall (metres from its first end), half its width, foot, springing and rise of its head. */
export interface Hole { m: number; h: number; foot: number; spring: number; rise: number; /** glass in it: so many lights, with a round light above */ glass?: { lights: number; eye?: number; col?: string }; /** a ring of mouldings round it, so wide */ ring?: number; /** closed behind, for passages in the wall */ blind?: number }
/** One storey of a wall from A to B, seen from both sides. */
export function storey(b: Build, A: P2, B: P2, y0: number, y1: number, holes: Hole[], thick: number, st: Style, col = st.stone, look: Look = st.look): void {
  const dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, P = (u: number, y: number, w: number): V => [A[0] + ux * u - uz * w, y, A[1] + uz * u + ux * w], W = [-thick / 2, thick / 2];
  const flat = (p: number, q: number, lo: number, hi: number) => { if (q - p < 0.01 || hi - lo < 0.01) return; for (const w of W) { const n: V = [-uz * Math.sign(w), 0, ux * Math.sign(w)]; b.quad(P(p, lo, w), P(q, lo, w), P(q, hi, w), P(p, hi, w), col, look, n); } };
  let u = 0;
  for (const o of holes) {
    const { m, h, foot, spring, rise } = o, N = h > 1 ? 10 : 6, up = (s: number) => Math.min(y1, spring + pointed(s, h, rise)); flat(u, m - h, y0, y1); u = m + h; flat(m - h, m + h, y0, foot);
    for (const w of W) b.sheet(N, 1, (i, v) => { const s = i * 2 - 1, y = up(s); return P(m + s * h, y + (y1 - y) * v, w); }, col, look, [h * 2, 2]);
    const d = b.dim; b.dim = d * 0.86; b.sheet(N, 1, (i, v) => P(m + (i * 2 - 1) * h, up(i * 2 - 1), W[0] + thick * v), col); for (const s of [-h, h]) b.quad(P(m + s, foot, W[0]), P(m + s, foot, W[1]), P(m + s, spring, W[1]), P(m + s, spring, W[0]), col); if (foot > y0 + 0.01) b.quad(P(m - h, foot, W[0]), P(m + h, foot, W[0]), P(m + h, foot, W[1]), P(m - h, foot, W[1]), col); b.dim = d;
    if (o.ring) for (const w of W) { const g = Math.sign(w), R = o.ring; for (const [k0, k1, off] of [[0, 0.45, 0.09], [0.5, 1, 0.05]]) { b.sheet(N, 1, (i, v) => { const s = i * 2 - 1, k = (k0 + (k1 - k0) * v) * R, q = (h + k) / h; return P(m + s * h * q, spring + pointed(s, h, rise) * q, w + g * off); }, st.rib); b.sheet(N, 1, (i, v) => { const s = i * 2 - 1, k = k0 * R, q = (h + k) / h; return P(m + s * h * q, spring + pointed(s, h, rise) * q, w + g * off * v); }, st.rib); } }
    if (o.blind !== undefined) { b.dim = d * 0.6; b.sheet(N, 1, (i, v) => { const s = i * 2 - 1; return P(m + s * h, foot + (up(s) - foot) * v, W[0] + o.blind!); }, col); b.dim = d; }
    if (o.glass) panes(b, P, o, st);
  }
  flat(u, L, y0, y1);
}
/** Stone tracery filling an opening, with lights of coloured glass cut out of it. */
function panes(b: Build, P: (u: number, y: number, w: number) => V, o: Hole, st: Style): void {
  const { m, h, foot, spring, rise } = o, G = o.glass!, col = G.col ?? "ffffff", N = 8; b.sheet(N, 1, (i, v) => { const s = i * 2 - 1; return P(m + s * h, foot + (spring + pointed(s, h, rise) - foot) * v, 0); }, st.stone);
  const n = G.lights, w = (h * 2) / n, g = w / 2 - 0.09, eye = G.eye ?? 0, top = n > 1 ? spring + (eye ? Math.max(0, rise - eye * 2.25) * 0.3 : 0) - g * 0.4 : spring;
  for (let k = 0; k < n; k++) { const c = m - h + w * (k + 0.5), R = n > 1 ? g * 1.35 : (rise * g) / h; for (const e of [-0.04, 0.04]) b.sheet(8, 1, (i, v) => { const s = i * 2 - 1; return P(c + s * g, foot + 0.1 + (top + pointed(s, g, R) - foot - 0.1) * v, e); }, col, Look.Glass, [g * 2, top - foot + R]); for (const e of [-0.09, 0.09]) if (k) bar(b, (t) => P(m - h + w * k, foot + (top - foot) * t, e), 0.055, 1, st.rib, Look.Plain, 4); }
  if (eye) for (const e of [-0.045, 0.045]) disc(b, (r, a) => P(m + Math.cos(a) * r, Math.max(top + g * 1.35 + eye * 0.8, spring + rise - eye * 1.38) + Math.sin(a) * r, e), 0, eye, col, Look.Glass);
}
/** A flat ring or disc. */
export function disc(b: Build, at: (r: number, a: number) => V, r0: number, r1: number, col: string, look: Look = Look.Plain, n = 24, a0 = 0, a1 = Math.PI * 2): void { b.sheet(n, 1, (u, v) => at(r0 + (r1 - r0) * v, a0 + (a1 - a0) * u), col, look, [r1 * 4, r1 - r0]); }
/** A rose window: rings of round and long lights held by spokes. `at` lays it on its wall. */
export function rose(b: Build, at: (r: number, a: number, w: number) => V, R: number, col: string[], st: Style, spokes = 12): void {
  const W = 0.1; disc(b, (r, a) => at(r, a, 0), R, R * 1.09, st.rib, Look.Plain, 48); disc(b, (r, a) => at(r, a, 0), 0, R * 0.13, col[0], Look.Glass);
  const rings: [number, number, number][] = [[0.15, 0.5, spokes], [0.53, 0.99, spokes * 2]];
  rings.forEach(([r0, r1, n], k) => { for (let i = 0; i < n; i++) { const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2; disc(b, (r, a) => at(r, a, 0), r0 * R, r1 * R, col[(i + k) % 2 ? 1 % col.length : 2 % col.length], Look.Glass, 4, a0 + 0.02 / r1, a1 - 0.02 / r1);
    for (const s of [-1, 1]) { b.quad(at(r0 * R, a0 - 0.05 / r0 / R, s * W), at(r0 * R, a0 + 0.05 / r0 / R, s * W), at(r1 * R, a0 + 0.06 / r1 / R, s * W), at(r1 * R, a0 - 0.06 / r1 / R, s * W), st.rib);
      // A round light at the end of every spoke's field.
      const am = (a0 + a1) / 2, rc = r1 * R - (r1 * R * Math.PI) / n * 0.86, q = (rc * Math.PI) / n * 0.8, x = Math.cos(am) * rc, y = Math.sin(am) * rc, C = (r: number, t: number): V => { const X = x + Math.cos(t) * r, Y = y + Math.sin(t) * r; return at(Math.hypot(X, Y), Math.atan2(Y, X), s * W); }; disc(b, C, q, q * 1.2, st.rib, Look.Plain, 10); disc(b, C, 0, q, col[0], Look.Glass, 10); } } });
  for (const r of [0.13, 0.5, 0.99]) for (const s of [-1, 1]) disc(b, (q, a) => at(q, a, s * W * 1.1), r * R, (r + 0.03) * R, st.rib, Look.Plain, 48);
}
/** A round pier with a leafy capital under a square slab, on a spreading foot. */
export function pier(b: Build, p: P2, r: number, top: number, st: Style, shafts = 0): void {
  const [x, z] = p; b.box(x - r * 1.5, 0, z - r * 1.5, x + r * 1.5, 0.35, z + r * 1.5, st.stone); b.turned(x, z, [[r * 1.45, 0.35], [r * 1.42, 0.5], [r * 1.2, 0.62], [r * 1.26, 0.75], [r, 0.85], [r, top - 1.15], [r * 1.08, top - 1.12], [r * 1.02, top - 1.05]], st.stone, st.look, 14);
  b.sheet(16, 4, (u, v) => { const a = u * Math.PI * 2, k = r * (1.02 + 0.42 * v ** 1.7) * (1 + 0.09 * Math.sin(a * 4) * Math.sin(v * Math.PI * 1.6)); return [x + Math.cos(a) * k, top - 1.05 + v * 0.78, z + Math.sin(a) * k]; }, st.rib); b.box(x - r * 1.45, top - 0.27, z - r * 1.45, x + r * 1.45, top, z + r * 1.45, st.stone);
  for (let i = 0; i < shafts; i++) { const a = (i / shafts) * Math.PI * 2 + Math.PI / shafts; b.turned(x + Math.cos(a) * r * 1.16, z + Math.sin(a) * r * 1.16, [[r * 0.22, 0.35], [r * 0.15, 0.6], [r * 0.15, top - 1]], st.rib, Look.Plain, 7); }
  b.post(x, z, r * 1.25);
}
/** A great compound pier: a square turned on its corner, wrapped in shafts that run to the vault. */
export function great(b: Build, p: P2, r: number, top: number, st: Style, turn = Math.PI / 4): void {
  const n = 24; b.sheet(n, 1, (u, v) => { const a = u * Math.PI * 2, c = Math.abs(Math.cos(a - turn)) + Math.abs(Math.sin(a - turn)), k = (r / c) * 1; return [p[0] + Math.cos(a) * k, v * top, p[1] + Math.sin(a) * k]; }, st.stone, Look.Plain, [r * 6, top]);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + turn, c = Math.abs(Math.cos(a - turn)) + Math.abs(Math.sin(a - turn)), k = r / c; b.turned(p[0] + Math.cos(a) * k, p[1] + Math.sin(a) * k, [[r * 0.2, 0], [r * 0.2, 0.5], [r * 0.12, 0.7], [r * 0.12, top - 0.9], [r * 0.2, top - 0.3], [r * 0.2, top]], st.rib, Look.Plain, 7); }
  b.post(p[0], p[1], r * 0.95);
}
/** Slender shafts up the wall to the vault's springing, on the side that `n` points to. */
export function shafts(b: Build, p: P2, n: P2, y0: number, y1: number, st: Style, count = 3, r = 0.14): void {
  for (let i = 0; i < count; i++) { const o = (i - (count - 1) / 2) * r * 2.1, d = i === (count - 1) / 2 ? r * 1.1 : r * 0.6; b.turned(p[0] + n[0] * d - n[1] * o, p[1] + n[1] * d + n[0] * o, [[r * 1.5, y0], [r, y0 + 0.25], [r, y1 - 0.8], [r * 1.7, y1 - 0.2], [r * 1.8, y1]], st.rib, Look.Plain, 6); }
}
/** Rows of rush-seated chairs or benches facing `f`. */
export function pews(b: Build, x0: number, x1: number, z0: number, z1: number, step: number, col: string, bench = false, f = 1): void {
  for (let x = x0; x < x1; x += step) { const back = x - f * 0.22; b.box(x - 0.22, 0.4, z0, x + 0.2, 0.46, z1, col); b.box(back - 0.025, 0.42, z0, back + 0.025, 0.86, z1, col); const n = bench ? 2 : Math.max(2, Math.round((z1 - z0) / 1.1)); for (let i = 0; i <= n; i++) { const z = z0 + ((z1 - z0) * i) / n; b.box(x - 0.2, 0, z - 0.025, x + 0.2, 0.4, z + 0.025, col); } b.wall(x, z0, x, z1); }
}
/** A small carved figure in a row of many, seen from some way off. */
export function figure(b: Build, x: number, z: number, y: number, h: number, col: string, look: Look = Look.Plain): void {
  b.turned(x, z, [[h * 0.16, y], [h * 0.12, y + h * 0.4], [h * 0.15, y + h * 0.7], [h * 0.12, y + h * 0.8], [h * 0.045, y + h * 0.84], [h * 0.07, y + h * 0.91], [h * 0.05, y + h * 0.98], [0.001, y + h]], col, look, 7);
}
