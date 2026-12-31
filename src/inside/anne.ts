import { Look, type Build, type Plan, type V } from "./hall";
import { beam, face, wall, type P2 } from "./parts";

/** The Anne Frank House, Prinsengracht 263, as a visitor finds it today: the hiding place is empty, as Otto Frank wished.
 *  Known: the plot (city register: 23.9 by 5.9 m), the size of each room (research.annefrank.org), and which room lies beside, behind or above which
 *  (Anne's own description of 9 July 1942 and the museum's room pages). The rooms fit that plot in only one way that agrees with both.
 *  By eye: heights of the storeys, exact places of doors, windows and stairs, colours, and all small things.
 *  Metres from the middle of the street front: x into the house, away from the canal; z to the right as one goes in; y from the floor of the offices. */
type Rect = [number, number, number, number];
const N = -2.7, S = 2.7, E0 = 0.3, F1 = 12.05, L0 = 12.2, L1 = 15.65, A0 = 16, A1 = 23.6;
const UP = 3.1, HIDE = 3.3, TOP = 6.1, ATTIC = 8.95, LOFT = 11.2, RIDGE = 13.9;
const PAPER = "cdb98e", CREAM = "d8d0b8", GREY = "b9b7a8", GREEN = "7d8a78", BROWN = "5a4330", DARK = "35291f", PLANK = "8b6a48";
/** Stairs: footprint, the axis they climb along, and heights at its low and high end. */
interface Flight { r: Rect; along: "x" | "z"; lo: number; hi: number; n: number }
const STREET: Flight = { r: [E0, N, 3, -1.65], along: "x", lo: -3.9, hi: 0, n: 15 }, HELPERS: Flight = { r: [12.9, -1.6, 13.75, 0.35], along: "z", lo: UP, hi: 0, n: 13 };
const STEEP: Flight = { r: [16.9, -1.6, 18.6, -0.8], along: "x", lo: HIDE, hi: TOP, n: 12 }, PETER: Flight = { r: [16.02, 0.1, 16.87, 2], along: "z", lo: ATTIC, hi: TOP, n: 12 }, LADDER: Flight = { r: [20.4, -1.4, 21.8, -0.6], along: "x", lo: ATTIC, hi: LOFT, n: 10 };
const FLIGHTS = [STREET, HELPERS, STEEP, PETER, LADDER];
/** Floors, already without the holes for the stairs that come up through them. */
const FLOORS: [number, Rect[]][] = [
  [0, [[3, N, L0, S], [E0, -1.65, 3, S], [L0, N, L1, 1.3]]],
  [UP, [[E0, N, L0, S], [L0, N, 12.9, 1.3], [12.9, N, 13.75, -1.6], [12.9, 0.35, 13.75, 1.3], [13.75, N, L1, 1.3]]],
  [HIDE, [[L1, N, 16.9, S], [16.9, N, A1, -1.6], [16.9, -0.8, A1, S], [18.6, -1.6, A1, -0.8]]],
  [TOP, [[A0, N, 16.9, S], [16.9, N, A1, -1.6], [16.9, -0.8, A1, S], [18.6, -1.6, A1, -0.8]]],
  [ATTIC, [[A0, N, A1, 0.1], [16.87, 0.1, A1, 2], [A0, 2, A1, S]]],
  [LOFT, [[A0, -0.6, A1, 1.9], [A0, -1.9, A1, -1.4], [A0, -1.4, 20.4, -0.6], [21.8, -1.4, A1, -0.6]]],
];
const inR = (r: Rect, x: number, z: number) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
const rise = (f: Flight, x: number, z: number) => { const [x0, z0, x1, z1] = f.r, t = f.along === "x" ? (x - x0) / (x1 - x0) : (z - z0) / (z1 - z0); return f.lo + (f.hi - f.lo) * t; };
/** The highest floor or tread that can be stepped onto from `from`. */
function level(x: number, z: number, from: number): number {
  const l: number[] = []; for (const [y, rs] of FLOORS) if (rs.some((r) => inR(r, x, z))) l.push(y); for (const f of FLIGHTS) if (inR(f.r, x, z)) l.push(rise(f, x, z));
  const can = l.filter((y) => y <= from); return can.length ? Math.max(...can) : l.length ? Math.min(...l) : 0;
}

type Hole = [mid: number, half: number, foot: number, top: number];
/** A wall one can see and not walk through, save at its doors; a hole that starts at the floor is a door. */
function part(b: Build, a: P2, c: P2, y0: number, y1: number, holes: Hole[] = [], thick = 0.14, col = CREAM, look: Look = Look.Plain): void {
  wall(b, a, c, y0, y1, holes.map((h) => [...h, true]), thick, col, look);
  const [P, L] = face(a, c), stop = (p: number, q: number) => { if (q - p > 0.02) { const u = P(p, 0), v = P(q, 0); b.wall(u[0], u[2], v[0], v[2]); } }; let u = 0;
  for (const [m, h, foot] of holes) if (foot < y0 + 0.5) { stop(u, m - h); for (const s of [-1, 1]) { const p = P(m + s * h, 0, -thick / 2), q = P(m + s * h, 0, thick / 2); b.wall(p[0], p[2], q[0], q[2]); } u = m + h; } stop(u, L);
  for (const [m, h, foot, top] of holes) for (const w of [-1, 1]) { const o = (thick / 2 + 0.012) * w; // a frame around each opening
    for (const s of [-1, 1]) b.quad(P(m + s * h, foot, o), P(m + s * (h + 0.09), foot, o), P(m + s * (h + 0.09), top + 0.09, o), P(m + s * h, top + 0.09, o), look === Look.Brick ? CREAM : GREEN); b.quad(P(m - h, top, o), P(m + h, top, o), P(m + h, top + 0.09, o), P(m - h, top + 0.09, o), look === Look.Brick ? CREAM : GREEN); }
}
/** A sash window in an opening; `veil` hides the view, as in the museum. */
function sash(b: Build, a: P2, c: P2, [m, h, foot, top]: Hole, veil = false): void {
  const [P] = face(a, c), bar = (u0: number, y0: number, u1: number, y1: number) => { for (const w of [-0.05, 0.05]) b.quad(P(u0, y0, w), P(u1, y0, w), P(u1, y1, w), P(u0, y1, w), CREAM); };
  b.quad(P(m - h, foot, 0), P(m + h, foot, 0), P(m + h, top, 0), P(m - h, top, 0), veil ? "b8ab86" : "ffffff", veil ? Look.Glow : Look.Sky);
  for (const u of [-h, -0.02, h - 0.05]) bar(m + u, foot, m + u + 0.05, top); for (const t of [0, 0.33, 0.62, 0.97]) bar(m - h, foot + (top - foot) * t, m + h, foot + (top - foot) * t + 0.05);
}
function stair(b: Build, f: Flight, col = PLANK): void {
  const [x0, z0, x1, z1] = f.r, X = f.along === "x", L = X ? x1 - x0 : z1 - z0, up = f.hi > f.lo, H = Math.abs(f.hi - f.lo), low = Math.min(f.lo, f.hi);
  for (let i = 0; i < f.n; i++) { const k = up ? i : f.n - 1 - i, t0 = (k / f.n) * L, t1 = ((k + 1) / f.n) * L, y = low + (H * (i + 1)) / f.n; // open treads with a dark riser behind
    if (X) b.box(x0 + t0 - 0.03, y - 0.04, z0, x0 + t1, y, z1, col); else b.box(x0, y - 0.04, z0 + t0, x1, y, z0 + t1 + 0.03, col);
    const r = (up ? t0 : t1) + 0.005; if (X) b.quad([x0 + r, y - H / f.n, z0], [x0 + r, y - H / f.n, z1], [x0 + r, y, z1], [x0 + r, y, z0], BROWN); else b.quad([x0, y - H / f.n, z0 + r], [x1, y - H / f.n, z0 + r], [x1, y, z0 + r], [x0, y, z0 + r], BROWN); }
  for (const s of [0, 1]) { const p: V = X ? [x0, f.lo, s ? z1 : z0] : [s ? x1 : x0, f.lo, z0], q: V = X ? [x1, f.hi, s ? z1 : z0] : [s ? x1 : x0, f.hi, z1]; beam(b, p, q, 0.05, 0.26, BROWN); const h = 0.85; beam(b, [p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]], 0.05, 0.05, DARK); }
  b.band = [low - 0.6, low + H + 0.3]; if (X) { b.wall(x0, z0, x1, z0); b.wall(x0, z1, x1, z1); } else { b.wall(x0, z0, x0, z1); b.wall(x1, z0, x1, z1); }
}
/** A rail around a stairwell on the floor above; the side where one steps off stays open. */
function rail(b: Build, y: number, l: P2[]): void {
  for (let i = 1; i < l.length; i++) { const [p, q] = [l[i - 1], l[i]], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.14)); b.wall(...p, ...q); beam(b, [p[0], y + 0.9, p[1]], [q[0], y + 0.9, q[1]], 0.07, 0.06, DARK); for (let k = 0; k <= n; k++) { const x = p[0] + ((q[0] - p[0]) * k) / n, z = p[1] + ((q[1] - p[1]) * k) / n; b.box(x - 0.015, y, z - 0.015, x + 0.015, y + 0.9, z + 0.015, BROWN); } }
}
/** Things hung flat on a wall facing `n`: middle, width, height. */
const hang = (b: Build, x: number, y: number, z: number, n: P2, w: number, h: number, col: string, off = 0, look: Look = Look.Plain) => { const r: P2 = [-n[1], n[0]], P = (u: number, v: number): V => [x + r[0] * u + n[0] * (0.012 + off), y + v, z + r[1] * u + n[1] * (0.012 + off)]; b.quad(P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2), col, look, [n[0], 0, n[1]]); };
const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const storey = (b: Build, y: number, top: number) => { b.band = [y - 0.75, top - 0.75]; };

function build(b: Build): void {
  // Floors, and the ceilings under them with their beams.
  FLOORS.forEach(([y, rs]) => { for (const [x0, z0, x1, z1] of rs) { b.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], "ffffff", Look.Floor, [0, 1, 0]); if (y > 0) b.quad([x0, y - 0.22, z0], [x1, y - 0.22, z0], [x1, y - 0.22, z1], [x0, y - 0.22, z1], y > ATTIC ? PLANK : CREAM, Look.Plain, [0, -1, 0]); } });
  for (const f of FLIGHTS.slice(1)) { const [x0, z0, x1, z1] = f.r, y = Math.max(f.lo, f.hi); for (const [p, q] of [[[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, z0]]] as [P2, P2][]) b.quad([p[0], y - 0.22, p[1]], [q[0], y - 0.22, q[1]], [q[0], y, q[1]], [p[0], y, p[1]], BROWN); }
  for (const y of [UP, TOP + 0.9]) for (let x = y > UP ? 99 : 1.4; x < 12; x += 1.5) b.box(x - 0.09, y - 0.44, N, x + 0.09, y - 0.22, S, BROWN);
  b.band = [-1e9, 1e9]; for (const f of [HELPERS, STEEP, PETER, LADDER]) stair(b, f); stair(b, STREET);
  offices(b); landing(b); hidden(b); family(b); attic(b); b.band = [-1e9, 1e9];
}

/** The office floor: the bright front office over the canal, the small dark one behind it, and the passage to the helpers' stairs. */
function offices(b: Build): void {
  storey(b, 0, UP); b.band[0] = -1e9; const H = UP - 0.22, front: Hole[] = [[0.95, 0.5, 0.75, 2.6], [2.7, 0.5, 0.75, 2.6], [4.45, 0.5, 0.75, 2.6]];
  part(b, [0.15, N], [0.15, S], -3.9, H, front, 0.3, CREAM); for (const h of front) sash(b, [0.15, N], [0.15, S], h);
  part(b, [E0, N - 0.06], [L1, N - 0.06], -3.9, H, [], 0.12, CREAM); part(b, [E0, S + 0.06], [F1, S + 0.06], 0, H, [], 0.12, CREAM);
  wall(b, [E0, -1.58], [3, -1.58], -3.9, 0, [], 0.12, CREAM); part(b, [E0, -1.58], [F1, -1.58], 0, H, [[4.9, 0.42, 0, 2.05], [7.9, 0.42, 0, 2.05]], 0.12, CREAM); part(b, [6.25, -1.5], [6.25, S], 0, H, [], 0.12, CREAM); part(b, [9.7, -1.5], [9.7, S], 0, H, [], 0.12, CREAM);
  part(b, [F1 + 0.08, -1.58], [F1 + 0.08, S], 0, H, [], 0.14, CREAM); part(b, [L0, 1.36], [L1, 1.36], 0, H, [[2.4, 0.4, 0.9, 2.2]], 0.12, CREAM); sash(b, [L0, 1.36], [L1, 1.36], [2.4, 0.4, 0.9, 2.2]);
  part(b, [L1 + 0.1, N], [L1 + 0.1, 1.3], 0, H, [], 0.2, CREAM);
  // Four steps up to the private office of Otto Frank; that door stays shut here.
  for (let i = 0; i < 4; i++) b.box(14.55 + i * 0.27, 0, -2.6, L1, 0.17 * (i + 1), -1.75, PLANK); b.wall(14.55, N, 14.55, -1.7); b.wall(14.55, -1.7, L1, -1.7); hang(b, L1, 1.7, -2.17, [-1, 0], 0.82, 1.98, GREEN); b.lump([L1 - 0.05, 1.65, -1.86], 0.03, 0.03, 0.03, [1, 0], "b59a55", Look.Gold);
  // Under the stairs.
  b.wall(12.9, -1.6, 13.75, -1.6); for (const x of [12.88, 13.77]) b.quad([x, 0, 0.35], [x, 0, -1.6], [x, UP - 0.3, -1.6], [x, 0, 0.35], CREAM, Look.Plain, [Math.sign(x - 13.3), 0, 0]); b.quad([12.88, 0, -1.6], [13.77, 0, -1.6], [13.77, UP - 0.22, -1.6], [12.88, UP - 0.22, -1.6], CREAM, Look.Plain, [0, 0, -1]);
  // Boards over the front office's lower walls.
  for (const [a, c] of [[[E0 + 0.02, S - 0.02], [6.15, S - 0.02]], [[6.17, S], [6.17, -1.5]]] as [P2, P2][]) { const [P, L] = face(a, c); b.quad(P(0, 0), P(L, 0), P(L, 0.95), P(0, 0.95), GREEN); b.quad(P(0, 0.95, 0), P(L, 0.95, 0), P(L, 1, 0), P(0, 1, 0), BROWN); }
}

/** The storerooms at the front, and the landing where the bookcase stands. */
function landing(b: Build): void {
  storey(b, UP, TOP); const H = TOP - 0.1, front: Hole[] = [[0.95, 0.5, UP + 0.7, UP + 2.3], [2.7, 0.5, UP + 0.7, UP + 2.3], [4.45, 0.5, UP + 0.7, UP + 2.3]];
  part(b, [0.15, N], [0.15, S], UP - 0.22, H, front, 0.3, CREAM); for (const h of front) sash(b, [0.15, N], [0.15, S], h); part(b, [E0, N - 0.06], [L1, N - 0.06], UP - 0.22, H, [], 0.12, CREAM); part(b, [E0, S + 0.06], [F1, S + 0.06], UP - 0.22, H, [], 0.12, CREAM);
  b.quad([E0, H, N], [L1, H, N], [L1, H, S], [E0, H, S], CREAM, Look.Plain, [0, -1, 0]); for (let x = 1.4; x < 12; x += 1.5) b.box(x - 0.09, H - 0.22, N, x + 0.09, H, S, BROWN);
  part(b, [6.25, N], [6.25, S], UP, H, [[3, 0.5, UP, UP + 2.05]], 0.12, CREAM); part(b, [F1 + 0.08, N], [F1 + 0.08, S], UP - 0.22, H, [[0.6, 0.42, UP, UP + 2]], 0.14, CREAM);
  part(b, [L0, 1.36], [L1, 1.36], UP - 0.22, H, [[1.7, 0.45, UP + 0.9, UP + 2.1]], 0.12, CREAM); sash(b, [L0, 1.36], [L1, 1.36], [1.7, 0.45, UP + 0.9, UP + 2.1], true);
  // The low grey door is behind the bookcase, one small step up.
  part(b, [L1 + 0.17, N], [L1 + 0.17, 1.3], UP - 0.22, H, [[1.5, 0.38, HIDE, HIDE + 1.62]], 0.34, CREAM); b.quad([L1, UP, -1.58], [L1, UP, -0.82], [L1, HIDE, -0.82], [L1, HIDE, -1.58], BROWN);
  rail(b, UP, [[12.9, -1.6], [12.9, 0.35], [13.75, 0.35], [13.75, -1.6]]);
  // The bookcase, swung open on its right side: three shelves of files, a map on the wall above.
  { const c = Math.cos(0.75), s = Math.sin(0.75), hx = L1 - 0.04, hz = -0.72, P = (u: number, y: number, d: number): V => [hx - s * u - c * d, UP + y, hz - c * u + s * d];
    const slab = (u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, col: string) => { const q = (a: V, e: V, f: V, g: V) => b.quad(a, e, f, g, col); q(P(u0, y0, d1), P(u1, y0, d1), P(u1, y1, d1), P(u0, y1, d1)); q(P(u0, y0, d0), P(u1, y0, d0), P(u1, y1, d0), P(u0, y1, d0)); for (const u of [u0, u1]) q(P(u, y0, d0), P(u, y0, d1), P(u, y1, d1), P(u, y1, d0)); for (const y of [y0, y1]) q(P(u0, y, d0), P(u1, y, d0), P(u1, y, d1), P(u0, y, d1)); };
    slab(0, 0.92, 0.08, 1.86, 0, 0.03, BROWN); for (const u of [0, 0.89]) slab(u, u + 0.03, 0.05, 1.9, 0, 0.3, BROWN); for (const y of [0.05, 0.62, 1.22, 1.87]) slab(0, 0.92, y, y + 0.03, 0, 0.3, BROWN);
    for (let k = 0; k < 3; k++) for (let i = 0; i < 10; i++) { const u = 0.05 + i * 0.083, r = rnd(k * 20 + i); if (r > 0.86) continue; slab(u, u + 0.072, [0.08, 0.65, 1.25][k], [0.08, 0.65, 1.25][k] + 0.33 + (r > 0.6 ? -0.03 : 0), 0.05, 0.27, ["4b4a45", "5b574c", "3b4148", "6a604e"][Math.floor(r * 40) % 4]); slab(u + 0.018, u + 0.054, [0.2, 0.77, 1.37][k], [0.3, 0.87, 1.47][k], 0.27, 0.273, "cfc5a6"); }
    const a = P(0, 0, 0.15), e = P(0.92, 0, 0.15); b.wall(a[0], a[2], e[0], e[2]); }
  hang(b, L1, UP + 2.25, -1.2, [-1, 0], 1.05, 0.62, "c9bd97"); for (let i = 0; i < 9; i++) hang(b, L1, UP + 2.02 + rnd(i) * 0.46, -1.6 + rnd(i + 40) * 0.8, [-1, 0], 0.1 + rnd(i + 9) * 0.16, 0.05 + rnd(i + 5) * 0.1, ["a9b48c", "c2a27c", "9fb0b3"][i % 3], 0.003);
}

/** The first floor of the hiding place: passage, washroom, the Franks' room and Anne's. */
function hidden(b: Build): void {
  storey(b, HIDE, TOP); const y = HIDE, H = TOP - 0.2, back: P2[] = [[A1 + 0.12, N], [A1 + 0.12, S]], win: Hole[] = [[0.95, 0.42, y + 0.75, y + 2.35], [2.25, 0.42, y + 0.75, y + 2.35], [4.35, 0.5, y + 0.75, y + 2.35]];
  part(b, [A0, N - 0.06], [A1, N - 0.06], y - 0.3, H, [], 0.12, PAPER); part(b, [A0, S + 0.06], [A1, S + 0.06], y - 0.3, H, [], 0.12, PAPER); part(b, back[0], back[1], y - 0.3, H, win, 0.24, PAPER); for (const h of win) sash(b, back[0], back[1], h, true); part(b, [L1 + 0.27, 1.3], [L1 + 0.27, S], y - 0.3, H, [], 0.14, GREY);
  // Boxed in between two thin walls, the steep stair goes straight up from the door.
  part(b, [16.9, -1.65], [18.8, -1.65], y, H, [], 0.1, GREY); part(b, [16.9, -0.75], [18.8, -0.75], y, H, [], 0.1, GREY); part(b, [A0, -0.75], [16.9, -0.75], y, H, [[0.48, 0.34, y, y + 1.9]], 0.1, GREY); b.wall(18.6, -1.6, 18.6, -0.8);
  part(b, [18.8, N], [18.8, S], y, H, [[0.5, 0.38, y, y + 1.95], [3.95, 0.36, y, y + 1.95]], 0.12, PAPER); part(b, [18.8, 0.55], [A1, 0.55], y, H, [[0.55, 0.36, y, y + 1.95]], 0.12, PAPER);
  // Washroom: a basin with a cold tap, and the toilet in its corner.
  part(b, [16, 1.65], [17.15, 1.65], y, H, [[0.6, 0.32, y, y + 1.9]], 0.08, GREY); part(b, [17.2, 1.65], [17.2, S], y, H, [], 0.08, GREY); b.turned(16.55, 2.36, [[0.13, y], [0.12, y + 0.25], [0.2, y + 0.4], [0.2, y + 0.42], [0.14, y + 0.42], [0.1, y + 0.3]], "e8e6dc", Look.Marble, 14); b.post(16.55, 2.4, 0.2); b.box(16.35, y + 1.7, 2.52, 16.75, y + 2, S, "e8e6dc", Look.Marble);
  b.box(17.7, y + 0.72, -0.68, 18.35, y + 0.9, -0.28, "e8e6dc", Look.Marble); b.box(17.76, y + 0.86, -0.64, 18.29, y + 0.905, -0.33, "b5b3aa", Look.Marble); b.box(18, y + 1.05, -0.69, 18.04, y + 1.09, -0.5, "a58a4a", Look.Bronze); for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) hang(b, 17.65 + i * 0.152, y + 1.02 + k * 0.152, -0.7, [0, 1], 0.144, 0.144, "e6e3d6", 0, Look.Marble);
  // The Franks' room: pencil marks for the girls' heights, and the map of Normandy with its pins.
  hang(b, A1 - 1.2, y + 1.55, N, [0, 1], 0.62, 0.44, "d9cda6"); for (let i = 0; i < 14; i++) hang(b, A1 - 1.45 + rnd(i) * 0.5, y + 1.42 + rnd(i + 30) * 0.28, N, [0, 1], 0.018, 0.018, i % 3 ? "a8392c" : "d08a2c", 0.004); hang(b, A1 - 1.2, y + 1.48, N, [0, 1], 0.5, 0.1, "a9bcc0", 0.002);
  for (let i = 0; i < 15; i++) for (const s of [0, 1]) hang(b, 20.75 + s * 0.16, y + 1.32 + i * (s ? 0.011 : 0.0095), 0.49, [0, -1], 0.1, 0.003, "4b4238", 0.002); hang(b, 20.83, y + 1.42, 0.49, [0, -1], 0.5, 0.5, "d6c69c", -0.004);
  // Anne's picture wall: film stars, royals, landscapes and postcards, pasted up in rows. Drawn only as patches of the right size.
  const HUES = ["b9a98a", "8f8371", "c9bda0", "6f675b", "a88f6e", "8a9a9c", "b98f7c", "d3cbb6", "7b7f6d"];
  for (const [n, z, x0, x1, q] of [[1, 0.61, 19.95, 23.2, 0], [-1, S, 19.3, 23.2, 90]] as number[][]) { let x = x0; for (let i = 0; x < x1; i++) { const w = 0.12 + rnd(q + i) * 0.17; let v = y + 1.12 + rnd(q + i + 50) * 0.12; for (let k = 0; k < 3 && v < y + 2; k++) { const h = 0.14 + rnd(q + i * 3 + k) * 0.2; if (rnd(q + i * 5 + k * 7) > 0.22) { hang(b, x + w / 2, v + h / 2, z, [0, n], w, h, HUES[Math.floor(rnd(q + i * 7 + k * 3) * 9)], 0.002); hang(b, x + w / 2, v + h * 0.6, z, [0, n], w * 0.42, h * 0.42, HUES[Math.floor(rnd(q + i * 11 + k) * 9)], 0.004); hang(b, x + w / 2, v + h * 0.22, z, [0, n], w * 0.62, h * 0.32, HUES[Math.floor(rnd(q + i * 13 + k) * 9)], 0.004); } v += h + 0.03; } x += w + 0.03 + (rnd(q + i + 70) > 0.8 ? 0.25 : 0); } }
}

/** One floor up: the room where all eight ate and cooked, and Peter's little one with the stairs to the attic. */
function family(b: Build): void {
  storey(b, TOP, ATTIC); const y = TOP, H = ATTIC - 0.2, win: Hole[] = [[1.0, 0.55, y + 0.75, y + 2.4], [2.7, 0.55, y + 0.75, y + 2.4], [4.4, 0.55, y + 0.75, y + 2.4]], court: Hole = [4.75, 0.35, y + 0.9, y + 2.1], WASH = "c3bfa4";
  part(b, [A0, N - 0.06], [A1, N - 0.06], y - 0.3, H, [], 0.12, WASH); part(b, [A0, S + 0.06], [A1, S + 0.06], y - 0.3, H, [], 0.12, WASH); part(b, [A1 + 0.12, N], [A1 + 0.12, S], y - 0.3, H, win, 0.24, WASH); for (const h of win) sash(b, [A1 + 0.12, N], [A1 + 0.12, S], h, true); part(b, [A0 - 0.1, N], [A0 - 0.1, S], y - 0.3, H, [court], 0.2, GREY); sash(b, [A0 - 0.1, N], [A0 - 0.1, S], court, true);
  part(b, [18.67, N], [18.67, S], y, H, [[1.5, 0.4, y, y + 1.98], [3.6, 0.38, y, y + 1.98]], 0.12, WASH); part(b, [A0, -1.68], [18.6, -1.68], y, H, [], 0.1, GREY); part(b, [A0, -0.7], [18.6, -0.7], y, H, [], 0.1, GREY); b.wall(16.9, -1.6, 16.9, -0.8); b.quad([16.9, y, -1.6], [16.9, y, -0.8], [16.9, H, -0.8], [16.9, H, -1.6], GREY);
  b.wall(16.02, 0.1, 16.87, 0.1); b.quad([16.02, y, 0.08], [16.87, y, 0.08], [16.87, H, 0.08], [16.02, H, 0.08], GREY);
  // The kitchen counter with its stone sink, and the stove against the chimney.
  b.box(19.3, y, N, 22.2, y + 0.8, N + 0.58, GREEN, Look.Plain, true); b.box(19.26, y + 0.8, N, 22.24, y + 0.86, N + 0.62, "9a9a90", Look.Marble); b.box(20, y + 0.855, N + 0.1, 20.7, y + 0.865, N + 0.5, "4c4c48", Look.Marble); b.box(20.33, y + 1.1, N, 20.37, y + 1.14, N + 0.24, "a58a4a", Look.Bronze); for (let i = 0; i < 5; i++) hang(b, 19.6 + i * 0.57, y + 0.42, N + 0.58, [0, 1], 0.5, 0.66, "8a9784"); for (let i = 0; i < 19; i++) for (let k = 0; k < 3; k++) hang(b, 19.4 + i * 0.152, y + 0.94 + k * 0.152, N, [0, 1], 0.144, 0.144, "e3dfcf", 0, Look.Marble);
  b.box(21.2, y + 0.86, N + 0.12, 21.75, y + 1, N + 0.5, "2f2f2f", Look.Bronze); b.box(18.75, y, 1.9, 19.2, H, S, WASH, Look.Plain, true); b.box(19.22, y, 2.05, 19.72, y + 0.8, 2.6, "2c2b29", Look.Bronze, true); b.box(19.44, y + 0.8, 2.3, 19.54, y + 1.7, 2.4, "2c2b29", Look.Bronze); b.box(19.2, y + 1.6, 2.3, 19.54, y + 1.7, 2.4, "2c2b29", Look.Bronze);
  // The lamp over the place of the table.
  b.box(21.29, y + 1.95, 0.29, 21.31, H, 0.31, DARK); b.turned(21.3, 0.3, [[0.26, y + 1.72], [0.2, y + 1.86], [0.05, y + 1.95]], "b8a06a", Look.Plain, 14); b.turned(21.3, 0.3, [[0.05, y + 1.7], [0.05, y + 1.8]], "ffd08a", Look.Glow, 6);
}

/** Bare beams, tiles seen from below, and the windows Anne looked out of. */
function attic(b: Build): void {
  const roof = (y: number) => 3.05 * Math.min(1, (RIDGE - y) / (RIDGE - 9.6)), y = ATTIC, arch: [number, number, number, number, boolean?] = [2.7, 0.62, LOFT + 0.45, LOFT + 1.75], low: Hole[] = [[1.55, 0.4, y + 0.6, y + 1.7], [3.85, 0.4, y + 0.6, y + 1.7]];
  for (const s of [-1, 1]) { b.quad([A0 - 0.2, 9.6, s * 3.05], [A1 + 0.24, 9.6, s * 3.05], [A1 + 0.24, RIDGE, 0], [A0 - 0.2, RIDGE, 0], "6b4a35"); b.quad([A0, y, s * 2.72], [A1, y, s * 2.72], [A1, 9.75, s * 2.72], [A0, 9.75, s * 2.72], "7d6248"); for (let i = 0; i < 6; i++) { const x = A0 + 0.3 + i * 1.4; beam(b, [x, 9.6, s * 2.98], [x, RIDGE - 0.1, 0.02 * s], 0.14, 0.16, BROWN); } for (const h of [10.6, 12.2]) beam(b, [A0, h, s * (roof(h) - 0.1)], [A1, h, s * (roof(h) - 0.1)], 0.14, 0.16, BROWN); for (let i = 0; i < 24; i++) { const h = 9.7 + i * 0.17; b.quad([A0, h, s * (roof(h) - 0.012)], [A1, h, s * (roof(h) - 0.012)], [A1, h + 0.03, s * (roof(h + 0.03) - 0.012)], [A0, h + 0.03, s * (roof(h + 0.03) - 0.012)], "8c6a4c"); } }
  b.band = [y - 0.75, 1e9]; for (const [x, w] of [[A0 - 0.1, 0], [A1 + 0.12, 1]] as P2[]) { const holes = low.map((h) => [...h, true] as [number, number, number, number, boolean]); wall(b, [x, N], [x, S], y - 0.3, LOFT, w ? holes : [], 0.2, "7f4f3a", Look.Brick); wall(b, [x, -2.7], [x, 2.7], LOFT, LOFT + 1.9, w ? [arch] : [], 0.2, "7f4f3a", Look.Brick); b.quad([x - 0.09, LOFT + 1.85, -1.9], [x - 0.09, LOFT + 1.85, 1.9], [x - 0.09, RIDGE, 0.01], [x - 0.09, RIDGE, -0.01], "7f4f3a", Look.Brick); b.wall(x, N, x, S); }
  for (const h of low) sash(b, [A1 + 0.12, N], [A1 + 0.12, S], h); { const P = (u: number, v: number): V => [A1 + 0.12, v, u], h = 0.62, sp = arch[3] - h; b.sheet(14, 1, (u, v) => { const k = (u * 2 - 1) * h; return P(k, arch[2] + (sp + Math.sqrt(Math.max(0, h * h - k * k)) - arch[2]) * v); }, "ffffff", Look.Sky); for (const u of [-0.22, 0.19]) for (const e of [-0.06, 0.06]) b.quad([A1 + 0.12 + e, arch[2], u], [A1 + 0.12 + e, arch[2], u + 0.035], [A1 + 0.12 + e, sp + 0.55, u + 0.035], [A1 + 0.12 + e, sp + 0.55, u], CREAM); for (const v of [arch[2] + 0.4, sp + 0.1]) for (const e of [-0.06, 0.06]) b.quad([A1 + 0.12 + e, v, -h], [A1 + 0.12 + e, v, h], [A1 + 0.12 + e, v + 0.035, h], [A1 + 0.12 + e, v + 0.035, -h], CREAM); }
  storey(b, y, LOFT); for (const s of [-1, 1]) b.wall(A0, s * 2.5, A1, s * 2.5); rail(b, y, [[16.9, 0.1], [16.9, 2], [16.02, 2]]); b.wall(21.8, -1.4, 21.8, -0.6); for (let i = 0; i < 5; i++) b.box(16.6 + i * 1.5, LOFT - 0.4, N, 16.78 + i * 1.5, LOFT - 0.2, S, BROWN);
  storey(b, LOFT, 99); for (const s of [-1, 1]) b.wall(A0, s * 1.42, A1, s * 1.42); rail(b, LOFT, [[20.37, -1.4], [20.37, -0.6], [21.8, -0.6]]);
  b.band = [-1e9, 1e9];
}

export const ANNE: Plan = {
  id: "anne", name: "Inside the Anne Frank House", lat: 52.37521 + 12.5 / 111132, lon: 4.884335 - 19.65 / (111320 * Math.cos((52.3752 * Math.PI) / 180)), turn: 29.1,
  about: `<p>The rooms are empty, as in the museum: Otto Frank wished it so. The outline of the house comes from the city's register, the size of each room from the research of the Anne Frank House, and what lies next to what from Anne's own description of 9 July 1942.</p><p>No measured plan was found. Heights, the exact places of doors, windows and stairs, colours, the attic beams and the bookcase's shelves were drawn by eye. Anne's pictures are only patches of colour. Otto Frank's private office and the warehouse are not open here.</p>`,
  out: { lat: 52.375365, lon: 4.88398, heading: 119 }, start: { x: 4.5, z: -2.17, to: [12, -2.17] }, exit: { x: 2.7, z: -2.17, r: 0.95 }, level,
  open: [{ at: [0.1, 1.7, 0], r: 1.3, face: [1, -0.2, 0] }, { at: [0.1, UP + 1.5, 0], r: 1.2, face: [1, -0.2, 0] }, { at: [A1 + 0.2, ATTIC + 1.1, 0], r: 0.7, face: [-1, -0.3, 0] }, { at: [A1 + 0.2, LOFT + 1.1, 0], r: 0.8, face: [-1, -0.3, 0] }],
  lamps: [[7.9, 2.4, 0.6, 0.2], [8.5, 2.5, -2.1, 0.14], [14.8, 2.4, 0.3, 0.2], [14.6, UP + 2.4, -0.6, 0.26], [9, UP + 2.4, 0, 0.2], [16.4, HIDE + 2.2, -1.9, 0.14], [21.2, HIDE + 2.2, -1.1, 0.24], [21.4, HIDE + 2.2, 1.6, 0.2], [17.8, HIDE + 2.2, 0.4, 0.14], [21.3, TOP + 1.7, 0.3, 0.3], [17.6, TOP + 2.2, 1.4, 0.16], [19, ATTIC + 1.6, 0.6, 0.14], [18.5, LOFT + 1.4, 0, 0.12]],
  glow: [0.34, 0.2], gap: -0.04, tread: "wood",
  // Old pine boards along the house; grey lino in the office passage.
  floor: `vec2 q=vec2(m.y/.19,m.x/3.1); float k=floor(q.x); q.y+=h2(vec2(k,3.)); vec2 i=vec2(k,floor(q.y)); float e=min(.5-abs(fract(q.x)-.5),(.5-abs(fract(q.y)-.5))*14.); vec3 s=mix(vec3(.33,.22,.13),vec3(.46,.32,.2),h2(i))*(.82+.3*vn(vec3(m.x*1.3,m.y*14.,k))); return mix(s*.45,s,mix(smoothstep(.01,.05+px*4.,e),.92,smoothstep(.03,.2,px)));`,
  stops: [
    { name: "The front office", note: "Miep Gies, Bep Voskuijl and Johannes Kleiman worked here over the canal and helped the people hidden upstairs", at: [5, 1.2], to: [0.5, 0], pitch: 0, y: 0 },
    { name: "The movable bookcase", note: "Johan Voskuijl, the warehouse manager, built it in 1942 to hide the way into the Secret Annex", at: [14.08, -1.3], to: [15.6, -1.28], pitch: -8, y: UP },
    { name: "The Frank family's room", note: "Otto, Edith and later Margot slept here. Pencil lines on the wall show how the girls grew, and pins on a map of Normandy follow the Allied landing", at: [19.8, -0.5], to: [23.2, -1.6], pitch: -2, y: HIDE },
    { name: "Anne's room", note: "Anne shared this narrow room with Margot, and from November 1942 with Fritz Pfeffer. She pasted pictures of film stars and royals on the walls and wrote much of her diary here", at: [19.4, 1.65], to: [23.4, 1.5], pitch: 0, y: HIDE },
    { name: "The Van Pels family's room", note: "By day all eight people cooked and ate here. At night it was the bedroom of Hermann and Auguste van Pels", at: [19.3, 0.6], to: [22.4, -1.6], pitch: -6, y: TOP },
    { name: "Peter's room", note: "Peter van Pels slept beside the stairs to the attic", at: [18.2, 0.3], to: [16.4, 1], pitch: 4, y: TOP },
    { name: "The attic", note: "Food was kept here. Anne came up most mornings to look at the sky and the chestnut tree in the garden behind the house", at: [19.2, 0.4], to: [23.5, 0.2], pitch: 4, y: ATTIC },
  ],
  build,
};
