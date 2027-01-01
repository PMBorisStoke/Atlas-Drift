import { Look, type Build, type Plan, type V } from "./hall";
import { limb } from "./parts";

/** The tomb of Tutankhamun, KV62. Room sizes as measured by Carter and the Theban Mapping Project, the burial chamber after Steindorff, Die Grabkammer des Tutanchamun, Annales du Service 38, 1938, whose photographs of the four walls are the source of the paintings: the same outlines, texts and damage, coloured here.
 * x runs east, z south, in metres; the origin is the north-west corner of the antechamber floor. By eye: where doors sit in their walls, the passage's fall, rails, stair into the burial chamber, lamps. */
const ROCK = "cdb892", DARK = "b9a27a", GOLD = "dda94c", DADO = "ddd3be", LINE = "1f1814", STEEL = "55524c", WOOD = "8a6a46", QUARTZ = "b98a5c", GILT = "e0b350";
type P2 = [number, number];
const AE = 3.6, AS = 7.9, AT = 2.6;              // antechamber: east side, south side, ceiling
const LOW = -0.9, BW = -2.8, BE = 3.6, BN = -4.53, BS = -0.5, BT = 2.72; // burial chamber
const DZ: P2 = [4.7, 6.2], CX0 = 4.3, CX1 = 12.3, CZ: P2 = [4.6, 6.3], FALL = 1.7, SX = 16.9, TOP = FALL + 3.3; // way in
const TX: P2 = [4.05, 7.85], TZ: P2 = [-4.95, -0.15], TD: P2 = [-4.3, -3.25], TH = LOW + 1.42;  // treasury and its door
const NX: P2 = [-3.25, -0.65], NZ: P2 = [3.9, 8.3], ND: P2 = [6.2, 7.15], NH = 0.45;              // annexe and its door
const GAP: P2 = [0.15, 3.35], ST: P2 = [2.35, 3.25];                                          // where the painted south wall was broken through

/** A wall with openings, as rectangles cut out of it: from, to, foot, head. */
function face(b: Build, L: P2, R: P2, y0: number, y1: number, col: string, holes: [number, number, number, number][] = [], pic?: { file: string; u0: number; u1: number; v0: number; v1: number }, look: Look = Look.Plain): void {
  const len = Math.hypot(R[0] - L[0], R[1] - L[1]), at = (t: number, y: number): V => [L[0] + ((R[0] - L[0]) * t) / len, y, L[1] + ((R[1] - L[1]) * t) / len], cut = (v: number[], a: number, c: number) => [...new Set([a, c, ...v.filter((q) => q > a && q < c)])].sort((p, q) => p - q);
  const xs = cut(holes.flatMap((h) => [h[0], h[1]]), 0, len), ys = cut(holes.flatMap((h) => [h[2], h[3]]), y0, y1);
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < ys.length; j++) {
    const [a, c, p, q] = [xs[i - 1], xs[i], ys[j - 1], ys[j]], mx = (a + c) / 2, my = (p + q) / 2; if (holes.some((h) => mx > h[0] && mx < h[1] && my > h[2] && my < h[3])) continue;
    if (pic) { const u = (t: number) => pic.u0 + ((pic.u1 - pic.u0) * t) / len, v = (y: number) => pic.v0 + ((pic.v1 - pic.v0) * (y - y0)) / (y1 - y0); b.pic(pic.file, at(a, p), at(c, p), at(c, q), at(a, q), "ffffff", [u(a), v(p), u(c), v(q)]); }
    else b.quad(at(a, p), at(c, p), at(c, q), at(a, q), col, look);
  }
}
const deck = (b: Build, x0: number, x1: number, z0: number, z1: number, y: number, col: string, up = true, y1 = y) => b.quad([x0, y, z0], [x1, y1, z0], [x1, y1, z1], [x0, y, z1], col, up ? Look.Floor : Look.Plain, [0, up ? 1 : -1, 0]);
const rail = (b: Build, p: P2, q: P2, y: number): void => { for (const h of [0.5, 0.95]) limb(b, [[p[0], y + h, p[1], 0.018], [q[0], y + h, q[1], 0.018]], STEEL, Look.Bronze, 6); const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 1)); for (let i = 0; i <= n; i++) b.turned(p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n, [[0.02, y], [0.02, y + 0.95]], STEEL, Look.Bronze, 6); b.wall(...p, ...q); };
/** Stairs between two lines across x or z. */
function stair(b: Build, along: "x" | "z", a: number, c: number, s0: number, s1: number, ya: number, yc: number, col: string, n: number): void {
  for (let i = 0; i < n; i++) {
    const p = a + ((c - a) * i) / n, q = a + ((c - a) * (i + 1)) / n, hi = ya + ((yc - ya) * i) / n, lo = ya + ((yc - ya) * (i + 1)) / n, X = (t: number, s: number, y: number): V => (along === "x" ? [t, y, s] : [s, y, t]), d = Math.sign(c - a), top = Math.max(hi, lo), low = Math.min(hi, lo), at = yc < ya ? q : p;
    b.quad(X(p, s0, top), X(q, s0, top), X(q, s1, top), X(p, s1, top), col, Look.Stone, [0, 1, 0]); const f = yc < ya ? d : -d; b.quad(X(at, s0, low), X(at, s1, low), X(at, s1, top), X(at, s0, top), col, Look.Stone, along === "x" ? [f, 0, 0] : [0, 0, f]);
    for (const [s, o] of [[s0, -1], [s1, 1]]) b.quad(X(p, s, Math.min(ya, yc)), X(q, s, Math.min(ya, yc)), X(q, s, top), X(p, s, top), col, Look.Plain, along === "x" ? [0, 0, Math.sign(s1 - s0) * o] : [Math.sign(s1 - s0) * o, 0, 0]);
  }
}
/** The flat recess for a magic brick. */
function niche(b: Build, L: P2, R: P2, n: P2, h: [number, number, number, number]): void {
  const len = Math.hypot(R[0] - L[0], R[1] - L[1]), ux = (R[0] - L[0]) / len, uz = (R[1] - L[1]) / len, P = (t: number, y: number, w: number): V => [L[0] + ux * t - n[0] * w, y, L[1] + uz * t - n[1] * w], [a, c, p, q] = h, w = 0.14, col = "a58a5e";
  b.quad(P(a, p, w), P(c, p, w), P(c, q, w), P(a, q, w), col, Look.Plain, [n[0], 0, n[1]]); b.quad(P(a, p, 0), P(c, p, 0), P(c, p, w), P(a, p, w), ROCK, Look.Plain, [0, 1, 0]); b.quad(P(a, q, 0), P(c, q, 0), P(c, q, w), P(a, q, w), DARK, Look.Plain, [0, -1, 0]); b.quad(P(a, p, 0), P(a, q, 0), P(a, q, w), P(a, p, w), DARK, Look.Plain, [ux, 0, uz]); b.quad(P(c, p, 0), P(c, q, 0), P(c, q, w), P(c, p, w), DARK, Look.Plain, [-ux, 0, -uz]);
}
/** One painted wall: gold above, the picture, the pale foot. */
function painted(b: Build, L: P2, R: P2, file: string, w: number, h: number, sky: number, over: { u0?: number; holes?: [number, number, number, number][]; band?: number } = {}): void {
  const len = Math.hypot(R[0] - L[0], R[1] - L[1]), u0 = over.u0 ?? 0, m = (len / (1 - u0)) / w, top = BT - 0.1 + sky * m, foot = top - h * m, holes = over.holes ?? [];
  if (top < BT) face(b, L, R, top, BT, GOLD); face(b, L, R, foot, Math.min(top, BT), GOLD, holes, { file, u0, u1: 1, v0: 0, v1: 1 - Math.max(0, top - BT) / (h * m) });
  const g = over.band ? foot - over.band : foot; if (over.band) { face(b, L, R, g, foot, GOLD, holes); face(b, L, R, g - 0.03, g, LINE, holes); }
  face(b, L, R, LOW, over.band ? g - 0.03 : foot, DADO, holes);
}

function build(b: Build): void {
  b.dim = 0.95;
  // Sixteen steps down, then the sloping passage that was once filled with rubble.
  const [c0, c1] = CZ; stair(b, "x", SX, CX1, c0, c1, TOP, FALL, ROCK, 16);
  for (const [z, n] of [[c0, 1], [c1, -1]]) { b.quad([CX1, FALL, z], [SX, TOP, z], [SX, TOP + 2.6, z], [CX1, FALL + 2.3, z], ROCK, Look.Plain, [0, 0, n]); b.wall(CX1, z, SX, z); b.quad([CX0, 0, z], [CX1, FALL, z], [CX1, FALL + 2.1, z], [CX0, 2.05, z], ROCK, Look.Plain, [0, 0, n]); b.wall(CX0, z, CX1, z); }
  b.quad([CX1, FALL + 2.3, c0], [SX, TOP + 2.6, c0], [SX, TOP + 2.6, c1], [CX1, FALL + 2.3, c1], DARK, Look.Plain, [0, -1, 0]); b.quad([SX, TOP - 0.1, c0], [SX, TOP - 0.1, c1], [SX, TOP + 2.6, c1], [SX, TOP + 2.6, c0], "ffffff", Look.Sky, [-1, 0, 0]); b.wall(SX - 0.2, c0, SX - 0.2, c1);
  b.quad([CX1, FALL + 2.1, c0], [CX1, FALL + 2.1, c1], [CX1, FALL + 2.3, c1], [CX1, FALL + 2.3, c0], ROCK, Look.Plain, [1, 0, 0]);
  deck(b, CX0, CX1, c0, c1, 0, "ffffff", true, FALL); deck(b, CX0, CX1, c0, c1, 2.05, DARK, false, FALL + 2.1);
  // Doorway into the antechamber.
  deck(b, AE, CX0, DZ[0], DZ[1], 0, "ffffff"); deck(b, AE, CX0, DZ[0], DZ[1], 1.95, DARK, false); for (const [z, n] of [[DZ[0], 1], [DZ[1], -1]]) { b.quad([AE, 0, z], [CX0, 0, z], [CX0, 1.95, z], [AE, 1.95, z], ROCK, Look.Plain, [0, 0, n]); b.wall(AE, z, CX0, z); }
  face(b, [CX0, c1], [CX0, c0], 0, 2.05, ROCK, [[c1 - DZ[1], c1 - DZ[0], 0, 1.95]]); b.wall(CX0, c0, CX0, DZ[0]); b.wall(CX0, DZ[1], CX0, c1);
  // Antechamber: bare rock.
  deck(b, 0, AE, 0, AS, 0, "ffffff"); deck(b, 0, AE, 0, AS, AT, DARK, false); face(b, [AE, 0], [AE, AS], 0, AT, ROCK, [[DZ[0], DZ[1], 0, 1.95]]); face(b, [AE, AS], [0, AS], 0, AT, ROCK); face(b, [0, AS], [0, 0], 0, AT, ROCK, [[AS - ND[1], AS - ND[0], 0, NH + 0.85]]);
  face(b, [0, 0], [AE, 0], 0, AT, DADO, [[GAP[0], GAP[1], 0, 2.35]]);
  b.wall(AE, 0, AE, DZ[0]); b.wall(AE, DZ[1], AE, AS); b.wall(0, AS, AE, AS); b.wall(0, 0, 0, ND[0]); b.wall(0, ND[1], 0, AS); b.wall(0, 0, GAP[0], 0); b.wall(GAP[1], 0, AE, 0);
  // Annexe, a step of 0.9 metres down through a hole low in the wall.
  { const T = LOW + 2.55, [x0, x1] = NX, [z0, z1] = NZ, h = NH + 0.85, n = ND; deck(b, x0, x1, z0, z1, LOW, "ffffff"); deck(b, x0, x1, z0, z1, T, DARK, false); face(b, [x1, z0], [x1, z1], LOW, T, ROCK, [[n[0] - z0, n[1] - z0, 0, h]]); face(b, [x1, z1], [x0, z1], LOW, T, ROCK); face(b, [x0, z1], [x0, z0], LOW, T, ROCK); face(b, [x0, z0], [x1, z0], LOW, T, ROCK);
    deck(b, x1, 0, n[0], n[1], 0, "ffffff"); deck(b, x1, 0, n[0], n[1], h, DARK, false); for (const [z, s] of [[n[0], 1], [n[1], -1]]) { b.quad([x1, 0, z], [0, 0, z], [0, h, z], [x1, h, z], ROCK, Look.Plain, [0, 0, s]); b.wall(x1, z, 0, z); } stair(b, "x", x1, x1 - 1.2, n[0], n[1], 0, LOW, WOOD, 5);
    b.wall(x1, z0, x1, n[0]); b.wall(x1, n[1], x1, z1); b.wall(x1, z1, x0, z1); b.wall(x0, z1, x0, z0); b.wall(x0, z0, x1, z0); b.wall(x1 - 1.2, n[0], x1, n[0]); b.wall(x1 - 1.2, n[1], x1, n[1]); }
  // Burial chamber: the four painted walls.
  deck(b, BW, BE, BN, BS, LOW, "ffffff"); deck(b, BW, BE, BN, BS, BT, "c9b591", false);
  const nn: [number, number, number, number] = [0.071, 0.412, 0.05, 0.43], nw: [number, number, number, number] = [1.7, 1.995, 0.16, 0.56], ns: [number, number, number, number] = [2.255, 2.41, 0.86, 1.1];
  painted(b, [BW, BN], [BE, BN], "nc", 1800, 760, 10, { holes: [nn] }); niche(b, [BW, BN], [BE, BN], [0, 1], nn);
  painted(b, [BW, BS], [BW, BN], "wc", 1200, 760, 28, { holes: [nw] }); niche(b, [BW, BS], [BW, BN], [1, 0], nw);
  painted(b, [BE, BN], [BE, BS], "ec", 1260, 640, 20, { u0: 22 / 1260, holes: [[TD[0] - BN, TD[1] - BN, LOW - 1, TH]] });
  painted(b, [BW + 2.45, BS], [BW, BS], "sc", 950, 760, 10, { band: 0.57, holes: [ns] }); niche(b, [BW + 2.45, BS], [BW, BS], [0, -1], ns);
  // The rest of the south wall was taken down to bring the shrines out.
  face(b, [BE, BS], [BW + 2.45, BS], LOW, BT, DADO, [[BE - GAP[1], BE - GAP[0], 0, 2.35]]);
  for (const [x, n] of [[GAP[0], 1], [GAP[1], -1]]) { b.quad([x, 0, BS], [x, 0, 0], [x, 2.35, 0], [x, 2.35, BS], ROCK, Look.Stone, [n, 0, 0]); b.wall(x, BS, x, 0); } deck(b, GAP[0], GAP[1], BS, 0, 0, "ffffff"); deck(b, GAP[0], GAP[1], BS, 0, 2.35, DARK, false);
  rail(b, [GAP[0], BS + 0.06], [ST[0], BS + 0.06], 0); stair(b, "z", BS, BS - 1.1, ST[0], ST[1], 0, LOW, WOOD, 5); rail(b, [ST[0] - 0.03, BS], [ST[0] - 0.03, BS - 1.1], LOW + 0.45); b.wall(ST[1], BS, ST[1], BS - 1.1);
  b.wall(BW, BN, BE, BN); b.wall(BW, BN, BW, BS); b.wall(BW, BS, GAP[0], BS); b.wall(GAP[1], BS, BE, BS); b.wall(BE, BN, BE, TD[0]); b.wall(BE, TD[1], BE, BS);
  // Treasury.
  { const T = LOW + 2.35, [x0, x1] = TX, [z0, z1] = TZ; deck(b, x0, x1, z0, z1, LOW, "ffffff"); deck(b, x0, x1, z0, z1, T, DARK, false); face(b, [x0, z1], [x0, z0], LOW, T, ROCK, [[z1 - TD[1], z1 - TD[0], LOW - 1, TH]]); face(b, [x0, z0], [x1, z0], LOW, T, ROCK); face(b, [x1, z0], [x1, z1], LOW, T, ROCK); face(b, [x1, z1], [x0, z1], LOW, T, ROCK);
    deck(b, BE, x0, TD[0], TD[1], LOW, "ffffff"); deck(b, BE, x0, TD[0], TD[1], TH, DARK, false); for (const [z, s] of [[TD[0], 1], [TD[1], -1]]) { b.quad([BE, LOW, z], [x0, LOW, z], [x0, TH, z], [BE, TH, z], ROCK, Look.Plain, [0, 0, s]); b.wall(BE, z, x0, z); }
    b.wall(x0, z0, x0, TD[0]); b.wall(x0, TD[1], x0, z1); b.wall(x0, z0, x1, z0); b.wall(x1, z0, x1, z1); b.wall(x1, z1, x0, z1); }
  coffin(b, -0.15, -2.75);
}
/** The quartzite sarcophagus, 2.75 by 1.33 by 1.49 metres, its lid gone, with the outermost gilded coffin in it. */
function coffin(b: Build, x: number, z: number): void {
  const l = 1.375, w = 0.665, t = 0.14, y0 = LOW, y1 = LOW + 1.49, c = QUARTZ;
  b.box(x - l, y0, z - w, x + l, y0 + 0.28, z + w, "a87a50", Look.Plain, true); for (const s of [-1, 1]) { b.box(x - l, y0 + 0.28, s < 0 ? z - w : z + w - t, x + l, y1, s < 0 ? z - w + t : z + w, c, Look.Plain); b.box(s < 0 ? x - l : x + l - t, y0 + 0.28, z - w + t, s < 0 ? x - l + t : x + l, y1, z + w - t, c, Look.Plain); }
  // Cornice, and the four goddesses whose wings fold round the corners.
  for (const s of [-1, 1]) { b.box(x - l - 0.05, y1 - 0.16, s < 0 ? z - w - 0.05 : z + w - t, x + l + 0.05, y1, s < 0 ? z - w + t : z + w + 0.05, "c39a68", Look.Plain); b.box(s < 0 ? x - l - 0.05 : x + l - t, y1 - 0.16, z - w - 0.05, s < 0 ? x - l + t : x + l + 0.05, y1, z + w + 0.05, "c39a68", Look.Plain); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cx = x + sx * l, cz = z + sz * w, P = "c99f6c", Q = "b08352";
    limb(b, [[cx, y0 + 0.29, cz, 0.07], [cx, y0 + 0.34, cz, 0.05], [cx, y0 + 0.62, cz, 0.06], [cx, y0 + 0.78, cz, 0.05], [cx, y0 + 0.97, cz, 0.07], [cx, y0 + 1.02, cz, 0.06], [cx, y0 + 1.05, cz, 0.028], [cx, y0 + 1.08, cz, 0.028]], P, Look.Plain, 14); limb(b, [[cx, y0 + 1.05, cz, 0.04], [cx, y0 + 1.12, cz, 0.058], [cx, y0 + 1.18, cz, 0.058], [cx, y0 + 1.23, cz, 0.03]], Q, Look.Plain, 14);
    // Two pairs of wings on each side of her, feather by feather.
    for (const [along, out, reach] of [["x", sz, 1.12], ["z", sx, 0.56]] as ["x" | "z", number, number][]) for (const [y, drop, k] of [[0.96, 0.2, 1], [0.66, 0.16, 0.86]]) {
      const at = (d: number, h: number, o: number): V => (along === "x" ? [cx - sx * d, y0 + h, cz + out * o] : [cx + out * o, y0 + h, cz - sz * d]), n: V = along === "x" ? [0, 0, out] : [out, 0, 0], N = along === "x" ? 11 : 6, L = reach * k;
      for (let i = 0; i < N; i++) { const d0 = 0.05 + ((L - 0.05) * i) / N, d1 = 0.05 + ((L - 0.05) * (i + 0.86)) / N, top = (d: number) => y - 0.05 * (d / L), len = (d: number) => drop * (1 - 0.45 * (d / L)); b.quad(at(d0, top(d0), 0.014), at(d1, top(d1), 0.014), at(d1 + 0.03, top(d1) - len(d1), 0.008), at(d0 + 0.03, top(d0) - len(d0), 0.008), i % 2 ? P : Q, Look.Plain, n); }
      b.quad(at(0.04, y + 0.035, 0.018), at(L, y - 0.02, 0.018), at(L, y - 0.06, 0.018), at(0.04, y - 0.01, 0.018), "d3ab78", Look.Plain, n);
    }
  }
  // The coffin: head to the west, arms crossed on the breast with crook and flail.
  const y = y0 + 0.98, X = x + 0.02; b.quad([x - l + t, y0 + 0.62, z - w + t], [x + l - t, y0 + 0.62, z - w + t], [x + l - t, y0 + 0.62, z + w - t], [x - l + t, y0 + 0.62, z + w - t], "6e5234", Look.Plain, [0, 1, 0]);
  limb(b, [[X - 0.72, y - 0.05, z, 0.2], [X - 0.55, y - 0.04, z, 0.34], [X - 0.3, y - 0.03, z, 0.36], [X + 0.2, y - 0.06, z, 0.31], [X + 0.75, y - 0.1, z, 0.23], [X + 0.95, y - 0.02, z, 0.24], [X + 1.1, y + 0.03, z, 0.2], [X + 1.13, y + 0.03, z, 0.02]], GILT, Look.Gold, 20);
  limb(b, [[X - 1.08, y + 0.06, z, 0.05], [X - 1.02, y + 0.07, z, 0.21], [X - 0.86, y + 0.08, z, 0.25], [X - 0.66, y + 0.05, z, 0.25], [X - 0.52, y + 0.04, z, 0.2]], "c99a3e", Look.Gold, 16);
  limb(b, [[X - 0.99, y + 0.2, z, 0.06], [X - 0.9, y + 0.22, z, 0.12], [X - 0.78, y + 0.22, z, 0.115], [X - 0.69, y + 0.19, z, 0.05]], "f0c766", Look.Gold, 14); limb(b, [[X - 0.84, y + 0.34, z, 0.018], [X - 0.78, y + 0.345, z, 0.024]], "f0c766", Look.Gold, 8); for (const s of [-1, 1]) limb(b, [[X - 0.875, y + 0.325, z + s * 0.045, 0.014], [X - 0.875, y + 0.325, z + s * 0.07, 0.01]], LINE, Look.Plain, 6);
  limb(b, [[X - 0.69, y + 0.27, z, 0.022], [X - 0.55, y + 0.35, z, 0.026]], "35618f", Look.Plain, 8); limb(b, [[X - 0.99, y + 0.28, z - 0.02, 0.018], [X - 1.02, y + 0.36, z - 0.02, 0.022]], GILT, Look.Gold, 6); limb(b, [[X - 0.99, y + 0.28, z + 0.02, 0.018], [X - 1.02, y + 0.36, z + 0.02, 0.022]], "35618f", Look.Plain, 6);
  for (const s of [-1, 1]) { limb(b, [[X - 0.5, y + 0.14, z + s * 0.27, 0.06], [X - 0.3, y + 0.28, z + s * 0.2, 0.055], [X - 0.38, y + 0.34, z - s * 0.06, 0.045]], "f0c766", Look.Gold, 10); limb(b, [[X - 0.2, y + 0.36, z - s * 0.08, 0.016], [X - 0.6, y + 0.32, z - s * 0.17, 0.016]], "35618f", Look.Plain, 6); }
}

function level(x: number, z: number, _from: number): number {
  if (x > CX1) return FALL + Math.min(1, (x - CX1) / (SX - CX1)) * (TOP - FALL);
  if (x > CX0 && z > 3) return ((x - CX0) / (CX1 - CX0)) * FALL;
  if (x < NX[1] && z > 3) return x > NX[1] - 1.2 && z > ND[0] - 0.05 && z < ND[1] + 0.05 ? ((x - NX[1]) / 1.2) * 0.9 : LOW;
  if (z < BS) return x > ST[0] && x < ST[1] + 0.1 && z > BS - 1.1 ? ((z - BS) / 1.1) * 0.9 : LOW;
  return 0;
}
export const TUT: Plan = {
  id: "tut", name: "Inside the tomb of Tutankhamun", lat: 25.740402, lon: 32.601287, turn: 0, art: "tut",
  about: `<p>The small tomb of the king who died at about nineteen, around 1323 BC. Howard Carter found its first step on 4 November 1922. Four rooms held more than 5,000 objects. They are in museums now, and only the stone sarcophagus with the outermost gilded coffin is shown here.</p><p>Only the burial chamber is painted. The pictures come from photographs of the four walls printed by Georg Steindorff in 1938, so every outline, sign and damaged spot is the real one. Those photographs were black and white. The colours are laid on by hand, following usual Egyptian painting, except that the black and red names of the baboons are recorded. Much of the brown mould that speckles the walls has been left out.</p><p>By eye: where doors sit in their walls, the slope of the passage, the rails and the stair into the burial chamber. Visitors today look in from the railing.</p>`,
  out: { lat: 25.740354, lon: 32.60159, heading: 270 }, start: { x: 11.6, z: 5.45, to: [0, 5.45] }, exit: { x: 15.6, z: 5.45, r: 1.1 }, gap: 0, level,
  open: [{ at: [SX - 0.1, TOP + 1.2, 5.45], r: 1, face: [-0.8, -0.5, 0] }],
  lamps: [[10, 3.2, 5.45, 0.5], [6, 1.9, 5.45, 0.45], [1.8, 2.3, 5.6, 0.7], [1.8, 2.3, 1.4, 0.5], [-1.9, 1.3, 6, 0.45], [6, 1.1, -2.5, 0.5], [2.3, 2.4, -2.5, 0.75], [-1.3, 2.4, -2.5, 0.75], [0.4, 2.4, -1.2, 0.5]], glow: [0.5, 0.5],
  floor: `float n=vn(vP*2.2)+.5*vn(vP*7.); return vec3(.56,.46,.31)*(.8+.22*n);`,
  stops: [
    { name: "The passage", note: "Sixteen steps and this passage were packed with rubble. Robbers had tunnelled through twice within a few years of the burial", at: [11.6, 5.45], to: [4, 5.45], pitch: -6 },
    { name: "The antechamber", note: "Here Carter, asked if he could see anything, answered yes, wonderful things: dismantled chariots, gilded beds, chests and statues, piled on one another", at: [2.9, 5.45], to: [1.2, 0], pitch: -2 },
    { name: "Ay and the king", note: "At the right Ay, the next king, in a leopard skin, opens the mouth of Tutankhamun's mummy so that it can speak and eat again. No other royal tomb shows the heir doing this", at: [1.5, -0.2], to: [1.9, -4.5], pitch: 2 },
    { name: "The twelve baboons", note: "They greet the sun as it enters the night, one for each hour. Each name is written twice, in black and in red. Above them sails the scarab, the sun of the morning", at: [-0.95, -1.35], to: [-2.8, -2.5], pitch: 6 },
    { name: "The funeral", note: "Twelve men with white headbands drag the shrine with the king's mummy. They call: Nebkheperure, come in peace, O god", at: [1.95, -2.3], to: [3.6, -2.5], pitch: 12 },
    { name: "Hathor gives life", note: "Hathor holds the sign of life to the king's nose, and Anubis stands behind. The rest of this wall was broken away to bring the golden shrines out", at: [-1.3, -4.15], to: [-1.5, -0.5], pitch: 4 },
    { name: "The coffin", note: "Three coffins lay one inside another, the innermost of solid gold weighing 110 kilograms. Goddesses spread their wings around the corners of the stone", at: [0.75, -0.2], to: [-0.3, -2.75], pitch: -24 },
    { name: "The treasury", note: "A statue of Anubis guarded this room, which held the shrine with the king's organs", at: [5, -3.8], to: [7.5, -2], pitch: 0 },
  ],
  build,
};
