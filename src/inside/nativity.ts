import { Look, type Build, type Plan, type V } from "./hall";

/** The Church of the Nativity. Measured from the 1:200 plan and sections and the 1:50 drawing of the grotto door in "The Church of the Nativity at Bethlehem" (Harvey, Lethaby, Dalton, Cruso, Headlam, 1910), and lined up with the church on today's map.
 *  The wall that cut off the choir then was taken down soon after and is left out. By eye: how deep the grotto lies, its rock roof, lamps, hangings and altars; the mosaics are simplified after the plates in colour.
 *  Metres from the inner face of the nave's west wall, on the middle line: x along the church to the east, z to its south. */
type P2 = [number, number];
const WALL = "d6cdb9", STONE = "cfc3a8", RED = "b58a6c", CAP = "e0d3b8", WOOD = "6d4d31", DARKWOOD = "4a3421", MARBLE = "ddd6c8", GOLD = "c79a3e", ROCK = "57493b", SILVER = "cfd0cc";
const IN = 5.15, OUT = 9.37, SIDE = 13.17, BAY = 2.725, X1 = 30.2, TW = 31.3, TE = 40.66, AE = 45.4, SCREEN = 45.6, EAST = 50.2, CX = 35.98, COL = 5.42, BEAM = 6.1, TIE = 14.15, RIDGE = 18.1, CHOIR = 0.7, SILL = -1.17, CAVE = -3.3, MANGER = -3.75, DOOR = 43.36;
/** The curved stairs down: both edges from the door to the cave. */
const NORTH: [P2[], P2[]] = [[[42.85, -4.7], [42.54, -3.67], [41.5, -2.75], [40.97, -2.32]], [[43.88, -4.7], [44.1, -3.9], [43.55, -2.6], [42.39, -1.43]]];
const SOUTH: [P2[], P2[]] = [[[42.84, 4.7], [42.35, 3.95], [41.8, 3.1], [41.4, 2.55]], [[43.9, 4.7], [44.1, 3.7], [44.05, 2.9], [42.91, 2.08]]];
const HALL: P2[] = [[40.97, -2.32], [39.5, -1.5], [37, -0.61], [32.5, -0.26], [31.94, -0.23], [31.94, 2], [32, 2.83], [38.73, 2.16]], MORE: P2[] = [[40.07, 1.86], [41.4, 2.55], [42.91, 2.08], [42.4, 1.26], [42.4, -0.68], [42.39, -1.43]];
const CRIB: P2[] = [[38.73, 2.16], [37.76, 3.2], [38.28, 4.45], [39.03, 4.95], [41.3, 4.35], [40.82, 2.98], [40.07, 1.86]];
const within = (l: P2[], x: number, z: number) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [a, b] = l[i], [u, v] = l[j]; if (b > z !== v > z && x < ((u - a) * (z - b)) / (v - b) + a) c = !c; } return c; };
const mix = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const on = (l: P2[], t: number): P2 => { const g = Math.min(l.length - 1.0001, Math.max(0, t * (l.length - 1))), i = Math.floor(g); return mix(l[i], l[i + 1], g - i); };
/** How far down a stair a point is, or -1 when beside it. */
function down([L, R]: [P2[], P2[]], x: number, z: number): number {
  if (!within([...L, ...[...R].reverse()], x, z)) return -1;
  let best = 0, least = 1e9; for (let i = 0; i <= 24; i++) { const a = on(L, i / 24), b = on(R, i / 24), dx = b[0] - a[0], dz = b[1] - a[1], q = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))), d = Math.hypot(a[0] + dx * q - x, a[1] + dz * q - z); if (d < least) { least = d; best = i / 24; } }
  return best;
}
/** Every floor at a spot; the highest one that can be stepped onto from `from` counts. */
function level(x: number, z: number, from: number): number {
  const l: number[] = [], s = Math.abs(z), pit = Math.hypot(x - DOOR, s - IN);
  if ((x > X1 && x < EAST && s < IN) || (x >= EAST && Math.hypot(x - EAST, z) < 4.2)) l.push(CHOIR);
  else if (s >= IN - 0.05 && pit < 2.27) l.push(SILL * Math.min(1, (2.27 - pit) / 1.8));
  else { const front = x > X1 - 1 && x <= X1 && s < 3 ? (x - X1 + 1) * CHOIR : 0, side = Math.max(0, ...[33.1, 39.4].map((c) => 1.25 - Math.hypot(x - c, s - IN))) * (CHOIR / 1.25); l.push(Math.max(front, side)); }
  if (s > 4.65 && s < IN + 0.02 && Math.abs(x - DOOR) < 0.62) l.push(SILL);
  for (const w of [NORTH, SOUTH]) { const t = down(w, x, z); if (t >= 0) l.push(SILL + (CAVE - SILL) * t); }
  if (within(CRIB, x, z)) l.push(MANGER); else if (within([...HALL, ...MORE], x, z) || (x > 42.3 && x < 43.7 && Math.abs(z - 0.2) < 0.9)) l.push(CAVE);
  const can = l.filter((h) => h <= from); return can.length ? Math.max(...can) : Math.min(...l);
}

/** Along a wall: u metres on, y up, w off its face. */
type Face = (u: number, y: number, w?: number) => V;
const face = (a: P2, c: P2): [Face, number] => { const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L; return [(u, y, w = 0) => [a[0] + ux * u - uz * w, y, a[1] + uz * u + ux * w], L]; };
/** A wall with round-headed or square openings: middle, half width, foot, top. */
function wall(b: Build, a: P2, c: P2, y0: number, y1: number, holes: [number, number, number, number, boolean?][] = [], thick = 0.6, col = WALL, look: Look = Look.Plain): void {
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
function pane(b: Build, a: P2, c: P2, m: number, h: number, foot: number, top: number, square = false): void {
  const [P] = face(a, c), spring = square ? top : top - h; b.sheet(square ? 1 : 12, 1, (i, v) => { const x = (i * 2 - 1) * h; return P(m + x, foot + (spring + (square ? 0 : Math.sqrt(Math.max(0, h * h - x * x))) - foot) * v, 0.05); }, "ffffff", Look.Sky);
  for (const s of [-1, 1]) { for (const k of [-0.33, 0.33]) b.quad(P(m + k * h - 0.025, foot, s * 0.08), P(m + k * h + 0.025, foot, s * 0.08), P(m + k * h + 0.025, top - h * 0.08, s * 0.08), P(m + k * h - 0.025, top - h * 0.08, s * 0.08), DARKWOOD); for (let y = foot + 0.6; y < spring + 0.1; y += 0.6) b.quad(P(m - h, y, s * 0.08), P(m + h, y, s * 0.08), P(m + h, y + 0.05, s * 0.08), P(m - h, y + 0.05, s * 0.08), DARKWOOD); }
}
const shut = (b: Build, l: P2[]) => { for (let i = 1; i < l.length; i++) b.wall(...l[i - 1], ...l[i]); };
const floor = (b: Build, x0: number, z0: number, x1: number, z1: number, y = 0) => b.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], "ffffff", Look.Floor, [0, 1, 0]);
/** A beam from one point to another, square in section. */
function beam(b: Build, p: V, q: V, w: number, h: number, col = WOOD): void {
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], f = Math.hypot(dx, dz) || 1, L = Math.hypot(f, dy), sx = (-dz / f) * w * 0.5, sz = (dx / f) * w * 0.5, ux = ((-dy * dx) / (f * L)) * h * 0.5, uy = (f / L) * h * 0.5, uz = ((-dy * dz) / (f * L)) * h * 0.5;
  const c = (o: V, a: number, d: number): V => [o[0] + sx * a + ux * d, o[1] + uy * d, o[2] + sz * a + uz * d];
  for (const [a, d, e, g] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) b.quad(c(p, a, d), c(q, a, d), c(q, e, g), c(p, e, g), col, Look.Plain);
}
/** An oil lamp on its chain. */
function lamp(b: Build, x: number, z: number, y: number, top: number, col = SILVER, k = 1): void { b.box(x - 0.01, y, z - 0.01, x + 0.01, top, z + 0.01, "3a3024", Look.Bronze); b.turned(x, z, [[0.02, y - 0.42 * k], [0.12 * k, y - 0.3 * k], [0.16 * k, y - 0.12 * k], [0.08 * k, y], [0.02, y + 0.12 * k]], col, Look.Gold, k < 0.6 ? 8 : 12); b.turned(x, z, [[0.05 * k, y - 0.13 * k], [0.05 * k, y - 0.02 * k]], "ffb14a", Look.Glow, 5); }

function build(b: Build): void {
  b.band = [-0.6, 1e9]; porch(b); nave(b); arms(b); choir(b); roofs(b); mosaics(b); pits(b);
  b.band = [-1e9, -0.9]; cave(b); b.band = [-1e9, 1e9];
}

/** The Door of Humility and the porch behind it. */
function porch(b: Build): void {
  const W = -7.14, E = -1.1, N = -1.63, S = 7.7, H = 6.4; b.dim = 0.62;
  wall(b, [W - 0.5, N], [W - 0.5, S], 0, H, [[1.93, 0.39, 0, 1.2, true]], 1, STONE, Look.Stone); wall(b, [-0.55, N], [-0.55, S], 0, H, [[1.63, 1.15, 0, 3.3, true]], 1.1, STONE, Look.Stone); wall(b, [W, N - 0.2], [E, N - 0.2], 0, H, [], 0.4, STONE, Look.Stone); wall(b, [W, S + 0.2], [E, S + 0.2], 0, H, [], 0.4, STONE, Look.Stone);
  b.sheet(16, 16, (u, v) => { const k = (q: number) => Math.sqrt(Math.max(0, 1 - (q * 2 - 1) ** 2)); return [W + (E - W) * u, 3.9 + 2.4 * Math.max(k(u), k(v)), N + (S - N) * v]; }, STONE, Look.Plain); floor(b, W - 1.1, N, 0, S); b.dim = 1;
  b.quad([W - 1.05, 0, -0.2], [W - 1.05, 0, 0.8], [W - 1.05, 1.25, 0.8], [W - 1.05, 1.25, -0.2], "dfe6ea", Look.Glow);
  shut(b, [[W, 0.69], [W, S], [E, S], [E, 1.15], [0, 1.15]]); shut(b, [[W - 1.1, -0.09], [W, -0.09], [W, N], [E, N], [E, -1.15], [0, -1.15]]); shut(b, [[W - 1.1, 0.69], [W, 0.69]]);
  // The old carved door of 1227: only its upper half is left. Both leaves stand open.
  for (const s of [-1, 1]) { b.quad([-0.02, 0, s * 1.15], [0.95, 0, s * 1.4], [0.95, 3.2, s * 1.4], [-0.02, 3.2, s * 1.15], WOOD); for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) { const x = 0.1 + k * 0.42, y = 1.55 + r * 0.4; b.quad([x, y, s * (1.13 + x * 0.26)], [x + 0.34, y, s * (1.13 + (x + 0.34) * 0.26)], [x + 0.34, y + 0.32, s * (1.13 + (x + 0.34) * 0.26)], [x, y + 0.32, s * (1.13 + x * 0.26)], DARKWOOD); } b.wall(0, s * 1.15, 0.95, s * 1.4); }
}

/** Five aisles between four rows of red limestone columns that carry wooden beams. */
function nave(b: Build): void {
  floor(b, 0, -SIDE, X1, SIDE); floor(b, X1, IN, TW, SIDE); floor(b, X1, -SIDE, TW, -IN);
  for (const s of [-1, 1]) {
    for (const r of [IN, OUT]) { for (let i = 0; i < 10; i++) b.column(2.74 + BAY * i, s * r, 0, COL, 0.36, RED, CAP, true, 14); b.box(-0.05, 0, s * r - 0.36, 0.35, COL, s * r + 0.36, STONE, Look.Marble, true); b.box(0, COL, s * r - 0.38, X1 + 0.4, BEAM - 0.1, s * r + 0.38, WOOD); b.box(0, BEAM - 0.1, s * r - 0.46, X1 + 0.4, BEAM, s * r + 0.46, CAP); }
    b.column(X1, s * OUT, 0, COL, 0.36, RED, CAP, true, 14); wall(b, [0, s * OUT], [X1, s * OUT], BEAM, 6.75, [], 0.55);
    const w: [number, number, number, number][] = Array.from({ length: 11 }, (_, i) => [1.37 + BAY * i, 0.72, 10.1, 12.6]); wall(b, [0, s * IN], [TW + 0.25, s * IN], BEAM, TIE + 0.3, w); for (const [m, h, f, t] of w) pane(b, [0, s * IN], [X1, s * IN], m, h, f, t);
    const low: [number, number, number, number, boolean][] = [4, 11, 18, 25].map((x) => [x, 0.42, 4.9, 6.1, true]); wall(b, [0, s * (SIDE + 0.4)], [TW, s * (SIDE + 0.4)], 0, 7.6, low, 0.8); for (const [m, h, f, t] of low) pane(b, [0, s * (SIDE + 0.4)], [TW, s * (SIDE + 0.4)], m, h, f, t, true);
    b.wall(0, s * SIDE, X1, s * SIDE); b.wall(0, s * 1.15, 0, s * SIDE);
    // Between the aisles and the arm of the church stands a wall with two doorways.
    wall(b, [X1 + 0.55, s * IN], [X1 + 0.55, s * SIDE], 0, BEAM + 1.6, [[2.15, 0.68, 0, 2.9, true], [5.95, 0.8, 0, 2.9, true]], 1.1);
    for (const x of [X1, TW]) for (const [p, q] of [[IN, IN + 1.47], [IN + 2.83, IN + 5.15], [IN + 6.75, SIDE]]) b.wall(x, s * p, x, s * q); for (const p of [1.47, 2.83, 5.15, 6.75]) b.wall(X1, s * (IN + p), TW, s * (IN + p));
    for (let i = 1; i < 11; i += 2) lamp(b, 2.74 + BAY * i - BAY / 2, s * 2.6, 4.2, TIE, i % 4 === 1 ? GOLD : SILVER, 1.5);
  }
  wall(b, [-0.55, -SIDE], [-0.55, -1.63], 0, 9.8, [], 1.1); wall(b, [-0.55, 7.7], [-0.55, SIDE], 0, 9.8, [], 1.1); b.quad([0.01, 3.3, -1.7], [0.01, 3.3, 7.75], [0.01, TIE + 0.4, 7.75], [0.01, TIE + 0.4, -1.7], WALL); b.quad([0.01, 9.6, -IN], [0.01, 9.6, IN], [0.01, TIE + 0.4, IN], [0.01, TIE + 0.4, -IN], WALL); b.quad([0.01, 0, 1.15], [0.01, 0, 7.75], [0.01, 3.31, 7.75], [0.01, 3.31, 1.15], WALL); b.quad([0.01, 0, -1.7], [0.01, 0, -1.15], [0.01, 3.31, -1.15], [0.01, 3.31, -1.7], WALL);
  b.quad([0.01, TIE + 0.3, -IN], [0.01, TIE + 0.3, IN], [0.01, RIDGE, 0.01], [0.01, RIDGE, -0.01], WALL);
  // Wooden hatches lie open over the floor mosaics of the first church, about two feet down.
  for (const [x, z] of [[8, -2.6], [15, 2.6]] as P2[]) { b.box(x - 1.6, 0.005, z - 1, x + 1.6, 0.05, z + 1, WOOD); b.quad([x - 1.45, 0.06, z - 0.85], [x + 1.45, 0.06, z - 0.85], [x + 1.45, 0.06, z + 0.85], [x - 1.45, 0.06, z + 0.85], "a9977a", Look.Mosaic, [0, 1, 0]); for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) { const p = x - 1.24 + i * 0.41, q = z - 0.63 + j * 0.42, c = ["8b3f33", "3f4d5c", "b98c4a"][(i + j * 2) % 3]; b.quad([p - 0.15, 0.065, q], [p, 0.065, q - 0.15], [p + 0.15, 0.065, q], [p, 0.065, q + 0.15], c, Look.Mosaic, [0, 1, 0]); } for (const [dx, dz] of [[-1.6, -1], [1.6, -1], [1.6, 1], [-1.6, 1]]) b.turned(x + dx, z + dz, [[0.05, 0], [0.04, 0.95], [0.06, 1]], GOLD, Look.Gold, 6); for (const dz of [-1, 1]) b.box(x - 1.6, 0.85, z + dz - 0.02, x + 1.6, 0.89, z + dz + 0.02, "7a2230"); for (const dx of [-1.6, 1.6]) b.box(x + dx - 0.02, 0.85, z - 1, x + dx + 0.02, 0.89, z + 1, "7a2230"); shut(b, [[x - 1.6, z - 1], [x + 1.6, z - 1], [x + 1.6, z + 1], [x - 1.6, z + 1], [x - 1.6, z - 1]]); }
  b.turned(9.47, 11.25, [[0.82, 0], [0.82, 0.15], [0.68, 0.22], [0.72, 1.05], [0.55, 1.05], [0.5, 0.75], [0, 0.72]], RED, Look.Marble, 8); b.post(9.47, 11.25, 0.8); // the old font
}

/** Half a round apse with three windows and half a dome: middle, the way it faces (1 south, -1 north, 0 east). */
function apse(b: Build, x: number, z: number, way: number, low: number): void {
  const r = 4.07, at = (a: number, R: number, y: number): V => (way ? [x - Math.cos(a) * R, y, z + way * Math.sin(a) * R] : [x + Math.sin(a) * R, y, z - Math.cos(a) * R]), S = 8.6;
  b.sheet(36, 1, (u, v) => at(u * Math.PI, r, low + (S - low) * v), WALL); b.sheet(36, 10, (u, v) => at(u * Math.PI, r * Math.cos(v * 1.5708), S + r * Math.sin(v * 1.5708)), WALL);
  for (const q of [0.22, 0.5, 0.78]) { const f = (u: number, v: number, R: number, h: number, y0: number, y1: number): V => { const k = (u * 2 - 1) * h; return at(q * Math.PI + k / r, R, y0 + (y1 - h + Math.sqrt(Math.max(0, h * h - k * k)) - y0) * v); }; b.sheet(10, 1, (u, v) => f(u, v, r - 0.02, 0.62, 3.55, 5.75), "b9ae98"); b.sheet(10, 1, (u, v) => f(u, v, r - 0.05, 0.5, 3.7, 5.6), "ffffff", Look.Sky); }
  const ring = Array.from({ length: 17 }, (_, i) => { const p = at((i / 16) * Math.PI, r, 0); return [p[0], p[2]] as P2; }); shut(b, ring);
  for (let i = 0; i < 16; i++) { const a = at((i / 16) * Math.PI, r, low), c = at(((i + 1) / 16) * Math.PI, r, low); b.quad([x, low, z], a, c, c, "ffffff", Look.Floor, [0, 1, 0]); }
}
/** The flat wall around the mouth of an apse, up into the gable. */
function mouth(b: Build, P: Face, half: number, low: number): void {
  const r = 4.07; for (const s of [-1, 1]) b.quad(P(s * r, low), P(s * half, low), P(s * half, 8.6), P(s * r, 8.6), WALL);
  b.sheet(40, 1, (u, v) => { const k = u * 2 - 1, x = k * half, y = Math.abs(x) < r ? 8.6 + Math.sqrt(r * r - x * x) : 8.6, top = TIE + 0.3 + (RIDGE - TIE - 0.3) * (1 - Math.abs(k)); return P(x, y + (top - y) * v); }, WALL);
}

/** The arms to the north and south, each ending in an apse, with a low aisle on the east. */
function arms(b: Build): void {
  for (const s of [-1, 1]) {
    const pit = s * IN; floor(b, TW, Math.min(s * SIDE, pit), 41, Math.max(s * SIDE, pit)); floor(b, 41, Math.min(s * 7.5, s * SIDE), AE, Math.max(s * 7.5, s * SIDE)); floor(b, AE, Math.min(s * 7.5, s * 9), EAST, Math.max(s * 7.5, s * 9)); floor(b, 45.72, Math.min(pit, s * 7.5), EAST, Math.max(pit, s * 7.5));
    apse(b, CX, s * SIDE, s, 0); mouth(b, (u, y) => [CX + u, y, s * SIDE], (TE - TW) / 2, 0); b.wall(TW, s * SIDE, CX - 4.07, s * SIDE); b.wall(CX + 4.07, s * SIDE, AE, s * SIDE);
    wall(b, [TW, s * IN], [TW, s * SIDE], BEAM + 1.5, TIE + 0.3, [[2, 0.72, 10.1, 12.8], [5.8, 0.72, 10.1, 12.8]], 0.5); for (const m of [2, 5.8]) pane(b, [TW, s * IN], [TW, s * SIDE], m, 0.72, 10.1, 12.8);
    b.column(TE, s * 9.24, 0, COL, 0.36, RED, CAP, true, 14); b.box(TE - 0.36, 0, s * SIDE - (s > 0 ? 0.4 : 0), TE + 0.36, COL, s * SIDE + (s > 0 ? 0 : 0.4), STONE, Look.Marble, true);
    b.box(TE - 0.38, COL, Math.min(pit, s * SIDE), TE + 0.38, BEAM - 0.1, Math.max(pit, s * SIDE), WOOD); b.box(TE - 0.46, BEAM - 0.1, Math.min(pit, s * SIDE), TE + 0.46, BEAM, Math.max(pit, s * SIDE), CAP);
    wall(b, [TE, s * IN], [TE, s * SIDE], BEAM, TIE + 0.3, [[2, 0.72, 10.1, 12.8], [5.8, 0.72, 10.1, 12.8]], 0.55); for (const m of [2, 5.8]) pane(b, [TE, s * IN], [TE, s * SIDE], m, 0.72, 10.1, 12.8);
    wall(b, [TE, s * (SIDE + 0.3)], [AE, s * (SIDE + 0.3)], 0, 8.8, [], 0.6); wall(b, [AE + 0.3, s * 9], [AE + 0.3, s * SIDE], 0, 8.4, [[2.1, 0.62, 3.6, 5.4, true]], 0.6); pane(b, [AE + 0.3, s * 9], [AE + 0.3, s * SIDE], 2.1, 0.62, 3.6, 5.4, true); wall(b, [AE, s * 9.2], [EAST, s * 9.2], 0, 8, [], 0.4); wall(b, [EAST + 0.2, s * IN], [EAST + 0.2, s * 9], 0, 9, [[1.9, 0.62, 3.6, 5.4, true]], 0.4); pane(b, [EAST + 0.2, s * IN], [EAST + 0.2, s * 9], 1.9, 0.62, 3.6, 5.4, true);
    shut(b, [[AE, s * SIDE], [AE, s * 9], [EAST, s * 9], [EAST, s * IN], [SCREEN, s * IN]]);
    // An altar with its canopy, as in many corners of the church, and pictures on the wall.
    { const x = s > 0 ? EAST - 0.8 : EAST - 0.8, z = s * 7; b.box(x - 0.4, 0, z - 0.9, x + 0.4, 1.05, z + 0.9, MARBLE, Look.Marble, true); b.box(x + 0.42, 1.4, z - 1.1, x + 0.55, 3.8, z + 1.1, GOLD, Look.Gold); b.quad([x + 0.41, 1.6, z - 0.85], [x + 0.41, 1.6, z + 0.85], [x + 0.41, 3.5, z + 0.85], [x + 0.41, 3.5, z - 0.85], s > 0 ? "6f4636" : "4d5b6a", Look.Mosaic); for (const d of [-0.5, 0, 0.5]) lamp(b, x - 0.6, z + d, 2.7, 7.6, GOLD); }
    for (let i = 0; i < 3; i++) lamp(b, CX - 2.5 + i * 2.5, s * 9.2, 4, TIE, i % 2 ? GOLD : SILVER, 1.5);
  }
}

/** The raised choir over the cave, the gilded screen and the apse behind it. */
function choir(b: Build): void {
  b.quad([X1, CHOIR, -IN], [EAST, CHOIR, -IN], [EAST, CHOIR, IN], [X1, CHOIR, IN], "ffffff", Look.Floor, [0, 1, 0]);
  for (let i = 0; i < 3; i++) b.box(X1 - 0.9 + i * 0.3, 0, -3, X1 + 0.02, (CHOIR / 3) * (i + 1), 3, MARBLE, Look.Marble); b.quad([X1, 0, -IN], [X1, 0, IN], [X1, CHOIR, IN], [X1, CHOIR, -IN], MARBLE, Look.Marble, [-1, 0, 0]);
  for (const s of [-1, 1]) {
    b.wall(X1, s * 3, X1, s * IN); b.wall(X1 - 1, s * 3, X1, s * 3);
    // Great piers at the corners of the crossing, each a pillar with two half columns.
    for (const x of [X1 + 0.1, TE]) { const e = x < 35 ? 1 : -1; b.box(x - 0.42, 0, s * IN - 0.42, x + 0.42, COL - 0.6, s * IN + 0.42, RED, Look.Marble); b.turned(x - e * 0.4, s * IN, [[0.4, 0], [0.4, 0.3], [0.33, 0.4], [0.31, COL - 0.7]], RED, Look.Marble, 14); b.turned(x, s * (IN + 0.4), [[0.4, 0], [0.4, 0.3], [0.33, 0.4], [0.31, COL - 0.7]], RED, Look.Marble, 14); b.box(x - 0.62, COL - 0.6, s * IN - 0.62, x + 0.62, COL, s * IN + 0.62, CAP); b.post(x, s * IN, 0.75); }
    // Steps up on either side, and marble along the edge between them.
    b.quad([X1, 0, s * (IN + 0.02)], [TE, 0, s * (IN + 0.02)], [TE, CHOIR, s * (IN + 0.02)], [X1, CHOIR, s * (IN + 0.02)], MARBLE, Look.Marble, [0, 0, s]); for (const x of [33.1, 39.4]) for (let i = 0; i < 3; i++) { const r = 1.25 - i * 0.38, y = (CHOIR / 3) * (i + 1); b.sheet(14, 1, (u, v) => [x - Math.cos(u * Math.PI) * r, y * v, s * (IN + Math.sin(u * Math.PI) * r)], MARBLE, Look.Marble); b.sheet(14, 1, (u, v) => [x - Math.cos(u * Math.PI) * r * v, y, s * (IN + Math.sin(u * Math.PI) * r * v)], MARBLE, Look.Marble); }
    for (const [p, q] of [[X1, 32], [34.2, 38.4]]) { b.box(p, CHOIR, s * IN - 0.05, q, CHOIR + 0.95, s * IN + 0.05, WOOD); b.wall(p, s * IN, q, s * IN); } b.wall(40.4, s * IN, 42.74, s * IN); b.wall(43.98, s * IN, EAST, s * IN);
    b.column(45.8, s * IN, 0, COL, 0.36, RED, CAP, true, 14); b.box(TE, COL, s * IN - 0.38, EAST, BEAM - 0.1, s * IN + 0.38, WOOD); b.box(TE, BEAM - 0.1, s * IN - 0.46, EAST, BEAM, s * IN + 0.46, CAP);
    wall(b, [TE - 0.3, s * IN], [EAST, s * IN], BEAM, TIE + 0.3, [[2.6, 0.72, 10.1, 12.8], [6.6, 0.72, 10.1, 12.8]]); for (const m of [2.6, 6.6]) pane(b, [TE - 0.3, s * IN], [EAST, s * IN], m, 0.72, 10.1, 12.8); wall(b, [46.1, s * IN], [EAST, s * IN], 0, 3.4, [], 0.2, WOOD);
    // Stalls along the choir.
    for (const i of [0, 3]) { const x = 41.4 + i * 0.95, z = s * (IN - 0.75); b.box(x, CHOIR, Math.min(z, z + s * 0.5), x + 0.85, CHOIR + 1, Math.max(z, z + s * 0.5), WOOD); b.box(x, CHOIR + 1, Math.min(z + s * 0.4, z + s * 0.5), x + 0.85, CHOIR + 2, Math.max(z + s * 0.4, z + s * 0.5), DARKWOOD); } b.wall(41.4, s * (IN - 0.8), 45.3, s * (IN - 0.8));
    lamp(b, 38, s * 3, 4.6, TIE, GOLD, 1.8); lamp(b, 33.4, s * 3, 4.6, TIE, SILVER, 1.8); lamp(b, 44.6, s * 1.4, 4.4, TIE, SILVER, 1.4); lamp(b, 44.6, s * 3.2, 4.4, TIE, GOLD, 1.4);
  }
  // The screen of 1764, carved and gilded all over, with its rows of icons.
  { const x = SCREEN, q = (z0: number, z1: number, y0: number, y1: number, o: number, c: string, l: Look = Look.Gold) => { for (const e of [-1, 1]) b.quad([x + e * o, y0, z0], [x + e * o, y0, z1], [x + e * o, y1, z1], [x + e * o, y1, z0], c, l); b.quad([x - o, y1, z0], [x + o, y1, z0], [x + o, y1, z1], [x - o, y1, z1], c, l); }, H = CHOIR + 5; q(-4.8, 4.8, CHOIR + 2.95, H, 0.12, "8f6424"); q(-4.8, 4.8, CHOIR + 3, CHOIR + 3.22, 0.24, GOLD); q(-4.8, 4.8, CHOIR + 4.35, CHOIR + 4.5, 0.22, GOLD); q(-4.8, 4.8, H, H + 0.18, 0.26, GOLD);
    for (const [a, c] of [[-4.8, -3.5], [-2.7, -0.65], [0.65, 2.7], [3.5, 4.8]]) q(a, c, CHOIR, CHOIR + 3, 0.12, "8f6424"); for (const z of [-4.15, -2.2, -1.2, 1.2, 2.2, 4.15]) { q(z - 0.42, z + 0.42, CHOIR + 0.95, CHOIR + 2.7, 0.15, GOLD); q(z - 0.34, z + 0.34, CHOIR + 1.05, CHOIR + 2.6, 0.17, Math.abs(z) > 2 ? "5d3a30" : "3f5164", Look.Mosaic); b.lump([x - 0.19, CHOIR + 2.15, z], 0.02, 0.17, 0.17, [0, 1], "d9a94e", Look.Gold); b.lump([x - 0.21, CHOIR + 2.13, z], 0.02, 0.1, 0.08, [0, 1], "b98a66", Look.Plain); }
    for (let i = 0; i < 13; i++) { const z = -4.44 + i * 0.74; q(z - 0.28, z + 0.28, CHOIR + 3.32, CHOIR + 4.25, 0.15, ["6b3f34", "4b5d6c", "7d5b33"][i % 3], Look.Mosaic); b.lump([x - 0.17, CHOIR + 3.95, z], 0.02, 0.11, 0.11, [0, 1], "d9a94e", Look.Gold); } for (const z of [-3.1, 0, 3.1]) q(z - (z ? 0.4 : 0.62), z + (z ? 0.4 : 0.62), CHOIR, CHOIR + (z ? 2.95 : 1.7), 0.03, z ? "6a2f30" : GOLD, z ? Look.Plain : Look.Gold);
    q(-0.05, 0.05, H, H + 1.6, 0.05, GOLD); q(-0.45, 0.45, H + 1, H + 1.1, 0.05, GOLD); for (const s of [-1, 1]) b.sheet(8, 1, (u, v) => [x, H + 0.2 + v * (0.9 - 0.8 * u), s * (0.5 + u * 3.6)], GOLD, Look.Gold); b.wall(x - 0.3, -IN, x - 0.3, IN); }
  apse(b, EAST, 0, 0, CHOIR); mouth(b, (u, y) => [EAST, y, u], IN, CHOIR);
}

/** Bare trusses under planks. Where the ridges cross, the higher slope is the roof. */
function roofs(b: Build): void {
  const EAVE = TIE + 0.25, hw = IN + 0.05, ht = (TE - TW) / 2, long = (z: number) => EAVE + (RIDGE - EAVE) * (1 - Math.min(1, Math.abs(z) / hw)), cross = (x: number) => EAVE + (RIDGE - EAVE) * (1 - Math.min(1, Math.abs(x - CX) / ht)); b.dim = 0.7;
  for (const [x0, x1] of [[0, TW], [TE, EAST]]) for (const s of [-1, 1]) b.quad([x0, EAVE, s * hw], [x1, EAVE, s * hw], [x1, RIDGE, 0], [x0, RIDGE, 0], WOOD, Look.Plain); for (const s of [-1, 1]) for (const e of [-1, 1]) b.quad([CX + e * ht, EAVE, s * IN], [CX + e * ht, EAVE, s * SIDE], [CX, RIDGE, s * SIDE], [CX, RIDGE, s * IN], WOOD, Look.Plain);
  b.sheet(40, 40, (u, v) => { const x = TW + (TE - TW) * u, z = -hw + 2 * hw * v; return [x, Math.max(long(z), cross(x)), z]; }, WOOD, Look.Plain); b.dim = 1;
  const truss = (P: (t: number, y: number) => V, h: number) => { beam(b, P(-h, TIE), P(h, TIE), 0.26, 0.3); beam(b, P(-0.001, TIE), P(0.001, TIE + 0.01), 0.2, 0.2); for (const s of [-1, 1]) { beam(b, P(s * h, EAVE - 0.05), P(0, RIDGE - 0.2), 0.2, 0.24); beam(b, P(0.02 * s, TIE + 0.4), P(s * h * 0.45, TIE + 2.1), 0.14, 0.16); beam(b, P(s * h * 0.98, TIE - 0.55), P(s * h * 0.8, TIE - 0.15), 0.2, 0.2); } const p = P(0, TIE), q = P(0.1, TIE); void q; b.box(p[0] - 0.1, TIE, p[2] - 0.1, p[0] + 0.1, RIDGE - 0.2, p[2] + 0.1, WOOD); };
  for (let x = 1.37; x < TW; x += BAY) truss((t, y) => [x, y, t], IN); for (const x of [42.2, 44.8, 47.4]) truss((t, y) => [x, y, t], IN); for (const s of [-1, 1]) for (const z of [5.4, 8, 10.6]) truss((t, y) => [CX + t, y, s * z], ht);
  // Low roofs lean against the high walls.
  b.dim = 0.62; for (const s of [-1, 1]) { b.quad([0, 7.15, s * (SIDE + 0.1)], [TW - 0.3, 7.15, s * (SIDE + 0.1)], [TW - 0.3, 9.6, s * IN], [0, 9.6, s * IN], WOOD, Look.Plain); b.quad([TE, 9.6, s * IN], [TE, 9.6, s * SIDE], [AE + 0.3, 7.6, s * SIDE], [AE + 0.3, 7.6, s * IN], WOOD, Look.Plain); b.quad([AE + 0.2, 7.62, s * IN], [EAST + 0.2, 7.62, s * IN], [EAST + 0.2, 7.62, s * 9.2], [AE + 0.2, 7.62, s * 9.2], WOOD, Look.Plain); for (let i = 0; i < 10; i++) { const x = 2.74 + BAY * i; beam(b, [x, 9.35, s * (IN + 0.2)], [x, 7.05, s * SIDE], 0.16, 0.2); beam(b, [x, 6.6, s * (IN + 0.2)], [x, 6.6, s * SIDE], 0.2, 0.22); } } b.dim = 1;
}

/** What is left of the mosaics of 1169: gold, angels, churches for the councils, and two scenes from the Gospels. */
function mosaics(b: Build): void {
  const M = Look.Mosaic, field = (P: Face, u0: number, u1: number, y0: number, y1: number, c: string, w = 0.02) => { b.quad(P(u0, y0, w), P(u1, y0, w), P(u1, y1, w), P(u0, y1, w), c, M); };
  const blob = (P: Face, u: number, y: number, a: number, h: number, c: string, w: number, lean = 0) => b.sheet(10, 1, (i, v) => { const t = i * 6.2832; return P(u + Math.cos(t) * a * v + Math.sin(t) * h * lean * v, y + Math.sin(t) * h * v, w); }, c, M);
  const robe = (P: Face, u: number, y: number, h: number, a: string, c: string, w: number) => { b.sheet(6, 5, (i, v) => { const k = 0.13 + 0.06 * Math.sin(v * 3.1) - 0.05 * v; return P(u + (i * 2 - 1) * k * h, y + v * h * 0.8, w); }, (i, v) => (i > 0.35 && v > 0.12 && i < 0.35 + v ? c : a), M); blob(P, u, y + h * 0.89, 0.085 * h, 0.1 * h, "e0b352", w + 0.004); blob(P, u, y + h * 0.885, 0.05 * h, 0.066 * h, "c99972", w + 0.008); blob(P, u, y + h * 0.93, 0.052 * h, 0.035 * h, "4a3020", w + 0.01); };
  const scroll = (P: Face, u0: number, u1: number, y: number, h: number) => { field(P, u0, u1, y, y + h, "2e3b2a", 0.024); for (let u = u0 + h * 0.6; u < u1 - h * 0.4; u += h * 1.05) { blob(P, u, y + h / 2, h * 0.4, h * 0.36, "c2963c", 0.028); blob(P, u, y + h / 2, h * 0.26, h * 0.22, "3e5a34", 0.032); blob(P, u, y + h / 2, h * 0.1, h * 0.1, "9c3a2c", 0.036); } };
  const council = (P: Face, u: number, y: number, w: number, h: number, k: number) => { field(P, u - w / 2, u + w / 2, y, y + h, "c2943a", 0.024); field(P, u - w * 0.4, u + w * 0.4, y, y + h * 0.62, "d9b45c", 0.028); for (const s of [-1, 1]) { field(P, u + s * w * 0.42 - 0.07, u + s * w * 0.42 + 0.07, y, y + h * 0.66, k ? "7d3b34" : "4f6a5a", 0.034); field(P, u + s * w * 0.25 - 0.16, u + s * w * 0.25 + 0.16, y + 0.1, y + h * 0.3, s > 0 ? "8c3b2e" : "3d5a4a", 0.034); } blob(P, u, y + h * 0.68, w * 0.24, h * 0.17, "a5562f", 0.032); blob(P, u, y + h * 0.68, w * 0.12, h * 0.09, "7fa2b4", 0.038); for (let i = 0; i < 7; i++) field(P, u - w * 0.3, u + w * 0.3, y + h * (0.34 + i * 0.038), y + h * (0.352 + i * 0.038), "3a2a1c", 0.036); for (const s of [-1, 1]) for (const q of [0.3, 0.42]) { field(P, u + s * w * q - 0.13, u + s * w * q + 0.13, y + h * 0.72, y + h * 0.88, "8a6a48", 0.032); blob(P, u + s * w * q, y + h * 0.88, 0.17, h * 0.05, "a84a34", 0.036); } };
  const tree = (P: Face, u: number, y: number, h: number) => { field(P, u - 0.045, u + 0.045, y, y + h, "7a4a2a", 0.03); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) blob(P, u + s * 0.24, y + h * (0.16 + i * 0.17), 0.24, 0.12, i % 2 ? "4c7a3e" : "2f5f48", 0.034, s * 0.7); for (let i = 0; i < 4; i++) blob(P, u, y + h * (0.25 + i * 0.2), 0.11, 0.12, "a83a2c", 0.038); };
  const N: Face = (u, y, w = 0) => [u, y, -IN + 0.31 + w], S: Face = (u, y, w = 0) => [u, y, IN - 0.31 - w], at = (i: number) => 1.37 + BAY * i;
  // North wall, seventh to tenth window: angels walk towards the choir between them.
  field(N, at(5) + 1.1, at(10) + 0.5, 6.2, 9.35, "c0923a"); scroll(N, at(5) + 1.1, at(10) + 0.5, 9.35, 0.5); scroll(N, at(5) + 0.9, at(10) - 0.6, 12.95, 0.35);
  for (let i = 5; i < 10; i++) { const u = at(i) + BAY / 2; field(N, u - 0.62, u + 0.62, 9.9, 12.9, "c99c42"); field(N, u - 0.62, u + 0.62, 9.9, 10.5, "3f6b3c", 0.024); for (const s of [-1, 1]) b.sheet(6, 4, (q, v) => N(u - 0.12 + s * (0.1 + 0.3 * q + 0.1 * v), 11.95 - q * 1.1 + v * 0.5 * (1 - q), 0.027), (q) => (q > 0.5 ? "7a4a34" : "a5763e"), M); robe(N, u, 10.15, 2.35, i % 2 ? "8e3f2e" : "a8604a", i % 2 ? "3f5c46" : "5a4a6a", 0.034); }
  council(N, at(6) + 0.6, 6.25, 3, 3, 0); council(N, at(8) + 0.2, 6.25, 3, 3, 1); for (const u of [at(5) + 1.5, at(7) + 0.1, at(7) + 0.95, at(9) + 0.3, at(9) + 1.3, at(9) + 2.3]) tree(N, u, 6.3, 2.8);
  // South wall: more councils, their arches cut short.
  field(S, at(4), at(9) - 0.4, 6.2, 8.9, "bd9038"); scroll(S, at(4), at(9) - 0.4, 6.15, 0.42); for (let i = 0; i < 4; i++) { council(S, at(4) + 1.4 + i * 3.25, 6.6, 2.3, 2.3, i % 2); if (i < 3) tree(S, at(4) + 3.05 + i * 3.25, 6.6, 2.2); }
  // North arm: "Peace be with you", Thomas, and the Ascension. South arm: the entry into Jerusalem.
  const E: Face = (u, y, w = 0) => [TE - 0.29 - w, y, u]; field(E, -13, -5.6, 6.25, 9.1, "c0923a"); scroll(E, -13, -5.6, 6.2, 0.42); field(E, -13, -5.6, 6.62, 7.05, "3f6b3c", 0.024); for (const u of [-12.8, -11.9, -10.4, -9.4]) field(E, u - 0.06, u + 0.06, 7, 8.7, "4f6a5a", 0.03); field(E, -11.8, -10.5, 7, 8.95, "8a6a48", 0.026);
  const HUES = ["8e3f2e", "3f5c46", "5a6f8a", "b98a4a", "7a4a5a"]; robe(E, -11.15, 6.75, 2.15, "3d5878", "8f6a3a", 0.04); for (let i = 0; i < 12; i++) { const u = i < 4 ? -12.85 + i * 0.32 : i < 8 ? -10.3 + (i - 4) * 0.36 : -8.5 + (i - 8) * 0.72; robe(E, u, 6.75 + (i % 2) * 0.06, i > 7 ? 1.75 : 1.6, HUES[i % 5], HUES[(i + 2) % 5], 0.034 + i * 0.001); }
  field(E, 10.2, 13, 6.25, 9.5, "c0923a"); scroll(E, 10.2, 13, 6.2, 0.42); field(E, 10.2, 13, 6.62, 7.6, "4a7a44", 0.024); blob(E, 11.1, 7.5, 0.62, 0.32, "b9c3cc", 0.03); for (const u of [10.7, 10.95, 11.35, 11.55]) field(E, u - 0.05, u + 0.05, 6.8, 7.4, "a9b4be", 0.03); blob(E, 10.5, 7.85, 0.17, 0.26, "b9c3cc", 0.034, -0.5); robe(E, 11.1, 7.4, 1.75, "9a6a34", "3d5878", 0.04); field(E, 12.2, 12.95, 8.3, 9.4, "6f8a72", 0.028); for (let i = 0; i < 4; i++) robe(E, 11.95 + i * 0.27, 6.8, 1.3, HUES[(i + 1) % 5], HUES[i % 5], 0.036 + i * 0.002);
}

/** The half-round steps that sink into the floor on both sides, and the two doors at their foot. */
function pits(b: Build): void {
  for (const s of [-1, 1]) {
    const z = s * IN, R = [2.27, 1.9, 1.54, 1.18, 0.82], P = (r: number, a: number, y: number): V => [DOOR - Math.cos(a) * r, y, z + s * Math.sin(a) * r]; b.dim = 0.85;
    // The floor goes up to the round edge.
    b.sheet(28, 1, (u, v) => { const a = u * Math.PI, c = Math.cos(a), q = Math.sin(a), k = Math.min(2.36 / Math.max(1e-4, Math.abs(c)), 2.35 / Math.max(1e-4, q)); return P(2.27 + (k - 2.27) * v, a, 0); }, "ffffff", Look.Floor);
    R.forEach((r, i) => { const y = (SILL * i) / R.length, y2 = (SILL * (i + 1)) / R.length; b.sheet(20, 1, (u, v) => P(r, u * Math.PI, y2 + (y - y2) * v), "a57b62", Look.Marble); b.sheet(20, 1, (u, v) => P((R[i + 1] ?? 0) + (r - (R[i + 1] ?? 0)) * v, u * Math.PI, y2), "b48a70", Look.Marble); });
    // The marble wall with its pointed doorway, slim columns and bronze doors standing open.
    const [Q] = face([TE + 0.6, z - s * 0.22], [AE + 0.3, z - s * 0.22]), m = DOOR - TE - 0.6, h = 0.52, L = AE - TE - 0.3, up = (x: number, k: number) => { const r = k * 1.25; return 0.5 + Math.sqrt(Math.max(0, r * r - (Math.abs(x) + r - k) ** 2)); };
    for (const w of [-0.22, 0.22]) { b.quad(Q(0, SILL, w), Q(m - h, SILL, w), Q(m - h, 2.85, w), Q(0, 2.85, w), MARBLE, Look.Marble); b.quad(Q(m + h, SILL, w), Q(L, SILL, w), Q(L, 2.85, w), Q(m + h, 2.85, w), MARBLE, Look.Marble); b.sheet(16, 1, (u, v) => { const x = (u * 2 - 1) * h, y = up(x, h); return Q(m + x, y + (2.85 - y) * v, w); }, MARBLE, Look.Marble, [h * 2, 2]); } b.box(TE + 0.5, 2.85, z - s * 0.22 - 0.32, AE + 0.4, 3.02, z - s * 0.22 + 0.32, MARBLE, Look.Marble);
    b.sheet(16, 1, (u, v) => { const x = (u * 2 - 1) * h; return Q(m + x, up(x, h), -0.22 + 0.44 * v); }, MARBLE, Look.Marble); for (const e of [-h, h]) b.quad(Q(m + e, SILL, -0.22), Q(m + e, SILL, 0.22), Q(m + e, 0.5, 0.22), Q(m + e, 0.5, -0.22), MARBLE, Look.Marble);
    b.box(DOOR - 0.75, 0.66, Math.min(s * (IN - 0.24), s * (IN - 0.5)), DOOR + 0.75, 2.85, Math.max(s * (IN - 0.24), s * (IN - 0.5)), MARBLE, Look.Marble);
    for (const k of [0.66, 0.82]) { b.sheet(18, 3, (u, v) => { const x = (u * 2 - 1) * k, a = v * Math.PI, g = up(x, k); return [DOOR + x, g + Math.cos(a) * 0.05, z + s * (0.03 + Math.sin(a) * 0.09)]; }, CAP, Look.Marble); for (const e of [-k, k]) b.column(DOOR + e, z + s * 0.08, SILL, 0.5, 0.055, "aeb0ac", CAP, false, 8); }
    for (const e of [-1, 1]) { b.quad([DOOR + e * h, SILL, z - s * 0.42], [DOOR + e * h * 0.86, SILL, z - s * 0.92], [DOOR + e * h * 0.86, 0.55, z - s * 0.92], [DOOR + e * h, 0.55, z - s * 0.42], "7d6236", Look.Bronze); }
    b.dim = 1; for (const d of [-0.9, -0.45, 0, 0.45, 0.9]) lamp(b, DOOR + d, z + s * 0.45, 2.3, COL, d ? SILVER : GOLD, 0.8);
  }
}

/** The cave: the star, the manger opposite, and the rock overhead, black with smoke. */
function cave(b: Build): void {
  const CLOTH = "7b2a2a", CLOTH2 = "8c6a34", H = 2.55;
  const side = (p: P2, q: P2, y: number, top: number, c: string, look: Look = Look.Plain, y2 = y, t2 = top) => { b.quad([p[0], y, p[1]], [q[0], y2, q[1]], [q[0], t2, q[1]], [p[0], top, p[1]], c, look); b.wall(...p, ...q); };
  /** Hangings with a gold pattern above a foot of marble. */
  const hung = (l: P2[], y: number, h: number) => { for (let i = 1; i < l.length; i++) { const [p, q] = [l[i - 1], l[i]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / 0.55)); side(p, q, y, y + 0.7, MARBLE, Look.Marble); for (let k = 0; k < n; k++) { const a = mix(p, q, k / n), c = mix(p, q, (k + 1) / n), m = mix(p, q, (k + 0.5) / n), nx = -(q[1] - p[1]) / L, nz = (q[0] - p[0]) / L; b.quad([a[0], y + 0.7, a[1]], [c[0], y + 0.7, c[1]], [c[0], y + h, c[1]], [a[0], y + h, a[1]], k % 2 ? CLOTH : "8a3330"); for (let r = 0; r < 3; r++) for (const e of [-1, 1]) b.quad([m[0] + nx * 0.012 * e - nz * -0.1, y + 1 + r * 0.5, m[1] + nz * 0.012 * e - nx * 0.1], [m[0] + nx * 0.012 * e, y + 0.88 + r * 0.5, m[1] + nz * 0.012 * e], [m[0] + nx * 0.012 * e + nz * -0.1, y + 1 + r * 0.5, m[1] + nz * 0.012 * e + nx * 0.1], [m[0] + nx * 0.012 * e, y + 1.16 + r * 0.5, m[1] + nz * 0.012 * e], CLOTH2, Look.Gold); } } };
  const fan = (l: P2[], y: number, c: string, look: Look, n: V) => { const m: P2 = [l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[1], 0) / l.length]; l.forEach((p, i) => { const q = l[(i + 1) % l.length]; b.quad([m[0], y, m[1]], [p[0], y, p[1]], [q[0], y, q[1]], [q[0], y, q[1]], c, look, n); }); };
  /** Rough rock overhead, higher in the middle. */
  const rock = (l: P2[], y: number, rise: number) => { const m: P2 = [l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[1], 0) / l.length], ring = [...l, l[0]]; b.sheet(l.length * 4, 6, (u, v) => { const p = on(ring, u), q = mix(p, m, v); return [q[0], y + rise * Math.sin(v * 1.57) + 0.07 * Math.sin(q[0] * 5.1 + q[1] * 3.3) * v + 0.05 * Math.sin(q[1] * 7.7), q[1]]; }, ROCK); };
  b.dim = 0.52;
  fan([[31.94, -0.23], [37, -0.61], [37, 2.35], [32, 2.83]], CAVE, "ffffff", Look.Floor, [0, 1, 0]); fan([[37, -0.61], [39.5, -1.5], [40.97, -2.32], [42.39, -1.43], [42.4, -0.68], [42.4, 1.26], [42.91, 2.08], [41.4, 2.55], [40.07, 1.86], [38.73, 2.16], [37, 2.35]], CAVE, "ffffff", Look.Floor, [0, 1, 0]);
  hung(HALL, CAVE, H); hung([[42.91, 2.08], [42.4, 1.26]], CAVE, H); hung([[42.4, -0.68], [42.39, -1.43]], CAVE, H); hung([[40.35, 2], [41.4, 2.55]], CAVE, H);
  rock([[31.94, -0.23], [37, -0.61], [37, 2.35], [32, 2.83]], CAVE + H - 0.05, 0.35); rock([[37, -0.61], [39.5, -1.5], [40.97, -2.32], [42.39, -1.43], [42.4, -0.68], [42.4, 1.26], [42.91, 2.08], [41.4, 2.55], [40.07, 1.86], [38.73, 2.16], [37, 2.35]], CAVE + H - 0.05, 0.35);
  // Stairs: ten treads that turn as they go down.
  for (const [L, R] of [NORTH, SOUTH]) { const n = 10; for (let i = 0; i < n; i++) { const a = on(L, i / n), c = on(R, i / n), d = on(L, (i + 1) / n), e = on(R, (i + 1) / n), y = SILL + ((CAVE - SILL) * i) / n, y2 = SILL + ((CAVE - SILL) * (i + 1)) / n, t = 0.75 - 1.4 * (i / n), t2 = 0.75 - 1.4 * ((i + 1) / n); b.quad([a[0], y, a[1]], [c[0], y, c[1]], [e[0], y, e[1]], [d[0], y, d[1]], "a57b62", Look.Marble, [0, 1, 0]); b.quad([d[0], y2, d[1]], [e[0], y2, e[1]], [e[0], y, e[1]], [d[0], y, d[1]], "8f6a55", Look.Marble); side(a, d, y2, t, STONE, Look.Stone, y2, t2); side(c, e, y2, t, STONE, Look.Stone, y2, t2); b.quad([a[0], t, a[1]], [c[0], t, c[1]], [e[0], t2, e[1]], [d[0], t2, d[1]], ROCK); } const s = Math.sign(L[0][1]), z = s * 4.7; b.quad([DOOR - 0.52, SILL, z], [DOOR + 0.52, SILL, z], [DOOR + 0.52, SILL, s * IN], [DOOR - 0.52, SILL, s * IN], "b48a70", Look.Marble, [0, 1, 0]); b.wall(DOOR - 0.52, s * (IN + 0.05), DOOR - 0.52, z); b.wall(DOOR + 0.52, s * (IN + 0.05), DOOR + 0.52, z); b.wall(DOOR - 2.4, s * IN, DOOR - 0.52, s * IN); b.wall(DOOR + 0.52, s * IN, DOOR + 2.4, s * IN); const l = on(L, 1), r = on(R, 1), w = CAVE + H - 0.1; b.quad([l[0], -0.66, l[1]], [r[0], -0.66, r[1]], [r[0], w, r[1]], [l[0], w, l[1]], ROCK); }
  // The place of the birth: a low niche under an altar. A silver star with fourteen points lies in the marble.
  { const cx = 42.4, cz = 0.29, r = 0.97, at = (a: number, k: number, y: number): V => [cx + Math.sin(a) * r * k * 1.25, y, cz - Math.cos(a) * r * k], y0 = CAVE + 0.12; b.dim = 0.8;
    b.sheet(20, 1, (u, v) => at(u * Math.PI, v, y0), "9d9282", Look.Plain); b.quad([cx, CAVE, cz - r], [cx, CAVE, cz + r], [cx, y0, cz + r], [cx, y0, cz - r], MARBLE, Look.Marble); b.sheet(20, 1, (u, v) => at(u * Math.PI, 1, y0 + 1.95 * v), "4d4136", Look.Marble); b.sheet(20, 6, (u, v) => at(u * Math.PI, Math.cos(v * 1.5708), y0 + 1.95 + 0.45 * Math.sin(v * 1.5708)), (u, v) => (Math.sin(u * 40) * Math.sin(v * 17) > 0.55 ? "6b5a4a" : "a57c34"), Look.Mosaic); b.quad([cx - 0.02, y0 + 2.3, cz - r - 0.1], [cx - 0.02, y0 + 2.3, cz + r + 0.1], [cx - 0.02, CAVE + H + 0.4, cz + r + 0.1], [cx - 0.02, CAVE + H + 0.4, cz - r - 0.1], ROCK);
    b.box(cx - 0.12, CAVE + 1.08, cz - r, cx + 0.75, CAVE + 1.18, cz + r, "e6dfd0", Look.Marble); for (const s of [-1, 1]) { b.column(cx - 0.02, cz + s * (r - 0.1), CAVE, CAVE + 1.08, 0.06, "b0a690", CAP, false, 8); b.column(cx - 0.06, cz + s * (r + 0.05), CAVE + 1.18, CAVE + 2.3, 0.055, "8b5a48", CAP, false, 8); } for (let i = 0; i < 12; i++) b.quad([cx - 0.1, CAVE + 1.08, cz - r + 0.12 + i * 0.145], [cx - 0.1, CAVE + 1.08, cz - r + 0.26 + i * 0.145], [cx - 0.1, CAVE + 0.98, cz - r + 0.21 + i * 0.145], [cx - 0.1, CAVE + 0.98, cz - r + 0.17 + i * 0.145], CLOTH2, Look.Gold);
    const sx = 42.86, sz = 0.29; for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.2832, d = 0.12, L = i % 2 ? 0.25 : 0.29; b.quad([sx + Math.cos(a - d) * 0.15, y0 + 0.03, sz + Math.sin(a - d) * 0.15], [sx + Math.cos(a) * L, y0 + 0.025, sz + Math.sin(a) * L], [sx + Math.cos(a + d) * 0.15, y0 + 0.03, sz + Math.sin(a + d) * 0.15], [sx, y0 + 0.035, sz], "d3d5d6", Look.Gold, [0, 1, 0]); } b.turned(sx, sz, [[0.17, y0 + 0.032], [0.16, y0 + 0.045], [0.075, y0 + 0.045], [0.07, y0 + 0.04], [0, y0 + 0.04]], "e3e4e2", Look.Gold, 20); b.turned(sx, sz, [[0.068, y0 + 0.048], [0, y0 + 0.048]], "241a14", Look.Plain, 14);
    for (let i = 0; i < 15; i++) lamp(b, cx + 0.05 + 0.3 * Math.sin((i / 14) * Math.PI), cz - 0.84 + i * 0.12, CAVE + 0.92 - (i % 3) * 0.05, CAVE + 1.08, ["cfd0cc", GOLD, "b04a3a"][i % 3], 0.42); for (let i = 0; i < 6; i++) lamp(b, cx - 0.35, cz - 0.9 + i * 0.36, CAVE + 2.05, CAVE + H + 0.1, i % 2 ? GOLD : SILVER, 0.7); b.wall(cx - 0.12, cz - r, cx - 0.12, cz + r); }
  // Three steps down, across from the star: the manger, and the altar of the Wise Men.
  b.dim = 0.52; fan(CRIB, MANGER, "ffffff", Look.Floor, [0, 1, 0]); for (let i = 1; i < CRIB.length; i++) { const [p, q] = [CRIB[i - 1], CRIB[i]]; if (i === CRIB.length - 1 || i === 1) side(p, q, MANGER, CAVE + 2.2, STONE, Look.Stone); else side(p, q, MANGER, CAVE + 2.2, i % 2 ? MARBLE : CLOTH, i % 2 ? Look.Marble : Look.Plain); } rock(CRIB, CAVE + 2.15, 0.25);
  for (let i = 0; i < 2; i++) { const y = CAVE - 0.15 * (i + 1), z = 2.05 + 0.28 * (i + 1); b.quad([38.8, y, z - 0.28], [40.1, y, z - 0.42], [40.2, y, z - 0.08], [38.7, y, z + 0.05], MARBLE, Look.Marble, [0, 1, 0]); }
  b.box(37.98, MANGER, 3.05, 38.62, MANGER + 0.62, 4.25, MARBLE, Look.Marble, true); b.box(38.1, MANGER + 0.62, 3.17, 38.5, MANGER + 0.63, 4.13, "8b7d6a", Look.Marble); for (const [x0, x1, z0, z1] of [[37.98, 38.62, 3.05, 3.17], [37.98, 38.62, 4.13, 4.25], [37.98, 38.1, 3.05, 4.25], [38.5, 38.62, 3.05, 4.25]]) b.box(x0, MANGER + 0.62, z0, x1, MANGER + 0.86, z1, MARBLE, Look.Marble);
  b.box(40.62, MANGER, 3.35, 41, MANGER + 1, 4.2, MARBLE, Look.Marble, true); b.box(41, MANGER + 1.15, 3.35, 41.05, MANGER + 2.1, 4.2, GOLD, Look.Gold); b.quad([40.99, MANGER + 1.22, 3.43], [40.99, MANGER + 1.22, 4.12], [40.99, MANGER + 2.02, 4.12], [40.99, MANGER + 2.02, 3.43], "5d4a3c", Look.Mosaic); b.column(40.2, 1.95, CAVE, CAVE + 2.4, 0.13, "a9977a", CAP, true, 12); b.column(38.62, 2.55, MANGER, CAVE + 2.2, 0.1, "a9977a", CAP, true, 10);
  for (let i = 0; i < 5; i++) lamp(b, 38.4 + i * 0.02, 3.2 + i * 0.24, CAVE + 1.35, CAVE + 2.2, i % 2 ? GOLD : SILVER, 0.7); for (let i = 0; i < 9; i++) lamp(b, 32.8 + i * 0.95, 0.95 + 0.35 * Math.sin(i * 2.1), CAVE + 2.25, CAVE + H + 0.2, i % 2 ? GOLD : SILVER, 0.65); b.dim = 1;
}

export const NATIVITY: Plan = {
  id: "nativity", name: "Inside the Church of the Nativity", lat: 31.704346, lon: 35.20716, turn: 5.7,
  about: `<p>Walls, columns, roof and the outline of the cave follow the plans and sections drawn on the spot for "The Church of the Nativity at Bethlehem" (1910), lined up with the church on today's map. The wall that closed off the choir at that time is gone and left out.</p><p>How deep the cave lies, its rock roof, the lamps, hangings, altars and floor hatches were drawn by eye. The mosaics are simplified after the plates in the same book. The other caves, and the Church of Saint Catherine next door, are not open here.</p>`,
  out: { lat: 31.704359, lon: 35.207028, heading: 93 }, start: { x: -5.9, z: 0.4, to: [0, 0] }, exit: { x: -7.7, z: 0.3, r: 0.95 }, level,
  open: [{ at: [9, 11.4, -4.7], r: 2.6, face: [0, -0.5, 0.87] }, { at: [22, 11.4, -4.7], r: 2.6, face: [0, -0.5, 0.87] }, { at: [9, 11.4, 4.7], r: 2.6, face: [0, -0.5, -0.87] }, { at: [22, 11.4, 4.7], r: 2.6, face: [0, -0.5, -0.87] }, { at: [36, 11.5, -12.5], r: 2.6, face: [0, -0.5, 0.87] }, { at: [36, 11.5, 12.5], r: 2.6, face: [0, -0.5, -0.87] }, { at: [53, 5, 0], r: 1.8, face: [-0.95, -0.3, 0] }, { at: [-8, 0.7, 0.3], r: 0.6, face: [1, 0, 0] }],
  lamps: [[42.5, CAVE + 1.0, 0.29, 0.5], [41.5, CAVE + 2, 0.3, 0.45], [38.6, CAVE + 2, 0.6, 0.35], [34.5, CAVE + 2, 1.2, 0.35], [38.9, CAVE + 1.4, 3.6, 0.4], [43, -0.2, -3.8, 0.25], [43, -0.2, 3.8, 0.25], [DOOR, 1.9, -5.9, 0.35], [DOOR, 1.9, 5.9, 0.35], [43.6, 4.4, 0, 0.6], [36, 5.5, 0, 0.6], [36, 4.5, -9.5, 0.4], [36, 4.5, 9.5, 0.4], [20, 5, 0, 0.5], [8, 5, 0, 0.5], [-4, 3.4, 3, 0.35]],
  glow: [0.42, 0.2],
  // Worn white limestone; bands of red and black in the choir; marble in the cave.
  floor: `bool up=vP.y>.5, cave=vP.y<-2.5; vec2 q=m/(up?vec2(.9,.9):cave?vec2(.7,.5):vec2(1.1,.75)); if(!up) q.x+=.5*mod(floor(q.y),2.); vec2 i=floor(q),f=.5-abs(fract(q)-.5); float a=h2(i),j=min(f.x,f.y*.8); vec3 s=mix(vec3(.60,.55,.46),vec3(.66,.60,.50),a)*(.84+.24*h2(i+9.))*(.9+.18*vn(vP*1.7)); if(up){ vec2 e=vec2(min(abs(m.x-31.2),abs(m.x-39.9)),abs(abs(m.y)-3.9)); float d=min(m.x<40.1&&abs(m.y)<4.1&&m.x>31.?e.x:9.,m.x<40.1&&m.x>31.?e.y:9.); s=mix(s,vec3(.42,.2,.15),step(d,.14)); s=mix(s,vec3(.1),step(abs(d-.24),.05)); } if(cave) s=mix(s,vec3(.7,.66,.6),.5); return mix(s*.55,s,mix(smoothstep(.006,.02+px,j),.95,smoothstep(.04,.3,px)));`,
  stops: [
    { name: "The nave", note: "Rebuilt under the emperor Justinian in the sixth century. The red limestone columns stand in four rows and still carry wooden beams", at: [4.2, 0], to: [30, 0], pitch: 6 },
    { name: "The gold mosaics", note: "Angels walk between the windows on the north wall. Artists of the crusader kingdom finished them in 1169", at: [20.5, 3.4], to: [21.5, -5.2], pitch: 40 },
    { name: "The first floor below", note: "Hatches open onto mosaics of the first church, begun under Constantine about the year 327", at: [8, -0.7], to: [8, -2.6], pitch: -34 },
    { name: "The altar screen", note: "Above the cave stands the Greek Orthodox choir with its carved and gilded screen", at: [38.6, 0], to: [45.6, 0], pitch: 6 },
    { name: "Way down to the cave", note: "Round steps sink to a crusader doorway. The Grotto of the Nativity lies under the choir", at: [43.36, 8.4], to: [43.36, 5.1], pitch: -9 },
    { name: "The silver star", note: "It marks the spot where, by tradition, Jesus was born. The Latin words mean: Here of the Virgin Mary Jesus Christ was born", at: [41.35, 0.29], to: [42.8, 0.29], pitch: -38, y: CAVE },
    { name: "The manger", note: "Across from the star and a few steps down: the place where, by tradition, Mary laid the child", at: [39.75, 3.35], to: [38.2, 3.65], pitch: -18, y: MANGER },
  ],
  build,
};
