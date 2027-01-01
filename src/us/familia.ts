import { Front } from "./fronts";
import { linear, type V } from "./sculpt";
import type { Stop } from "./fronts3";

/** The Sagrada Família as it has stood since the cross went up in February 2026. Places and widths of the fourteen towers, the nave, the apse and the six leaning columns are mapped; heights are those the Basilica gives.
 *  By eye: carving, windows, pinnacles and roofs. u runs to the apse in the north-west, w to the Nativity side. */
const OLD = "b09a7c", OLD2 = "9c876a", NEW = "d0bf9f", PALE = "dfd1b6", WARM = "c6a887", K = "2a2623", WHITE = "f2efe6", GOLD = "dcb040", RED = "b4352c", GREEN = "3f7c4a", GLASS = "3d4a5c";
type Paint = (a: number, y: number) => [string, number];
/** A tower turned round its axis, its skin painted and carved by `paint` (round 0..1, height in metres). */
function spun(f: Front, u: number, w: number, y0: number, y1: number, r: (y: number) => number, n: number, m: number, paint: Paint): void {
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, a = (a0 + a1) / 2, h0 = y0 + ((y1 - y0) * j) / m, h1 = y0 + ((y1 - y0) * (j + 1)) / m, [c, o] = paint((i + 0.5) / n, (h0 + h1) / 2), k = linear(c), R0 = r(h0) + o, R1 = r(h1) + o, l = Math.hypot(h1 - h0, R1 - R0), p = f.at(0, 0, 0), q = f.at(Math.sin(a) * (h1 - h0), 0, Math.cos(a) * (h1 - h0)), N: V = [(q[0] - p[0]) / l, (R0 - R1) / l, (q[2] - p[2]) / l];
    const v = [[a0, h0, R0], [a1, h0, R0], [a1, h1, R1], [a0, h1, R1]].map(([t, y, R]) => { const s = f.at(u + Math.sin(t) * R, y, w + Math.cos(t) * R); return f.sink.v(s[0], s[1], s[2], N, 2, k[0], k[1], k[2]); }); f.sink.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  }
}
const along = (list: [number, number][]) => (y: number): number => { for (let i = 0; i + 1 < list.length; i++) if (y <= list[i + 1][0]) { const [a, r] = list[i], [b, s] = list[i + 1]; return r + ((s - r) * Math.max(0, y - a)) / (b - a); } return list[list.length - 1][1]; };
const turned = (f: Front, u: number, w: number, deg: number): Front => { const p = f.at(u, 0, w); return new Front(f.sink, p[0], f.foot, p[2], f.turn + deg); };
const hash = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s); };

/** One of the eight bell towers: stone ribs, slots between them closed by slanting louvres, and a pinnacle in Venetian glass. */
function bells(f: Front, u: number, w: number, H: number, c: string, dark: string, bold: boolean): void {
  const top = H - 25, R = 3.75, r = (y: number): number => R * (1 - 0.66 * Math.pow(y / top, 2.3));
  spun(f, u, w, 0, 24, () => R, 24, 2, () => [c, 0]);
  spun(f, u, w, 24, top, r, 36, 46, (a, y) => { const q = Math.floor(a * 36) % 3, s = ((y - 24) / 2.3) % 1; if (q === 0) return [c, 0.16]; if (y < 27 || y > top - 2) return [c, 0]; return s < 0.5 ? [dark, -0.05] : [K, -0.3]; });
  const P = (y: number): number => top + y, g = turned(f, u, w, 0), rgb = bold ? ["d9c48c", RED, GOLD] : ["d6b24a", RED, WHITE];
  spun(f, u, w, top, P(15.5), along([[top, 1.3], [P(2), 1.55], [P(3), 1], [P(6), 0.8], [P(7), 1.25], [P(8.2), 1.25], [P(9), 0.7], [P(15.5), 0.55]]), 12, 16, (a, y) => { const t = y - top; return [t < 3 ? rgb[0] : t > 7 && t < 8.3 ? rgb[2] : (Math.floor(a * 6) + Math.floor(t / 1.5)) % 2 ? rgb[1] : rgb[0], 0]; });
  // The bishop's ring and the mitre with its double cross and white balls.
  for (const q of [g, turned(f, u, w, 180)]) { q.disc(0, P(18.6), 2.3, 0.35, rgb[0], 20); q.disc(0, P(18.6), 1.75, 0.42, rgb[1], 20); q.block(-0.28, 0.28, P(16.4), P(20.8), 0.3, 0.55, GOLD); q.block(-2, 2, P(18.3), P(18.9), 0.3, 0.55, GOLD); }
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; f.shift(u).body(Math.sin(a) * 2.45, w, [[0, P(18.6) + Math.cos(a) * 2.45 - 0.42], [0.4, P(18.6) + Math.cos(a) * 2.45], [0, P(18.6) + Math.cos(a) * 2.45 + 0.42]], WHITE, 7); }
  g.body(0, 0, [[0.5, P(20.6)], [0.3, P(22)], [0.65, P(23)], [0, P(25)]], GOLD, 8);
}
/** Towers of the evangelists, Mary and Jesus: curved panels of stone, a triangular window in each. */
function panels(f: Front, u: number, w: number, y0: number, y1: number, r: (y: number) => number, faces: number, level: number, c: string, glass: string): void {
  const n = faces * 6, m = Math.round(((y1 - y0) / level) * 6);
  spun(f, u, w, y0, y1, r, n, m, (a, y) => { const x = Math.abs(((a * faces) % 1) - 0.5) * 2, t = ((y - y0) / level) % 1; if (x > 0.82) return [PALE, 0.22]; if (t < 0.14) return [PALE, 0.12]; return t < 0.86 && x < 0.62 * (1 - (t - 0.14) / 0.74) + 0.06 ? [glass, -0.25] : [c, 0]; });
}
const basket = (f: Front, u: number, w: number, y: number, k: number): void => { const c = [RED, GOLD, GREEN, "c96f2d", "7b3f74"][k % 5]; f.body(u, w, [[0.25, y], [0.3, y + 1.4], [0.9, y + 1.9], [1.05, y + 2.3]], NEW, 8); f.body(u, w, [[1, y + 2.3], [0.95, y + 2.9], [0.6, y + 3.6], [0, y + 4.1]], c, 8); };
/** A bay of the nave or apse: two tall windows under a round one, and a steep gable. */
function bay(g: Front, x: number, half: number, out: number, foot: number, top: number, k: number, c = NEW, fruit = true): void {
  const h = top - foot, a = half * 0.86; for (const s of [-1, 1]) g.hole(x + s * a * 0.46, a * 0.72, foot + h * 0.1, foot + h * 0.56, out + 0.04, [PALE, WARM, GLASS], 1.3, 0.16); g.rose(x, foot + h * 0.72, a * 0.36, out + 0.05, PALE, GLASS, 8); g.block(x - half, x + half, foot + h * 0.03, foot + h * 0.06, out - 0.2, out + 0.3, PALE);
  g.gable(x, half * 2, top, half * 1.25, out + 0.2, c); g.disc(x, top + half * 0.42, half * 0.26, out + 0.24, GLASS, 12); g.block(x + half - 0.35, x + half + 0.35, foot, top, out - 0.3, out + 0.5, PALE); if (fruit) { basket(g, x, out, top + half * 1.2, k); g.body(x + half, out + 0.1, [[0.5, top], [0.35, top + 3], [0.5, top + 3.4], [0, top + 6]], PALE, 6); }
}
const roof = (f: Front, u0: number, u1: number, w0: number, y0: number, y1: number, c: string): void => { const k = linear(c), L = Math.hypot(w0, y1 - y0); for (const s of [-1, 1]) { const n0 = f.at(0, 0, 0), n1 = f.at(0, 0, s), N: V = [((n1[0] - n0[0]) * (y1 - y0)) / L, w0 / L, ((n1[2] - n0[2]) * (y1 - y0)) / L], v = [[u0, y0, s * w0], [u1, y0, s * w0], [u1, y1, 0], [u0, y1, 0]].map(([u, y, w]) => { const p = f.at(u, y, w); return f.sink.v(p[0], p[1], p[2], N, 2, k[0], k[1], k[2]); }); if (s > 0) f.sink.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else f.sink.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); } };

export const NATIVITY_TOWERS: [number, number, number][] = [[15, 34.4, 98.5], [7.5, 34.2, 107], [-7.9, 34.2, 107], [-15.3, 34.4, 98.5]];
const PASSION_TOWERS: [number, number, number][] = [[-14.5, -35.8, 107], [-7.3, -36, 112], [6.7, -36.4, 112], [13.9, -36.5, 107]];

export function familia(f: Front): void {
  const back = f.side(2);
  for (const [u, w, H] of NATIVITY_TOWERS) bells(f, u, w, H, OLD, OLD2, false);
  for (const [u, w, H] of PASSION_TOWERS) bells(f, u, w, H, NEW, WARM, true);
  // Jesus Christ, 172.5 m: twelve rings of panels and the four-armed cross in white glazed ceramic.
  panels(f, 0, 0, 58, 148, along([[58, 9.6], [90, 9.2], [115, 8], [135, 6.5], [148, 5.2]]), 8, 7.5, NEW, GLASS); spun(f, 0, 0, 148, 156, along([[148, 5.2], [152, 4.4], [153.5, 2.6], [156, 1.6]]), 16, 5, () => [PALE, 0]);
  { const arm = (g: Front): void => { g.block(-1.1, 1.1, 162.2, 164.8, 0, 4.9, WHITE); g.block(-1.9, 1.9, 161.5, 165.5, 4.9, 6.75, WHITE); g.flat(-1.1, 1.1, 162.3, 164.7, 6.8, "9fc4d6"); }; for (let i = 0; i < 4; i++) arm(f.side(i)); f.body(0, 0, [[2, 155.4], [1.15, 157.5], [1.3, 161.4], [2.2, 161.8], [2.2, 165.2], [1.25, 165.6], [1.2, 168], [2.3, 169.6], [2.3, 171.8], [1.6, 172.5], [0, 172.5]], WHITE, 8); }
  // The four evangelists, 135 m, each with his winged figure.
  for (const [u, w, c] of [[10.9, 11, "ox"], [-10.8, 10.9, "eagle"], [11, -10.8, "lion"], [-10.6, -11, "man"]] as [number, number, string][]) {
    panels(f, u, w, 52, 124, along([[52, 4.3], [85, 3.8], [108, 2.9], [124, 1.7]]), 6, 6, NEW, GLASS); f.body(u, w, [[1.7, 124], [2.1, 125], [1.5, 126], [0.9, 127.4], [1.1, 127.8], [0, 128]], WHITE, 10);
    const g = f.shift(u); g.body(0, w, c === "man" || c === "eagle" ? [[0.9, 127.6], [1.1, 129.4], [1, 131.4], [0.5, 132.2], [0.6, 133], [0, 133.6]] : [[1.2, 127.6], [1.5, 129.4], [1.3, 131], [0.8, 131.8], [0.9, 132.8], [0, 133.6]], WHITE, 8);
    for (const q of [turned(f, u, w, 0), turned(f, u, w, 180)]) for (const s of [-1, 1]) q.tri(s > 0 ? [[0.5, 129.5], [3.4, 131.5], [2.9, 135], [0.5, 131.6]] : [[-0.5, 131.6], [-2.9, 135], [-3.4, 131.5], [-0.5, 129.5]], 0.1, WHITE);
  }
  // Mary, 138 m: a crown of stars and the great star of twelve points.
  panels(f, 23.3, -0.1, 34, 118, along([[34, 8.8], [60, 8.3], [90, 6.4], [110, 3.6], [118, 2.4]]), 10, 6, NEW, GLASS); spun(f, 23.3, -0.1, 118, 131, along([[118, 2.4], [120, 3], [121, 2], [131, 0.7]]), 12, 9, (a, y) => [y < 121 ? WHITE : Math.floor(a * 6 + y / 3) % 2 ? "7fb0cf" : WHITE, 0]);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; f.body(23.3 + Math.sin(a) * 2.9, -0.1 + Math.cos(a) * 2.9, [[0.14, 120], [0.1, 122.4], [0.34, 122.9], [0, 123.4]], GOLD, 5); }
  for (let j = 0; j < 3; j++) { const q = turned(f, 23.3, -0.1, j * 60); for (const g of [q, q.side(2)]) for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.785 * (j % 2), s = Math.sin(a), c = Math.cos(a); g.tri([[s * 3.75, 134.2 + c * 3.75], [c * 0.7, 134.2 - s * 0.7], [-c * 0.7, 134.2 + s * 0.7]], 0.15, "eef3f6"); } } f.body(23.3, -0.1, [[0, 133], [1.1, 134.2], [0, 135.4]], "f7fafb", 8);

  // The crossing and the transept rise between them.
  f.block(-15, 15, 0, 46, -31, 31, NEW); roof(turned(f, 0, 0, 90), -31, 31, 15, 46, 57, WARM); f.block(-15.6, 15.6, 45, 46.3, -31.3, 31.3, PALE); f.block(-12.5, 12.5, 46, 61, -12.5, 12.5, NEW); f.block(-9.6, 9.6, 60, 62, -9.6, 9.6, PALE);
  for (const q of [f.side(1), f.side(3)]) for (const x of [-19.3, 19.3]) for (const [a, b] of [[4, 21], [24, 43]]) bay(q, x, 3.6, 15, a, b, 0, NEW, false);
  // The nave: five aisles, two rows of tall windows, gables with fruit in coloured glass.
  f.block(-53.5, -15, 0, 32, -23.2, 23.2, NEW); f.block(-53.5, -15, 32, 47, -11.5, 11.5, NEW); roof(f, -53.5, -12, 11.5, 47, 58, WARM); roof(f, -53.5, -15, 23.2, 31.9, 37, WARM);
  for (const [q, s] of [[f, 1], [back, -1]] as [Front, number][]) for (let i = 0; i < 5; i++) { const x = s * (-18.9 - i * 7.6); bay(q, x, 3.8, 23.2, 2, 29, i + (s > 0 ? 0 : 2)); bay(q, x, 3.8, 11.5, 36, 46, i + 1); }
  // The end toward Carrer de Mallorca waits for its façade: a plain wall with its arches.
  { const g = f.side(3), e = f.side(1), q = ((): Front => { const p = g.at(0, 0, 50), o = f.at(-50, 0, 0); return Math.hypot(p[0] - o[0], p[2] - o[2]) < 1 ? g : e; })(); q.hole(0, 11, 0.4, 26, 53.6, [PALE, WARM, K], 1.2, 0.1); q.rose(0, 37, 4.6, 53.7, PALE, GLASS, 16); for (const x of [-7.6, 7.6, -17.3, 17.3]) { q.hole(x, 5, 0.4, 16, 53.6, [PALE, K], 1.2, 0.14); q.hole(x, 4, 19, 29, 53.6, [PALE, GLASS], 1.2, 0.14); } q.gable(0, 24, 47, 12, 53.7, NEW); }
  // The apse: seven chapels in a half round, with the plants of the fields on their pinnacles.
  for (let i = 0; i < 7; i++) { const p = turned(f, 20, 0, -90 + (i - 3) * (180 / 7)), t = p.at(0, 0, 30), o = f.at(50, 0, 0), c = f.at(20, 0, 0), ok = (t[0] - c[0]) * (o[0] - c[0]) + (t[2] - c[2]) * (o[2] - c[2]) > 0, g = ok ? p : p.side(2), h = 4.95; g.flat(-h, h, 0, 31, 21.5, OLD); bay(g, 0, h, 21.5, 2, 29, i, OLD, false); g.body(0, 21.5, [[0.5, 35], [0.4, 37], [0.9, 38], [0.7, 39.5], [0, 42]], GREEN, 7); g.body(h, 21.4, [[0.9, 0], [0.8, 29], [0.9, 30], [0.5, 34], [0.8, 35], [0, 38]], OLD2, 8); const k = linear(WARM), v = [[-h, 31, 21.5], [h, 31, 21.5], [1.9, 44, 8.3], [-1.9, 44, 8.3]].map(([x, y, w]) => { const s = g.at(x, y, w); return g.sink.v(s[0], s[1], s[2], [g.N[0] * 0.7, 0.71, g.N[2] * 0.7], 2, k[0], k[1], k[2]); }); g.sink.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); }
  f.block(36.6, 51, 0, 20, -38.5, -20.5, NEW); for (const s of [1]) { spun(f, 43.5, -29 * s, 20, 40, along([[20, 8.4], [28, 7.6], [36, 3.4], [40, 0.4]]), 12, 8, (a) => [Math.floor(a * 12) % 2 ? WARM : NEW, 0]); }
  nativity(f); passion(back);
  // Cloister walls between the fronts and the corners.
  f.block(-46.3, -18, 0, 12, -40, -32.6, NEW); back.row(4, 21.5, 43, (x) => back.hole(x, 4, 2, 10, 40.04, [PALE, GLASS], 1.3, 0.14)); back.row(5, 18, 46, (x) => back.gable(x, 6.6, 12, 3.4, 40.1, NEW));
}
/** The Nativity front: three porches for Hope, Charity and Faith under stone that seems to drip, and the cypress with its doves. */
function nativity(f: Front): void {
  const W = 38;
  f.block(-19.5, 19.5, 0, 24, 30, W - 1, OLD);
  const porch = (x: number, half: number, door: number, top: number, n: number): void => {
    for (let i = 0; i < n; i++) { const k = 1 - i * (0.62 / n), a = half * k, y = top * (0.4 + 0.6 * k); f.tri([[x - a, 0], [x + a, 0], [x + a * 0.96, y * 0.45], [x + a * 0.62, y * 0.74], [x + a * 0.24, y * 0.93], [x, y], [x - a * 0.24, y * 0.93], [x - a * 0.62, y * 0.74], [x - a * 0.96, y * 0.45]], W - 0.9 + i * 0.5, i % 2 ? OLD2 : OLD);}
    const o = W - 0.9 + n * 0.5; f.hole(x, door, 0, door * 1.75, o, [OLD, OLD2, "4c5b42", K], 1.25, 0.12); f.block(x - 0.16, x + 0.16, 0, door * 1.2, o, o + 0.25, OLD);
    // Carved leaves, birds and stars all over the porch.
    for (let i = 0; i < half * 34; i++) { const a = hash(i, x) * 2 - 1, y = 3 + hash(i + 7, x) * top * 0.86, lim = y < top * 0.45 ? 0.95 : 0.95 * Math.pow((top * 1.02 - y) / (top * 0.57), 0.8); if (Math.abs(a) > lim || Math.abs(a * half) < door * 0.55 && y < door * 1.8) continue; const s = 0.18 + hash(i + 3, x) * 0.32; f.body(x + a * half, W - 0.9 + Math.min(n - 1, Math.floor((1 - Math.max(Math.abs(a), (y / top - 0.35) / 0.66)) / (0.62 / n))) * 0.5, [[0, y - s * 1.6], [s, y], [s * 0.5, y + s * 1.2], [0, y + s * 2]], hash(i, 9) > 0.86 ? PALE : hash(i, 9) > 0.4 ? WARM : OLD2, 6); }
  };
  porch(-12.6, 5.6, 3.6, 27, 4); porch(12.6, 5.6, 3.6, 27, 4); porch(0, 7.4, 5.4, 43, 5);
  // Palm columns on a tortoise and a turtle.
  for (const s of [-1, 1]) { f.column(s * 6.7, W + 2.2, 0.9, 15, 0.62, OLD, 12); f.body(s * 6.7, W + 2.2, [[1.5, 0], [1.6, 0.45], [1, 0.95], [0, 1.05]], OLD2, 10); f.body(s * 6.7, W + 2.2, [[0.7, 14.6], [1.7, 15.6], [1.5, 16.2], [0, 16.6]], PALE, 9); f.statue(s * 6.7, 16.4, W + 2.2, 3, PALE); }
  // Holy Family, magi, shepherds and angels, all in long robes.
  for (const s of [-1, 1]) { f.statue(s * 1.1, 10.1, W + 2.1, 2, PALE); f.statue(s * 3.9, 9.4, W + 2, 2, PALE); f.statue(s * 5, 8.8, W + 1.9, 1.9, PALE); f.statue(s * 2.9, 17.4, W + 1.4, 2, PALE); f.statue(s * 4.3, 16.4, W + 1.4, 2, PALE); f.statue(s * 12, 8, W + 1.3, 1.9, PALE); f.statue(s * 13.4, 8, W + 1.3, 1.9, PALE); f.statue(s * 12.6, 13, W + 1, 2.2, PALE); }
  f.block(-2.2, 2.2, 9.6, 10.1, W + 1, W + 2.6, OLD); { const p: [number, number][] = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 0.7 : 2; return [Math.sin(a) * r, 15 - Math.cos(a) * r]; }); p.forEach((a, i) => f.tri([[0, 15], a, p[(i + 1) % 16]], W + 1.95, PALE)); } f.block(-0.2, 0.2, 17, 22, W + 1.6, W + 2, PALE); f.hole(0, 2.8, 23, 30, W + 1.6, [PALE, GLASS], 1.3, 0.2);
  // The cypress, the tree of life.
  f.body(0, W - 1, [[1.3, 38], [1.5, 40], [1.2, 42], [2.1, 43], [2.3, 46], [1.9, 50], [1.2, 54], [0.3, 57.5]], GREEN, 12); for (let i = 0; i < 22; i++) { const y = 43.5 + hash(i, 1) * 10, a = hash(i, 2) * Math.PI * 2, r = 2.3 - (y - 43.5) * 0.12; f.body(Math.sin(a) * r, W - 1 + Math.cos(a) * r, [[0, y], [0.3, y + 0.25], [0, y + 0.7]], WHITE, 5); } f.block(-0.18, 0.18, 57, 60.4, W - 1.2, W - 0.8, RED); f.block(-1.2, 1.2, 59.4, 59.9, W - 1.2, W - 0.8, RED); f.body(0, W - 1, [[0, 60.3], [0.5, 60.8], [0, 61.3]], WHITE, 6);
  for (const s of [-1, 1]) f.body(s * 12.6, W - 1.5, [[1.5, 25], [0.9, 29], [1.1, 30], [0, 36]], OLD, 8); for (const y of [26, 33]) f.block(-5, 5, y + 6, y + 6.8, W - 4.4, W - 3, OLD);
}
/** The Passion front, bare as bone: six leaning columns under a porch, and above it the gallery of eighteen small ones with the cross. */
function passion(f: Front): void {
  f.block(-19, 19, 0, 30, 30, 36.5, NEW); const beam = (x0: number, y0: number, w0: number, x1: number, y1: number, w1: number, r0: number, r1: number, c: string, n = 7): void => { const k = linear(c), ring = (t: number, r: number): { p: V; N: V }[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, o = f.at(0, 0, 0), d = f.at(Math.cos(a), 0, Math.sin(a)); return { p: f.at(x0 + (x1 - x0) * t + Math.cos(a) * r, y0 + (y1 - y0) * t, w0 + (w1 - w0) * t + Math.sin(a) * r), N: [d[0] - o[0], 0, d[2] - o[2]] as V }; }); const S = [[0, r0 * 1.2], [0.12, r0], [0.55, (r0 + r1) * 0.44], [0.9, r1], [1, r1 * 1.3]].map(([t, r]) => ring(t, r)); for (let j = 0; j + 1 < S.length; j++) for (let i = 0; i < n; i++) { const a = S[j][i], b = S[j][(i + 1) % n], d = S[j + 1][(i + 1) % n], e = S[j + 1][i], v = [a, b, d, e].map(({ p, N }) => f.sink.v(p[0], p[1], p[2], N, 2, k[0], k[1], k[2])); f.sink.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); } };
  // Feet where the map has them.
  for (const [x, w] of [[9.5, 49.9], [-8.5, 50.1], [17.1, 48.2], [-16, 48.3], [22.6, 45], [-21.9, 45.5]]) beam(x, 0, w, x * 0.72, 19.5, 40.5, 1.25, 0.95, PALE, 9);
  const k = linear(NEW), slab = (x: number, s: number): void => { const v = [[0, 23.5, 43.5], [x, 18.6, 43], [x, 20, 36], [0, 25.5, 36]].map(([a, y, w]) => { const p = f.at(a, y, w); return [f.sink.v(p[0], p[1], p[2], [f.N[0] * 0.3, 0.95, f.N[2] * 0.3], 2, k[0], k[1], k[2]), f.sink.v(p[0], p[1] - 0.9, p[2], [0, -1, 0], 2, k[0] * 0.7, k[1] * 0.7, k[2] * 0.7)]; }), [a, b, c, d] = v; if (s > 0) f.sink.idx.push(a[0], b[0], c[0], a[0], c[0], d[0], a[1], c[1], b[1], a[1], d[1], c[1]); else f.sink.idx.push(a[0], c[0], b[0], a[0], d[0], c[0], a[1], b[1], c[1], a[1], c[1], d[1]); f.tri(s > 0 ? [[0, 22.6], [x, 17.7], [x, 18.6], [0, 23.5]] : [[0, 23.5], [x, 18.6], [x, 17.7], [0, 22.6]], 43.3, PALE); };
  slab(18, 1); slab(-18, -1);
  f.hole(0, 7, 0, 10.5, 36.55, [PALE, WARM, "5b4a36"], 1.1, 0.12); f.block(-0.2, 0.2, 0, 7.5, 36.5, 36.95, PALE); for (const x of [-10.5, 10.5]) f.hole(x, 4, 0, 7, 36.55, [PALE, "5b4a36"], 1, 0.14); f.row(3, -4.6, 4.6, (x) => f.hole(x, 2.2, 12, 17, 36.55, [PALE, GLASS], 1.2, 0.16));
  // Gaunt figures on their ledges, in robes, following the story from the Last Supper to the burial.
  for (const [x, y] of [[-12.5, 7.6], [-11.2, 7.6], [-9.6, 7.6], [-2.4, 0.4], [9.2, 7.6], [10.6, 7.6], [12.2, 7.6], [-9, 12.4], [-6.6, 12.4], [7, 12.4], [9.4, 12.4], [-1.8, 18.6], [1.8, 18.6]]) { f.statue(x, y, 37.4, 2.4, PALE); if (y > 1) f.block(x - 0.9, x + 0.9, y - 0.3, y, 36.4, 38.2, NEW); }
  // The upper gallery.
  f.block(-15, 15, 24, 25.5, 32, 38.5, NEW); for (let i = 0; i < 18; i++) { const s = i < 9 ? -1 : 1, n = i % 9, x = s * (1.1 + n * 1.55); beam(x, 25.5 - n * 0.05, 38, x * 0.97, 39.5 - n * 1.35, 38, 0.42, 0.34, PALE, 6); }
  for (const s of [-1, 1]) f.tri(s > 0 ? [[0, 39.8], [14.6, 27.6], [14.6, 29], [0, 41.6]] : [[0, 41.6], [-14.6, 29], [-14.6, 27.6], [0, 39.8]], 38.5, NEW); f.block(-0.35, 0.35, 41, 48.5, 37.4, 38.1, PALE); f.block(-2, 2, 45.4, 46.1, 37.4, 38.1, PALE);
  f.hole(0, 9, 26, 38, 36.6, [WARM, GLASS], 1.3, 0.1);
}
export const FAMILIA_STOPS = (): Stop[] => { const box = (a: number, b: number, c: number, d: number, t: number): Stop[] => [[a, c, b, c, 0.2, t], [a, d, b, d, 0.2, t], [a, c, a, d, 0.2, t], [b, c, b, d, 0.2, t]]; return [...box(-53.5, -15, -23.2, 23.2, 32), ...box(-19.5, 19.5, -37, 38.5, 46), ...box(15, 41, -18, 18, 31), ...box(-46.3, -18, -40, -32.6, 12), ...box(36.6, 51, -38.5, -20.5, 20), ...[[-9.5, -49.9], [8.5, -50.1], [-17.1, -48.2], [16, -48.3], [-22.6, -45], [21.9, -45.5]].map(([u, w]): Stop => [u - 0.6, w, u + 0.6, w, 0.7, 6])]; };
