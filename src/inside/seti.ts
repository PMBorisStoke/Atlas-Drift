import { Look, type Build, type Plan, type V } from "./hall";
import { limb } from "./parts";
import { ART } from "./setiart";

/** The tomb of Seti I in the Valley of the Kings. Rooms after the plan and section in Lepsius, Denkmäler I, 96; every drawing is from Lefébure, Les hypogées royaux de Thèbes I, 1886, laid on the wall it was copied from.
 * z runs down the axis from the first step, x to the left of someone going in, y is zero at the first step, all in metres. */
const WHITE = "f0e8d4", GOLD = "ecca8d", PALE = "e2ddd0", ROCK = "c7af86", BLUE = "27406f", FLOOR = "b7a079", WOOD = "7a5a3a", STEEL = "55524c";
const AX = 3.41; // the lower half of the tomb lies this far to the left of the upper
type P2 = [number, number];
const YD = -18, YE = -18.7, YJ = -23.75, YM = -24.75, SPRING = YM + 5, W = 1.32;
/** the floor along the axis */
const DOWN: P2[] = [[0, 0], [8.5, -6.9], [9.7, -7.15], [20.2, -9.95], [21.35, -10.3], [29.2, -14.45], [30.25, -14.75], [39.45, -17.1], [40.5, -17.45], [44.2, -17.45], [45.25, YD]];
const LOW: P2[] = [[49.5, YD], [55.8, -21.35], [64.5, -22.27], [65.7, -22.45], [67.7, -23.67], [78.05, YJ]];
const along = (t: P2[], z: number): number => { for (let i = 1; i < t.length; i++) if (z <= t[i][0]) { const [a, p] = t[i - 1], [c, q] = t[i]; return p + ((q - p) * Math.max(0, z - a)) / (c - a); } return t[t.length - 1][1]; };
const f1 = (z: number) => along(DOWN, z), f2 = (z: number) => along(LOW, z);

/** drawings whose lowest part Lepsius printed in colour: how much of their height */
const PAINTED: Record<string, number> = { 152: 0.38, 155: 0.38, 158: 0.38, 160: 0.38, 163: 0.38 };
interface Face { pics?: string[]; /** room left above and below the drawings */ top?: number; foot?: number; /** openings: from, to along the wall, head height */ holes?: [number, number, number][]; col?: string; /** how much of the wall the drawings take, from its left end */ span?: number; n?: V }
/** A wall as someone in the room sees it, from its left end to its right, with its drawings side by side and its doors cut out. */
function face(b: Build, L: P2, R: P2, yb: number, yt: number, o: Face = {}): void {
  const len = Math.hypot(R[0] - L[0], R[1] - L[1]), col = o.col ?? WHITE, at = (t: number, y: number): V => [L[0] + ((R[0] - L[0]) * t) / len, y, L[1] + ((R[1] - L[1]) * t) / len], holes = o.holes ?? [], pb = yb + (o.foot ?? 0), pt = yt - (o.top ?? 0);
  const all = (o.pics ?? []).map((p) => ART[p]?.[0] ?? 1000), sum = all.reduce((a, c) => a + c, 0), span = o.span ?? len; let s = 0; const spans = all.map((w, i): [string, number, number] => { const a = s; s += (w / sum) * span; return [o.pics![i], a, s]; });
  const xs = [...new Set([0, len, ...spans.flatMap((p) => [p[1], p[2]]), ...holes.flatMap((h) => [h[0], h[1]])].map((v) => +Math.min(len, Math.max(0, v)).toFixed(4)))].sort((p, q) => p - q), ys = [...new Set([yb, yt, ...(spans.length ? [pb, pt] : []), ...holes.map((h) => h[2])].map((v) => +v.toFixed(4)))].filter((y) => y >= yb - 1e-3 && y <= yt + 1e-3).sort((p, q) => p - q);
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < ys.length; j++) {
    const a = xs[i - 1], c = xs[i], p = ys[j - 1], q = ys[j], mx = (a + c) / 2, my = (p + q) / 2; if (c - a < 1e-3 || q - p < 1e-3 || holes.some((h) => mx > h[0] && mx < h[1] && my < h[2])) continue;
    const g = my > pb && my < pt ? spans.find((k) => mx > k[1] && mx < k[2]) : undefined;
    if (g) {
      const k = PAINTED[g[0]] ?? 0, lay = (file: string, p: number, q: number, v0: number, v1: number) => q - p > 1e-3 && b.pic(file, at(a, p), at(c, p), at(c, q), at(a, q), col, [(a - g[1]) / (g[2] - g[1]), (p - pb - v0 * (pt - pb)) / ((v1 - v0) * (pt - pb)), (c - g[1]) / (g[2] - g[1]), (q - pb - v0 * (pt - pb)) / ((v1 - v0) * (pt - pb))]), m = pb + k * (pt - pb);
      lay(g[0], Math.max(p, m), q, 0, 1); if (k) lay(`${g[0]}c`, p, Math.min(q, m), 0, k);
    } else b.quad(at(a, p), at(c, p), at(c, q), at(a, q), col);
  }
}
/** A wall that slopes with its corridor: heights of ceiling and floor at the left and right end as seen. */
function slope(b: Build, L: P2, R: P2, c: P2, f: P2, pics: string[], top: number | P2, foot: number | P2, col = WHITE): void {
  const t2 = typeof top === "number" ? [top, top] : top, b2 = typeof foot === "number" ? [foot, foot] : foot, P = (t: number, h: 0 | 1 | 2 | 3): V => { const y = (q: P2 | number[]) => q[0] + (q[1] - q[0]) * t; return [L[0] + (R[0] - L[0]) * t, h === 0 ? y(f) : h === 1 ? y(f) + y(b2) : h === 2 ? y(c) - y(t2) : y(c), L[1] + (R[1] - L[1]) * t]; };
  const sum = pics.reduce((a, p) => a + ART[p][0], 0); let s = 0; b.quad(P(0, 0), P(1, 0), P(1, 1), P(0, 1), col); b.quad(P(0, 2), P(1, 2), P(1, 3), P(0, 3), col);
  for (const p of pics) { const a = s; s += ART[p][0] / sum; b.pic(p, P(a, 1), P(s, 1), P(s, 2), P(a, 2), col); }
}
/** Floor or ceiling between two cross lines. */
const deck = (b: Build, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, col: string, look: Look = Look.Plain, up = true) => b.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1], col, look, [0, up ? 1 : -1, 0]);
function steps(b: Build, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, col = FLOOR): void { const n = Math.max(1, Math.round((y0 - y1) / 0.19)); for (let i = 0; i < n; i++) { const a = z0 + ((z1 - z0) * i) / n, c = z0 + ((z1 - z0) * (i + 1)) / n, y = y0 - ((y0 - y1) * i) / n, q = y0 - ((y0 - y1) * (i + 1)) / n; b.quad([x0, y, a], [x1, y, a], [x1, y, c], [x0, y, c], col, Look.Stone, [0, 1, 0]); b.quad([x0, q, c], [x1, q, c], [x1, y, c], [x0, y, c], "a08a66", Look.Stone, [0, 0, 1]); } }
/** A narrow passage through a door, flat on both sides, with a drawing on each if there is one. */
function gate(b: Build, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, h: number, left?: string, right?: string, col = WHITE, stairs = false): void {
  for (const [x, pic] of [[x1, left], [x0, right]] as [number, string?][]) { const L: P2 = x === x1 ? [x, z0] : [x, z1], R: P2 = x === x1 ? [x, z1] : [x, z0], f: P2 = x === x1 ? [y0, y1] : [y1, y0], c: P2 = [f[0] + h, f[1] + h]; if (pic) slope(b, L, R, c, f, [pic], 0.08, 0.35, col); else b.quad([L[0], f[0], L[1]], [R[0], f[1], R[1]], [R[0], c[1], R[1]], [L[0], c[0], L[1]], col); b.wall(x, z0, x, z1); }
  if (stairs) steps(b, x0, x1, z0, z1, y0, y1); else deck(b, x0, x1, z0, z1, y0, y1, FLOOR, Look.Floor); deck(b, x0, x1, z0, z1, y0 + h, y1 + h, col, Look.Plain, false);
}
const rail = (b: Build, p: P2, q: P2, y: number) => { limb(b, [[p[0], y + 0.95, p[1], 0.022], [q[0], y + 0.95, q[1], 0.022]], STEEL, Look.Bronze, 6); const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 1.1)); for (let i = 0; i <= n; i++) b.turned(p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n, [[0.02, y], [0.02, y + 0.95]], STEEL, Look.Bronze, 6); b.wall(...p, ...q); };
/** A pillar with a scene on each side: towards the door, right, back, left. */
function pillar(b: Build, x: number, z: number, y: number, h: number, art: [string?, string?, string?, string?], col = WHITE, r = 0.53): void {
  const c: [P2, P2][] = [[[x + r, z - r], [x - r, z - r]], [[x - r, z - r], [x - r, z + r]], [[x - r, z + r], [x + r, z + r]], [[x + r, z + r], [x + r, z - r]]];
  c.forEach(([L, R], i) => { const p = art[i], k = p ? ART[p] : null; face(b, L, R, y, y + h, { col, pics: p ? [p] : [], foot: k ? Math.max(0, h - (k[1] / k[0]) * 2 * r) : 0 }); b.wall(...L, ...R); });
}

function build(b: Build): void {
  b.dim = 0.95;
  // The entrance stairs, cut into the rock.
  steps(b, -W, W, 1.5, 8.5, f1(1.5), f1(8.5)); for (const s of [-1, 1]) { b.quad([s * W, f1(1.5), 1.5], [s * W, f1(8.5), 8.5], [s * W, f1(8.5) + 3.4, 8.5], [s * W, f1(1.5) + 3.4, 1.5], ROCK, Look.Plain); b.wall(s * W, 1, s * W, 8.5); } b.quad([-W, f1(1.5) + 3.4, 1.5], [W, f1(1.5) + 3.4, 1.5], [W, f1(8.5) + 3.4, 8.5], [-W, f1(8.5) + 3.4, 8.5], ROCK);
  b.quad([-W, f1(1.5) - 0.1, 1.5], [W, f1(1.5) - 0.1, 1.5], [W, f1(1.5) + 3.4, 1.5], [-W, f1(1.5) + 3.4, 1.5], "ffffff", Look.Sky); b.wall(-W, 1.7, W, 1.7);
  face(b, [W, 8.5], [-W, 8.5], f1(8.5), f1(8.5) + 3.4, { holes: [[W - 1.04, W + 1.04, f1(8.5) + 2.5]], col: ROCK }); gate(b, -1.04, 1.04, 8.5, 9.7, f1(8.5), f1(9.7), 2.5); posts(b, 8.5, -W, W, -1.04, 1.04);
  // First corridor: the king before the sun god, then the Litany of Re; vultures on the ceiling.
  hallway(b, 0, 9.7, 20.2, f1, 2.67, ["51", "54", "57", "60"], ["69", "72", "75", "78"], 0.17, 0.45, WHITE);
  { const m = 14.95, y = (z: number) => f1(z) + 2.66, k = 1.02; for (const [p, a, c] of [["45", 9.7, m], ["48", m, 20.2]] as [string, number, number][]) b.pic(p, [k, y(a), a], [k, y(c), c], [-k, y(c), c], [-k, y(a), a], BLUE); deck(b, -W, W, 9.7, 20.2, f1(9.7) + 2.67, f1(20.2) + 2.67, BLUE, Look.Plain, false); }
  front(b, 9.7, -1.04, 1.04, f1(9.7), 2.5, 2.67, -1); front(b, 20.2, -1.04, 1.04, f1(20.2), 2.4, 2.67, 1, "63a", "66a");
  gate(b, -1.04, 1.04, 20.2, 21.35, f1(20.2), f1(21.35), 2.4, "63", "66");
  stairs(b);
  gate(b, -1.05, 1.05, 29.2, 30.25, f1(29.2), f1(30.25), 2.35, "116b", "105b");
  // Third corridor: the fourth and fifth hours of the night.
  hallway(b, 0, 30.25, 39.45, f1, 2.67, ["116", "119", "122", "124"], ["112", "111", "108", "105"], 0.2, 0.5, WHITE); deck(b, -W, W, 30.25, 39.45, f1(30.25) + 2.67, f1(39.45) + 2.67, WHITE, Look.Plain, false);
  front(b, 30.25, -1.05, 1.05, f1(30.25), 2.35, 2.67, -1); front(b, 39.45, -1.05, 1.05, f1(39.45), 2.35, 2.67, 1, "126a", "126b", "126");
  gate(b, -1.05, 1.05, 39.45, 40.5, f1(39.45), f1(40.5), 2.3);
  // The room over the old shaft.
  { const y = f1(41), t = y + 2.64, x0 = -2.4, x1 = 1.8, z0 = 40.5, z1 = 44.2; deck(b, x0, x1, z0, z1, y, y, FLOOR, Look.Floor); deck(b, x0, x1, z0, z1, t, t, BLUE, Look.Stars, false);
    face(b, [x1, z0], [x1, z1], y, t, { pics: ["132"], col: PALE }); face(b, [x0, z1], [x0, z0], y, t, { pics: ["135"], col: PALE }); face(b, [x1, z1], [x0, z1], y, t, { pics: ["138"], col: PALE, holes: [[x1 - 1.23, x1 + 0.48, y + 2.2]] });
    face(b, [x0, z0], [-1.05, z0], y, t, { pics: ["129"], col: PALE }); face(b, [-1.05, z0], [x1, z0], y, t, { col: PALE, holes: [[0, 2.1, y + 2.3]] }); ring(b, x0, x1, z0, z1, [-1.05, 1.05], [-0.48, 1.23]); }
  gate(b, -0.48, 1.23, 44.2, 45.25, f1(44.2), f1(45.25), 2.2, undefined, undefined, WHITE, true);
  // The hall with four pillars: the fifth hour of the Book of Gates, with the four peoples of the world.
  { const y = YD, t = y + 3.1, x0 = -3, x1 = 4.85, z0 = 45.25, z1 = 53.6, o = { top: 0.3, foot: 0.62 }, dx: P2 = [-1, 0.4];
    deck(b, x0, 2.25, z0, z1, y, y, FLOOR, Look.Floor); deck(b, 2.25, x1, z0, 49.5, y, y, FLOOR, Look.Floor); deck(b, 4.65, x1, 49.5, z1, y, y, FLOOR, Look.Floor); deck(b, x0, x1, z0, z1, t, t, BLUE, Look.Stars, false);
    face(b, [x1, z0], [x1, z1], y, t, { ...o, pics: ["155", "158", "160"] }); face(b, [x0, z1], [x0, z0], y, t, { ...o, pics: ["176", "174", "171"] });
    face(b, [x1, z1], [x0, z1], y, t, { ...o, pics: ["163", "165", "179"], holes: [[x1 - dx[1], x1 - dx[0], y + 2.05]] }); face(b, [x0, z0], [-0.48, z0], y, t, { ...o, pics: ["168"] }); face(b, [-0.48, z0], [1.23, z0], y, t, { holes: [[0, 1.71, y + 2.2]] }); face(b, [1.23, z0], [x1, z0], y, t, { ...o, pics: ["152"] });
    pillar(b, 1.8, 48.15, y, 3.1, ["G1E", "G1D", "G1F", "G1G"]); pillar(b, 1.8, 50.85, y, 3.1, ["G2E", "G2D", "G2F", "G2G"]); pillar(b, -1, 48.15, y, 3.1, ["D1E", "D1D", "D1F", "D1G"]); pillar(b, -1, 50.85, y, 3.1, ["D2E", "D2D", "D2F", "D2G"]);
    b.band = [y - 0.6, 1e9]; ring(b, x0, x1, z0, z1, [-0.48, 1.23], dx); b.band = [-1e9, 1e9];
    // The way down, sunk into the floor on the left.
    const g0 = 2.25, g1 = 4.65, e = 54.65; steps(b, g0, g1, 49.5, e, YD, f2(e)); for (const x of [g0, g1]) { b.quad([x, f2(49.5), 49.5], [x, f2(e), e], [x, YD, e], [x, YD, 49.5], ROCK); b.wall(x, 49.7, x, e); } deck(b, g0, g1, z1, e, YD, YD - 0.25, ROCK, Look.Plain, false); rail(b, [g0 - 0.02, 51.45], [g0 - 0.02, z1], YD);
    face(b, [g1, e], [g0, e], f2(e) - 0.05, YD, { holes: [[g1 - AX - 1.07, g1 - AX + 1.07, f2(e) + 2.3]], col: ROCK }); posts(b, e, g0, g1, AX - 1.07, AX + 1.07);
    gate(b, dx[0], dx[1], z1, e, YD, YE, 2.05, undefined, undefined, WHITE, true); }
  // The unfinished hall beside it, where the drawings were never carved.
  { const y = YE, t = y + 3.1, x0 = -5.9, x1 = 2, z0 = 54.65, z1 = 63.3, o = { top: 0.28, foot: 0.62 }; deck(b, x0, x1, z0, z1, y, y, FLOOR, Look.Floor); deck(b, x0, x1, z0, z1, t, t, WHITE, Look.Plain, false);
    face(b, [x1, z0], [x1, z1], y, t, { ...o, pics: ["184", "187", "189"] }); face(b, [x1, z1], [x0, z1], y, t, { ...o, pics: ["192", "195", "197"] }); face(b, [x0, z1], [x0, z0], y, t, { ...o, pics: ["200", "210", "208"] }); face(b, [x0, z0], [-1, z0], y, t, { ...o, pics: ["205", "203"] }); face(b, [-1, z0], [0.4, z0], y, t, { holes: [[0, 1.4, y + 2.05]] }); face(b, [0.4, z0], [x1, z0], y, t, { ...o, pics: ["181"] });
    pillar(b, -2.9, 57.3, y, 3.1, ["E1E", "E1D", "E1F", "E1G"]); pillar(b, -2.9, 60.6, y, 3.1, ["E2E", "E2D", "E2F", "E2G"]); ring(b, x0, x1, z0, z1, [-1, 0.4], null); }
  // Fourth and fifth corridors: the king at his table, and the Opening of the Mouth.
  gate(b, AX - 1.07, AX + 1.07, 54.65, 55.8, f2(54.65), f2(55.8), 2.3, "421a", "421b", GOLD);
  hallway(b, AX, 55.8, 64.5, f2, 2.67, ["221", "225", "229"], ["253", "256", "259"], 0.17, 0.5, WHITE); deck(b, AX - W, AX + W, 55.8, 64.5, f2(55.8) + 2.67, f2(64.5) + 2.67, BLUE, Look.Stars, false);
  front(b, 55.8, AX - 1.07, AX + 1.07, f2(55.8), 2.3, 2.67, -1, undefined, undefined, undefined, AX); front(b, 64.5, AX - 1.07, AX + 1.07, f2(64.5), 2.35, 2.67, 1, undefined, undefined, undefined, AX);
  gate(b, AX - 1.07, AX + 1.07, 64.5, 65.7, f2(64.5), f2(65.7), 2.35, "232", "250");
  fifth(b);
  gate(b, AX - 1.07, AX + 1.07, 70.9, 71.95, f2(70.9), f2(71.95), 2.35);
  { const y = YJ + 0.03, t = y + 2.6, x0 = AX - 2.13, x1 = AX + 2.13, z0 = 71.95, z1 = 77.1, q0 = AX - 0.47, q1 = AX + 1.1; deck(b, x0, x1, z0, z1, y, y, FLOOR, Look.Floor); deck(b, x0, x1, z0, z1, t, t, BLUE, Look.Stars, false);
    face(b, [x1, z0], [x1, z1], y, t, { pics: ["267"], col: PALE }); face(b, [x0, z1], [x0, z0], y, t, { pics: ["271"], col: PALE }); face(b, [x1, z1], [x0, z1], y, t, { pics: ["274"], col: PALE, holes: [[x1 - q1, x1 - q0, y + 2.3]] }); face(b, [x0, z0], [x1, z0], y, t, { pics: ["264"], col: PALE, holes: [[x1 - AX - 1.07, x1 - AX + 1.07, y + 2.3]] }); ring(b, x0, x1, z0, z1, [AX - 1.07, AX + 1.07], [q0, q1]);
    gate(b, q0, q1, z1, 78.05, y, YJ, 2.3, "279a", undefined, GOLD); great(b, q0, q1); }
}
/** Short pieces of wall beside a door, which stop a visitor. */
function posts(b: Build, z: number, x0: number, x1: number, g0: number, g1: number): void { b.wall(x0, z, g0, z); b.wall(g1, z, x1, z); }
/** All four sides of a room, open at the doors of its near and far end. */
function ring(b: Build, x0: number, x1: number, z0: number, z1: number, near: P2 | null, far: P2 | null): void { b.wall(x0, z0, x0, z1); b.wall(x1, z0, x1, z1); for (const [z, d] of [[z0, near], [z1, far]] as [number, P2 | null][]) if (d) posts(b, z, x0, x1, d[0], d[1]); else b.wall(x0, z, x1, z); }
/** The end of a corridor around its door. `way` 1: seen on the way in, -1: seen on the way out. */
function front(b: Build, z: number, g0: number, g1: number, y: number, h: number, H: number, way: number, left?: string, right?: string, over?: string, x = 0): void {
  const L: P2 = [x + W * way, z], R: P2 = [x - W * way, z], e = way > 0 ? [x + W - g1, x + W - g0] : [g0 - x + W, g1 - x + W]; face(b, L, R, y, y + H, { holes: [[e[0], e[1], y + h]] }); posts(b, z, x - W, x + W, g0, g1);
  const k = z - way * 0.012; if (left) b.pic(left, [x + W, y + 0.45, k], [g1, y + 0.45, k], [g1, y + H - 0.32, k], [x + W, y + H - 0.32, k], WHITE); if (right) b.pic(right, [g0, y + 0.45, k], [x - W, y + 0.45, k], [x - W, y + H - 0.32, k], [g0, y + H - 0.32, k], WHITE); if (over) b.pic(over, [x + W, y + H - 0.32, k], [x - W, y + H - 0.32, k], [x - W, y + H, k], [x + W, y + H, k], WHITE);
}
/** Both walls and the floor of a sloping corridor. Drawings are listed as seen from left to right. */
function hallway(b: Build, x: number, z0: number, z1: number, f: (z: number) => number, h: number, left: string[], right: string[], top: number, foot: number, col: string): void {
  const a = f(z0), c = f(z1); slope(b, [x + W, z0], [x + W, z1], [a + h, c + h], [a, c], left, top, foot, col); slope(b, [x - W, z1], [x - W, z0], [c + h, a + h], [c, a], right, top, foot, col); deck(b, x - W, x + W, z0, z1, a, c, FLOOR, Look.Floor); for (const s of [-1, 1]) b.wall(x + s * W, z0, x + s * W, z1);
}
/** The second corridor: a stair with long niches along both sides, where the sun god's seventy-five forms stand. */
function stairs(b: Build): void {
  const z0 = 21.35, zn = 26.24, z1 = 29.2, deep = 0.45, sill = -9.62, roof = (z: number) => -7.8 - (z - z0) * 0.262, fl = f1; steps(b, -W, W, z0, z1, fl(z0), fl(z1));
  // each: file, the stretch of wall it covers, its top and its height; then pieces from..to with the level of the foot at both
  const ART2: [string, 1 | -1, number, number, number, number, [number, number, number, number, number?][], boolean][] = [
    ["84", 1, z0, 24.24, -7.85, 3.62, [[z0, 24.24, -9.8, -11.4]], true], ["87", 1, 24.24, 26.24, -8.53, 4.05, [[24.24, 26.24, -11.6, -12.35]], true], ["90", 1, 26.24, z1, -9, 4.03, [[26.24, 27.56, -11.7, -12.6], [27.56, z1, -12.87, -12.87]], false],
    ["93", -1, z0, 24.24, -7.85, 3.7, [[z0, 24.24, -9.85, -11.4]], true], ["96", -1, 24.24, 26.24, -8.57, 4.2, [[24.24, 26.24, -11.7, -12.55]], true], ["99", -1, 26.24, z1, -9.02, 4.14, [[26.24, 27.56, -12.05, -12.7], [27.56, z1, -12.95, -12.95]], false]];
  for (const [p, s, a, c, top, h, low, niche] of ART2) {
    const put = (x: number, q0: number, q1: number, b0: number, b1: number, t0: number, t1: number) => { const e: P2[] = s > 0 ? [[q0, b0], [q1, b1], [q1, t1], [q0, t0]] : [[q1, b1], [q0, b0], [q0, t0], [q1, t1]], n = 6; for (let i = 0; i < n; i++) { const at = (t: number, up: boolean): P2 => (up ? [e[3][0] + (e[2][0] - e[3][0]) * t, e[3][1] + (e[2][1] - e[3][1]) * t] : [e[0][0] + (e[1][0] - e[0][0]) * t, e[0][1] + (e[1][1] - e[0][1]) * t]), k = [at(i / n, false), at((i + 1) / n, false), at((i + 1) / n, true), at(i / n, true)], V3 = (q: P2): V => [s * x, q[1], q[0]], uv = k.map((q): P2 => [s > 0 ? (q[0] - a) / (c - a) : (c - q[0]) / (c - a), 1 - (top - q[1]) / h]); b.pic(p, V3(k[0]), V3(k[1]), V3(k[2]), V3(k[3]), WHITE, undefined, uv); } };
    if (niche) put(W + deep, a, c, sill, sill, roof(a) - 0.02, roof(c) - 0.02);
    for (const [q0, q1, b0, b1] of low) { put(W, q0, q1, b0, b1, niche ? sill - 0.02 : roof(q0) - 0.03, niche ? sill - 0.02 : roof(q1) - 0.03); b.quad([s * W, fl(q0), q0], [s * W, fl(q1), q1], [s * W, b1, q1], [s * W, b0, q0], WHITE); }
  }
  for (const s of [-1, 1]) { b.quad([s * W, sill, z0], [s * (W + deep), sill, z0], [s * (W + deep), sill, zn], [s * W, sill, zn], WHITE, Look.Plain, [0, 1, 0]); b.quad([s * W, sill - 0.02, z0], [s * W, sill - 0.02, zn], [s * W, sill, zn], [s * W, sill, z0], WHITE); for (const z of [z0, zn]) b.quad([s * W, sill, z], [s * (W + deep), sill, z], [s * (W + deep), roof(z), z], [s * W, roof(z), z], WHITE); b.wall(s * W, z0, s * W, z1); }
  deck(b, -W - deep, W + deep, z0, zn, roof(z0), roof(zn), BLUE, Look.Plain, false); deck(b, -W, W, zn, z1, roof(zn), roof(z1), BLUE, Look.Plain, false); { const y = (z: number) => roof(z) - 0.012, c = 27.2; b.pic("81", [-W, y(c), c], [-W, y(z0), z0], [W, y(z0), z0], [W, y(c), c], BLUE); }
  face(b, [-W - deep, z0], [W + deep, z0], fl(z0), roof(z0), { holes: [[W + deep - 1.04, W + deep + 1.04, fl(z0) + 2.4]] }); posts(b, z0, -W, W, -1.04, 1.04);
  const y = fl(z1), t = roof(z1), k = z1 - 0.012; face(b, [W, z1], [-W, z1], y, t, { holes: [[W - 1.05, W + 1.05, y + 2.35]] }); posts(b, z1, -W, W, -1.05, 1.05); b.pic("102", [W, t - 0.72, k], [-W, t - 0.72, k], [-W, t, k], [W, t, k], GOLD); b.pic("102b", [0.8, t - 0.74 - 1.2, k], [-0.8, t - 0.74 - 1.2, k], [-0.8, t - 0.74, k], [0.8, t - 0.74, k], GOLD);
}
/** The fifth corridor, down a few steps. */
function fifth(b: Build): void {
  const z0 = 65.7, z1 = 70.9, zs = 67.7, y0 = f2(z0), y1 = f2(zs), c = (z: number) => y0 + 2.67 - ((z - z0) / (z1 - z0)) * 1.1, top = -20.17, h = 3, rim = -22.3; steps(b, AX - W, AX + W, z0, zs, y0, y1); deck(b, AX - W, AX + W, zs, z1, y1, y1, FLOOR, Look.Floor); deck(b, AX - W, AX + W, z0, z1, c(z0), c(z1), BLUE, Look.Stars, false);
  for (const [s, big, rest] of [[1, "235", ["238", "241a"]], [-1, "247", ["241b", "244"]]] as [number, string, string[]][]) {
    const x = AX + s * W, V3 = (z: number, y: number): V => [x, y, z], d = y0 - 0.02, g = Math.max(top - h, y1 + 0.05), uv = (z: number, y: number): P2 => [s > 0 ? (z - z0) / (zs - z0) : (zs - z) / (zs - z0), 1 - (top - y) / h], q: P2[] = s > 0 ? [[z0, d], [zs, g], [zs, top], [z0, top]] : [[zs, g], [z0, d], [z0, top], [zs, top]]; b.pic(big, V3(...q[0]), V3(...q[1]), V3(...q[2]), V3(...q[3]), WHITE, undefined, q.map((e) => uv(...e)));
    b.quad(V3(z0, y0 - 0.02), V3(zs, y1), V3(zs, g), V3(z0, d), WHITE); b.quad(V3(z0, top), V3(zs, top), V3(zs, c(zs)), V3(z0, c(z0)), WHITE);
    const e0 = c(zs) - top, L: P2 = s > 0 ? [x, zs] : [x, z1], R: P2 = s > 0 ? [x, z1] : [x, zs], cc: P2 = s > 0 ? [c(zs), c(z1)] : [c(z1), c(zs)], off: P2 = s > 0 ? [e0, 0.12] : [0.12, e0]; slope(b, L, R, cc, [y1, y1], rest, off, rim - y1); b.wall(x, z0, x, z1);
  }
  front(b, z0, AX - 1.07, AX + 1.07, y0, 2.35, 2.67, -1, undefined, undefined, undefined, AX); front(b, z1, AX - 1.07, AX + 1.07, y1, 2.35, c(z1) - y1, 1, "261a", "261b", "261", AX);
}
/** The great hall, the vault beyond it and the rooms around them. */
function great(b: Build, q0: number, q1: number): void {
  const x0 = AX - 4.2, x1 = AX + 4.2, z0 = 78.05, zj = 86.6, t = YJ + 3.15, o = { top: 0.2, foot: 0.6, col: GOLD }, kz: P2 = [79.68, 80.64], lz: P2 = [79.62, 80.58];
  deck(b, x0, x1, z0, 85.5, YJ, YJ, FLOOR, Look.Floor); for (const [a, c] of [[x0, AX - 1.03], [AX + 1.03, x1]]) deck(b, a, c, 85.5, zj, YJ, YJ, FLOOR, Look.Floor); steps(b, AX - 1.03, AX + 1.03, 85.5, zj, YJ, YM); for (const s of [-1, 1]) b.quad([AX + s * 1.03, YM, 85.5], [AX + s * 1.03, YM, zj], [AX + s * 1.03, YJ, zj], [AX + s * 1.03, YJ, 85.5], ROCK);
  deck(b, x0, x1, z0, zj, t, t, BLUE, Look.Stars, false);
  face(b, [x1, z0], [x1, zj], YJ, t, { ...o, pics: ["285", "287", "290"], holes: [[kz[0] - z0, kz[1] - z0, YJ + 2]] }); face(b, [x0, zj], [x0, z0], YJ, t, { ...o, pics: ["315", "314", "311"], holes: [[zj - lz[1], zj - lz[0], YJ + 2]] });
  face(b, [x0, z0], [q0, z0], YJ, t, { ...o, pics: ["308"] }); face(b, [q1, z0], [x1, z0], YJ, t, { ...o, pics: ["282"] }); face(b, [q0, z0], [q1, z0], YJ, t, { holes: [[0, q1 - q0, YJ + 2.3]], col: GOLD }); b.pic("279", [q0 - 0.35, YJ + 2.32, z0 + 0.012], [q1 + 0.35, YJ + 2.32, z0 + 0.012], [q1 + 0.35, YJ + 2.9, z0 + 0.012], [q0 - 0.35, YJ + 2.9, z0 + 0.012], GOLD); posts(b, z0, x0, x1, q0, q1);
  const G: [string?, string?, string?, string?][] = [["J1E", "J1D", "J1F", "J1G"], ["J2Ec", "J2D", "J2F", "J2G"], ["J3E", "J3D", "J3F", "J3G"]], D: typeof G = [["K1E", "K1D", "K1F", undefined], [], ["K3E", "K3D", "K3F", "K3G"]]; [80.6, 83.25, 85.95].forEach((z, i) => { pillar(b, AX + 1.56, z, YJ, 3.15, G[i], GOLD); pillar(b, AX - 1.56, z, YJ, 3.15, D[i], GOLD); });
  for (const s of [-1, 1]) { const a: P2 = [AX + s * 2.09, zj - 0.06], c: P2 = [AX + s * 4.2, zj - 0.06]; rail(b, a, c, YJ); b.wall(AX + s * 1.03, 85.5, AX + s * 1.03, zj); }
  b.wall(x0, z0, x0, lz[0]); b.wall(x0, lz[1], x0, zj); b.wall(x1, z0, x1, kz[0]); b.wall(x1, kz[1], x1, zj);
  // First room on the left: the third part of the Book of Gates. First on the right: the Heavenly Cow.
  const through = (xa: number, xb: number, z: P2, y: number, h: number, col = WHITE) => { for (const e of z) { b.quad([xa, y, e], [xb, y, e], [xb, y + h, e], [xa, y + h, e], col); b.wall(xa, e, xb, e); } deck(b, Math.min(xa, xb), Math.max(xa, xb), z[0], z[1], y, y, FLOOR, Look.Floor); deck(b, Math.min(xa, xb), Math.max(xa, xb), z[0], z[1], y + h, y + h, col, Look.Plain, false); };
  { const a = x1 + 0.7, c = a + 2.7, n = 77.7, m = 80.95, T = YJ + 2.7; through(x1, a, kz, YJ, 2); deck(b, a, c, n, m, YJ, YJ, FLOOR, Look.Floor); deck(b, a, c, n, m, T, T, BLUE, Look.Stars, false);
    face(b, [a, n], [c, n], YJ, T, { pics: ["299"], foot: 0.5, top: 0.15 }); face(b, [c, n], [c, m], YJ, T, { pics: ["302"], foot: 0.5, top: 0.15 }); face(b, [c, m], [a, m], YJ, T, { pics: ["305"], foot: 0.5, top: 0.15 }); face(b, [a, kz[0]], [a, n], YJ, T, { pics: ["296"], foot: 0.5, top: 0.15 }); face(b, [a, kz[1]], [a, kz[0]], YJ, T, { holes: [[0, 0.96, YJ + 2]] }); face(b, [a, m], [a, kz[1]], YJ, T, { pics: ["305a"], foot: 0.5, top: 0.15 });
    b.wall(a, n, c, n); b.wall(c, n, c, m); b.wall(c, m, a, m); b.wall(a, n, a, kz[0]); b.wall(a, kz[1], a, m); }
  { const a = x0 - 0.8, c = a - 2.6, n = 78, m = 81.2, T = YJ + 2.7; through(x0, a, lz, YJ, 2); deck(b, c, a, n, m, YJ, YJ, FLOOR, Look.Floor); deck(b, c, a, n, m, T, T, BLUE, Look.Stars, false);
    face(b, [a, m], [c, m], YJ, T, { pics: ["328"], foot: 0.5, top: 0.15 }); face(b, [c, m], [c, n], YJ, T, { pics: ["325"], foot: 0.5, top: 0.15 }); face(b, [c, n], [a, n], YJ, T, { pics: ["322"], foot: 0.5, top: 0.15 }); face(b, [a, n], [a, lz[0]], YJ, T, { pics: ["319"], foot: 0.5, top: 0.15 }); face(b, [a, lz[0]], [a, lz[1]], YJ, T, { holes: [[0, 0.96, YJ + 2]] }); face(b, [a, lz[1]], [a, m], YJ, T);
    b.wall(a, n, c, n); b.wall(c, n, c, m); b.wall(c, m, a, m); b.wall(a, n, a, lz[0]); b.wall(a, lz[1], a, m); }
  vault(b, through);
}
/** The burial chamber under its painted sky. */
function vault(b: Build, through: (xa: number, xb: number, z: P2, y: number, h: number, col?: string) => void): void {
  const x0 = AX - 4.7, x1 = AX + 4.7, z0 = 86.6, z1 = 92.5, y = YM, rise = 1.05, o = { foot: 0.3, top: 0, col: GOLD }, nz: P2 = [86.78, 87.84], oz: P2 = [91.15, 92.1], px: P2 = [5.8, 7.6], pit: [number, number, number, number] = [1.75, 4.05, 88.75, z1], lo = y - 0.95;
  for (const [a, c, e, g] of [[x0, pit[0], z0, z1], [pit[1], x1, z0, z1], [pit[0], pit[1], z0, pit[2]]]) deck(b, a, c, e, g, y, y, FLOOR, Look.Floor);
  const arc = (v: number): P2 => [z0 + (z1 - z0) * v, SPRING + rise * (1 - (2 * v - 1) ** 2) ** 0.62]; b.sheet(4, 40, (u, v) => { const [z, h] = arc(v); return [x0 + (x1 - x0) * u, h + 0.02, z]; }, BLUE);
  { const n = 36, d: number[] = [0]; for (let i = 1; i <= n; i++) { const p = arc((i - 1) / n), q = arc(i / n); d.push(d[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); } for (let i = 0; i < n; i++) { const [za, ya] = arc(i / n), [zc, yc] = arc((i + 1) / n); b.pic("376", [x0, ya, za], [x1, ya, za], [x1, yc, zc], [x0, yc, zc], BLUE, [0, d[i] / d[n], 1, d[i + 1] / d[n]]); } }
  // The ends of the vault, with Isis and Nephthys spreading their wings.
  for (const [x, p] of [[x1, "341i"], [x0, "341n"]] as [number, string][]) for (let i = 0; i < 24; i++) { const u0 = i / 24, u1 = (i + 1) / 24, s = x === x1 ? 1 : -1, V3 = (u: number, top: boolean): V => { const [z, h] = arc(s > 0 ? u : 1 - u); return [x, top ? h : SPRING, z]; }, k = (u: number) => (arc(s > 0 ? u : 1 - u)[1] - SPRING) / rise; b.pic(p, V3(u0, false), V3(u1, false), V3(u1, true), V3(u0, true), GOLD, undefined, [[u0, 0], [u1, 0], [u1, k(u1)], [u0, k(u0)]]); }
  face(b, [x1, z0], [x1, z1], y, SPRING, { ...o, pics: ["344", "347", "350"], holes: [[nz[0] - z0, nz[1] - z0, y + 2.3]] }); face(b, [x1, z1], [x0, z1], y, SPRING, { ...o, pics: ["356", "358", "361", "364"], holes: [[x1 - px[1], x1 - px[0], y + 2.5]] }); face(b, [x0, z1], [x0, z0], y, SPRING, { ...o, pics: ["367", "370"], span: 4.1, holes: [[z1 - oz[1], z1 - oz[0], y + 2]] });
  // Above and beside the opening to the great hall.
  { const t = YJ + 3.15, a = AX - 4.2, c = AX + 4.2; b.quad([x0, t, z0], [x1, t, z0], [x1, SPRING, z0], [x0, SPRING, z0], GOLD); b.pic("band", [x0, SPRING - 0.78, z0 + 0.012], [x1, SPRING - 0.78, z0 + 0.012], [x1, SPRING - 0.02, z0 + 0.012], [x0, SPRING - 0.02, z0 + 0.012], GOLD); face(b, [x0, z0], [a, z0], y, t, { pics: ["373"], foot: 1.1, col: GOLD }); face(b, [c, z0], [x1, z0], y, t, { col: GOLD }); for (const [p, q] of [[a, AX - 1.03], [AX + 1.03, c]]) { b.quad([p, y, z0], [q, y, z0], [q, YJ, z0], [p, YJ, z0], ROCK); } b.wall(x0, z0, AX - 1.03, z0); b.wall(AX + 1.03, z0, x1, z0); }
  b.wall(x0, z0, x0, oz[0]); b.wall(x0, oz[1], x0, z1); b.wall(x1, z0, x1, nz[0]); b.wall(x1, nz[1], x1, z1); posts(b, z1, x0, x1, px[0], px[1]);
  // Where the alabaster coffin stood, a shaft leads on into the rock.
  { const [a, c, e, g] = pit; steps(b, a, c, e, e + 1.3, y, lo); deck(b, a, c, e + 1.3, g, lo, lo, FLOOR, Look.Stone); for (const x of [a, c]) { b.quad([x, lo, e], [x, lo, g], [x, y, g], [x, y, e], ROCK); rail(b, [x + (x === a ? -0.05 : 0.05), e + 0.1], [x + (x === a ? -0.05 : 0.05), g], y); } b.quad([a, lo, g], [c, lo, g], [c, y, g], [a, y, g], "3a3024"); b.quad([a + 0.5, lo, g - 0.01], [c - 0.5, lo, g - 0.01], [c - 0.5, y - 0.1, g - 0.01], [a + 0.5, y - 0.1, g - 0.01], "0c0a08"); }
  // The side room on the left, with its stone shelf and the sixth to eighth hours of the night.
  { const a = x1 + 0.85, c = a + 8.05, n = 83, m = 91.2, T = y + 3.3, p = { foot: 0, top: 0.1 }; through(x1, a, nz, y, 2.3); deck(b, a, c, n, m, y, y, FLOOR, Look.Floor); deck(b, a, c, n, m, T, T, BLUE, Look.Stars, false);
    const S = 1.14, w = 0.86, h = y + S, up = { foot: -S, top: 0.1 }, lo2 = { foot: 0, top: 0.1 + h - T };
    for (const [L, R, l, r, pics] of [[[a, n], [c, n], [a, n + w], [c - w, n + w], ["398", "401", "404"]], [[c, n], [c, m], [c - w, n + w], [c - w, m - w], ["407", "410", "413"]], [[c, m], [a, m], [c - w, m - w], [a, m - w], ["392", "389", "386"]]] as [P2, P2, P2, P2, string[]][]) { face(b, L, R, h, T, { ...up, pics }); face(b, l, r, y, h, { ...lo2, pics }); b.wall(...l, ...r); }
    deck(b, a, c, n, n + w, h, h, WHITE); deck(b, a, c, m - w, m, h, h, WHITE); deck(b, c - w, c, n + w, m - w, h, h, WHITE);  face(b, [a, nz[0]], [a, n], y, T, { ...p, pics: ["395"] }); face(b, [a, nz[1]], [a, nz[0]], y, T, { holes: [[0, 1.06, y + 2.3]] }); face(b, [a, m], [a, nz[1]], y, T, { ...p, pics: ["383"] });
    b.wall(a, n, a, nz[0]); b.wall(a, nz[1], a, m);
    pillar(b, AX + 9.8, 85.5, y, 3.3, ["N1G", undefined, "N1D", "N1F"]); pillar(b, AX + 9.8, 88.8, y, 3.3, []); }
  // Bare rooms: on the right, and the long hall at the very end.
  { const a = x0 - 1, c = a - 2.65, n = 89.3, m = 92.5, T = y + 2.5; through(x0, a, oz, y, 2); deck(b, c, a, n, m, y, y, FLOOR, Look.Floor); deck(b, c, a, n, m, T, T, WHITE, Look.Plain, false); face(b, [a, m], [c, m], y, T); face(b, [c, m], [c, n], y, T); face(b, [c, n], [a, n], y, T); face(b, [a, n], [a, m], y, T, { holes: [[oz[0] - n, oz[1] - n, y + 2]] }); b.wall(a, n, c, n); b.wall(c, n, c, m); b.wall(c, m, a, m); b.wall(a, n, a, oz[0]); b.wall(a, oz[1], a, m); }
  { const n = 94.7, m = 100.1, a = AX - 3.2, c = AX + 10, T = y + 3; gate(b, px[0], px[1], z1, n, y, y, 2.5, undefined, undefined, ROCK); deck(b, a, c, n, m, y, y, FLOOR, Look.Stone); deck(b, a, c, n, m, T, T, ROCK, Look.Plain, false); const k = { col: ROCK }; face(b, [c, n], [c, m], y, T, k); face(b, [c, m], [a, m], y, T, k); face(b, [a, m], [a, n], y, T, k); face(b, [a, n], [c, n], y, T, { ...k, holes: [[px[0] - a, px[1] - a, y + 2.5]] }); ring(b, a, c, n, m, px, null); for (const d of [8, 5.3, 1.7, -0.93]) pillar(b, AX + d, 97.5, y, 3, [], ROCK); }
}

function level(x: number, z: number, _from: number): number {
  if (z < 45.25) return f1(z);
  if (z < 53.6) return x > 2.25 && z > 49.5 && x < 4.65 ? f2(z) : YD;
  if (x < 2.02 && z < 54.65) return YD - ((z - 53.6) / 1.05) * 0.7; if (x < 2.02 && z < 63.4 && x < AX - W) return YE;
  if (z < 85.5) return x > 8.5 && z > 82 ? YM : f2(z);
  if (x < AX + 4.2 && x > AX - 4.2 && z < 86.6) return Math.abs(x - AX) < 1.03 ? YJ - (z - 85.5) / 1.1 : YJ;
  if (x > 1.75 && x < 4.05 && z > 88.75 && z < 92.5) return YM - Math.min(0.95, ((z - 88.75) / 1.3) * 0.95);
  return YM;
}

export const SETI: Plan = {
  id: "seti", name: "Inside the tomb of Seti I", lat: 25.73989, lon: 32.60189, turn: 36, art: "seti",
  about: `<p>The longest and most finely carved tomb in the Valley of the Kings, cut for the pharaoh who died about 1279 BC and found by Giovanni Belzoni in 1817. Every wall carries the line drawing that Eugène Lefébure and his team copied from that very wall in 1883, gaps and breaks included, so each text stands where it really is. The rooms follow the plan measured by Karl Richard Lepsius in the 1840s.</p><p>The real figures are fully painted. Here the grounds are right, white or yellow, and the ceilings blue and gold, but most figures are shown as drawn, in line. Where Lepsius printed the colours, they are laid in: the lower procession and one pillar in the first pillared hall. Heights of doors, rails and lamps are by eye. The king's alabaster coffin is in Sir John Soane's Museum in London.</p>`,
  out: { lat: 25.73997, lon: 32.60199, heading: 216 }, start: { x: 0, z: 9.2, to: [0, 20] }, exit: { x: 0, z: 3.6, r: 1.2 }, gap: 0, level,
  open: [{ at: [0, 0.6, 1.7], r: 1.2, face: [0, -0.5, 0.8] }],
  lamps: [[0, -5.6, 12.5, 0.5], [0, -7.3, 18, 0.5], [0, -9.6, 25, 0.6], [0, -13.2, 33, 0.5], [0, -14.8, 38, 0.5], [-0.3, -15.2, 42.3, 0.55], [0.4, -15.3, 49.5, 0.75], [-1.5, -16, 59, 0.7], [AX, -19.7, 60, 0.5], [AX, -21.2, 68.6, 0.5], [AX, -21.6, 74.5, 0.6], [AX, -21, 80.6, 0.6], [AX, -21, 84.6, 0.6], [AX, -20.6, 89.5, 0.85], [AX + 9.8, -22, 87.1, 0.8], [AX + 3, -22.3, 97, 0.5]], glow: [0.5, 0.5],
  floor: `vec2 q=m/vec2(.14,2.4); q.x+=.0; float e=abs(fract(q.x)-.5); return c*(.86+.16*vn(vP*3.)+.1*h2(floor(q)))*(1.-.35*smoothstep(.46-px*3.,.5,e)*smoothstep(.06,.0,px));`,
  stops: [
    { name: "The first corridor", note: "Seti greets the sun god. Behind him runs the Litany of Re, which greets the sun in 75 forms", at: [-0.4, 11.3], to: [1.3, 12.4], pitch: -2 },
    { name: "The second corridor", note: "The sun's 75 forms stand in long niches above the stair. Anubis, Isis and Nephthys guard the far end", at: [0, 22], to: [0, 30], pitch: -14 },
    { name: "The room over the shaft", note: "A shaft was dug here against floods and robbers. Seti offers wine to Hathor and meets Osiris", at: [-1.6, 42.3], to: [1.8, 42.5], pitch: 0 },
    { name: "The four peoples of the world", note: "Low on this wall walk Egyptians, people of the Levant, Nubians and Libyans, four of each, all in the care of the gods", at: [3.1, 46.8], to: [4.85, 47.2], pitch: -14 },
    { name: "Osiris enthroned", note: "Horus leads the king before Osiris, with Hathor behind. Belzoni took this hall for the end of the tomb", at: [1.6, 52], to: [1.6, 53.6], pitch: 0 },
    { name: "The hall of drawings", note: "Here the work stopped. Sure brush lines show what the carvers were meant to follow, for the last hours before sunrise", at: [-1.2, 56], to: [1, 63], pitch: 0 },
    { name: "The Opening of the Mouth", note: "Priests give the king's statue back its breath, speech and sight", at: [AX, 64.9], to: [AX, 72], pitch: -12 },
    { name: "The great hall", note: "Six pillars before the burial vault. The Book of Gates runs around the walls", at: [AX + 0.3, 78.7], to: [AX, 90], pitch: -4 },
    { name: "The Heavenly Cow", note: "The sky as a cow, held up by gods, with the story of how Re left the earth to live on its back", at: [-1.9, 79.9], to: [-5, 79.5], pitch: 0 },
    { name: "The painted sky", note: "One of the oldest star maps known: a hippopotamus with a crocodile, a lion and a bull for the northern stars, and the star groups that told the hours on the other half", at: [0.3, 90.2], to: [AX + 1, 89.5], pitch: 42 },
    { name: "The room of the shelf", note: "Offerings lay along this stone shelf, under the sixth to eighth hours of the sun's journey through the night", at: [10.2, 87.3], to: [17, 87.1], pitch: 0 },
  ],
  build,
};
