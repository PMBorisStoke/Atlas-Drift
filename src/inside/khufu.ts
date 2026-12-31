import { Look, type Build, type Plan, type V } from "./hall";
import { limb } from "./parts";

/** Inside the Great Pyramid, from W. M. Flinders Petrie's survey (The Pyramids and Temples of Gizeh, 1883): levels above the pavement, distances from the north base, lengths and heights of every passage and chamber.
 * z runs south from the middle of the north side, x east of the pyramid's axis, both in metres. By eye: the robbers' tunnel (its true course is rough), the wooden walkways, the lamps, the height of each lap of the gallery. */
const inch = 0.0254, X = 287 * inch, HALF = 20.6 * inch, S = 679.7 / 1389.5;
const Z0 = 1517.8 * inch, ZG = 2907.3 * inch, YG = 852.6 * inch, asc = (z: number) => YG + (z - ZG) * S, IN = 42.6;
const ZS = ZG + 1688.5 * inch, STEP = ZS - 61.3 * inch, TOP = 1692.8 * inch, CUT = ZG + 5.6; // gallery: south wall, great step, end of the gap in its floor
const QN = ZG + 1523.9 * inch, QS = QN + 205.85 * inch, QY = 834.4 * inch, QE = X + HALF, QW = QE - 226.47 * inch, DROP = QN - 216 * inch; // the Queen's Chamber
const AN = ZS + 52.02 * inch, AS = ZS + 168.1 * inch, KN = ZS + 269.04 * inch, KS = ZS + 475.36 * inch, KE = X + HALF, KW = KE - 412.6 * inch, KH = 230.1 * inch; // antechamber and King's Chamber
const ROAD: [number, number][] = [[0, 6.6], [0, 16], [-0.3, 26], [0.6, 33.5], [3.2, 38.2], [X, 41.6]], RY = asc(IN);
const LIMESTONE = "c9b48c", FINE = "d8c8a4", GRANITE = "86695c", DARK = "715549", WOOD = "7a5a3a", STEEL = "55524c";

/** A passage of four flat sides, rising from one end to the other. Its height is measured straight up. */
function tube(b: Build, z0: number, y0: number, z1: number, y1: number, h: number, col: string, look: Look, x = X, w = HALF): void {
  const n = Math.max(1, Math.ceil((z1 - z0) / 3)), at = (i: number): [number, number] => [z0 + ((z1 - z0) * i) / n, y0 + ((y1 - y0) * i) / n];
  for (let i = 0; i < n; i++) { const [a, p] = at(i), [c, q] = at(i + 1); for (const s of [-1, 1]) b.quad([x + s * w, p, a], [x + s * w, q, c], [x + s * w, q + h, c], [x + s * w, p + h, a], col, look, [-s, 0, 0]); b.quad([x - w, p, a], [x + w, p, a], [x + w, q, c], [x - w, q, c], col, look, [0, 1, 0]); b.quad([x - w, p + h, a], [x + w, p + h, a], [x + w, q + h, c], [x - w, q + h, c], col, look, [0, -1, 0]); }
}
/** The planks and cross battens that visitors climb on, with a rail on each side. */
function planks(b: Build, z0: number, z1: number, y: (z: number) => number, x: number, w: number, rails = true): void {
  b.quad([x - w, y(z0) + 0.02, z0], [x + w, y(z0) + 0.02, z0], [x + w, y(z1) + 0.02, z1], [x - w, y(z1) + 0.02, z1], WOOD, Look.Plain, [0, 1, -S]);
  for (let z = z0 + 0.2; z < z1; z += 0.38) b.box(x - w, y(z) + 0.02, z - 0.025, x + w, y(z) + 0.055, z + 0.025, "5c4229");
  if (rails) for (const s of [-1, 1]) { limb(b, [[x + s * w, y(z0) + 0.85, z0, 0.022], [x + s * w, y(z1) + 0.85, z1, 0.022]], STEEL, Look.Bronze, 6); for (let z = z0 + 0.3; z < z1; z += 2.4) b.turned(x + s * w, z, [[0.018, y(z)], [0.018, y(z) + 0.85]], STEEL, Look.Bronze, 6); }
}
/** Seven laps, each a palm further in than the one below. */
const LAPS: [number, number][] = [[HALF * 2, 0.6], [HALF * 2, 2.32], ...Array.from({ length: 7 }, (_, i): [number, number] => [HALF * 2 - ((i + 1) * HALF) / 7, 2.32 + (i + 1) * 0.9])];

function build(b: Build): void {
  b.dim = 0.9;
  // The robbers' tunnel, hacked through the core: uneven, about as wide as two people.
  const rough = (u: number, v: number): V => {
    const g = Math.min(ROAD.length - 1 - 1e-6, u * (ROAD.length - 1)), i = Math.floor(g), t = g - i, p = ROAD[i], q = ROAD[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l, a = Math.PI * (-0.12 + v * 1.24), k = 1 + 0.12 * Math.sin(u * 61 + v * 9) + 0.08 * Math.sin(u * 143 - v * 17), end = u > 0.96 ? 1 - (u - 0.96) * 9 : 1;
    return [p[0] + (q[0] - p[0]) * t + nx * Math.cos(a) * 1.05 * k * end, RY + Math.max(0, 0.35 + Math.sin(a) * 1.75 * k * (0.7 + 0.3 * end)), p[1] + (q[1] - p[1]) * t + nz * Math.cos(a) * 1.05 * k * end];
  };
  b.sheet(130, 14, rough, LIMESTONE, Look.Stone, [40, 5]);
  for (let i = 1; i < ROAD.length; i++) { const [ax, az] = ROAD[i - 1], [cx, cz] = ROAD[i], l = Math.hypot(cx - ax, cz - az), nx = -(cz - az) / l, nz = (cx - ax) / l, w = 1.12; b.quad([ax - nx * w, RY, az - nz * w], [ax + nx * w, RY, az + nz * w], [cx + nx * w, RY, cz + nz * w], [cx - nx * w, RY, cz - nz * w], "a8946e", Look.Plain, [0, 1, 0]); const k = 0.98, e = i === ROAD.length - 1 ? 0.72 : 1; b.band = [-1e9, RY + 0.5]; for (const s of [-1, 1]) b.wall(ax + nx * s * k, az + nz * s * k, ax + (cx - ax) * e + nx * s * k, az + (cz - az) * e + nz * s * k); }
  b.quad([-1.5, RY, 6.2], [1.5, RY, 6.2], [1.5, RY + 2.6, 6.2], [-1.5, RY + 2.6, 6.2], "ffffff", Look.Sky); b.wall(-1.2, 6.5, 1.2, 6.5);
  // Below the join lie the granite blocks that still plug the passage.
  tube(b, IN - 2.2, asc(IN - 2.2), IN + 0.2, asc(IN + 0.2), 1.336, FINE, Look.Stone); { const z = IN - 1.5; b.quad([X - HALF, asc(z), z], [X + HALF, asc(z), z], [X + HALF, asc(z) + 1.336, z], [X - HALF, asc(z) + 1.336, z], GRANITE, Look.Marble, [0, 0, 1]); }
  b.wall(X - HALF, IN - 1.45, X + HALF, IN - 1.45);
  // The ascending passage.
  tube(b, IN, asc(IN), ZG, YG, 1.336, FINE, Look.Stone); planks(b, IN + 0.3, ZG, asc, X, 0.34);
  b.band = [RY - 1, YG + 0.35]; for (const s of [-1, 1]) b.wall(X + s * HALF, IN + (s < 0 ? 0.9 : -1.45), X + s * HALF, ZG + 0.02);
  // The Grand Gallery. Its floor is missing over the first metres, where the way to the Queen's Chamber goes straight on below.
  const G = (z: number) => YG + (z - ZG) * S;
  for (const s of [-1, 1]) {
    for (let i = 0; i < LAPS.length; i++) { const [w, y] = LAPS[i], y1 = LAPS[i + 1]?.[1] ?? y + 0.02; for (let k = 0; k < 14; k++) { const a = ZG + ((ZS - ZG) * k) / 14, c = ZG + ((ZS - ZG) * (k + 1)) / 14; if (i + 1 < LAPS.length) b.quad([X + s * w, G(a) + y, a], [X + s * w, G(c) + y, c], [X + s * w, G(c) + y1, c], [X + s * w, G(a) + y1, a], FINE, Look.Stone, [-s, 0, 0]); if (i > 1) { const o = LAPS[i - 1][0]; b.quad([X + s * w, G(a) + y, a], [X + s * o, G(a) + y, a], [X + s * o, G(c) + y, c], [X + s * w, G(c) + y, c], FINE, Look.Stone, [0, -1, 0]); } } }
    // The ramps along both sides, with the slots cut into them.
    b.quad([X + s * HALF, G(ZG) + 0, ZG], [X + s * HALF, G(STEP), STEP], [X + s * HALF, G(STEP) + 0.6, STEP], [X + s * HALF, G(ZG) + 0.6, ZG], FINE, Look.Stone, [-s, 0, 0]);
    b.quad([X + s * HALF, G(ZG) + 0.6, ZG], [X + s * HALF * 2, G(ZG) + 0.6, ZG], [X + s * HALF * 2, G(STEP) + 0.6, STEP], [X + s * HALF, G(STEP) + 0.6, STEP], FINE, Look.Stone, [0, 1, -S]);
    b.quad([X + s * HALF, YG, ZG], [X + s * HALF, YG, CUT], [X + s * HALF, G(CUT), CUT], [X + s * HALF, YG, ZG], FINE, Look.Stone, [-s, 0, 0]);
    for (let k = 1; k < 27; k++) { const z = ZG + 1 + k * 1.52, l = k % 2 ? 0.3 : 0.26; if (z > STEP - 0.5) break; b.quad([X + s * HALF * 1.68, G(z - l) + 0.61, z - l], [X + s * HALF * 2, G(z - l) + 0.61, z - l], [X + s * HALF * 2, G(z + l) + 0.61, z + l], [X + s * HALF * 1.68, G(z + l) + 0.61, z + l], "2a2218", Look.Plain, [0, 1, 0]); }
    planks(b, ZG + 0.1, CUT + 0.5, (z) => G(z) + Math.min(0.6, (z - ZG) * 0.5), X + s * HALF * 1.45, 0.2, false);
  }
  const roof = LAPS[LAPS.length - 1][1]; for (let k = 0; k < 14; k++) { const a = ZG + ((ZS - ZG) * k) / 14, c = ZG + ((ZS - ZG) * (k + 1)) / 14; b.quad([X - HALF, G(a) + roof, a], [X + HALF, G(a) + roof, a], [X + HALF, G(c) + roof, c], [X - HALF, G(c) + roof, c], FINE, Look.Stone, [0, -1, 0]); }
  b.quad([X - HALF, G(CUT), CUT], [X + HALF, G(CUT), CUT], [X + HALF, G(STEP), STEP], [X - HALF, G(STEP), STEP], FINE, Look.Stone, [0, 1, -S]); planks(b, CUT + 0.1, STEP - 1.4, G, X, 0.36);
  for (let i = 0; i < 4; i++) b.box(X - 0.36, G(STEP - 1.4) + 0, STEP - 1.4 + i * 0.35, X + 0.36, G(STEP - 1.4) + ((TOP - G(STEP - 1.4)) * (i + 1)) / 4.4, STEP - 1.4 + (i + 1) * 0.35, WOOD);
  // End walls, stepped like the sides, each with its low doorway.
  for (const [z, y, n, h] of [[ZG, YG, 1, 1.336], [ZS, TOP, -1, 1.11]] as const) { const g = z === ZG ? YG : G(ZS); for (let i = 0; i + 1 < LAPS.length; i++) { const w = LAPS[i][0], a = Math.max(y, g + (i ? LAPS[i][1] : 0)), c = g + LAPS[i + 1][1]; if (c <= a) continue; for (const [u0, u1, lo] of [[-w, -HALF, a], [HALF, w, a], [-HALF, HALF, Math.max(a, y + h)]]) if (c > lo) b.quad([X + u0, lo, z], [X + u1, lo, z], [X + u1, c, z], [X + u0, c, z], FINE, Look.Stone, [0, 0, n]); } }
  b.quad([X - HALF * 2, G(STEP) - 0.1, STEP], [X + HALF * 2, G(STEP) - 0.1, STEP], [X + HALF * 2, TOP, STEP], [X - HALF * 2, TOP, STEP], FINE, Look.Stone, [0, 0, -1]); b.quad([X - HALF * 2, TOP, STEP], [X + HALF * 2, TOP, STEP], [X + HALF * 2, TOP, ZS], [X - HALF * 2, TOP, ZS], FINE, Look.Stone, [0, 1, 0]);
  b.band = [YG + 0.35, 1e9]; for (const s of [-1, 1]) { b.wall(X + s * HALF * 1.95, ZG, X + s * HALF * 1.95, ZS); b.wall(X + s * HALF * 2, ZS, X + s * HALF * 0.95, ZS); } b.wall(X - 1.1, ZG - 0.35, X + 1.1, ZG - 0.35);
  b.band = [YG - 0.3, YG + 0.35]; for (const s of [-1, 1]) { b.wall(X + s * HALF * 1.95, ZG, X + s * HALF * 1.95, ZG + 1.2); b.wall(X + s * HALF, ZG, X + s * HALF * 2, ZG); b.wall(X + s * HALF, ZG + 1.1, X + s * HALF, DROP); }
  // To the Queen's Chamber.
  tube(b, CUT, YG, DROP, YG, 1.17, FINE, Look.Stone); tube(b, DROP, QY, QN, QY, YG + 1.17 - QY, FINE, Look.Stone); b.quad([X - HALF, YG, ZG], [X + HALF, YG, ZG], [X + HALF, YG, CUT], [X - HALF, YG, CUT], FINE, Look.Stone, [0, 1, 0]); b.quad([X - HALF, QY, DROP], [X + HALF, QY, DROP], [X + HALF, YG, DROP], [X - HALF, YG, DROP], FINE, Look.Stone, [0, 0, 1]); b.quad([X - HALF, YG + 1.17, CUT], [X + HALF, YG + 1.17, CUT], [X + HALF, G(CUT), CUT], [X - HALF, G(CUT), CUT], FINE, Look.Stone, [0, 0, -1]);
  { const h = 184.47 * inch, r = 245.1 * inch, m = (QN + QS) / 2, dh = YG + 1.17; b.band = [QY - 1, YG + 0.1];
    b.quad([QW, QY, QN], [QE, QY, QN], [QE, QY, QS], [QW, QY, QS], "b7a27a", Look.Stone, [0, 1, 0]); b.quad([QW, QY, QS], [QE, QY, QS], [QE, QY + h, QS], [QW, QY + h, QS], FINE, Look.Stone, [0, 0, -1]); b.quad([QW, QY, QN], [QE - HALF * 2, QY, QN], [QE - HALF * 2, QY + h, QN], [QW, QY + h, QN], FINE, Look.Stone, [0, 0, 1]); b.quad([QE - HALF * 2, dh, QN], [QE, dh, QN], [QE, QY + h, QN], [QE - HALF * 2, QY + h, QN], FINE, Look.Stone, [0, 0, 1]);
    for (const z of [QN, QS]) b.quad([QW, QY + h, z], [QE, QY + h, z], [QE, QY + r, m], [QW, QY + r, m], FINE, Look.Stone, [0, -1, z === QN ? 1 : -1]);
    // Gable ends; the eastern one holds the stepped niche, 41 inches deep.
    b.quad([QW, QY, QN], [QW, QY, QS], [QW, QY + h, QS], [QW, QY + h, QN], FINE, Look.Stone, [1, 0, 0]); for (const x of [QW, QE]) b.quad([x, QY + h, QN], [x, QY + h, QS], [x, QY + r, m], [x, QY + r, m], FINE, Look.Stone, [x === QW ? 1 : -1, 0, 0]);
    const c = m + 25.2 * inch, NW: [number, number, number][] = [[31, 0, 67], [26, 67, 98], [21, 98, 128], [15.5, 128, 156], [10, 156, 184]], deep = QE + 41 * inch; for (const [w, a, e] of NW) { const u = w * inch, y0 = QY + a * inch, y1 = QY + e * inch; b.quad([QE, y0, QN], [QE, y0, c - u], [QE, y1, c - u], [QE, y1, QN], FINE, Look.Stone, [-1, 0, 0]); b.quad([QE, y0, c + u], [QE, y0, QS], [QE, y1, QS], [QE, y1, c + u], FINE, Look.Stone, [-1, 0, 0]); b.dim = 0.7; b.quad([deep, y0, c - u], [deep, y0, c + u], [deep, y1, c + u], [deep, y1, c - u], LIMESTONE, Look.Stone, [-1, 0, 0]); for (const s of [-1, 1]) { b.quad([QE, y0, c + s * u], [deep, y0, c + s * u], [deep, y1, c + s * u], [QE, y1, c + s * u], LIMESTONE, Look.Stone, [0, 0, -s]); b.quad([QE, y1, c + s * u], [deep, y1, c + s * u], [deep, y1, c], [QE, y1, c], LIMESTONE, Look.Stone, [0, -1, 0]); } b.dim = 0.9; }
    b.quad([QE, QY, c - 0.79], [deep, QY, c - 0.79], [deep, QY, c + 0.79], [QE, QY, c + 0.79], "b7a27a", Look.Stone, [0, 1, 0]);
    b.wall(QW, QS, QE, QS); b.wall(QW, QN, QW, QS); b.wall(QW, QN, QE - HALF * 2, QN); b.wall(QE, DROP, QE, c - 0.75); b.wall(QE, c + 0.75, QE, QS); b.wall(deep, c - 1, deep, c + 1); b.wall(X - HALF, DROP, X - HALF, QN); for (const s of [-1, 1]) b.wall(QE, c + s * 0.75, deep, c + s * 0.75);
    for (const z of [QN + 0.01, QS - 0.01]) b.quad([QW + 2.8, QY + 1.5, z], [QW + 3.02, QY + 1.5, z], [QW + 3.02, QY + 1.72, z], [QW + 2.8, QY + 1.72, z], "15110c"); }
  // Past the great step: a crawl, the antechamber with grooves for its three portcullises, another crawl.
  tube(b, ZS, TOP, AN, TOP, 1.11, FINE, Look.Stone); tube(b, AS, TOP, KN, TOP, 1.11, GRANITE, Look.Marble);
  { const w = 32.5 * inch, h = 149.35 * inch, lo = 103 * inch; for (const s of [-1, 1]) { b.quad([X + s * w, TOP + lo, AN], [X + s * w, TOP + lo, AS], [X + s * w, TOP + h, AS], [X + s * w, TOP + h, AN], GRANITE, Look.Marble, [-s, 0, 0]); for (let i = 0; i < 4; i++) { const a = AN + 0.42 + i * 0.68; b.box(X + s * HALF, TOP, a - (i ? 0.075 : 0.4), X + s * w, TOP + lo, a + 0.075, GRANITE, Look.Marble); } b.quad([X + s * w * 0.98, TOP, AN], [X + s * w * 0.98, TOP, AS], [X + s * w * 0.98, TOP + lo, AS], [X + s * w * 0.98, TOP + lo, AN], DARK, Look.Marble, [-s, 0, 0]); }
    b.box(X - w, TOP + 1.12, AN + 0.55, X + w, TOP + 2.35, AN + 0.95, GRANITE, Look.Marble); b.quad([X - w, TOP, AN], [X + w, TOP, AN], [X + w, TOP, AS], [X - w, TOP, AS], GRANITE, Look.Marble, [0, 1, 0]); b.quad([X - w, TOP + h, AN], [X + w, TOP + h, AN], [X + w, TOP + h, AS], [X - w, TOP + h, AS], GRANITE, Look.Marble, [0, -1, 0]);
    for (const [z, n] of [[AN, 1], [AS, -1]]) { b.quad([X - w, TOP + 1.11, z], [X + w, TOP + 1.11, z], [X + w, TOP + h, z], [X - w, TOP + h, z], GRANITE, Look.Marble, [0, 0, n]); for (const s of [-1, 1]) b.quad([X + s * HALF, TOP, z], [X + s * w, TOP, z], [X + s * w, TOP + 1.11, z], [X + s * HALF, TOP + 1.11, z], GRANITE, Look.Marble, [0, 0, n]); if (n < 0) for (const k of [-0.3, -0.1, 0.1, 0.3]) b.box(X + k - 0.04, TOP + 1.12, z - 0.01, X + k + 0.04, TOP + h, z + 0.02, DARK); } }
  b.band = [TOP - 1, 1e9]; for (const s of [-1, 1]) b.wall(X + s * HALF, ZS, X + s * HALF, KN);
  // The King's Chamber: five courses of red granite, nine beams, and the coffer.
  { const c = KH / 5, y = TOP; b.quad([KW, y, KN], [KE, y, KN], [KE, y, KS], [KW, y, KS], DARK, Look.Floor, [0, 1, 0]);
    const row = (p: V, q: V, n: V, k: number, i: number) => { const L = Math.hypot(q[0] - p[0], q[2] - p[2]), m = Math.max(2, Math.round(L / (1.5 + ((i * 7 + k * 5) % 4) * 0.35))); for (let j = 0; j < m; j++) { const f = (t: number): [number, number] => [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t], g = 0.004 / L, [ax, az] = f(j / m + g), [cx, cz] = f((j + 1) / m - g), tone = [GRANITE, "8b6c5e", "7e6256", "826a5f"][(j * 5 + i * 3 + k) % 4]; b.quad([ax, p[1] + 0.004, az], [cx, p[1] + 0.004, cz], [cx, p[1] + c - 0.004, cz], [ax, p[1] + c - 0.004, az], tone, Look.Marble, n); } };
    for (let i = 0; i < 5; i++) { const h = y + i * c; row([KW, h, KS], [KE, h, KS], [0, 0, -1], 1, i); row([KW, h, KN], [i ? KE : KE - HALF * 2, h, KN], [0, 0, 1], 2, i); row([KW, h, KN], [KW, h, KS], [1, 0, 0], 3, i); row([KE, h, KN], [KE, h, KS], [-1, 0, 0], 4, i); } b.quad([KE - HALF * 2, y + 1.11, KN], [KE, y + 1.11, KN], [KE, y + c, KN], [KE - HALF * 2, y + c, KN], GRANITE, Look.Marble, [0, 0, 1]);
    for (const [x0, z0, x1, z1] of [[KW, KS, KE, KS], [KW, KN, KW, KS], [KE, KN, KE, KS]]) { b.wall(x0, z0, x1, z1); const ox = x0 !== x1 ? 0 : x0 === KW ? -0.01 : 0.01, oz = z0 === z1 ? 0.01 : 0; b.quad([x0 + ox, y, z0 + oz], [x1 + ox, y, z1 + oz], [x1 + ox, y + KH, z1 + oz], [x0 + ox, y + KH, z0 + oz], "2a1c17"); } b.wall(KW, KN, KE - HALF * 2, KN);
    for (let i = 0; i < 9; i++) { const a = KW + ((KE - KW) * i) / 9, e = KW + ((KE - KW) * (i + 1)) / 9; b.quad([a + 0.006, y + KH, KN], [e - 0.006, y + KH, KN], [e - 0.006, y + KH, KS], [a + 0.006, y + KH, KS], i % 2 ? GRANITE : "76574a", Look.Marble, [0, -1, 0]); } b.quad([KW, y + KH + 0.02, KN], [KE, y + KH + 0.02, KN], [KE, y + KH + 0.02, KS], [KW, y + KH + 0.02, KS], "2a1c17");
    for (const [z, x] of [[KN + 0.012, KE - 2.5], [KS - 0.012, KE - 2.5]]) b.quad([x - 0.11, y + 0.95, z], [x + 0.11, y + 0.95, z], [x + 0.11, y + 1.12, z], [x - 0.11, y + 1.12, z], "0e0a08");
    const cx = KW + 1.95, cz = (KN + KS) / 2 + 0.2, L = 44.8 * inch, W = 19.25 * inch, H = 41.31 * inch, l = 39.03 * inch, w = 13.4 * inch, f = H - 34.42 * inch, col = "5b433b", M = Look.Marble; for (const s of [-1, 1]) { b.quad([cx + s * W, y, cz - L], [cx + s * W, y, cz + L], [cx + s * W, y + H, cz + L], [cx + s * W, y + H, cz - L], col, M, [s, 0, 0]); b.quad([cx - W, y, cz + s * L], [cx + W, y, cz + s * L], [cx + W, y + H, cz + s * L], [cx - W, y + H, cz + s * L], col, M, [0, 0, s]); b.quad([cx + s * w, y + f, cz - l], [cx + s * w, y + f, cz + l], [cx + s * w, y + H, cz + l], [cx + s * w, y + H, cz - l], col, M, [-s, 0, 0]); b.quad([cx - w, y + f, cz + s * l], [cx + w, y + f, cz + s * l], [cx + w, y + H, cz + s * l], [cx - w, y + H, cz + s * l], col, M, [0, 0, -s]); b.quad([cx + s * w, y + H, cz - L], [cx + s * W, y + H, cz - L], [cx + s * W, y + H, cz + L], [cx + s * w, y + H, cz + L], "6b5047", M, [0, 1, 0]); b.quad([cx - w, y + H, cz + s * l], [cx + w, y + H, cz + s * l], [cx + w, y + H, cz + s * L], [cx - w, y + H, cz + s * L], "6b5047", M, [0, 1, 0]); } b.quad([cx - w, y + f, cz - l], [cx + w, y + f, cz - l], [cx + w, y + f, cz + l], [cx - w, y + f, cz + l], col, M, [0, 1, 0]);
    for (const s of [-1, 1]) { b.wall(cx + s * W, cz - L, cx + s * W, cz + L); b.wall(cx - W, cz + s * L, cx + W, cz + s * L); } }
}

/** The floor at a spot. In the gallery's first metres the middle lies low and the sides climb; further on the Queen's passage runs beneath. */
function level(x: number, z: number, from: number): number {
  if (z < IN) return RY; if (z < ZG) return asc(z);
  const u = Math.abs(x - X), under = from < asc(z) - 0.75 && z > CUT, low = z < DROP ? YG : QY;
  if (z < CUT) return u < HALF * 0.98 && from < YG + 0.95 && !(from > YG + 0.5 && u > HALF * 0.7) ? YG : u < HALF * 0.98 ? Math.min(from, asc(z) + 0.6) : asc(z) + Math.min(0.6, (z - ZG) * 0.5);
  if (under && z < QS + 1) return low; if (z >= STEP) return TOP;
  if (z > STEP - 1.4 && u < 0.45) return Math.min(TOP, asc(STEP - 1.4) + ((TOP - asc(STEP - 1.4)) * (Math.floor((z - STEP + 1.4) / 0.35) + 1)) / 4.4);
  return u < HALF ? asc(z) : asc(z) + 0.6;
}
const eye = (x: number, z: number, y: number): number => (z < 41.4 ? 1.68 : z < ZG - 0.15 ? 1.1 : y < YG + 0.4 && z > CUT - 0.3 && z < DROP + 0.2 ? 0.97 : y < YG + 0.4 && z > DROP && z < QN + 0.1 ? 1.42 : y > TOP - 1 && ((z > ZS - 0.15 && z < AN + 0.15) || (z > AN + 0.45 && z < AN + 1.05 && z < AS) || (z > AS - 0.15 && z < KN + 0.15)) && x > KE - 1.3 ? 0.92 : 1.68);

export const KHUFU: Plan = {
  id: "khufu", name: "Inside the Great Pyramid", lat: 29.9792 + (756.4 * 12 * inch) / 2 / 111132, lon: 31.1342, turn: 0,
  about: `<p>Every passage and chamber stands where Flinders Petrie measured it in 1880 to 1882, to the inch: the ascending passage 1.2 metres high, the Grand Gallery 47 metres long and 8.6 high, the King's Chamber of red granite 43 metres above the desert. You duck by yourself where the roof is low. The course of the robbers' tunnel, the walkways and the lamps are by eye. The chamber below ground and the spaces above the King's Chamber are not included.</p>`,
  out: { lat: 29.98062, lon: 31.1342, heading: 180 }, start: { x: 0, z: 9.4, to: [0, 20] }, exit: { x: 0, z: 7, r: 1.1 }, gap: 0.0, level, eye,
  open: [{ at: [0, RY + 1.3, 6.3], r: 1.1, face: [0, 0, 1] }],
  lamps: [[0, RY + 1.7, 15, 0.45], [0, RY + 1.7, 27, 0.45], [3, RY + 1.6, 38, 0.45], [X, asc(50) + 1.2, 50, 0.4], [X, asc(62) + 1.2, 62, 0.4], ...[2, 11, 20, 29, 38].map((d): [number, number, number, number] => [X, asc(ZG + d) + 3.4, ZG + d, 0.72]), [X, YG + 1, 88, 0.35], [X, YG + 1, 101, 0.35], [QW + 2.6, QY + 2.4, QN + 2.6, 0.75], [X, TOP + 2.9, AN + 2.2, 0.4], [KW + 3.2, TOP + 2.6, KN + 1, 0.7], [KE - 2.4, TOP + 2.6, KS - 1, 0.6]], glow: [0.05, 0.05],
  floor: `vec2 g=m/vec2(1.35,1.05); g.x+=.5*mod(floor(g.y),2.); vec2 q=abs(fract(g)-.5); float e=.5-max(q.x,q.y); return vein(c*(.85+.3*h2(floor(g))),vP)*(1.-.5*(1.-smoothstep(.004,.014+px,e)));`,
  stops: [
    { name: "The robbers' tunnel", note: "Visitors still enter by the hole said to have been broken in around the year 820 under Caliph al-Ma'mun", at: [0, 11], to: [0, 20], pitch: -2 },
    { name: "The ascending passage", note: "Just over a metre wide and 1.2 metres high, so everyone climbs it bent double", at: [X, 45.5], to: [X, 60], pitch: 22 },
    { name: "Foot of the Grand Gallery", note: "Straight on leads to the Queen's Chamber. The planks at the sides climb to the King's", at: [X, ZG + 0.7], to: [X, ZG + 20], pitch: 24 },
    { name: "The Grand Gallery", note: "47 metres long and 8.6 metres high. Each of its seven layers leans in a palm's width further than the last", at: [X, ZG + 12], to: [X, ZG + 30], pitch: 30 },
    { name: "Top of the great step", note: "Look back down the gallery from its highest stone", at: [X, ZS - 0.75], to: [X, ZG], pitch: -18 },
    { name: "The antechamber", note: "Three granite slabs once hung in these grooves and were let down to seal the tomb", at: [X - 0.1, AS - 0.4], to: [X + 0.35, AN], pitch: 16 },
    { name: "The King's Chamber", note: "Built wholly of granite brought 800 kilometres from Aswan. The empty coffer is wider than the passage, so it was put here while the pyramid was being built", at: [KE - 2.2, KN + 1.8], to: [KW + 1.9, KN + 3], pitch: -3 },
    { name: "The Queen's Chamber", note: "No queen was buried here. The stepped niche in the east wall may have held a statue of Khufu", at: [QW + 1.1, QN + 2.4], to: [QE, QN + 3.2], pitch: 12, y: QY },
  ],
  build,
};
