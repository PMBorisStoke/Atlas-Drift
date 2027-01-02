import { Look, type Build, type Plan, type V } from "./hall";
import { block, fill, line, wallAt, type Flat } from "./kit";

/** The Church of the Beatitudes, Antonio Barluzzi, 1937. Published: eight sides; the altar of Carrara marble in the middle, a slender arch of alabaster and onyx over it; behind it the tabernacle of Aurelio Mistruzzi, gilded bronze on lapis lazuli, on a foot of porphyry;
 *  a walk all round it behind arches; marble on the lower walls; the Beatitudes in Latin in the eight windows of the drum; gold mosaic in the dome; in the floor the river of grace and the seven virtues. Sizes follow the outside (`src/us/galilee.ts`).
 *  By eye: the shapes of arches and mouldings, which Beatitude is in which window, the view outside, the order and drawing of the virtues, shades of marble. Not shown: the painted Stations of the Cross and the scenes on the tabernacle. */
const R = 3.7, W = 6.75, T = Math.tan(Math.PI / 8), H = 5.5, DRUM = 9.2, UP = 3.45, SPRING = 11.1;
const WHITE = "ece6da", CREAM = "e3d9c4", GREY = "a9aaa6", GREEN = "8fa093", DARK = "5b5d5c", GOLD = "c99b3c", ONYX = "b98a55", ALAB = "efdcb8";
const S8 = [0, 1, 2, 3, 4, 5, 6, 7], ring = (a: number, r: number, y: number): V => [Math.sin(a) * r, y, -Math.cos(a) * r];

/** A wall with a round-headed opening: half its width, half the opening's, foot of the arch, top; both faces and the soffit. */
function arched(b: Build, P: Flat, half: number, s: number, y0: number, spring: number, top: number, deep: number, col: string, look: Look, both = true): void {
  for (const w of both ? [0, deep] : [0]) { for (const e of [-1, 1]) fill(b, P, Math.min(e * half, e * s), Math.max(e * half, e * s), 0, top, col, look, w); if (y0 > 0) fill(b, P, -s, s, 0, y0, col, look, w); b.sheet(20, 1, (u, v) => { const x = -Math.cos(u * Math.PI) * s, y = spring + Math.sin(u * Math.PI) * s; return P(x, w, y + (top - y) * v); }, col, look, [s * 3, 1]); }
  for (const e of [-1, 1]) b.quad(P(e * s, 0, y0), P(e * s, deep, y0), P(e * s, deep, spring), P(e * s, 0, spring), WHITE, Look.Marble); b.sheet(20, 1, (u, v) => P(-Math.cos(u * Math.PI) * s, deep * v, spring + Math.sin(u * Math.PI) * s), WHITE, Look.Marble, [s * 3, deep]); if (y0 > 0) b.quad(P(-s, 0, y0), P(s, 0, y0), P(s, deep, y0), P(-s, deep, y0), WHITE, Look.Marble);
  b.sheet(20, 1, (u, v) => { const r = s + 0.16 * v; return P(-Math.cos(u * Math.PI) * r, -0.03, spring + Math.sin(u * Math.PI) * r); }, WHITE, Look.Marble, [s * 3, 0.2]); // a pale band around the arch
}
const cornice = (b: Build, r: number, y: number, h: number, out: number, col = WHITE): void => { for (const k of S8) { const P = wallAt(k * 45, r), t = r * T; for (const [o, y0, y1] of [[out * 0.5, y, y + h * 0.5], [out, y + h * 0.5, y + h]]) { const e = t - o * T; b.quad(P(-e, -o, y0), P(e, -o, y0), P(e, -o, y1), P(-e, -o, y1), col, Look.Marble); b.quad(P(-e, -o, y0), P(e, -o, y0), P(t, 0, y0), P(-t, 0, y0), col, Look.Plain, [0, -1, 0]); b.quad(P(-e, -o, y1), P(e, -o, y1), P(t, 0, y1), P(-t, 0, y1), col, Look.Plain, [0, 1, 0]); } } };

/** Signs of the virtues, laid in the floor: lines and filled shapes in a circle of radius one, seen with the altar ahead. */
const SIGNS: [string, string, [number, number][][]][] = [
  ["IVSTITIA", "4f5f86", [[[-0.04, -0.6], [0.04, -0.6], [0.04, 0.6], [-0.04, 0.6]], [[-0.62, 0.4], [0.62, 0.4], [0.62, 0.48], [-0.62, 0.48]], [[-0.8, 0], [-0.4, 0], [-0.48, -0.16], [-0.72, -0.16]], [[0.4, 0], [0.8, 0], [0.72, -0.16], [0.48, -0.16]], [[-0.8, 0], [-0.77, 0], [-0.58, 0.42], [-0.61, 0.42]], [[-0.43, 0], [-0.4, 0], [-0.58, 0.42], [-0.61, 0.42]], [[0.4, 0], [0.43, 0], [0.62, 0.42], [0.59, 0.42]], [[0.77, 0], [0.8, 0], [0.62, 0.42], [0.59, 0.42]], [[-0.25, -0.68], [0.25, -0.68], [0.15, -0.58], [-0.15, -0.58]]]],
  ["FORTITVDO", "7a4a3c", [[[-0.34, -0.6], [0.34, -0.6], [0.28, 0.3], [-0.28, 0.3]], [[-0.4, 0.3], [0.4, 0.3], [0.4, 0.45], [-0.4, 0.45]], ...[-0.4, -0.1, 0.2].map((x): [number, number][] => [[x, 0.45], [x + 0.2, 0.45], [x + 0.2, 0.62], [x, 0.62]])]],
  ["SPES", "3f6f5c", [[[-0.05, -0.55], [0.05, -0.55], [0.05, 0.5], [-0.05, 0.5]], [[-0.3, 0.28], [0.3, 0.28], [0.3, 0.37], [-0.3, 0.37]], [[-0.1, 0.5], [0.1, 0.5], [0.1, 0.66], [-0.1, 0.66]], [[-0.05, -0.62], [0, -0.48], [-0.42, -0.26], [-0.55, -0.34]], [[0.05, -0.62], [0, -0.48], [0.42, -0.26], [0.55, -0.34]], [[-0.66, -0.36], [-0.34, -0.3], [-0.58, -0.04], [-0.58, -0.04]], [[0.66, -0.36], [0.34, -0.3], [0.58, -0.04], [0.58, -0.04]]]],
  ["FIDES", "7d6a2f", [[[-0.07, -0.65], [0.07, -0.65], [0.07, 0.65], [-0.07, 0.65]], [[-0.42, 0.16], [0.42, 0.16], [0.42, 0.3], [-0.42, 0.3]]]],
  ["CARITAS", "9a4038", [[[0, -0.55], [0.5, 0.05], [0, 0.22], [-0.5, 0.05]], [[-0.5, 0.05], [0, 0.22], [-0.08, 0.36], [-0.4, 0.34]], [[0.5, 0.05], [0, 0.22], [0.08, 0.36], [0.4, 0.34]], [[-0.14, 0.36], [0.14, 0.36], [0.05, 0.56], [0, 0.72]]]],
  ["PRVDENTIA", "54677a", [[[-0.06, -0.65], [0.06, -0.65], [0.06, -0.12], [-0.06, -0.12]], Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos((i / 12) * 6.283) * 0.34, 0.2 + Math.sin((i / 12) * 6.283) * 0.4])]],
  ["TEMPERANTIA", "6a5a80", [[[-0.14, -0.6], [0.14, -0.6], [0.3, -0.1], [-0.3, -0.1]], [[-0.3, -0.1], [0.3, -0.1], [0.12, 0.3], [-0.12, 0.3]], [[-0.18, 0.3], [0.18, 0.3], [0.22, 0.44], [-0.22, 0.44]], [[0.2, 0.28], [0.27, 0.34], [0.5, 0.02], [0.42, 0]], [[0.5, 0.02], [0.42, 0], [0.26, -0.14], [0.3, -0.22]]]],
];
const BEATI = ["BEATI PAVPERES SPIRITV QVONIAM IPSORVM EST REGNVM CAELORVM", "BEATI MITES QVONIAM IPSI POSSIDEBVNT TERRAM", "BEATI QVI LVGENT QVONIAM IPSI CONSOLABVNTVR", "BEATI QVI ESVRIVNT ET SITIVNT IVSTITIAM QVONIAM IPSI SATVRABVNTVR", "BEATI MISERICORDES QVONIAM IPSI MISERICORDIAM CONSEQVENTVR", "BEATI MVNDO CORDE QVONIAM IPSI DEVM VIDEBVNT", "BEATI PACIFICI QVONIAM FILII DEI VOCABVNTVR", "BEATI QVI PERSECVTIONEM PATIVNTVR PROPTER IVSTITIAM QVONIAM IPSORVM EST REGNVM CAELORVM"];

function build(b: Build): void {
  b.sheet(1, 1, (u, v) => [(u - 0.5) * 2 * (W + 1), 0, (v - 0.5) * 2 * (W + 1)], "d8d0c0", Look.Floor, [14, 14]);
  for (const k of S8) {
    const a = k * 45, P = wallAt(a, W), t = W * T, main = k === 0, side = k === 2 || k === 4 || k === 6;
    // The outer wall: marble below, pale plaster above. A door to the north and a tall window on each of the other three fronts.
    if (main || side) { const s = main ? 1.1 : 0.6, y0 = main ? 0 : 0.75; arched(b, P, t, s, y0, main ? 3.2 : 3, H, 0.55, CREAM, Look.Plain, false);
      for (const e of [-1, 1]) { const x0 = Math.min(e * t, e * (s + 0.18)), x1 = Math.max(e * t, e * (s + 0.18)); block(b, P, x0, x1, 0, 0.22, 0.05, DARK, Look.Marble); fill(b, P, x0, x1, 0.22, 2.35, GREY, Look.Marble, -0.02); fill(b, P, x0 + 0.16, x1 - 0.16, 0.4, 2.17, GREEN, Look.Marble, -0.035); block(b, P, x0, x1, 2.35, 2.5, 0.07, WHITE, Look.Marble); line(b, P, x0, 0, x1, 0); }
      b.sheet(16, 1, (u, v) => { const x = (u * 2 - 1) * s; return P(x, 0.5, y0 + (((main ? 3.2 : 3) - y0) + Math.sqrt(Math.max(0, s * s - x * x))) * v); }, main ? "dfe4e2" : "c3d6e6", Look.Out, [1, 1]);
      // What one sees from there: the lake and the hills beyond it, to the west the garden.
      if (side) for (const [y1, y2, c] of k === 6 ? [[y0, 1.5, "7f9a55"], [1.5, 2.15, "5c7a48"]] as const : [[y0, 1.18, "86a05a"], [1.18, 1.62, "5f8fae"], [1.62, 1.86, "a79c8c"]] as const) b.sheet(12, 1, (u, v) => { const x = (u * 2 - 1) * s, top = y2 + (y2 > 1.7 ? Math.sin(u * 7 + k) * 0.05 + Math.sin(u * 17) * 0.02 : 0); return P(x, 0.49 - y1 * 0.005, y1 + (top - y1) * v); }, c, Look.Out);
      if (side) { line(b, P, -s, 0, s, 0); block(b, P, -0.025, 0.025, y0, 3.6, -0.44, DARK, Look.Plain, 0.48); for (const y of [1.5, 2.25, 3]) block(b, P, -s, s, y - 0.02, y + 0.02, -0.44, DARK, Look.Plain, 0.48); }
      else { for (const e of [-1, 1]) { b.quad(P(e * s, 0.05, 0), P(e * (s + 0.05), -0.95, 0), P(e * (s + 0.05), -0.95, 2.75), P(e * s, 0.05, 2.75), "5f4630"); line(b, P, e * s, 0, e * s, 1.2); } block(b, P, -s, s, 2.78, 2.95, -0.3, "5f4630", Look.Plain, 0.45); line(b, P, -s, 1.1, s, 1.1); } }
    else { fill(b, P, -t, t, 2.5, H, CREAM); block(b, P, -t, t, 0, 0.22, 0.05, DARK, Look.Marble); fill(b, P, -t, t, 0.22, 2.35, GREY, Look.Marble, -0.02); for (const i of [-1, 0, 1]) fill(b, P, i * 1.8 - 0.74, i * 1.8 + 0.74, 0.4, 2.17, GREEN, Look.Marble, -0.035); block(b, P, -t, t, 2.35, 2.5, 0.07, WHITE, Look.Marble); line(b, P, -t, 0, t, 0); }
    // Ceiling of the walk, and the ring of arches between it and the altar.
    const Q = wallAt(a, R), h = R * T, q = (R + 0.5) * T; b.quad(Q(-q, 0.5, H), Q(q, 0.5, H), P(t, 0, H), P(-t, 0, H), WHITE, Look.Plain, [0, -1, 0]); arched(b, Q, h, 1.1, 0, 2.75, H, 0.5, WHITE, Look.Marble);
    for (const e of [-1, 1]) { b.quad(Q(e * h, 0.5, 0), Q(e * q, 0.5, 0), Q(e * q, 0.5, H), Q(e * h, 0.5, H), WHITE, Look.Marble); block(b, Q, Math.min(e * 1.1, e * h), Math.max(e * 1.1, e * h), 0, 0.3, 0.06, DARK, Look.Marble); block(b, Q, Math.min(e * 1.06, e * h), Math.max(e * 1.06, e * h), 2.62, 2.78, 0.07, CREAM, Look.Marble); }
    const c = ring((a + 22.5) * (Math.PI / 180), (R + 0.22) / Math.cos(Math.PI / 8), 0); b.post(c[0], c[2], 0.42);
    // The drum: on the slanting sides a window of pierced stone; above, one window to each Beatitude.
    fill(b, Q, -h, h, H, DRUM, CREAM); for (const e of [-1, 1]) block(b, Q, Math.min(e * h, e * (h - 0.14)), Math.max(e * h, e * (h - 0.14)), H + 0.3, DRUM, 0.05, WHITE, Look.Marble);
    if (k % 2) { b.sheet(24, 1, (u, v) => { const g = u * 6.2832; return Q(Math.cos(g) * 0.62 * v, -0.02, 7.5 + Math.sin(g) * 0.62 * v); }, "ffffff", Look.Sky); b.sheet(24, 1, (u, v) => { const g = u * 6.2832, r = 0.6 + 0.14 * v; return Q(Math.cos(g) * r, -0.05, 7.5 + Math.sin(g) * r); }, WHITE, Look.Marble); for (let i = -2; i <= 2; i++) { const x = i * 0.22, l = Math.sqrt(0.6 * 0.6 - x * x); block(b, Q, x - 0.03, x + 0.03, 7.5 - l, 7.5 + l, 0.05, WHITE); block(b, Q, -l, l, 7.5 + x - 0.03, 7.5 + x + 0.03, 0.05, WHITE); } }
    const U = wallAt(a, UP), g = UP * T, s = 0.52; b.quad(Q(-h, 0, DRUM), Q(h, 0, DRUM), U(g, 0, DRUM), U(-g, 0, DRUM), WHITE, Look.Plain, [0, -1, 0]); for (const e of [-1, 1]) fill(b, U, Math.min(e * s, e * g), Math.max(e * s, e * g), DRUM, SPRING, CREAM); fill(b, U, -s, s, DRUM, 9.45, CREAM);
    b.sheet(16, 1, (u, v) => { const x = -Math.cos(u * Math.PI) * s, y = 10.42 + Math.sin(u * Math.PI) * s; return U(x, 0, y + (SPRING - y) * v); }, CREAM); b.sheet(16, 1, (u, v) => { const x = (u * 2 - 1) * s; return U(x, 0.16, 9.45 + (0.97 + Math.sqrt(Math.max(0, s * s - x * x))) * v); }, "f0dfa8", Look.Out); b.sheet(16, 1, (u, v) => U(-Math.cos(u * Math.PI) * s, 0.16 * v, 10.42 + Math.sin(u * Math.PI) * s), WHITE); for (const e of [-1, 1]) b.quad(U(e * s, 0, 9.45), U(e * s, 0.16, 9.45), U(e * s, 0.16, 10.42), U(e * s, 0, 10.42), WHITE);
    b.plate(k, U(-s + 0.02, 0.12, 9.46), U(s - 0.02, 0.12, 9.46), U(s - 0.02, 0.12, 10.5), U(-s + 0.02, 0.12, 10.5), "f0dfa8");
    // Seven virtues in the floor, and before the door the river of grace.
    const F = (x: number, y: number, r: number, lift: number): V => { const p = wallAt(a, 2.98)(0, 0, 0), d = wallAt(a, 2.98), o = d(-x * r, -y * r, lift); return [o[0], lift, o[2]] as V & typeof p; };
    const flat = (pts: [number, number][], r: number, lift: number, col: string): void => { for (let i = 1; i + 1 < pts.length; i += 2) { const d = pts[Math.min(i + 2, pts.length - 1)]; b.quad(F(...pts[0], r, lift), F(...pts[i], r, lift), F(...pts[i + 1], r, lift), F(...d, r, lift), col, Look.Mosaic, [0, 1, 0]); } };
    if (k) { const [, col, shapes] = SIGNS[k - 1]; for (const [r, c2, l] of [[0.66, GOLD, 0.006], [0.61, "efe8d6", 0.01], [0.5, col, 0.014]] as const) b.sheet(28, 1, (u, v) => F(Math.cos(u * 6.2832) * v, Math.sin(u * 6.2832) * v, r, l), c2, Look.Mosaic, [3, 1]); for (const sh of shapes) flat(sh, 0.46, 0.02, "ecd9a0"); const A = F(0.9, -1.34, 0.6, 0.02), B = F(-0.9, -1.34, 0.6, 0.02), C = F(-0.9, -1.1, 0.6, 0.02), D = F(0.9, -1.1, 0.6, 0.02); b.plate(8 + k - 1, B[0] === A[0] && B[2] === A[2] ? B : F(-0.9, -1.34, 0.6, 0.02), A, D, C, "efe8d6"); }
    b.sheet(10, 1, (u, v) => { const y = 1 - u * 2, x = Math.sin(u * 9 + k) * 0.05 + (v - 0.5) * (k ? 0.1 : 0.55); return F(x + (k ? (y > 0 ? 0 : 0) : 0), k ? 1.75 - u * 0.62 : y * 1.9, 0.6, 0.008); }, k ? "6f93a8" : "5f88a2", Look.Mosaic, [2, 0.3]);
  }
  cornice(b, R, H, 0.3, 0.2); cornice(b, R, DRUM - 0.25, 0.25, 0.16); cornice(b, UP, SPRING - 0.02, 0.22, 0.14);
  // The dome, gold from edge to edge. It begins with eight sides and ends round.
  b.sheet(64, 16, (u, v) => { const g = u * 6.2832, e = v * Math.PI * 0.5, n = ((g + Math.PI / 8) % (Math.PI / 4)) - Math.PI / 8, r = UP * ((1 - v) / Math.cos(n) + v) * Math.cos(e); return ring(g, r, SPRING + 0.2 + Math.sin(e) * 3.55); }, (_, v) => (v > 0.93 ? "e2bd62" : "c9982f"), Look.Mosaic, [21, 6]);
  altar(b);
}
function altar(b: Build): void {
  for (const [r, y0, y1] of [[1.95, 0, 0.16], [1.6, 0.16, 0.32]]) for (const k of S8) { const P = wallAt(k * 45, r), t = r * T; b.quad(P(-t, 0, y0), P(t, 0, y0), P(t, 0, y1), P(-t, 0, y1), "cfc8ba", Look.Marble, [Math.sin(k * Math.PI / 4), 0, -Math.cos(k * Math.PI / 4)]); b.quad(P(-t, 0, y1), P(t, 0, y1), [0, y1, 0], [0, y1, 0], WHITE, Look.Marble, [0, 1, 0]); if (y0 === 0) line(b, P, -t, 0, t, 0); }
  b.box(-0.75, 0.32, -0.75, 0.75, 1.2, -0.2, "f1eee8", Look.Marble); b.box(-0.95, 1.2, -0.88, 0.95, 1.34, -0.08, "f7f4ee", Look.Marble); for (const x of [-0.45, 0, 0.45]) b.box(x - 0.17, 0.48, -0.765, x + 0.17, 1.05, -0.75, ALAB, Look.Marble); b.box(-0.97, 1.335, -0.72, 0.97, 1.35, -0.24, "fbfaf6");
  // The slender arch over it.
  for (const e of [-1, 1]) { b.turned(e * 1.22, 0.05, [[0.15, 0.32], [0.15, 0.42], [0.1, 0.5], [0.085, 0.55], [0.085, 2.3], [0.12, 2.36], [0.15, 2.5]], ONYX, Look.Marble, 14); b.box(e * 1.22 - 0.16, 2.5, -0.11, e * 1.22 + 0.16, 2.6, 0.21, ALAB, Look.Marble); }
  const A = (g: number, r: number, z: number): V => [-Math.cos(g) * r, 2.6 + Math.sin(g) * r, z]; for (const z of [-0.07, 0.17]) { b.sheet(28, 1, (u, v) => A(u * Math.PI, 1.1 + 0.26 * v, z), ALAB, Look.Marble, [4, 0.3]); b.sheet(28, 1, (u, v) => A(u * Math.PI, 1.19 + 0.06 * v, z + (z < 0 ? -0.01 : 0.01)), ONYX, Look.Marble, [4, 0.1]); } for (const r of [1.1, 1.36]) b.sheet(28, 1, (u, v) => A(u * Math.PI, r, -0.07 + 0.24 * v), ALAB, Look.Marble, [4, 0.3]);
  // The tabernacle on its foot of porphyry.
  b.box(-0.42, 0.32, 0.5, 0.42, 0.5, 1.34, "4d2a2c", Look.Marble); b.box(-0.33, 0.5, 0.59, 0.33, 1.5, 1.25, "6b3236", Look.Marble); b.box(-0.42, 1.5, 0.5, 0.42, 1.6, 1.34, GOLD, Look.Gold); b.box(-0.34, 1.6, 0.58, 0.34, 2.36, 1.26, "27418a", Look.Marble);
  for (const [n, x, z] of [[[0, -1], 0, 0.58], [[0, 1], 0, 1.26], [[1, 0], 0.34, 0.92], [[-1, 0], -0.34, 0.92]] as [[number, number], number, number][]) { for (const s of [-0.29, 0.29]) b.slab(x - n[1] * s, z + n[0] * s, n, 0.045, 1.6, 2.36, 0, 0.025, GOLD, Look.Gold); b.slab(x, z, n, 0.34, 1.6, 1.68, 0, 0.025, GOLD, Look.Gold); b.slab(x, z, n, 0.34, 2.28, 2.36, 0, 0.025, GOLD, Look.Gold); b.slab(x, z, n, 0.022, 1.78, 2.2, 0, 0.03, GOLD, Look.Gold); b.slab(x, z, n, 0.12, 2.02, 2.065, 0, 0.03, GOLD, Look.Gold); }
  b.turned(0, 0.92, [[0.48, 2.36], [0.46, 2.44], [0.3, 2.6], [0.1, 2.72], [0.06, 2.8], [0.06, 2.9]], GOLD, Look.Gold, 8); b.box(-0.025, 2.88, 0.895, 0.025, 3.4, 0.945, GOLD, Look.Gold); b.box(-0.16, 3.16, 0.895, 0.16, 3.21, 0.945, GOLD, Look.Gold);
  for (const x of [-0.75, 0.75]) { b.turned(x, -0.3, [[0.07, 1.35], [0.03, 1.4], [0.025, 1.62], [0.05, 1.65]], GOLD, Look.Gold, 8); b.turned(x, -0.3, [[0.025, 1.65], [0.025, 1.9], [0, 1.9]], "f6efdc", Look.Plain, 8); b.turned(x, -0.3, [[0, 1.9], [0.014, 1.93], [0, 1.98]], "ffd98a", Look.Glow, 6); }
}

const d = Math.PI / 4;
export const BEAT: Plan = {
  id: "beat", name: "Inside the Church of the Beatitudes", about: "Eight sides for the eight Beatitudes of the Sermon on the Mount. Antonio Barluzzi built the church in 1937 on the hill above the Sea of Galilee.", lat: 32.880773, lon: 35.555921, turn: -8,
  out: { lat: 32.880877, lon: 35.555904, heading: 172 }, start: { x: 0, z: -5.5, to: [0, 0] }, exit: { x: 0, z: -W - 0.55, r: 0.75 }, gap: 0.12,
  open: [...[2, 4, 6].map((k) => { const g = k * d; return { at: ring(g, W, 2.2), r: 1.1, face: [-Math.sin(g), 0, Math.cos(g)] as V, soft: true }; }), { at: ring(0, W, 2), r: 1.3, face: [0, 0, 1] as V, soft: true }, ...[1, 3, 5, 7].map((k) => { const g = k * d; return { at: ring(g, R, 9), r: 1.25, face: [-Math.sin(g), -0.25, Math.cos(g)] as V, soft: true }; })],
  lamps: [...[1, 3, 5, 7].map((k): [number, number, number, number] => { const p = ring(k * d, 5.2, 4.6); return [p[0], p[1], p[2], 0.22]; }), [0, 8.6, 0, 0.6]], glow: [0.3, 0.2],
  floor: "vec2 q=abs(fract(m/.9)-.5); c*=(.92+.14*vn(vec3(m*2.1,0.)))*(1.-.22*smoothstep(.49-px,.5,max(q.x,q.y))); return c;",
  plates: [...BEATI.map((t) => ({ text: t, w: 1, h: 1.04, size: t.length > 75 ? 0.072 : 0.085, px: 34, middle: true })), ...SIGNS.map(([t]) => ({ text: t, w: 1.08, h: 0.144, size: 0.085, px: 40, middle: true }))],
  stops: [
    { name: "The altar", note: "It stands in the very middle, cut from Carrara marble, under a slender arch of alabaster and onyx. Behind it the tabernacle, gilded bronze on blue lapis lazuli, rests on a foot of porphyry.", at: [0, -3.2], to: [0, 0], pitch: 2 },
    { name: "The Beatitudes", note: "Each of the eight windows below the dome carries one of them in Latin. “Beati pacifici” means “Blessed are the peacemakers.”", at: [0, 2.6], to: [0, -3], pitch: 54 },
    { name: "The golden dome", note: "Gold mosaic covers it from edge to edge, as a sign of heaven.", at: [-2.3, -0.9], to: [0.6, 0.2], pitch: 74 },
    { name: "The seven virtues", note: "Mosaics in the floor around the altar stand for justice, fortitude, hope, faith, charity, prudence and temperance. Read them facing the altar.", at: [4.9, 0], to: [0, 0], pitch: -34 },
    { name: "The window to the lake", note: "The walk leads all the way round the altar. To the south the hill falls away to the Sea of Galilee.", at: [0, 4.3], to: [0, 7], pitch: 0 },
  ], build,
};
