import { Front } from "./fronts";
import { linear, type V } from "./sculpt";
import type { Stop } from "./fronts3";

/** Edinburgh Castle from the Esplanade: the gatehouse of 1888, the Half Moon Battery of 1588 and the Forewall Battery. Lines of walls are mapped, ground inside and outside comes from the laser survey.
 *  By eye: gun ports, gatehouse ornament and the exact height of the parapets. u runs east, w south, heights are metres above the sea. */
const STONE = "857868", DARK = "6d6256", LIGHT = "a09280", K = "1c1a19", GOLD = "c9a23f";
const rnd = (a: number, b: number): number => { const s = Math.sin(a * 91.7 + b * 47.3) * 9631.7; return s - Math.floor(s); };
/** Mapped corners, east and north of the middle of the drawing; the battery's curve is rounded between them. */
const MOON: [number, number][] = [[21.6, -57.2], [29.5, -56.2], [34.6, -53], [37.6, -47.6], [38.6, -42.4], [37.9, -37.2], [35.3, -31.6], [31.2, -26.6], [26.2, -22], [20.6, -18], [17.2, -15.6]];
const FORE: [number, number][] = [[17.2, -15.6], [12.9, -14.4], [-1.5, -1.6], [-15.4, 10.9]];
const E0 = 62, N0 = -14.6; // where the drawing stands: before the gate
function rampart(f: Front, line: [number, number][], foot: number, walk: number, deep: number): void {
  const up = (y: number): number => y - f.foot;
  for (let i = 0; i + 1 < line.length; i++) {
    const [e0, n0] = line[i], [e1, n1] = line[i + 1], a: [number, number] = [e0 - E0, N0 - n0], b: [number, number] = [e1 - E0, N0 - n1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, nx = dz, nz = -dx; // inward; the lines run from the palace round to the gate
    const o = f.at(0, 0, 0), d = f.at(-nx, 0, -nz), N: V = [d[0] - o[0], 0, d[2] - o[2]], put = (s: number, y: number, t: number, n: V, c: V): number => { const p = f.at(a[0] + dx * s - nx * t, up(y), a[1] + dz * s - nz * t); return f.sink.v(p[0], p[1], p[2], n, 2, c[0], c[1], c[2]); };
    const quad = (s0: number, s1: number, y0: number, y1: number, t0: number, t1: number, n: V, c: V): void => { const v = [put(s0, y0, t0, n, c), put(s1, y0, t0, n, c), put(s1, y1, t1, n, c), put(s0, y1, t1, n, c)]; f.sink.idx.push(v[0], v[2], v[1], v[0], v[3], v[2], v[0], v[1], v[2], v[0], v[2], v[3]); };
    // The wall leans back a little; its courses are of uneven stones.
    const rows = 20, bits = Math.max(1, Math.round(L / 1.5)); for (let r = 0; r < rows; r++) for (let q = 0; q < bits; q++) { const y0 = foot + ((walk - foot) * r) / rows, y1 = foot + ((walk - foot) * (r + 1)) / rows, k = linear(rnd(r + i * 7, q) > 0.8 ? "91836f" : rnd(q + i * 3, r) > 0.7 ? "786b5d" : STONE); quad((L * q) / bits, (L * (q + 1)) / bits, y0, y1, 0.9 - (0.9 * r) / rows, 0.9 - (0.9 * (r + 1)) / rows, N, k); }
    const c = linear(STONE), l = linear(LIGHT); quad(0, L, walk - 0.35, walk, 0.25, 0.25, N, l);
    // Parapet with wide ports for the guns.
    const ports = Math.max(1, Math.round(L / 5)); for (let p = 0; p < ports; p++) { const s0 = (L * p) / ports, s1 = (L * (p + 1)) / ports, m = (s0 + s1) / 2; for (const [x, y] of [[s0, m - 0.5], [m + 0.5, s1]]) { quad(x, y, walk, walk + 1.5, 0, 0, N, c); quad(x, y, walk, walk + 1.5, -1.1, -1.1, [-N[0], 0, -N[2]], c); quad(x, y, walk + 1.5, walk + 1.5, 0, -1.1, [0, 1, 0], l); } for (const x of [m - 0.5, m + 0.5]) { const w = [put(x, walk, 0, [dx, 0, dz], c), put(x, walk, -1.1, [dx, 0, dz], c), put(x, walk + 1.5, -1.1, [dx, 0, dz], c), put(x, walk + 1.5, 0, [dx, 0, dz], c)]; f.sink.idx.push(w[0], w[1], w[2], w[0], w[2], w[3], w[0], w[2], w[1], w[0], w[3], w[2]); } quad(m - 0.5, m + 0.5, walk, walk + 0.5, 0, 0, N, c); }
    quad(0, L, walk, walk, 0, -deep, [0, 1, 0], linear("8f877b"));
  }
}
/** Front of the gatehouse, seen from the bridge over the dry ditch. */
function gate(f: Front): void {
  const g = f.side(1), G = 107 - f.foot, W = -6; // stands 6 m behind the middle of the drawing
  const merlons = (a: number, b: number, y: number, w: number): void => { const n = Math.max(2, Math.round((b - a) / 1.5)); g.row(n, a + 0.35, b - 0.35, (u) => g.block(u - 0.4, u + 0.4, y, y + 0.95, w - 0.5, w, STONE)); g.block(a, b, y - 0.45, y, w - 0.55, w + 0.22, LIGHT); g.row(n * 2, a + 0.2, b - 0.2, (u) => g.block(u - 0.12, u + 0.12, y - 0.8, y - 0.45, w - 0.1, w + 0.18, LIGHT)); };
  // Low curtains running out to rounded bastions.
  g.block(-21, 13, G - 5, G + 5.2, W - 5, W - 0.6, STONE); merlons(-21, 13, G + 5.6, W - 0.6); for (const u of [-16, -12, 8.5, 11.5]) { g.hole(u, 0.35, G + 1.6, G + 3.2, W - 0.57, [LIGHT, K], 1, 0.3); }
  for (const u of [-20.5, 12.5]) { g.body(u, W - 2.6, [[3.2, G - 5], [3, G + 5.4], [3.35, G + 5.7], [3.35, G + 6.9], [0, G + 6.9]], STONE, 16); g.body(u, W - 2.6, [[3.4, G + 5.3], [3.45, G + 5.7]], LIGHT, 16); }
  // The gate tower, its turrets and stepped gables behind.
  g.block(-5.2, 5.2, G - 5, G + 11, W - 9, W, STONE); merlons(-5.2, 5.2, G + 11.4, W); for (const s of [-1, 1]) { g.body(s * 5.1, W - 0.2, [[0.3, G + 6.8], [1.25, G + 8.2], [1.25, G + 12.6], [1.45, G + 12.8], [1.45, G + 13.1], [0.05, G + 16]], STONE, 12); g.body(s * 5.1, W - 0.2, [[1.36, G + 12.9], [0.04, G + 16.1]], "4f5458", 12); g.hole(s * 5.1, 0.3, G + 9.5, G + 11, W + 1.08, [K], 1); }
  g.hole(0, 4.7, G, G + 5.5, W + 0.04, [LIGHT, STONE, DARK, K], 1, 0.11); g.block(-3.2, 3.2, G + 5.9, G + 6.2, W, W + 0.35, LIGHT);
  // Royal arms over the arch with the motto, and Bruce and Wallace in their niches, placed in 1929.
  g.block(-1.3, 1.3, G + 6.6, G + 9.4, W, W + 0.18, LIGHT); g.flat(-1.05, 1.05, G + 6.85, G + 9.15, W + 0.2, "6e2d28"); g.tri([[-0.6, G + 7.4], [0.6, G + 7.4], [0.7, G + 8.8], [-0.7, G + 8.8]], W + 0.24, GOLD); g.tri([[-0.2, G + 7.6], [0.35, G + 7.6], [0.3, G + 8.6], [-0.35, G + 8.4]], W + 0.27, "a3282c");
  for (const s of [-1, 1]) { g.hole(s * 3.75, 1.35, G + 2, G + 5, W + 0.03, [LIGHT, DARK], 1, 0.16); g.block(s * 3.75 - 0.6, s * 3.75 + 0.6, G + 1.7, G + 2, W, W + 0.5, LIGHT); g.statue(s * 3.75, G + 2, W + 0.22, 2.4, "5d6a5c"); g.hole(s * 2.9, 0.9, G + 7.2, G + 9.2, W + 0.03, [LIGHT, "33383d"], 1, 0.2); }
  for (const u of [-9.2, 7.6]) { g.block(u - 3, u + 3, G, G + 8.2, W - 12, W - 5, STONE); g.gable(u, 6.6, G + 8.2, 3.4, W - 4.95, STONE); for (let k = 0; k < 6; k++) for (const s of [-1, 1]) g.block(u + s * (3.2 - k * 0.55) - 0.3, u + s * (3.2 - k * 0.55) + 0.3, G + 8.2 + k * 0.58, G + 9 + k * 0.58, W - 5.5, W - 4.9, LIGHT); for (const s of [-1, 1]) g.hole(u + s * 1.4, 0.9, G + 6.2, G + 7.8, W - 4.95, [LIGHT, "33383d"], 1, 0.2); }
  // The bridge that replaced the last drawbridge in Scotland.
  for (const s of [-1, 1]) { g.block(s * 3.1 - 0.25, s * 3.1 + 0.25, G - 3, G + 1.1, W, W + 16, STONE); g.block(s * 3.1 - 0.35, s * 3.1 + 0.35, G + 1.1, G + 1.3, W, W + 16, LIGHT); g.block(s * 3.1 - 0.55, s * 3.1 + 0.55, G - 1, G + 1.9, W + 15.4, W + 16.6, STONE); }
}
export function edinburgh(f: Front): void {
  rampart(f, MOON, 108, 133.1, 7); rampart(f, FORE, 112, 133.1, 4); gate(f);
}
const line = (l: [number, number][], top: number): Stop[] => l.slice(1).map(([e, n], i): Stop => [l[i][0] - E0, N0 - l[i][1], e - E0, N0 - n, 0.5, top]);
export const EDIN_STOPS = (): Stop[] => [...line(MOON, 40), ...line(FORE, 40), [-6.5, -21, -6.5, -2.6, 0.5, 20], [-6.5, 2.6, -6.5, 13, 0.5, 20], [-6, -3.1, 10, -3.1, 0.25, 8], [-6, 3.1, 10, 3.1, 0.25, 8]];
