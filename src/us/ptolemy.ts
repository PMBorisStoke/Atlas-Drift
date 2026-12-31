import { brick3, engrave, type Put } from "./carve";
import type { Front } from "./fronts";
import type { Stop } from "./fronts3";
import { cornice, face, falcon, obelisk, papyrus, tower, wall, type P2, type Wound } from "./nile";
import { linear, type Sink, type V } from "./sculpt";

/** Edfu and Philae, the great temples of the Ptolemies. Walls after the mapped outlines, heights and widths of the gateways from published descriptions, single columns placed by their published numbers.
 *  Carvings: Lepsius, Denkmaeler, division IV. Philae's second gateway bears its own two pictures (plates 51 and 52), Trajan's kiosk its own (84); the smiting king on the first gateways is from Philae's great temple (74). */
const SAND = linear("cbab7c"), PALE = linear("d2b78b"), WALL = linear("c4a478"), GREY = linear("66605a"), ROSE = linear("b08a72"), NIGHT = linear("2c241b");
export type Art = [string, number, number, number]; // name, foot, head, width over height
type Pic = [string, number, number, number, number];
/** Draws when there is a sink, and always remembers what one bumps into. Everything is in the frame of `place`: u right, y up, w toward the visitor. */
export class Site {
  stops: Stop[] = [];
  /** what the walls are of: courses of stone, or living rock */ mat = 3;
  constructor(readonly m: Sink | null, readonly out: Put) {}
  /** A part of the site at `o`, turned by `turn` degrees counter to the clock's hands seen from above. */
  at(o: P2, turn: number): Part { const a = (turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), flat = (u: number, w: number): P2 => [o[0] + u * c + w * s, o[1] - u * s + w * c]; return new Part(this, (p) => { const [u, w] = flat(p[0], p[2]); return this.out([u, p[1], w]); }, flat); }
}
export class Part {
  constructor(readonly s: Site, readonly put: Put, readonly flat: (u: number, w: number) => P2) {}
  stop(a: P2, b: P2, half: number, top: number): void { this.s.stops.push([...this.flat(...a), ...this.flat(...b), half, top] as unknown as Stop); }
  wall(a: P2, b: P2, t: number, h: number, left?: Art | null, right?: Art | null, c = WALL, y = 0): void { if (this.s.m) wall(this.s.m, this.put, a, b, t, y, h, c, left ?? undefined, right ?? undefined, this.s.mat); if (y < 2) { // in rock the doors are narrow: the rounded ends stay within the wall
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = this.s.mat === 2 ? Math.min(0.49, t / 2 / l) : 0; this.stop([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], [b[0] - (b[0] - a[0]) * k, b[1] - (b[1] - a[1]) * k], t / 2, h); } }
  col(at: P2, h: number, r: number, wound: Wound[] = [], kind: "flower" | "bud" = "flower", c = SAND): void { if (this.s.m) papyrus(this.s.m, this.put, at, 0, h, r, c, kind, wound); this.stop(at, [at[0] + 0.05, at[1]], r * 1.1, h); }
  box(u0: number, u1: number, y0: number, y1: number, w0: number, w1: number, c = WALL): void { if (this.s.m) brick3(this.s.m, this.put, [(u0 + u1) / 2, (y0 + y1) / 2, (w0 + w1) / 2], [Math.abs(u1 - u0) / 2, (y1 - y0) / 2, Math.abs(w1 - w0) / 2], c); }
  beam(a: P2, b: P2, y: number, h: number, t: number, c = SAND): void { if (!this.s.m) return; const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k: P2 = [((b[1] - a[1]) / l) * t * 0.5, (-(b[0] - a[0]) / l) * t * 0.5], P = (e: number, s: number, Y: number): V => { const q = e ? b : a; return [q[0] + k[0] * s, y + Y, q[1] + k[1] * s]; }; const m = this.s.m; for (const q of [[P(1, 1, 0), P(0, 1, 0), P(0, 1, h), P(1, 1, h)], [P(0, -1, 0), P(1, -1, 0), P(1, -1, h), P(0, -1, h)], [P(0, 1, 0), P(0, -1, 0), P(0, -1, h), P(0, 1, h)], [P(1, -1, 0), P(1, 1, 0), P(1, 1, h), P(1, -1, h)], [P(0, 1, h), P(0, -1, h), P(1, -1, h), P(1, 1, h)], [P(0, -1, 0), P(0, 1, 0), P(1, 1, 0), P(1, -1, 0)]]) face(m, this.put, q, c, 2); }
  band(a: P2, b: P2, y: number, h: number, name = "ph-band", wide = 24.3): void { if (!this.s.m) return; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); engrave(this.s.m, this.put, name, [y + h, y].map((v) => [a, b].map((q): V => [q[0], v, q[1]])), [0, 0, l / (h * wide), 1]); }
  pic(name: string, a: P2, b: P2, y0: number, y1: number, box?: [number, number, number, number]): void { if (this.s.m) engrave(this.s.m, this.put, name, [y1, y0].map((v) => [a, b].map((q): V => [q[0], v, q[1]])), box); }
  hollow(a: P2, b: P2, y: number, h: number, c = PALE): void { if (this.s.m) cornice(this.s.m, this.put, a, b, y, h, c); }
  tower(u0: number, u1: number, w: number, deep: number, h: number, art: Pic[], masts: number[], rear: Pic[] = [], c = SAND, top = true): void {
    const k = h * 0.075; if (this.s.m) { tower(this.s.m, this.put, u0, u1, w, deep, 0, h, c, art, masts, rear); if (top) { const a = u0 + k * 0.55, b = u1 - k * 0.55, q = h * 0.055; this.hollow([a, w - k], [b, w - k], h, q); this.hollow([b, w - deep + k], [a, w - deep + k], h, q); this.hollow([b, w - k], [b, w - deep + k], h, q); this.hollow([a, w - deep + k], [a, w - k], h, q); this.box(a, b, h, h + q * 0.99, w - k, w - deep + k, PALE); } }
    this.stop([u0 + deep / 2, w - deep / 2], [u1 - deep / 2, w - deep / 2], deep / 2, h);
  }
  /** A gate between two piers under a lintel with a hollow cornice and the winged sun. */
  gate(w: number, deep: number, wide: number, h: number, pier: number, art?: Art, c = WALL): void {
    for (const s of [-1, 1]) { const u = s * (wide / 2 + pier / 2); this.wall([u, w], [u, w - deep], pier, h, art, art, c); }
    const W = wide / 2 + pier, y = h - wide * 0.42; this.box(-wide / 2, wide / 2, y, h, w, w - deep, c); this.hollow([-W, w], [W, w], h, h * 0.09); this.hollow([W, w - deep], [-W, w - deep], h, h * 0.09); this.box(-W, W, h, h * 1.09, w, w - deep, c);
    this.pic("ph-screen", [-W * 0.96, w + h * 0.02], [W * 0.96, w + h * 0.02], h * 1.005, h * 1.08, [0, 0.045, 1, 0.165]); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) this.pic("ph-west", [s > 0 ? wide / 2 + 0.1 : -W + 0.1, w + 0.03], [s > 0 ? W - 0.1 : -wide / 2 - 0.1, w + 0.03], y * (0.12 + i * 0.29), y * (0.12 + i * 0.29) + (pier - 0.2) * 1.42, i % 2 ? [0, 0, 0.5, 1] : [0.5, 0, 1, 1]);
  }
  /** Low walls between columns, each finished like a small shrine. */
  screen(a: P2, b: P2, h: number): void { this.wall(a, b, 0.7, h, null, null, SAND); const l = Math.hypot(b[0] - a[0], b[1] - a[1]), d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], k: P2 = [d[1] * 0.38, -d[0] * 0.38]; for (const s of [1, -1]) { const p: P2 = [a[0] + k[0] * s, a[1] + k[1] * s], q: P2 = [b[0] + k[0] * s, b[1] + k[1] * s]; this.pic("ph-screen", s > 0 ? q : p, s > 0 ? p : q, 0, h, [0, 0, 1, 1]); } }
}
const FOUR: Art = ["ph-four", 1, 9.6, 0.79], WEST: Art = ["ph-west", 1.1, 4.4, 1.407], HALL: Art = ["ed-hall", 1.2, 4.2, 3.17], TEXT: Art = ["ed-text", 1.3, 5.2, 3.28], SMITE: Art = ["ph-smite", 1, 5, 2.635];
const rings = (h: number, r: number, i: number): Wound[] => { const g = (i * 5) % 7 / 7, c = Math.PI * 2 * r, a = h * 0.3, t = h * 0.17, n = Math.max(1, Math.round(c / (t * 1.407))); return [["ph-west", a, a + (c / n) / 1.407, n, g], ["ph-band", h * 0.265, h * 0.293, c / (h * 0.028 * 24.3), g], ["ph-band", a + (c / n) / 1.407 + 0.1, a + (c / n) / 1.407 + 0.1 + h * 0.028, c / (h * 0.028 * 24.3), g]]; };

function edfuSite(s: Site): Site {
  const p = s.at([0, 0], 0), H = 34;
  // Gateway, 36 m high: the king strikes his enemies before Horus and Hathor, and offers to the gods in two rows above.
  for (const q of [-1, 1]) { const u0 = q < 0 ? -36.5 : 3.1, u1 = q < 0 ? -3.1 : 36.5, a = Math.min(u0, u1); p.tower(u0, u1, 0, 11.3, H, [["ph-smite", a + 1.4, a + 32, 2.6, 14.2], ["ed-front", a + 2.6, a + 16.6, 16, 22.6], ["ed-front", a + 16.8, a + 30.8, 16, 22.6], ["ed-front", a + 3.4, a + 16.6, 24, 30.3], ["ed-front", a + 16.8, a + 30, 24, 30.3], ["ph-band", a + 1.2, a + 32.2, 1.1, 2.2]], [q * 11, q * 24], [["ed-back", a + 3, a + 16.5, 11, 24], ["ed-back", a + 17, a + 30.5, 11, 24]]); }
  p.gate(0.4, 11.8, 5.4, 16.5, 2.3, FOUR);
  // The court: 32 columns on three sides under a stone roof, inside the wall that goes round the whole temple.
  const W = 22.7, roof = 9.5; let i = 0;
  for (const q of [-1, 1]) {
    p.wall([q * W, -11], [q * W, -139.5], 2.2, 11, q < 0 ? FOUR : TEXT, q < 0 ? TEXT : FOUR);
    for (let k = 0; k < 11; k++) p.col([q * 18.2, -17.3 - k * 3.95], roof - 0.9, 0.82, rings(8.6, 0.82, i++));
    for (let k = 0; k < 5; k++) p.col([q * (4.4 + k * 3.45), -17.3], roof - 0.9, 0.82, rings(8.6, 0.82, i++));
    p.beam([q * 18.2, -16.4], [q * 18.2, -58.6], roof - 0.9, 1.2, 1.5); p.beam([q * 3.5, -17.3], [q * 19, -17.3], roof - 0.9, 1.2, 1.5); p.box(q * 17.5, q * W, roof + 0.3, roof + 0.9, -11, -59, PALE); p.box(q * 3.4, q * 17.5, roof + 0.3, roof + 0.9, -11, -18.1, PALE);
    p.band(q < 0 ? [-17.43, -18] : [17.43, -58], q < 0 ? [-17.43, -58] : [17.43, -18], roof - 0.75, 0.9);
    if (s.m) for (const [u, w, h] of [[8.4, 5.5, 3.2], [4.6, -58.2, 3]]) falcon(s.m, (v) => p.put([q * u + v[0], v[1], w + v[2]]), h, GREY);
    p.stop([q * 8.4, 5], [q * 8.4, 6], 0.7, 3); p.stop([q * 4.6, -58.7], [q * 4.6, -57.7], 0.65, 3);
  }
  p.wall([-W - 1.1, -139.5], [W + 1.1, -139.5], 2.2, 11, FOUR, TEXT);
  // The porch: six columns in front with walls between them, two rows more inside, roofed.
  const F = -61.6, B = -79.8, P = 19, h = 14.6; for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) { const u = [-14.6, -9.4, -4.3, 4.3, 9.4, 14.6][k]; p.col([u, F - r * 5.7], h - 1.4, 1.12, rings(13.2, 1.12, i++)); }
  for (const q of [-1, 1]) { p.wall([q * (P - 0.9), F + 1], [q * (P - 0.9), B], 2.2, h, q < 0 ? FOUR : HALL, q < 0 ? HALL : FOUR, SAND); for (const [a, b] of [[5.3, 8.5], [10.3, 13.7], [15.5, 17.2]]) p.screen(q < 0 ? [-b, F] : [a, F], q < 0 ? [-a, F] : [b, F], 5.6); p.wall(q < 0 ? [-3.2, F + 0.2] : [2.3, F + 0.2], q < 0 ? [-2.3, F + 0.2] : [3.2, F + 0.2], 1.5, 6.6, WEST, WEST, SAND); for (let r = 0; r < 3; r++) p.beam([q * 3.2, F - r * 5.7], [q * 17.4, F - r * 5.7], h - 1.4, 1.4, 1.7); }
  p.beam([-4.3, F], [4.3, F], h - 1.4, 1.4, 1.7); p.band([-17, F + 0.88], [17, F + 0.88], h - 1.2, 1); p.box(-P, P, h, h + 0.5, F + 1.1, B, PALE); p.hollow([-P, F + 1.1], [P, F + 1.1], h, 1.5); p.hollow([P, F + 1.1], [P, B], h, 1.5); p.hollow([-P, B], [-P, F + 1.1], h, 1.5);
  p.wall([-P, B], [-2.2, B], 2.2, h, HALL, HALL); p.wall([2.2, B], [P, B], 2.2, h, HALL, HALL); p.box(-2.2, 2.2, 7.4, h, B - 1.1, B + 1.1); p.pic("ph-screen", [-2.1, B + 1.13], [2.1, B + 1.13], 7.5, 8.5, [0, 0.045, 1, 0.165]);
  // Behind it the house of the god: a hall of twelve columns, rooms for offerings, and the shrine of one block of dark granite.
  const n = 10.4, N = 16.2, E = -133.6; for (const q of [-1, 1]) { p.wall([q * N, B], [q * N, E], 1.9, n, q < 0 ? FOUR : HALL, q < 0 ? HALL : FOUR); for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) p.col([q * (3.8 + k * 4.1), -85 - r * 5.2], n - 1, 0.9, rings(9.4, 0.9, i++)); for (let r = 0; r < 2; r++) p.beam([q * 1.6, -85 - r * 5.2], [q * 15.4, -85 - r * 5.2], n - 1, 1, 1.4); for (const w of [-94.5, -101.5, -107]) { p.wall([q < 0 ? -N : 1.5, w], [q < 0 ? -1.5 : N, w], 1.5, n, WEST, WEST); } p.wall([q * 4.2, -109.5], [q * 4.2, -121], 1.2, n - 2, WEST, WEST); p.wall([q * 10.4, -111], [q * 10.4, -129], 1, n, TEXT, WEST); }
  for (const w of [-94.5, -101.5, -107]) p.box(-1.5, 1.5, 5.4, n, w - 0.75, w + 0.75); p.wall([-N, E], [N, E], 1.9, n, FOUR, HALL); p.wall([-4.2, -121], [4.2, -121], 1.2, n - 2, WEST, WEST); p.box(-N - 0.9, N + 0.9, n, n + 0.6, B - 1, E - 0.9, PALE); for (const [a, b] of [[[N + 0.95, B], [N + 0.95, E - 0.95]], [[N + 0.95, E - 0.95], [-N - 0.95, E - 0.95]], [[-N - 0.95, E - 0.95], [-N - 0.95, B]]] as [P2, P2][]) p.hollow(a, b, n, 1.1);
  for (const [u0, u1, w0, w1] of [[-1.1, -0.75, -116, -118], [0.75, 1.1, -116, -118], [-0.75, 0.75, -117.6, -118]]) p.box(u0, u1, 0, 3.6, w0, w1, GREY); p.box(-1.2, 1.2, 3.6, 4.2, -115.9, -118.1, GREY); if (s.m) skinPyramid(p, [0, -117], 4.2, 1); p.stop([-0.1, -117.2], [0.1, -117.2], 1.1, 4);
  p.box(-0.6, 0.6, 0, 1.2, -113.6, -114.4, GREY); p.stop([0, -114], [0.05, -114], 0.7, 1.2);
  return s;
}
function skinPyramid(p: Part, o: P2, y: number, r: number): void { const q = ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as P2[]).map(([a, b]): V => [o[0] + a * r, y, o[1] + b * r]); for (let i = 0; i < 4; i++) face(p.s.m!, p.put, [q[i], q[(i + 1) % 4], [o[0] + 0.02, y + 0.8, o[1]], [o[0], y + 0.8, o[1]]], GREY, 2); }

function philaeSite(s: Site): Site {
  // Here u is east and w south of 24.0252 N 32.8843 E. Bearings of the walls are the mapped ones.
  const all = s.at([0, 0], 0), P2n = (e: number, n: number): P2 => [e, -n]; let i = 0;
  // Two long colonnades lead from the landing to the first gateway: 32 columns on the west before a wall with windows, 17 on the east, some never finished.
  { const a = P2n(-55.9, -78), b = P2n(-56.3, 14.5), c = 32; for (let k = 0; k < c; k++) all.col([a[0] + ((b[0] - a[0]) * k) / (c - 1), a[1] + ((b[1] - a[1]) * k) / (c - 1)], 5.4, 0.4, rings(5.4, 0.4, i++)); all.beam([a[0], a[1] + 0.8], [b[0], b[1] - 0.8], 5.4, 0.9, 0.9); all.band([-55.42, 78.5], [-55.82, -14.8], 5.5, 0.65); const w0 = P2n(-60.6, -78.6), w1 = P2n(-62.2, 15); all.wall(w0, w1, 0.8, 6.3, WEST, WEST); const y = 6.3; for (let k = 0; k < 12; k++) { const t = (k + 0.5) / 12, u = -60.6 - 1.6 * t, w = 78.6 - 93.6 * t; if (s.m) face(s.m, all.put, [[u + 0.44, 4.6, w + 0.6], [u + 0.44, 4.6, w - 0.6], [u + 0.44, 5.7, w - 0.6], [u + 0.44, 5.7, w + 0.6]], NIGHT, 2); } if (s.m) face(s.m, all.put, [[-60.2, y, 79], [-55.4, y, 79], [-55.8, y, -15.2], [-61.8, y, -15.2]], PALE, 2); if (s.m) face(s.m, all.put, [[-55.4, y - 0.02, 79], [-60.2, y - 0.02, 79], [-61.8, y - 0.02, -15.2], [-55.8, y - 0.02, -15.2]], PALE, 2); all.hollow([-55.45, 79], [-55.85, -15.2], 6.3, 0.7); }
  { const a = P2n(-39.6, -54.6), b = P2n(-36.4, -8), c = 17; for (let k = 0; k < c; k++) all.col([a[0] + ((b[0] - a[0]) * k) / (c - 1), a[1] + ((b[1] - a[1]) * k) / (c - 1)], 5.4, 0.42, k > 9 ? [] : [], k > 10 ? "bud" : "flower"); all.beam([a[0], a[1] + 0.8], [b[0], b[1] - 0.8], 5.4, 0.8, 0.9); all.wall(P2n(-34.4, -56), P2n(-31.4, -9), 0.9, 6.2); }
  // First gateway, 45.5 m wide and 18 m high. Two granite lions lie before it.
  const g1 = s.at(P2n(-33.7, 8.9), -15.8), g2 = s.at(P2n(-24.7, 37.8), -31.3);
  for (const q of [-1, 1]) { const a = q < 0 ? -22.75 : 3, b = q < 0 ? -3 : 22.75; g1.tower(a, b, 0, 5.8, 17.2, [["ph-smite", a + 0.7, b - 0.7, 1.3, 8.3], ["ed-front", a + 1.3, a + 9.9, 9.6, 13.7], ["ed-front", b - 9.9, b - 1.3, 9.6, 13.7], ["ph-band", a + 0.7, b - 0.7, 14.6, 15.3]], [q * 9.5], [["ph-four", a + 2.4, a + 9.4, 4, 12.8], ["ph-four", b - 9.4, b - 2.4, 4, 12.8]]);
    if (s.m) lion(g1, [q * 4.6, 5.2]); g1.stop([q * 4.6, 4.2], [q * 4.6, 6.4], 0.6, 1.6); }
  g1.gate(0.5, 6.8, 3.6, 10.4, 1.2, WEST);
  // Between the gateways: the birth house with columns round it on the left, a colonnade before small rooms on the right.
  { const m = s.at(P2n(-40, 28), -16.2); for (let k = 0; k < 7; k++) for (const q of [-1, 1]) m.col([q * 4.5, 9.6 - k * 3.2], 5.6, 0.45, rings(5.6, 0.45, i++)); for (const q of [-1, 1]) { m.beam([q * 4.5, 10.4], [q * 4.5, -10.4], 5.6, 0.8, 0.9); m.wall([q * 2.6, 10], [q * 2.6, -10], 0.8, 5.6, WEST, WEST); for (let k = 0; k < 6; k++) m.screen(q < 0 ? [-4.5, 9 - k * 3.2] : [4.5, 7 - k * 3.2], q < 0 ? [-4.5, 7 - k * 3.2] : [4.5, 9 - k * 3.2], 2.3); m.hollow(q < 0 ? [-4.95, -10.6] : [4.95, 10.6], q < 0 ? [-4.95, 10.6] : [4.95, -10.6], 6.4, 0.8); } m.wall([-3, -10], [3, -10], 0.8, 5.6, WEST, WEST); m.wall([-3, 0], [-0.8, 0], 0.7, 5.6, WEST, WEST); m.wall([0.8, 0], [3, 0], 0.7, 5.6, WEST, WEST); m.box(-4.9, 4.9, 6.4, 6.9, -10.6, 10.6, PALE); m.hollow([4.95, -10.6], [-4.95, -10.6], 6.4, 0.8); m.hollow([-4.95, 10.6], [4.95, 10.6], 6.4, 0.8); }
  { const a = P2n(-14.4, 12.6), b = P2n(-10.6, 27.4); for (let k = 0; k < 10; k++) { const t = k / 9; all.col([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], 5.2, 0.4, rings(5.2, 0.4, i++)); } all.beam([a[0] - 0.2, a[1] + 0.8], [b[0] + 0.2, b[1] - 0.8], 5.2, 0.8, 0.9); all.wall(P2n(-10.8, 11), P2n(-6.6, 27), 1, 6, WEST, WEST); const y = 6; if (s.m) for (const f of [1, -1]) { const q: V[] = [[-15, y, -11.8], [-10.4, y, -11], [-6.2, y, -27.4], [-11, y, -28.4]]; face(s.m, all.put, f > 0 ? q : [...q].reverse(), PALE, 2); } }
  // Second gateway, 32 m wide and 12 m high, with the pictures drawn from its own two towers.
  for (const q of [-1, 1]) { const a = q < 0 ? -16 : 2.4, b = q < 0 ? -2.4 : 16; g2.tower(a, b, 0, 5, 12.1, [[q < 0 ? "ph-left" : "ph-right", a - 0.05, b + 0.05, 0, q < 0 ? 12.1 : 12.4]], [], [["ph-west", a + 1.4, a + 6.6, 2, 5.7], ["ph-west", b - 6.6, b - 1.4, 2, 5.7], ["ph-west", a + 1.6, a + 6.6, 6.6, 10.1], ["ph-west", b - 6.6, b - 1.6, 6.6, 10.1]]); }
  g2.gate(0.4, 5.6, 2.8, 7.3, 1, WEST);
  // Ten columns stand close behind it, then the rooms of Isis under their roof.
  const h = 7.6; for (const q of [-1, 1]) { g2.wall([q * 9.9, -4.5], [q * 9.9, -38.4], 1.4, h, q < 0 ? SMITE : WEST, q < 0 ? WEST : SMITE); for (const [u, w] of [[3.2, -9.2], [7, -9.2], [3.2, -13], [7, -13], [3.2, -16.8]]) g2.col([q * u, w], h - 0.8, 0.68, rings(h - 0.8, 0.68, i++)); for (const w of [-9.2, -13]) g2.beam([q * 1.9, w], [q * 9.4, w], h - 0.8, 0.8, 1.1); for (const w of [-19.4, -25, -30.5]) g2.wall([q < 0 ? -9.9 : 1.1, w], [q < 0 ? -1.1 : 9.9, w], 1.1, h, WEST, WEST); g2.wall([q * 4, -30.5], [q * 4, -38.4], 0.9, h, WEST, WEST); }
  for (const w of [-19.4, -25, -30.5]) g2.box(-1.1, 1.1, 3.6, h, w - 0.55, w + 0.55); g2.wall([-10.6, -38.4], [10.6, -38.4], 1.4, h, SMITE, WEST); g2.box(-10.6, 10.6, h, h + 0.5, -12.2, -39.1, PALE); for (const q of [-1, 1]) g2.box(q * 3, q * 10.6, h, h + 0.5, -4.6, -12.2, PALE); g2.box(-0.5, 0.5, 0, 1.2, -35, -36, GREY); g2.stop([0, -35.5], [0.05, -35.5], 0.6, 1.2); for (const [a, b] of [[[10.65, -5], [10.65, -39.15]], [[10.65, -39.15], [-10.65, -39.15]], [[-10.65, -39.15], [-10.65, -5]]] as [P2, P2][]) g2.hollow(a, b, h, 0.9);
  // Trajan's kiosk by the water: fourteen columns, walls between them, open to the sky.
  { const k = s.at(P2n(30.65, -9.7), 1.5), X = 9.1, Z = 6.3, H = 11.6; const at: P2[] = []; for (let j = 0; j < 5; j++) for (const q of [-1, 1]) at.push([-X + (j * X) / 2, q * Z]); for (const q of [-1, 1]) for (const z of [-2.1, 2.1]) at.push([q * X, z]); at.forEach((o) => k.col(o, H, 0.78, [], "flower", PALE));
    for (const q of [-1, 1]) { for (let j = 0; j < 4; j++) { const u = -X + (j * X) / 2; k.screen(q > 0 ? [u + 0.8, Z] : [u + X / 2 - 0.8, -Z], q > 0 ? [u + X / 2 - 0.8, Z] : [u + 0.8, -Z], 4.5); } for (const z of [-1, 1]) k.screen(q < 0 ? [-X, z > 0 ? 2.9 : -5.5] : [X, z > 0 ? 5.5 : -2.9], q < 0 ? [-X, z > 0 ? 5.5 : -2.9] : [X, z > 0 ? 2.9 : -5.5], 4.5); k.beam([-X - 0.8, q * Z], [X + 0.8, q * Z], H, 1.5, 1.5, PALE); k.beam([q * X, -Z], [q * X, Z], H, 1.5, 1.5, PALE); }
    for (const [a, b] of [[[-X - 0.8, Z + 0.8], [X + 0.8, Z + 0.8]], [[X + 0.8, Z + 0.8], [X + 0.8, -Z - 0.8]], [[X + 0.8, -Z - 0.8], [-X - 0.8, -Z - 0.8]], [[-X - 0.8, -Z - 0.8], [-X - 0.8, Z + 0.8]]] as [P2, P2][]) k.hollow(a, b, H + 1.5, 1.6, PALE); }
  // What is left of smaller temples: Arsenuphis by the colonnade, Harendotes, Augustus, and the gates of Hadrian and Diocletian.
  { const a = s.at(P2n(-31.4, -63.4), 18.2); a.wall([-8.2, 4.4], [-8.2, -4.4], 0.9, 2.2, null, null); a.wall([-8.2, -4.4], [8.2, -4.4], 0.9, 3, null, ["ph-west", 0.4, 2.7, 1.407]); a.wall([8.2, -4.4], [8.2, 4.4], 0.9, 1.6); for (let k = 0; k < 4; k++) a.col([-6 + k * 4, 3.4], [4.2, 1.6, 4.2, 2.4][k], 0.4, [], "bud"); }
  { const a = s.at(P2n(-30.6, 80.6), -31.3); for (const [p, q, t] of [[[-6.5, 6.5], [-6.5, -6.5], 0.9], [[6.5, 6.5], [6.5, -6.5], 0.6], [[-6.5, -6.5], [6.5, -6.5], 1.1]] as [P2, P2, number][]) a.wall(p, q, 1, t); }
  { const a = s.at(P2n(19.2, 108.7), 18.7); a.box(-17, 17, -1, 0.35, -5.2, 5.2, PALE); for (let k = 0; k < 4; k++) a.col([-14.5, 3.9 - k * 2.6], [1.2, 2.6, 0.9, 1.8][k], 0.42, [], "bud", ROSE); a.wall([-10, -4.6], [16, -4.6], 0.8, 1); a.wall([-10, 4.6], [16, 4.6], 0.8, 0.8); }
  { const a = s.at(P2n(-36.5, 59.8), -31); a.gate(3, 6, 2, 5.6, 1.6, WEST); }
  { const a = s.at(P2n(39.6, 125.5), 17.9); for (const q of [-1, 1]) { a.wall([q * 2.6, 3], [q * 2.6, -3], 1.6, 6.5, null, null, PALE); a.wall([q * 7, 3], [q * 7, -3], 1.6, 5, null, null, PALE); a.box(q * 3.4, q * 6.2, 4, 5, -2.8, 2.8, PALE); } a.box(-3.6, 3.6, 5.4, 7, -3.1, 3.1, PALE); }
  // The oldest building of the island, the kiosk of Nectanebo at the landing: slim columns with walls between them. Beside it, only footings.
  { const k = s.at(P2n(-56.1, -84.7), -8.8), X = 3.7, Z = 4.6; for (const q of [-1, 1]) { for (let j = 0; j < 5; j++) k.col([q * X, -Z + j * 2.3], 4.3, 0.3, [], "flower", PALE); for (let j = 0; j < 4; j++) k.screen(q < 0 ? [-X, -Z + 0.3 + j * 2.3] : [X, -Z + 2 + j * 2.3], q < 0 ? [-X, -Z + 2 + j * 2.3] : [X, -Z + 0.3 + j * 2.3], 1.9); for (const z of [-Z, Z]) k.col([q * 1.3, z], 4.3, 0.3, [], "flower", PALE); k.beam([q * X, -Z - 0.4], [q * X, Z + 0.4], 4.3, 0.7, 0.7, PALE); k.beam([-X, q * Z], [X, q * Z], 4.3, 0.7, 0.7, PALE); } for (const [a, b] of [[[-X - 0.4, Z + 0.4], [X + 0.4, Z + 0.4]], [[X + 0.4, Z + 0.4], [X + 0.4, -Z - 0.4]], [[X + 0.4, -Z - 0.4], [-X - 0.4, -Z - 0.4]], [[-X - 0.4, -Z - 0.4], [-X - 0.4, Z + 0.4]]] as [P2, P2][]) k.hollow(a, b, 5, 0.6, PALE); }
  for (const [a, b, t] of [[[-49.5, 82.6], [-38, 84.4], 0.7], [[-38, 84.4], [-38.8, 92.8], 0.5], [[-20.6, 51], [-22.6, 57.2], 1.3], [[-22.6, 57.2], [-26.8, 55.9], 0.9], [[-26.8, 55.9], [-24.8, 49.6], 1.1]] as [P2, P2, number][]) all.wall(a, b, 0.7, t);
  // Hathor's temple in the east: a porch of a few columns before one room.
  { const k = s.at(P2n(15.8, 29.4), 108.4); for (const q of [-1, 1]) { k.wall([q * 2.7, 4.6], [q * 2.7, -4.6], 0.7, 4.4, WEST, WEST); k.col([q * 1.2, 4.2], 4.2, 0.33, rings(4.2, 0.33, 2)); k.wall([q < 0 ? -2.7 : 0.7, 0], [q < 0 ? -0.7 : 2.7, 0], 0.6, 4.4, WEST, WEST); } k.wall([-2.7, -4.6], [2.7, -4.6], 0.7, 4.4, WEST, WEST); k.box(-3.1, 3.1, 4.4, 4.8, -5, 0.4, PALE); k.beam([-3, 4.2], [3, 4.2], 4.2, 0.6, 0.7); }
  // Hadrian's gate stood in a wall by the river, where stairs go down to measure the flood.
  all.wall([-62.6, -36.4], [-56.8, -58], 0.9, 1.6); all.wall([-53, -35.6], [-49.6, -48.6], 0.9, 1.2); all.wall([-44.2, -33.4], [-42, -42], 0.8, 1);
  if (s.m) { const o = P2n(-49.6, -78.6); obelisk(s.m, all.put, o, 0, 6.5, 0.8, PALE); } all.stop(P2n(-49.6, -78.6), P2n(-49.55, -78.6), 0.6, 6);
  return s;
}
function lion(p: Part, o: P2): void { const m = p.s.m!, q = (x: number, y: number, z: number, a: number, b: number, c: number) => brick3(m, p.put, [o[0] + x, y, o[1] + z], [a, b, c], ROSE); q(0, 0.4, 0, 0.55, 0.4, 1.2); q(0, 1.05, -0.35, 0.36, 0.28, 0.75); q(0, 1.4, 0.45, 0.4, 0.42, 0.36); q(0, 1.35, 0.85, 0.2, 0.16, 0.12); for (const s of [-1, 1]) q(s * 0.24, 0.9, 0.75, 0.11, 0.11, 0.42); }

export const edfu = (f: Front): void => { edfuSite(new Site(f.sink, (p) => f.at(p[0], p[1], p[2]))); };
export const philae = (f: Front): void => { philaeSite(new Site(f.sink, (p) => f.at(p[0], p[1], p[2]))); };
export const EDFU_STOPS = (): Stop[] => edfuSite(new Site(null, (p) => p)).stops;
export const PHILAE_STOPS = (): Stop[] => philaeSite(new Site(null, (p) => p)).stops;
