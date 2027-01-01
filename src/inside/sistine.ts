import { Look, type Build, type Plan, type V } from "./hall";

/** The Sistine Chapel. Published: 40.5 m long, 13.4 m wide, 20.7 m high, six windows a side, the Last Judgment 13.7 by 12 m.
 *  Which picture is where: Paul Schubring, The Sistine Chapel, 1910 (public domain), whose black and white photographs were coloured by hand here; everyone is clothed.
 *  By eye: the curve of the vault, mouldings, colours, screen, gallery, curtains and the floor's pattern. Three pairs of lunettes at the ends are told apart by the order of the names alone.
 *  Metres from the middle of the room: x east to the entrance, z south. The altar is at the west end. */
const X = 20.28, Z = 6.7, BAY = 6.76, FOOT = 14.6, MID = 3.13, LIP = 0.93, STONE = "cfc4ab", PALE = "ddd4bf", DEEP = "a99c82", GOLD = "b8913f", WEB = "5d4438", MARBLE = "ebe6da";
type S = 1 | -1;
/** The vault by distance along its curve from the crown: out from the middle, and height. */
const CURVE = ((): [number, number, number][] => { const o: [number, number, number][] = [[0, 0, FOOT + 6.1]]; for (let i = 1; i <= 400; i++) { const a = (i / 400) * Math.PI * 0.5, z = Z * Math.sin(a) ** (2 / 2.4), y = FOOT + 6.1 * Math.cos(a), p = o[i - 1]; o.push([p[0] + Math.hypot(z - p[1], y - p[2]), z, y]); } return o; })();
const END = CURVE[400][0], TIP = MID + LIP, arcAt = (s: number): [number, number] => { let i = 1; while (i < 400 && CURVE[i][0] < s) i++; const p = CURVE[i - 1], q = CURVE[i], t = Math.min(1, (s - p[0]) / (q[0] - p[0])); return [p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; };
const LONG = 15.51, zMid = arcAt(MID)[0], toEnd = (z: number): number => LONG + ((z - zMid) * (X - LONG)) / (Z - zMid);
/** Top of the window arch, at a distance from its middle. */
const arch = (d: number): number => FOOT + 3 * Math.sqrt(Math.max(0, 1 - (d / (BAY / 2)) ** 2));
const mix = (a: V, c: V, t: number): V => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t];
/** A curved piece of a picture: where each point lies, and where on the picture. */
function patch(b: Build, file: string, nu: number, nv: number, P: (u: number, v: number) => V, U: (u: number, v: number) => [number, number] = (u, v) => [u, v]): void {
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const u0 = i / nu, u1 = (i + 1) / nu, v0 = j / nv, v1 = (j + 1) / nv; b.pic(`far-${file}c`, P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), "ffffff", undefined, [U(u0, v0), U(u1, v0), U(u1, v1), U(u0, v1)]); }
}
/** One picture of a sheet: column and row from the upper left. */
const cell = (c: number, r: number, cols: number, rows: number) => (u: number, v: number): [number, number] => [(c + Math.min(0.995, Math.max(0.005, u))) / cols, (rows - 1 - r + Math.min(0.995, Math.max(0.005, v))) / rows];

const edge = (s: number): number => 1 - Math.max(0, s - TIP) / (END - TIP); // how much of a throne's width is left this far down
const longP = (e: S, x: number, s: number): V => { const [z, y] = arcAt(s); return [x, y, e * z]; }, endP = (e: S, z: number, s: number): V => { const [q, y] = arcAt(s); return [e * toEnd(q), y, z]; };
const TIPZ = arcAt(TIP)[0], TIPX = toEnd(TIPZ);

/** Plain painted web with its own stone border. */
const web = (u: number, v: number): string => (v < 0.13 || v > 0.9 || u > 0.86 ? DEEP : v < 0.2 ? "6b5a48" : WEB);

function vault(b: Build): void {
  patch(b, "middle", 12, 20, (u, v) => { const s = (u * 2 - 1) * MID, [z, y] = arcAt(Math.abs(s)); return [-LONG + v * 2 * LONG, y, s < 0 ? z : -z]; });
  for (const e of [1, -1] as S[]) {
    const file = e > 0 ? "south" : "north", W = 2.5 * BAY, U = (x: number, s: number): [number, number] => [Math.min(0.999, Math.max(0.001, (e > 0 ? W - x : W + x) / (2 * W))), 1 - (s - MID) / (END - MID)];
    for (let k = -2; k <= 2; k++) {
      const c = k * BAY, half = (q: S, s: number): number => { const full = k * q === 2 ? (s < TIP ? LONG + ((TIPX - LONG) * (s - MID)) / LIP : TIPX + (W - TIPX) * (1 - edge(s))) - 2 * BAY : BAY / 2; return full * edge(s); };
      const at = (u: number, v: number): [number, number] => { const s = v < 0.15 ? MID + (v / 0.15) * LIP : TIP + ((v - 0.15) / 0.85) * (END - TIP), l = -half(-1, s), r = half(1, s); return [c + (e > 0 ? r + (l - r) * u : l + (r - l) * u), s]; };
      patch(b, file, 8, 20, (u, v) => longP(e, ...at(u, 1 - v)), (u, v) => U(...at(u, 1 - v)));
    }
    // Ancestors of Christ in the eight triangles over the windows.
    for (let k = 0; k < 4; k++) { // from the altar
      const c = -1.5 * BAY + k * BAY, r = e > 0 ? 0 : 1;
      for (const q of [-1, 1] as S[]) patch(b, "spandrels", 10, 5, (u, v) => { const x = c + (e > 0 ? -q : q) * u * (BAY / 2); return mix([x, arch(x - c), e * Z], longP(e, x, TIP + u * (END - TIP)), v); }, (u, v) => cell(k, r, 4, 2)(0.5 + q * u * 0.5, 0.02 + v * (0.96 - 0.68 * u)));
    }
  }
  // Jonah over the altar, Zechariah over the entrance.
  for (const e of [-1, 1] as S[]) {
    const half = (s: number): number => (s < TIP ? zMid + ((TIPZ - zMid) * (s - MID)) / LIP : (TIPZ + (BAY / 2 - TIPZ) * (1 - edge(s))) * edge(s)), at = (u: number, v: number): [number, number] => { const s = v < 0.15 ? MID + (v / 0.15) * LIP : TIP + ((v - 0.15) / 0.85) * (END - TIP), h = half(s); return [(e > 0 ? -h : h) * (1 - 2 * u), s]; };
    patch(b, "ends", 10, 20, (u, v) => { const [z, s] = at(u, 1 - v); return endP(e, z, s); }, (u, v) => { const [z, s] = at(u, 1 - v), m = Math.min(0.997, Math.max(0.003, (e > 0 ? z : -z) / BAY + 0.5)); return [(m + (e > 0 ? 1 : 0)) / 2, 1 - (s - MID) / (END - MID)]; });
  }
  // The four corners: two arches meet at the foot of each picture; beyond their tops a plain web runs on to the thrones.
  const WHERE: [S, S, number, number][] = [[-1, 1, 0, 0], [-1, -1, 1, 0], [1, 1, 0, 1], [1, -1, 1, 1]]; // Haman southwest, serpent northwest, David southeast, Judith northeast
  for (const [ex, ez, c, r] of WHERE) {
    const T: V = [ex * TIPX, arcAt(TIP)[1], ez * TIPZ], xc = ex * 2.5 * BAY, zc = ez * Z * 0.5, hz = Z * 0.5, aLong = (q: number): V => [xc + ex * (1 - q) * (BAY / 2), arch((1 - q) * (BAY / 2)), ez * Z], aEnd = (q: number): V => [ex * X, FOOT + 3 * Math.sqrt(Math.max(0, 1 - (1 - q) ** 2)), zc + ez * (1 - q) * hz];
    const leftLong = ex * ez < 0 ? false : true, low = (t: number): V => { const q = Math.abs(t), long = t < 0 === leftLong; return long ? aLong(q) : aEnd(q); }, up = (t: number): V => mix(T, low(t < 0 ? -1 : 1), Math.abs(t) * 0.5);
    const flip = ex > 0 ? -1 : 1; // the side on the visitor's left, looking into the corner
    patch(b, "corners", 18, 6, (u, v) => { const t = (u * 2 - 1) * flip; return mix(low(t), up(t), v); }, (u, v) => { const q = Math.abs(u * 2 - 1); return cell(c, r, 2, 2)(u, 0.02 + 0.6 * q + v * (0.96 - 0.6 * q)); });
    b.sheet(14, 16, (u, v) => { const x = xc - ex * u * (BAY / 2), s = TIP + u * (END - TIP), g = longP(ez, T[0] + (xc - ex * (BAY / 2) - T[0]) * u, s); return mix([x, arch(u * (BAY / 2)), ez * Z], g, v); }, web);
    b.sheet(14, 16, (u, v) => { const s = TIP + u * (END - TIP), g = endP(ex, ez * (TIPZ + (BAY / 2 - TIPZ) * u) * (1 - u), s); return mix([ex * X, FOOT + 3 * Math.sqrt(1 - u * u), zc - ez * u * hz], g, v); }, web);
    // Painted stone ribs along both groins.
    for (const long of [true, false]) b.sheet(14, 1, (u, v) => { const s = TIP + u * (END - TIP), w = v * 0.3 * Math.min(1, (1 - u) * 3), g = long ? longP(ez, T[0] + (xc - ex * (BAY / 2) - T[0]) * u + ex * w, s) : endP(ex, ez * ((TIPZ + (BAY / 2 - TIPZ) * u) * (1 - u) + w), s); return [g[0] - (long ? 0 : ex * 0.03), g[1] - 0.05, g[2] - (long ? ez * 0.03 : 0)]; }, PALE);
  }
}

const HEAD = 0.95, SILL = 10.35, SPRING = 14.25;
/** A wall in bays. `p(u, y, w)`: u from the middle of a bay to the visitor's right, w into the room. */
type Face = (u: number, y: number, w?: number) => V;
const slab = (b: Build, p: Face, u0: number, u1: number, y0: number, y1: number, w0: number, w1: number, col: string, look = Look.Plain): void => { b.quad(p(u0, y0, w1), p(u1, y0, w1), p(u1, y1, w1), p(u0, y1, w1), col, look); b.quad(p(u0, y0, w0), p(u0, y0, w1), p(u0, y1, w1), p(u0, y1, w0), col, look); b.quad(p(u1, y0, w1), p(u1, y0, w0), p(u1, y1, w0), p(u1, y1, w1), col, look); b.quad(p(u0, y1, w1), p(u1, y1, w1), p(u1, y1, w0), p(u0, y1, w0), col, look, [0, 1, 0]); b.quad(p(u0, y0, w0), p(u1, y0, w0), p(u1, y0, w1), p(u0, y0, w1), col, look, [0, -1, 0]); };
/** Painted hangings of gold and silver cloth, with the folds only hinted. */
function curtain(b: Build, p: Face, u0: number, u1: number, silver: boolean): void {
  const n = Math.round((u1 - u0) * 7); b.sheet(n, 3, (u, v) => p(u0 + (u1 - u0) * u, 1.25 + 3.35 * v + (v > 0.9 ? Math.abs(Math.sin(u * Math.PI * 3)) * -0.12 : 0), 0.02), (u, v) => { const f = Math.sin(u * n * 1.05 + Math.sin(v * 3) * 0.4) * 0.8 + Math.sin(u * n * 0.43) * 0.5, c = silver ? [150, 145, 130] : [158, 122, 62]; return c.map((k) => Math.max(0, Math.min(255, Math.round(k * (0.92 + 0.14 * f)))).toString(16).padStart(2, "0")).join(""); });
}
/** The upper wall of one bay: blind or open window, two popes in niches, and the lunette above. */
function upper(b: Build, p: Face, k: number, row: number, open: boolean, half: number): void {
  const W = half, y0 = 10, H = HEAD;
  for (const q of [-1, 1]) { const s = q * 2.3; slab(b, p, q < 0 ? -W : H + 0.12, q < 0 ? -H - 0.12 : W, y0, 14.2, -0.3, 0, STONE); const n = q < 0 ? 0 : 1; b.pic("far-popesc", p(s - 0.98, y0 + 0.15, 0.01), p(s + 0.98, y0 + 0.15, 0.01), p(s + 0.98, 14, 0.01), p(s - 0.98, 14, 0.01), "ffffff", [n / 2 + 0.003, 0.02, n / 2 + 0.497, 0.99]); slab(b, p, q < 0 ? -H - 0.14 : H, q < 0 ? -H : H + 0.14, y0, SPRING, -0.1, 0.07, PALE); }
  slab(b, p, -H, H, y0, SILL, -0.5, 0.02, PALE);
  // The picture of the ancestors, cut out around the window's head.
  const top = (u: number): number => FOOT + 3 * Math.sqrt(Math.max(0, 1 - (u / W) ** 2)), low = (u: number): number => (Math.abs(u) < H ? SPRING + Math.sqrt(H * H - u * u) : 14.2), uv = cell(k, row, 7, 2), cuts = [-W, -W * 0.97, -W * 0.9, -W * 0.8, -W * 0.65, -W * 0.48, -H, -H * 0.96, -H * 0.85, -H * 0.6, -H * 0.3, 0]; const all = [...cuts, ...cuts.slice(0, -1).reverse().map((c) => -c)];
  for (let i = 1; i < all.length; i++) { const a = all[i - 1], c = all[i], la = Math.abs(a) >= H && Math.abs(c) >= H ? 14.2 : low(a), lc = Math.abs(a) >= H && Math.abs(c) >= H ? 14.2 : low(c), q = (u: number, y: number): [number, number] => uv(u / (2 * W) + 0.5, (y - 14.2) / 3.5); b.pic("far-lunettesc", p(a, la), p(c, lc), p(c, top(c)), p(a, top(a)), "ffffff", undefined, [q(a, la), q(c, lc), q(c, top(c)), q(a, top(a))]); }
  // Deep round-headed window with bull's-eye glass between iron bars.
  const D = open ? -0.55 : -0.25, head = (u: number): number => SPRING + Math.sqrt(Math.max(0, H * H - u * u)); b.dim = 0.85; for (const q of [-1, 1]) b.quad(p(q * H, SILL, 0), p(q * H, SILL, D), p(q * H, SPRING, D), p(q * H, SPRING, 0), PALE); b.sheet(12, 1, (u, v) => { const a = u * Math.PI; return p(-Math.cos(a) * H, SPRING + Math.sin(a) * H, D * v); }, PALE); b.dim = 1;
  b.sheet(12, 1, (u, v) => { const t = (u * 2 - 1) * H; return p(t, SILL + (head(t) - SILL) * v, D); }, open ? "ffffff" : "8c8878", open ? Look.Sky : Look.Plain);
  slab(b, p, -0.05, 0.05, SILL, head(0), D, D + 0.07, "5b5547"); for (const u of [-0.48, 0.48]) slab(b, p, u - 0.018, u + 0.018, SILL, head(0.48), D, D + 0.05, "5b5547"); for (let y = SILL + 0.5; y < 14.9; y += 0.5) { const w = y > SPRING ? Math.sqrt(H * H - (y - SPRING) ** 2) : H; slab(b, p, -w, w, y - 0.016, y + 0.016, D, D + 0.05, "5b5547"); }
}
/** Painted pier between two frescoes. */
const pier = (b: Build, p: Face, u0: number, u1: number): void => { slab(b, p, u0, u1, 5.45, 9.25, -0.1, 0.05, STONE); slab(b, p, u0 + 0.13, u1 - 0.13, 5.9, 8.8, 0, 0.054, "8a7142"); for (let y = 6.12; y < 8.7; y += 0.36) { const m = (u0 + u1) / 2, r = 0.095; b.quad(p(m - r, y, 0.058), p(m, y - 0.15, 0.058), p(m + r, y, 0.058), p(m, y + 0.15, 0.058), "cdb98a"); b.quad(p(m - 0.04, y, 0.06), p(m, y - 0.06, 0.06), p(m + 0.04, y, 0.06), p(m, y + 0.06, 0.06), "7a3d30"); } slab(b, p, u0 - 0.06, u1 + 0.06, 5.35, 5.6, -0.1, 0.1, PALE); slab(b, p, u0 - 0.06, u1 + 0.06, 9, 9.25, -0.1, 0.12, PALE); };
/** The two lower cornices, with the narrow walk under the windows. */
function ledges(b: Build, p: Face, u0: number, u1: number): void {
  slab(b, p, u0, u1, 0, 0.42, -0.1, 0.34, MARBLE, Look.Marble); slab(b, p, u0, u1, 0.42, 1.15, -0.1, 0.03, STONE); slab(b, p, u0, u1, 1.15, 1.27, -0.1, 0.07, PALE); slab(b, p, u0, u1, 4.62, 4.8, -0.1, 0.05, GOLD); slab(b, p, u0, u1, 4.8, 5.2, -0.1, 0.02, STONE); slab(b, p, u0, u1, 5.2, 5.36, -0.1, 0.17, PALE); slab(b, p, u0, u1, 9.25, 9.5, -0.1, 0.1, PALE); slab(b, p, u0, u1, 9.5, 9.72, -0.1, 0.24, STONE); for (let u = u0 + 0.15; u < u1; u += 0.32) slab(b, p, u - 0.07, u + 0.07, 9.56, 9.72, 0.2, 0.4, PALE); slab(b, p, u0, u1, 9.72, 10, -0.1, 0.55, PALE);
  slab(b, p, u0, u1, 10.92, 10.96, 0.44, 0.48, "4b443a", Look.Bronze); for (let u = u0 + 0.5; u < u1; u += 1.1) slab(b, p, u - 0.015, u + 0.015, 10, 10.92, 0.445, 0.475, "4b443a", Look.Bronze);
}
const SIDE = (e: S, c: number): Face => (u, y, w = 0) => [c - e * u, y, e * (Z - w)];
const ENDS = (e: S, c: number): Face => (u, y, w = 0) => [e * (X - w), y, c + e * u];
const SCREEN = 5.9; // the marble screen, between the third and the fourth bay from the door

function walls(b: Build): void {
  for (const e of [1, -1] as S[]) for (let k = 0; k < 6; k++) {
    const p = SIDE(e, -2.5 * BAY + k * BAY), h = BAY / 2, singers = e < 0 && k === 3, r = k < 3 ? 0 : 1, c = k % 3; // k counts from the altar
    ledges(b, p, -h, h); slab(b, p, -h, h, 0, 9.4, -0.3, 0, STONE); if (!singers) curtain(b, p, -h + 0.5, h - 0.5, k % 2 === 0); pier(b, p, -h, -h + 0.5); pier(b, p, h - 0.5, h);
    b.pic(e > 0 ? "far-mosesc" : "far-christc", p(-h + 0.5, 5.5, 0.03), p(h - 0.5, 5.5, 0.03), p(h - 0.5, 9.25, 0.03), p(-h + 0.5, 9.25, 0.03), "ffffff", [c / 3 + 0.002, r ? 0.003 : 0.503, (c + 1) / 3 - 0.002, r ? 0.497 : 0.997]);
    upper(b, p, e < 0 ? k : k, e < 0 ? 0 : 1, true, h); if (singers) gallery(b, p);
  }
  entrance(b); altar(b); b.wall(-X, Z - 0.5, X, Z - 0.5); b.wall(-X, -Z + 0.5, X, -Z + 0.5);
  for (const e of [1, -1]) for (const [x0, x1] of [[-10, SCREEN - 1.2], [SCREEN + 1, X - 1.5]]) { b.box(x0, 0, e > 0 ? Z - 0.92 : -Z + 0.34, x1, 0.46, e > 0 ? Z - 0.34 : -Z + 0.92, "b9ad95", Look.Marble); } // stone bench
}
/** The singers' gallery: a marble balcony in the right-hand wall. */
function gallery(b: Build, p: Face): void {
  slab(b, p, -2.5, 2.5, 2.2, 5.2, 0, 0.02, "4a3f35"); for (let i = 0; i < 9; i++) slab(b, p, -2.2 + i * 0.55 - 0.08, -2.2 + i * 0.55 + 0.08, 2, 2.35, 0, 0.6, PALE); slab(b, p, -2.7, 2.7, 2.35, 2.6, 0, 0.75, MARBLE, Look.Marble); slab(b, p, -2.7, 2.7, 3.3, 3.45, 0.5, 0.75, MARBLE, Look.Marble); for (let i = 0; i <= 26; i++) { const q = p(-2.6 + i * 0.2, 0, 0.62); b.turned(q[0], q[2], [[0.05, 2.6], [0.075, 2.8], [0.035, 3.05], [0.05, 3.3]], MARBLE, Look.Marble, 6); }
  slab(b, p, -2.75, -2.45, 2.35, 5.2, 0, 0.14, PALE); slab(b, p, 2.45, 2.75, 2.35, 5.2, 0, 0.14, PALE); slab(b, p, -2.75, 2.75, 4.95, 5.22, 0, 0.3, GOLD); for (let i = 0; i < 12; i++) slab(b, p, -2.4 + i * 0.41, -2.05 + i * 0.41, 4.5, 4.92, 0.02, 0.05, i % 2 ? "39518a" : GOLD); slab(b, p, -2.5, 2.5, 0.42, 2, 0, 0.03, DEEP);
}
function entrance(b: Build): void {
  slab(b, ENDS(1, 0), -Z, -1.35, 0, 9.4, -0.3, 0, STONE); slab(b, ENDS(1, 0), 1.35, Z, 0, 9.4, -0.3, 0, STONE); slab(b, ENDS(1, 0), -1.35, 1.35, 4.3, 9.4, -0.3, 0, STONE); const m = ENDS(1, 0);
  for (const e of [-1, 1] as S[]) { const p = ENDS(1, e * Z * 0.5), h = Z / 2; upper(b, p, 6, e < 0 ? 0 : 1, false, h); slab(b, p, -2.55, 2.55, 5.6, 9.2, 0, 0.03, "a8977c"); slab(b, p, -2.35, 2.35, 5.8, 9, 0, 0.04, "93866f"); pier(b, p, -h, -h + 0.5); pier(b, p, h - 0.5, h); ledges(b, p, e > 0 ? -h + 1.75 : -h, e > 0 ? h : h - 1.75); curtain(b, p, e > 0 ? -h + 1.9 : -h + 0.5, e > 0 ? h - 0.5 : h - 1.9, e < 0); }
  slab(b, m, -1.75, 1.75, 5.2, 5.36, -0.1, 0.17, PALE); slab(b, m, -1.75, 1.75, 9.25, 10, -0.1, 0.5, PALE); slab(b, m, -1.75, 1.75, 4.62, 5.2, -0.1, 0.03, STONE);
  for (const q of [-1, 1]) slab(b, m, q < 0 ? -1.75 : 1.35, q < 0 ? -1.35 : 1.75, 0, 4.3, -0.3, 0.16, MARBLE, Look.Marble); slab(b, m, -1.75, 1.75, 4.3, 4.62, -0.3, 0.2, MARBLE, Look.Marble); slab(b, m, -1.95, 1.95, 4.62, 4.8, -0.1, 0.36, MARBLE, Look.Marble);
  for (const q of [-1.35, 1.35]) b.quad(m(q, 0, 0), m(q, 0, -1.6), m(q, 4.3, -1.6), m(q, 4.3, 0), PALE, Look.Marble); b.quad(m(-1.35, 4.3, 0), m(1.35, 4.3, 0), m(1.35, 4.3, -1.6), m(-1.35, 4.3, -1.6), PALE, Look.Plain, [0, -1, 0]); b.quad(m(-1.35, 0, 0), m(1.35, 0, 0), m(1.35, 0, -1.6), m(-1.35, 0, -1.6), "b9ad95", Look.Marble, [0, 1, 0]); b.quad(m(-1.35, 0, -1.6), m(1.35, 0, -1.6), m(1.35, 4.3, -1.6), m(-1.35, 4.3, -1.6), "6a4d31"); for (const q of [-0.68, 0.68]) for (let i = 0; i < 4; i++) slab(b, m, q - 0.5, q + 0.5, 0.3 + i, 1.15 + i, -1.6, -1.54, "81603f");
  b.wall(X - 0.45, -Z, X - 0.45, -1.3); b.wall(X - 0.45, 1.3, X - 0.45, Z); b.wall(X - 0.45, -1.3, X + 1.5, -1.3); b.wall(X - 0.45, 1.3, X + 1.5, 1.3); b.wall(X + 1.5, -1.3, X + 1.5, 1.3);
}
/** The Last Judgment fills the altar wall up to both arches. */
function altar(b: Build): void {
  const y0 = 3.3, H = 17.6 - y0, top = (z: number): number => FOOT + 3 * Math.sqrt(Math.max(0, 1 - ((Math.abs(z) - Z / 2) / (Z / 2)) ** 2)), p = ENDS(-1, 0), zs = Array.from({ length: 41 }, (_, i) => { const t = i / 20, k = t > 1 ? t - 1 : t; return (t > 1 ? 0 : -Z) + Z * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, k))); });
  slab(b, p, -Z, Z, 0, 17.6, -0.4, -0.05, STONE); for (let i = 1; i < zs.length; i++) { const a = zs[i - 1], c = i === 20 ? 0 : zs[i]; if (c - a < 1e-4) continue; const q = (u: number, y: number): [number, number] => [Math.min(0.999, Math.max(0.001, (u + Z) / (2 * Z))), (y - y0) / H]; b.pic("far-judgmentc", p(a, y0), p(c, y0), p(c, top(c)), p(a, top(a)), "ffffff", undefined, [q(a, y0), q(c, y0), q(c, top(c)), q(a, top(a))]); }
  slab(b, p, -Z, Z, 0, 0.42, -0.1, 0.3, MARBLE, Look.Marble); slab(b, p, -Z, Z, 3.02, 3.3, -0.1, 0.14, PALE); for (const q of [-1, 1]) { curtain3(b, p, q < 0 ? -4.35 : 1.9, q < 0 ? -1.9 : 4.35); slab(b, p, q * 5.3 - 0.75, q * 5.3 + 0.75, 0.4, 2.75, 0, 0.1, MARBLE, Look.Marble); slab(b, p, q * 5.3 - 0.55, q * 5.3 + 0.55, 0.4, 2.55, 0, 0.12, "6a4d31"); for (let i = 0; i < 2; i++) slab(b, p, q * 5.3 - 0.42, q * 5.3 + 0.42, 0.6 + i, 1.45 + i * 0.95, 0.1, 0.15, "81603f"); }
  // Steps, the altar of coloured marble, six candlesticks and a cross.
  for (let i = 0; i < 3; i++) b.box(-X, 0, -3.6 + i * 0.45, -X + 4.1 - i * 0.45, 0.15 * (i + 1), 3.6 - i * 0.45, i % 2 ? "cfc6b2" : MARBLE, Look.Marble); b.box(-X + 0.35, 0.45, -1.75, -X + 1.55, 1.42, 1.75, MARBLE, Look.Marble); for (const z of [-1.15, 0, 1.15]) b.quad([-X + 1.56, 0.6, z + 0.45], [-X + 1.56, 0.6, z - 0.45], [-X + 1.56, 1.28, z - 0.45], [-X + 1.56, 1.28, z + 0.45], z ? "3f5a4a" : "7d3a31", Look.Marble); b.box(-X + 0.28, 1.42, -1.85, -X + 1.63, 1.54, 1.85, "f1ede3", Look.Marble); b.box(-X + 0.28, 1.54, -1.7, -X + 0.62, 1.74, 1.7, MARBLE, Look.Marble);
  for (const z of [-1.45, -0.95, -0.5, 0.5, 0.95, 1.45]) { b.turned(-X + 0.45, z, [[0.1, 1.74], [0.11, 1.78], [0.03, 1.86], [0.05, 2], [0.025, 2.12], [0.07, 2.3], [0.02, 2.3]], GOLD, Look.Gold, 8); b.turned(-X + 0.45, z, [[0.022, 2.3], [0.022, 2.72], [0, 2.73]], "f3ecd8", Look.Plain, 6); } b.turned(-X + 0.45, 0, [[0.13, 1.74], [0.12, 1.8], [0.03, 1.9]], GOLD, Look.Gold, 8); b.box(-X + 0.43, 1.9, -0.03, -X + 0.47, 2.86, 0.03, GOLD, Look.Gold); b.box(-X + 0.43, 2.5, -0.25, -X + 0.47, 2.56, 0.25, GOLD, Look.Gold);
  b.wall(-X + 4.1, -3.6, -X + 4.1, 3.6); b.wall(-X, -3.6, -X + 4.1, -3.6); b.wall(-X, 3.6, -X + 4.1, 3.6); b.wall(-X + 0.4, -Z, -X + 0.4, Z);
}
const curtain3 = (b: Build, p: Face, u0: number, u1: number): void => b.sheet(16, 1, (u, v) => p(u0 + (u1 - u0) * u, 0.42 + 2.6 * v, 0.02), (u) => (Math.sin(u * 37) > 0 ? "a58446" : "b8985a"));

/** The screen of white marble that kept visitors apart from the clergy: carved panels below, gilded grilles above, seven great candlesticks on top. */
function screen(b: Build): void {
  const x = SCREEN, gate = 0.95, n = 3, w = (Z - 0.3 - gate) / n; for (const e of [-1, 1]) {
    for (let i = 0; i < n; i++) { const a = e * (gate + i * w), c = e * (gate + (i + 1) * w), z0 = Math.min(a, c), z1 = Math.max(a, c); b.box(x - 0.18, 0, z0, x + 0.18, 1.15, z1, MARBLE, Look.Marble); for (const f of [-1, 1]) { const q = x + f * 0.185; b.quad([q, 0.25, z0 + 0.25], [q, 0.25, z1 - 0.25], [q, 0.98, z1 - 0.25], [q, 0.98, z0 + 0.25], "d8d0bf", Look.Marble, [f, 0, 0]); b.lump([q, 0.62, (z0 + z1) / 2], 0.3, 0.26, 0.03, [f, 0], "f3efe5"); for (const s of [-0.5, 0.5]) b.lump([q, 0.58, (z0 + z1) / 2 + s], 0.13, 0.22, 0.03, [f, 0], MARBLE); }
      b.box(x - 0.24, 1.15, z0, x + 0.24, 1.3, z1, MARBLE, Look.Marble); for (let t = 0.2; t < w; t += 0.2) { const z = a + e * t; b.box(x - 0.015, 1.3, z - 0.015, x + 0.015, 2.5, z + 0.015, GOLD, Look.Gold); } for (const y of [1.6, 1.9, 2.2]) b.box(x - 0.012, y, z0, x + 0.012, y + 0.025, z1, GOLD, Look.Gold); b.box(x - 0.2, 2.5, z0, x + 0.2, 2.78, z1, MARBLE, Look.Marble); b.box(x - 0.28, 2.78, z0, x + 0.28, 2.88, z1, MARBLE, Look.Marble);
    }
    for (let i = 0; i <= n; i++) { const z = e * (gate + i * w + (i === n ? -0.14 : 0.14)); b.box(x - 0.24, 0, z - 0.16, x + 0.24, 2.88, z + 0.16, MARBLE, Look.Marble); for (const f of [-1, 1]) b.quad([x + f * 0.245, 0.3, z - 0.09], [x + f * 0.245, 0.3, z + 0.09], [x + f * 0.245, 2.4, z + 0.09], [x + f * 0.245, 2.4, z - 0.09], "c9b88e", Look.Marble, [f, 0, 0]); if (i < n) b.turned(x, z, [[0.17, 2.88], [0.18, 2.95], [0.07, 3.05], [0.12, 3.25], [0.05, 3.45], [0.07, 3.6], [0.16, 3.72], [0.17, 3.76], [0, 3.76]], MARBLE, Look.Marble, 10); }
    b.wall(x - 0.3, e * gate, x - 0.3, e * Z); b.wall(x + 0.3, e * gate, x + 0.3, e * Z); b.wall(x - 0.3, e * gate, x + 0.3, e * gate); // the gate stands open
    for (let i = 0; i < 5; i++) b.box(x - 0.95 + i * 0.17, 0.1, e * 0.93 - 0.02, x - 0.92 + i * 0.17, 2.4, e * 0.93 + 0.02, GOLD, Look.Gold); b.box(x - 0.98, 1.1, e * 0.93 - 0.02, x - 0.2, 1.2, e * 0.93 + 0.02, GOLD, Look.Gold); b.box(x - 0.98, 2.35, e * 0.93 - 0.02, x - 0.2, 2.42, e * 0.93 + 0.02, GOLD, Look.Gold);
  }
  b.box(x - 0.2, 2.5, -gate, x + 0.2, 2.78, gate, MARBLE, Look.Marble); b.box(x - 0.28, 2.78, -gate, x + 0.28, 2.88, gate, MARBLE, Look.Marble); b.turned(x, 0, [[0.17, 2.88], [0.18, 2.95], [0.07, 3.05], [0.12, 3.25], [0.05, 3.45], [0.07, 3.6], [0.16, 3.72], [0, 3.76]], MARBLE, Look.Marble, 10);
}

/** Inlaid floor: a chain of circles down the middle, squares of small stones to both sides. */
const FLOOR = /* glsl */ `vec3 W=vec3(.47,.43,.36),R=vec3(.22,.115,.095),G=vec3(.11,.145,.125),Y=vec3(.42,.32,.18); float az=abs(m.y),far=smoothstep(.04,.2,px); vec3 k=W; vec2 t=floor(m/.11); float a=h2(t),d=mod(t.x+t.y,2.); vec3 mo=mix(d<.5?W*.95:(a<.4?R:a<.75?G:Y),vec3(.33,.28,.22),far);
  if(az<1.5){ float x=mod(m.x,2.6)-1.3; float r=length(vec2(x,m.y)),q=length(vec2(abs(x)-1.3,az)); k=mix(W,mo,edge(r-.62,px)*edge(.86-r,px)); k=mix(k,(mod(floor(m.x/2.6),2.)<.5?R:G)*1.15,edge(.5-r,px)); k=mix(k,mo,edge(r-1.,px)*edge(1.16-r,px)); k=mix(k,mo,edge(r-1.26,px)*edge(q-.42,px)); k=mix(k,Y,edge(.3-q,px)); k=mix(k,W,edge(az-1.36,px)); }
  else { vec2 c=vec2(mod(m.x,1.9),az-1.5),i=vec2(floor(m.x/1.9),floor((az-1.5)/1.72)); c.y=mod(c.y,1.72); vec2 e=min(c,vec2(1.9,1.72)-c); float f=min(e.x,e.y),s=mod(i.x+i.y,3.); k=mix(W,s<.5?mo:s<1.5?mix(R,mo,edge(abs(abs(c.x-.95)+abs(c.y-.86)-.5)-.12,px)):mix(mo,G,edge(.42-length(c-vec2(.95,.86)),px)),edge(f-.17,px)); }
  return k*(.86+.2*vn(vec3(m*2.1,1.)));`.replace(/\n\s*/g, " ");

function build(b: Build): void {
  b.quad([-X, 0, -Z], [X, 0, -Z], [X, 0, Z], [-X, 0, Z], "ffffff", Look.Floor, [0, 1, 0]); vault(b); walls(b); screen(b);
}

export const SISTINE: Plan = {
  id: "sistine", name: "Inside the Sistine Chapel", about: `<p>Michelangelo painted the ceiling from 1508 to 1512 and the Last Judgment from 1536 to 1541. Cardinals meet here to elect a pope.</p><p>The pictures come from black and white photographs published in 1910, colored by hand, so the shades are a judgment. Everyone is clothed here, which is not so in the original. The two paintings beside the entrance are left blank for want of a free picture.</p>`, lat: 41.902967, lon: 12.454403, turn: -0.6, art: "sistine",
  out: { lat: 41.90322, lon: 12.45445, heading: 180 }, start: { x: 17.6, z: 0, to: [0, 0] }, exit: { x: X + 0.9, z: 0, r: 1.1 }, gap: 0.2, view: 60,
  open: [...[1, -1].flatMap((e) => [-14.5, -5, 5, 14.5].map((x) => ({ at: [x, 12.4, e * (Z + 0.3)] as V, r: 1.9, face: [0, -0.1, -e] as V, soft: true })))], lamps: [...[-15, -7.5, 0, 7.5, 15].flatMap((x): [number, number, number, number][] => [[x, 10.5, 3.4, 0.5], [x, 10.5, -3.4, 0.5]]), [-16, 6, 0, 0.5], [-6, 15, 0, 0.35], [6, 15, 0, 0.35]], glow: [0.4, 0.34], floor: FLOOR,
  stops: [
    { name: "The Creation of Adam", note: "God reaches out to give Adam life. Michelangelo finished the whole ceiling in four years, standing on a scaffold with his head bent back.", at: [-1.5, 0], to: [-4.5, 0], pitch: 76 },
    { name: "The Last Judgment", note: "Painted 25 years after the ceiling. Christ stands in the middle with Mary beside him. The blessed rise on the left, the damned fall on the right.", at: [-5, 0], to: [-X, 0], pitch: 24 },
    { name: "Christ Giving the Keys to Peter", note: "Perugino, about 1482. The walls were painted some 25 years before the ceiling, by the best masters of Florence and Umbria.", at: [10.1, 1.5], to: [10.1, -Z], pitch: 32 },
    { name: "Scenes from the Life of Moses", note: "Botticelli, about 1482. Moses appears seven times in one picture: he leads his people, draws water and kneels before the burning bush.", at: [-10.1, -1.5], to: [-10.1, Z], pitch: 32 },
    { name: "The Libyan Sibyl", note: "Seven prophets and five sibyls sit around the ceiling. The sibyls were seers of the ancient world who were said to have foretold Christ.", at: [-11.5, 2.5], to: [-13.5, -Z], pitch: 52 },
    { name: "Jonah", note: "The prophet leans back over the altar, painted on a part of the vault that in truth curves forward.", at: [-9, 0], to: [-X, 0], pitch: 52 },
    { name: "The Flood", note: "One of the first scenes painted. Its figures are small; Michelangelo made them larger from here on, so they could be read from the floor.", at: [13, 0], to: [10.3, 0], pitch: 78 },
  ], build,
};
