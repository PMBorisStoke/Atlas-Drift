import { Look, type Build, type Plan, type V } from "./hall";

/** St. Peter's. Published: length 186 m, transept 138 m, nave and aisles 58 m, nave vault 45.5 m, its arches 23.5 m, the dome 41.5 m wide on arches 44.8 m high and 23 m wide, 117.6 m to the lantern, piers 18 m across, canopy 28.74 m.
 *  Worked out from those: four arches a side (sixteen Virtues sit over them, two to an arch) and where the walls stand. By eye: everything finer. Metres from the middle of the dome: x east to the doors, z south. */
const W = 12.4, TOP = 32.6, RISE = 45.5 - TOP, END = 115.3, DR = 20.75, AISLE = 18.8, OUT = 29;
const PALE = "e4dccb", CREAM = "d8ccb4", GREY = "b3b0a8", RED = "9b6a58", GOLD = "c79a3e", BRONZE = "4a3a22", WARM = "c9b795", GREEN = "747a68";
type D = [number, number]; const rad = Math.PI / 180;
/** A place in an arm of the cross: `s` out from the middle, `t` across, height. */
const arm = (d: D) => (s: number, t: number, y: number): V => [d[0] * s - d[1] * t, y, d[1] * s + d[0] * t];
type Flat = (u: number, w: number, y: number) => V;

/** A wall with arched openings; `w` is depth into it. */
function pierced(b: Build, P: Flat, u0: number, u1: number, y1: number, holes: [number, number, number][], col: string, look: Look, deep: number, soffit = PALE, solid = true): void {
  let u = u0; const flat = (a: number, c: number) => { if (c - a < 0.01) return; b.quad(P(a, 0, 0), P(c, 0, 0), P(c, 0, y1), P(a, 0, y1), col, look); if (solid) line(b, P, a, 0, c, 0); };
  for (const [c, h, s] of holes) {
    flat(u, c - h); u = c + h;
    b.sheet(16, 1, (i, v) => { const x = c - Math.cos(i * Math.PI) * h, y = s + Math.sin(i * Math.PI) * h; return P(x, 0, y + (y1 - y) * v); }, col, look, [h * 2, 4]);
    b.sheet(16, 1, (i, v) => P(c - Math.cos(i * Math.PI) * (h + 0.75 * v), -0.12, s + Math.sin(i * Math.PI) * (h + 0.75 * v)), PALE, Look.Plain, [h * 3, 1]);
    if (!deep) continue;
    b.dim = 0.86; b.sheet(16, 1, (i, v) => P(c - Math.cos(i * Math.PI) * h, deep * v, s + Math.sin(i * Math.PI) * h), soffit, Look.Coffer, [h * 3.14, deep]);
    for (const e of [-h, h]) { b.quad(P(c + e, 0, 0), P(c + e, deep, 0), P(c + e, deep, s), P(c + e, 0, s), RED, Look.Marble); const o = c + e * 0.985; for (const [y, k] of [[3.4, 1], [8.2, 0], [12.6, 1]]) if (y + 2 < s && deep > 4) { const m = deep / 2; if (k) b.quad(P(o, m - 1.5, y - 1.7), P(o, m + 1.5, y - 1.7), P(o, m + 1.5, y + 1.7), P(o, m - 1.5, y + 1.7), PALE, Look.Marble); else b.quad(P(o, m - 0.9, y - 1.2), P(o, m + 0.9, y - 1.2), P(o, m + 0.9, y + 1.2), P(o, m - 0.9, y + 1.2), GREY, Look.Marble); } line(b, P, c + e, 0, c + e, deep); }
    b.dim = 1;
  }
  flat(u, u1);
}
function line(b: Build, P: Flat, u0: number, w0: number, u1: number, w1: number): void { const a = P(u0, w0, 0), c = P(u1, w1, 0); b.wall(a[0], a[2], c[0], c[2]); }
/** A block standing out from a wall by `o`. */
function block(b: Build, P: Flat, u0: number, u1: number, y0: number, y1: number, o: number, col: string, look: Look = Look.Marble, from = 0): void {
  b.quad(P(u0, -o, y0), P(u1, -o, y0), P(u1, -o, y1), P(u0, -o, y1), col, look); for (const u of [u0, u1]) b.quad(P(u, from, y0), P(u, -o, y0), P(u, -o, y1), P(u, from, y1), col, look);
  b.quad(P(u0, from, y1), P(u1, from, y1), P(u1, -o, y1), P(u0, -o, y1), col, look, [0, 1, 0]); if (y0 > 0.1) b.quad(P(u0, from, y0), P(u1, from, y0), P(u1, -o, y0), P(u0, -o, y0), col, look, [0, -1, 0]);
}
/** A giant fluted pilaster with its base and leafy capital. */
function pilaster(b: Build, P: Flat, u: number, h = 1.25, y1 = 26.2): void {
  block(b, P, u - h * 1.15, u + h * 1.15, 0, 1.3, 0.75, PALE); block(b, P, u - h * 1.07, u + h * 1.07, 1.3, 1.8, 0.65, PALE); block(b, P, u - h, u + h, 1.8, y1 - 2.9, 0.5, PALE, Look.Flute);
  for (let i = 0; i < 3; i++) block(b, P, u - h * (1 + i * 0.07), u + h * (1 + i * 0.07), y1 - 2.9 + i * 0.85, y1 - 2.15 + i * 0.85, 0.58 + i * 0.14, i % 2 ? PALE : "efe6d2", Look.Plain); block(b, P, u - h * 1.25, u + h * 1.25, y1 - 0.35, y1, 1, PALE, Look.Plain);
}
/** The beam that runs right round the church, with its line of black letters on gold. */
function beam(b: Build, P: Flat, u0: number, u1: number): void { for (const [y0, y1, o, c, l] of [[26.2, 27.7, 0.6, PALE, 0], [27.7, 29.9, 0.55, GOLD, Look.Script], [29.9, 30.6, 0.8, PALE, 0], [30.6, 31.3, 1.4, PALE, 0], [31.3, 31.8, 1.7, "efe6d2", 0]] as [number, number, number, string, Look][]) block(b, P, u0, u1, y0, y1, o, c, l); b.quad(P(u0, 0, 31.8), P(u1, 0, 31.8), P(u1, 0, TOP), P(u0, 0, TOP), PALE); }
/** A round-headed niche with a marble figure. */
function niche(b: Build, P: Flat, u: number, y: number, h: number, w: number, fig = h * 0.72): void {
  block(b, P, u - w - 0.35, u + w + 0.35, y - 0.4, y, 0.55, PALE); b.dim = 0.6; b.quad(P(u - w, -0.04, y), P(u + w, -0.04, y), P(u + w, -0.04, y + h - w), P(u - w, -0.04, y + h - w), GREY, Look.Marble); b.sheet(10, 1, (i, v) => P(u - Math.cos(i * Math.PI) * w * v, -0.04, y + h - w + Math.sin(i * Math.PI) * w * v), GREY, Look.Marble); b.dim = 1;
  const q = P(u, -0.5, 0); const e = P(u, -1.5, 0); b.statue(q[0], q[2], y, fig, "e9e2d4", Look.Marble, [e[0] - q[0], e[2] - q[2]]);
}
/** An altar against a wall: columns, a gable and a mosaic picture. */
function altar(b: Build, P: Flat, u: number, w: number, k = 1): void {
  block(b, P, u - 3.4 * k, u + 3.4 * k, 0, 0.35, 2.6, PALE); block(b, P, u - 1.7 * k, u + 1.7 * k, 0.35, 1.4, 1.6, GREEN); block(b, P, u - 3.1 * k, u + 3.1 * k, 0.35, 2.1, 0.8, CREAM); block(b, P, u - 1.7 * k, u + 1.7 * k, 2.2, 7.6 * k, 0.25, GOLD, Look.Gold); block(b, P, u - 1.5 * k, u + 1.5 * k, 2.4, 7.4 * k, 0.3, ["6d5a48", "57606a", "705040"][Math.round(Math.abs(u)) % 3], Look.Mosaic);
  for (const s of [-1, 1]) { const q = P(u + s * 2.4 * k, -0.6, 0); b.column(q[0], q[2], 2.1, 8.4 * k, 0.38 * k, RED, PALE, false, 12); } block(b, P, u - 3.1 * k, u + 3.1 * k, 8.4 * k, 9.4 * k, 1.05, PALE);
  b.quad(P(u - 3.2 * k, -1.1, 9.4 * k), P(u + 3.2 * k, -1.1, 9.4 * k), P(u, -1.1, 11.1 * k), P(u, -1.1, 11.1 * k), PALE, Look.Marble); line(b, P, u - w, -2.7, u + w, -2.7);
}

function build(b: Build): void {
  // The floor leaves room for the sunken Confession before the high altar.
  const F = (x0: number, z0: number, x1: number, z1: number) => b.quad([x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], CREAM, Look.Floor, [0, 1, 0]), hx0 = 7.2, hx1 = 15.6, hz = 4.6;
  F(-72, -70, hx0, 70); F(hx1, -45, 118, 45); F(hx0, -70, hx1, -hz); F(hx0, hz, hx1, 70);
  const arms: D[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (const d of arms) {
    const P = arm(d), nave = d[0] === 1, west = d[0] === -1, L = nave ? END : west ? 58.3 : 56.5, cut = nave ? [34.5, 57, 79.5, 102] : [34.5];
    for (const s of [-1, 1]) {
      const S: Flat = (u, w, y) => P(u, s * (W + w), y), holes: [number, number, number][] = cut.map((c) => (nave ? [c, 6.5, 17] : [c, 4.5, 14]));
      // The great arch of the dome stands a little into the arm.
      b.quad(P(21, s * 11.5, 0), P(24, s * 11.5, 0), P(24, s * 11.5, 33.3), P(21, s * 11.5, 33.3), CREAM, Look.Marble); b.quad(P(24, s * 11.5, 0), P(24, s * W, 0), P(24, s * W, TOP), P(24, s * 11.5, TOP), PALE, Look.Marble); { const a = P(21, s * 11.5, 0), c = P(24, s * 11.5, 0), e = P(24, s * W, 0); b.wall(a[0], a[2], c[0], c[2]); b.wall(c[0], c[2], e[0], e[2]); }
      pierced(b, S, 24, L, TOP, holes, CREAM, Look.Marble, nave ? AISLE - W : 5, PALE); beam(b, S, 24, L);
      { const I: Flat = (u, w, y) => P(u, s * (11.5 + w), y); beam(b, I, 21, 24); pilaster(b, I, 22.5, 1.1); }
      if (nave) {
        for (const [u0, u1] of [[41, 50.5], [63.5, 73], [86, 95.5]]) { const m = (u0 + u1) / 2; for (const e of [-3.2, 3.2]) pilaster(b, S, m + e); niche(b, S, m, 3.6, 6.2, 1.25); niche(b, S, m, 14.6, 6.4, 1.25); } pilaster(b, S, 110.2); pilaster(b, S, 113.6, 1); pilaster(b, S, 26.8, 0.95);
        // Virtues in white stucco over the arches.
        for (const c of cut) for (const e of [-1, 1]) { const q = S(c + e * 4.9, -0.35, 0); b.statue(q[0], q[2], 21.6, 4, "efe8da", Look.Plain, [0, -Math.sign(q[2])]); }
      } else { for (const u of [26.6, 41, 45.8, L - 1.6]) pilaster(b, S, u, 1.05); if (L > 50) { niche(b, S, 43.4 + 5.2, 3.6, 5.6, 1.1); niche(b, S, 48.6, 14.6, 5.6, 1.1); } }
    }
    // The vault: gilded coffers, windows cut into its sides.
    b.sheet(20, Math.round((L - 24) / 6), (u, v) => P(24 + (L - 24) * v, -Math.cos(u * Math.PI) * W, TOP + Math.sin(u * Math.PI) * RISE), "e9dfc8", Look.Coffer, [40, L - 24]);
    b.sheet(20, 1, (u, v) => P(21 + 3 * v, -Math.cos(u * Math.PI) * 11.5, 33.3 + Math.sin(u * Math.PI) * 11.5), "e9dfc8", Look.Coffer, [36, 3]);
    b.sheet(20, 1, (u, v) => { const c = Math.cos(u * Math.PI), e = Math.sin(u * Math.PI); return P(24, -c * (11.5 + (W - 11.5) * v), 33.3 + e * 11.5 + (TOP - 33.3 + e * (RISE - 11.5)) * v); }, PALE, Look.Plain, [36, 1]);
    for (const c of nave ? [45.7, 68.2, 90.7] : [48]) for (const s of [-1, 1]) { const lean = (u: number, y: number): V => { const a = y * 1.05 + 0.2; return P(c + u, s * Math.cos(a) * W * 0.988, TOP + Math.sin(a) * RISE * 0.988); }; b.sheet(12, 1, (i, v) => lean(-Math.cos(i * Math.PI) * 2.9 * v, Math.sin(i * Math.PI) * 0.62 * v), PALE); b.sheet(12, 1, (i, v) => { const p = lean(-Math.cos(i * Math.PI) * 2.3 * v, 0.05 + Math.sin(i * Math.PI) * 0.5 * v); return [p[0] * (d[1] ? 0.99 : 1), p[1] - 0.05, p[2] * (d[0] ? 0.99 : 1)]; }, "ffffff", Look.Sky); }
    if (nave) continue;
    // A round end closes each of the other arms.
    const E = (a: number, r: number, y: number): V => P(L + Math.sin(a * Math.PI) * r, -Math.cos(a * Math.PI) * r, y);
    b.sheet(24, 1, (u, v) => E(u, W, TOP * v), CREAM, Look.Marble, [39, TOP]); b.sheet(24, 10, (u, v) => { const e = v * Math.PI / 2; return E(u, W * Math.cos(e), TOP + RISE * Math.sin(e)); }, "e9dfc8", Look.Coffer, [39, 19]);
    for (const [y0, y1, o, c, l] of [[26.2, 27.7, 0.6, PALE, 0], [27.7, 29.9, 0.55, GOLD, Look.Script], [29.9, 30.6, 0.8, PALE, 0], [30.6, 31.8, 1.5, PALE, 0]] as [number, number, number, string, Look][]) { b.sheet(24, 1, (u, v) => E(u, W - o, y0 + (y1 - y0) * v), c, l, [39, y1 - y0]); b.sheet(24, 1, (u, v) => E(u, W - o * v, y0), PALE); b.sheet(24, 1, (u, v) => E(u, W - o * v, y1), PALE); }
    for (let i = 0; i < 12; i++) { const a = E(i / 12, W, 0), c = E((i + 1) / 12, W, 0); b.wall(a[0], a[2], c[0], c[2]); }
    const turn = (a: number): Flat => { const c = Math.cos(a * Math.PI), e = Math.sin(a * Math.PI); return (u, w, y) => P(L + e * (W + w) + c * u, -c * (W + w) + e * u, y); };
    for (const a of [0.1, 0.33, 0.67, 0.9]) { pilaster(b, turn(a), 0, 1.05); }
    for (const a of [0.215, 0.5, 0.785]) { const T = turn(a); if (west && a === 0.5) continue; block(b, T, -2.1, 2.1, 16.4, 24.4, 0.3, PALE); b.quad(T(-1.6, -0.34, 17), T(1.6, -0.34, 17), T(1.6, -0.34, 24), T(-1.6, -0.34, 24), "ffffff", Look.Sky); if (west) { const n = a < 0.5 ? 1 : -1; block(b, T, -2.6, 2.6, 0, 3.4, 1.8, n > 0 ? GREEN : RED); const q = T(0, -1, 0); b.statue(q[0], q[2], 3.4, 5.2, "4a3a22", Look.Bronze, [1, 0]); line(b, T, -2.6, -1.9, 2.6, -1.9); } else altar(b, T, 0, 3, 1.1); }
  }
  crossing(b); aisles(b); doors(b); canopy(b); chair(b); peter(b);
}

/** The four piers with their giant saints, the arches' corners, the drum with sixteen windows, and the dome. */
function crossing(b: Build): void {
  const low = (a: number): V => { // the edge that the dome's corners grow from: over the arches a curve, over the piers a level line
    const q = ((a % 90) + 90) % 90, k = Math.round((a - q) / 90), t = q > 45 ? 90 - q : q; let x: number, y: number; const tan = Math.tan(t * rad);
    if (tan * 21 <= 11.5) { x = 21; y = 33.3 + Math.sqrt(Math.max(0, 11.5 ** 2 - (21 * tan) ** 2)); } else { x = 32.5 / (1 + tan); y = 33.3; }
    let p: [number, number] = q > 45 ? [x * tan, x] : [x, x * tan]; for (let i = 0; i < ((k % 4) + 4) % 4; i++) p = [-p[1], p[0]]; return [p[0], y, p[1]];
  };
  const ring = (a: number, r: number, y: number): V => [Math.cos(a * rad) * r, y, Math.sin(a * rad) * r];
  b.sheet(144, 5, (u, v) => { const a = u * 360, p = low(a), q = ring(a, DR, 47.6), k = v * v * 0.35 + v * 0.65; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * v, p[2] + (q[2] - p[2]) * k]; }, "c3a25c", Look.Mosaic, [130, 14]);
  const round = (r0: number, y0: number, r1: number, y1: number, c: string, l: Look = Look.Plain, n = 96) => b.sheet(n, 1, (u, v) => ring(u * 360, r0 + (r1 - r0) * v, y0 + (y1 - y0) * v), c, l, [130, Math.abs(y1 - y0) + 0.1]);
  for (const [r0, y0, r1, y1, c, l] of [[DR, 47.6, 20, 47.7, PALE, 0], [20, 47.7, 20, 48.4, PALE, 0], [20.4, 48.4, 20.4, 51, GOLD, Look.Script], [20.4, 51, 19.4, 51.6, PALE, 0], [19.4, 51.6, 19.4, 52.4, PALE, 0], [19.4, 52.4, 21, 52.4, PALE, 0], [21, 52.4, 21, 55, CREAM, Look.Marble], [21, 55, 21, 70, "d9cfba", 0], [21, 69.2, 19.9, 69.6, PALE, 0], [19.9, 69.6, 19.9, 70.9, PALE, 0], [19.9, 70.9, 20.7, 70.9, PALE, 0], [20.7, 70.9, 20.7, 73.6, "d2bb85", Look.Mosaic]] as [number, number, number, number, string, Look][]) round(r0, y0, r1, y1, c, l);
  for (let i = 0; i < 16; i++) {
    const a = (i + 0.5) * 22.5, q = [Math.cos(a * rad), Math.sin(a * rad)], T: Flat = (u, w, y) => [q[0] * (21 + w) - q[1] * u, y, q[1] * (21 + w) + q[0] * u];
    block(b, T, -2.1, 2.1, 56.2, 65.6, 0.35, PALE, Look.Plain); b.quad(T(-1.45, -0.4, 57), T(1.45, -0.4, 57), T(1.45, -0.4, 64.6), T(-1.45, -0.4, 64.6), "ffffff", Look.Sky); if (i % 2) b.quad(T(-2.4, -0.6, 65.6), T(2.4, -0.6, 65.6), T(0, -0.6, 67.2), T(0, -0.6, 67.2), PALE); else b.sheet(8, 1, (u, v) => T(-2.4 + 4.8 * u, -0.6, 65.6 + 1.5 * Math.sin(u * Math.PI) * v), PALE);
    const e = i * 22.5, z = [Math.cos(e * rad), Math.sin(e * rad)], R: Flat = (u, w, y) => [z[0] * (21 + w) - z[1] * u, y, z[1] * (21 + w) + z[0] * u]; for (const s of [-0.85, 0.85]) { block(b, R, s - 0.6, s + 0.6, 52.4, 54.4, 0.7, PALE); block(b, R, s - 0.5, s + 0.5, 54.4, 67.6, 0.5, "efe6d2", Look.Flute); block(b, R, s - 0.66, s + 0.66, 67.6, 69.3, 0.7, PALE, Look.Plain); }
  }
  // The dome: ribs of gilded stucco, and between them rings of mosaic figures on gold and blue.
  const up = (v: number): [number, number] => { const e = v * 82 * rad; return [20.7 * Math.cos(e) * (1 + 0.035 * Math.sin(2 * e)) - 0.3 * v, 73.6 + 28.6 * Math.sin(e)]; }, hue = ["b99749", "7f93a8", "c4a55d", "8c7a5e", "a6b2b8", "bf9a4a", "6f86a0", "c9ad68"];
  for (let k = 0; k < 8; k++) b.sheet(96, 2, (u, v) => { const [r, y] = up((k + v) / 8); return ring(u * 360, r, y); }, hue[k], Look.Mosaic, [130, 4.4]);
  for (let i = 0; i < 16; i++) { const e = i * 22.5; b.sheet(2, 16, (u, v) => { const [r, y] = up(v), w = (1.25 - 0.6 * v) / Math.max(3, r) / rad; return ring(e + (u - 0.5) * 2 * w, r - 0.45, y - 0.2); }, "e2cf9d", Look.Gold, [2, 40]); }
  for (let k = 1; k < 5; k++) for (let i = 0; i < 16; i++) { const [r, y] = up(k / 5.4), [r2, y2] = up(k / 5.4 + 0.095 - k * 0.008), a = (i + 0.5) * 22.5, h = ((k % 2 ? 2.2 : 1.5) * (1 - k * 0.1)) / r / rad; b.sheet(6, 1, (u, v) => ring(a + (u - 0.5) * 2 * h, r + (r2 - r) * v - 0.25, y + (y2 - y) * v), k % 2 ? "3f5673" : "6a4236", Look.Mosaic, [3, 3]); }
  { const [r, y] = up(1); round(r, y, r, y + 1.2, GOLD, Look.Gold, 32); round(r + 0.1, y + 1.2, r + 0.1, 112.5, "e2cf9d", Look.Plain, 32); b.sheet(32, 5, (u, v) => ring(u * 360, (r + 0.1) * Math.cos(v * 90 * rad), 112.5 + 5 * Math.sin(v * 90 * rad)), "7f93a8", Look.Mosaic, [18, 6]); for (let i = 0; i < 16; i++) { const a = i * 22.5; b.sheet(1, 1, (u, v) => ring(a - 5 + 10 * u, r, y + 2.5 + 6 * v), "ffffff", Look.Sky); } }
  
  for (const [qx, qz] of [[1, -1], [1, 1], [-1, 1], [-1, -1]] as D[]) {
    const n: D = [-qx * Math.SQRT1_2, -qz * Math.SQRT1_2], m: V = [16.25 * qx, 0, 16.25 * qz], T: Flat = (u, w, y) => [m[0] - n[0] * w - n[1] * u, y, m[2] - n[1] * w + n[0] * u], h = 6.72; 
    b.quad(T(-h, 0, 0), T(h, 0, 0), T(h, 0, 33.3), T(-h, 0, 33.3), CREAM, Look.Marble); line(b, T, -h, 0, h, 0); beam(b, T, -h, h); pilaster(b, T, -5.3, 1.1); pilaster(b, T, 5.3, 1.1);
    niche(b, T, 0, 4.2, 10, 2.5, 0.01); block(b, T, -2.2, 2.2, 0, 4.2, 1.9, GREY); { const q = T(0, -0.95, 0); b.statue(q[0], q[2], 4.2, 5, "efe9dc"); } line(b, T, -2.2, -2, 2.2, -2);
    block(b, T, -3.4, 3.4, 15.6, 16.1, 1.3, PALE); block(b, T, -3.3, 3.3, 16.1, 17.1, 1.2, "efe6d2", Look.Flute); niche(b, T, 0, 17.1, 6.6, 1.7, 0.01); for (const s of [-2.4, 2.4]) { const q = T(s, -0.7, 0); b.column(q[0], q[2], 17.1, 22.6, 0.33, "d8d0c0", PALE, false, 10); }
  }
}

/** Behind the piers: four domed corner chapels joined by passages, and the aisles with their chapels. */
function aisles(b: Build): void {
  for (const qx of [1, -1]) for (const qz of [1, -1]) {
    const Q = (x: number, z: number, y: number): V => [x * qx, y, z * qz], east = qx === 1, side = (x0: number, z0: number, x1: number, z1: number, y1: number, col = CREAM, solid = true) => { b.quad(Q(x0, z0, 0), Q(x1, z1, 0), Q(x1, z1, y1), Q(x0, z0, y1), col, Look.Marble); if (solid) b.wall(x0 * qx, z0 * qz, x1 * qx, z1 * qz); };
    const lid = (x0: number, z0: number, x1: number, z1: number, y: number) => b.quad(Q(x0, z0, y), Q(x1, z0, y), Q(x1, z1, y), Q(x0, z1, y), "e9dfc8", Look.Coffer, [0, -1, 0]), a0 = east ? 28 : 30, a1 = east ? 41 : 39;
    b.dim = 0.85; const H = 24;
    side(a0, W + (east ? 6.4 : 5), a0, 30, H); side(W + 5, 30, a0, 30, H); side(W + 5, 39, 30, 39, H); side(30, 39, 30, 43, H); side(30, 43, 45, 43, H, WARM); side(45, 43, 45, OUT, H, WARM);
    if (!east) { side(39, W + 5, 39, 30, H); side(39, 30, 45, 30, H); }
    lid(a0, W + 4.5, east ? 45 : 39, 30, H); lid(W + 4.5, 30, 30, 39, H);
    { const cx = 37.5, cz = 36.5, r = 6.4, sq = (a: number): [number, number] => { const c = Math.cos(a), s = Math.sin(a), k = 1 / Math.max(Math.abs(c) / 7.5, Math.abs(s) / 6.5); return [c * k, s * k]; }; // a dome of its own
      b.sheet(64, 1, (u, v) => { const a = u * Math.PI * 2, p = sq(a); return Q(cx + p[0] + (Math.cos(a) * r - p[0]) * v, cz + p[1] + (Math.sin(a) * r - p[1]) * v, H + v * 2); }, "c3a25c", Look.Mosaic, [40, 3]);
      b.sheet(48, 1, (u, v) => Q(cx + Math.cos(u * 6.2832) * r, cz + Math.sin(u * 6.2832) * r, H + 2 + 6 * v), PALE, Look.Plain, [40, 6]); b.sheet(48, 8, (u, v) => Q(cx + Math.cos(u * 6.2832) * r * Math.cos(v * 1.5708), cz + Math.sin(u * 6.2832) * r * Math.cos(v * 1.5708), H + 8 + 7 * Math.sin(v * 1.5708)), "b99749", Look.Mosaic, [40, 10]);
      for (let i = 0; i < 8; i++) { const a = i * 0.7854; b.sheet(1, 1, (u, v) => Q(cx + Math.cos(a - 0.13 + 0.26 * u) * (r - 0.1), cz + Math.sin(a - 0.13 + 0.26 * u) * (r - 0.1), H + 3 + 4 * v), "ffffff", Look.Sky); } }
    altar(b, (u, w, y) => Q(37.5 + u, 43 + w, y), 0, 3.4, 1.35); altar(b, (u, w, y) => Q(a0 - w, 24.4 + u, y), 0, 3, 1);
    b.dim = 1; if (!east) continue;
    // The aisle.
    const A: Flat = (u, w, y) => Q(u, OUT + w, y); b.dim = 0.9;
    pierced(b, A, 45, END, H, [[57, 4.2, 11], [79.5, 4.2, 11], [102, 4.2, 11]], CREAM, Look.Marble, 1.6);
    pierced(b, (u, w, y) => Q(u, AISLE - w, y), 41, END, H, [[57, 6.5, 17], [79.5, 6.5, 17], [102, 6.5, 17]], CREAM, Look.Marble, 0); { const q = Q(41, W + 5, 0), e = Q(41, AISLE, 0); b.quad([q[0], 0, q[2]], [e[0], 0, e[2]], [e[0], H, e[2]], [q[0], H, q[2]], CREAM, Look.Marble); }
    b.sheet(14, 12, (u, v) => { const x = 45 + (END - 45) * v; return Q(x, AISLE + (OUT - AISLE) * u, H + Math.sin(u * Math.PI) * 3.2); }, "e9dfc8", Look.Coffer, [13, END - 45]); side(END, AISLE - 0.1, END, OUT, H + 3.4);
    b.sheet(14, 1, (u, v) => Q(45, AISLE + (OUT - AISLE) * u, H + Math.sin(u * Math.PI) * 3.2 * v), PALE);
    for (const x of [45.7, 68.2, 90.7]) { // red marble columns carry an arch across the aisle at every pier
      for (const z of [AISLE + 0.95, OUT - 0.95]) for (const e of [-1.5, 1.5]) { const q = Q(x + e, z, 0); b.column(q[0], q[2], 0.3, 13.2, 0.62, "a4624e", PALE, true, 16); }
      for (const z0 of [AISLE, OUT - 2]) b.box(Math.min(qx * (x - 2.4), qx * (x + 2.4)), 13.2, Math.min(qz * z0, qz * (z0 + 2)), Math.max(qx * (x - 2.4), qx * (x + 2.4)), 14.6, Math.max(qz * z0, qz * (z0 + 2)), PALE, Look.Marble);
      const c = (AISLE + OUT) / 2, r = 3.1; for (const e of [-2.2, 2.2]) { b.sheet(14, 1, (u, v) => { const y = 14.6 + Math.sin(u * Math.PI) * r; return Q(x + e, c - Math.cos(u * Math.PI) * r, y + (H + 3 - y) * v); }, PALE, Look.Marble, [6, 4]); for (const s of [0, 1]) b.quad(Q(x + e, s ? c + r : AISLE, 14.6), Q(x + e, s ? OUT : c - r, 14.6), Q(x + e, s ? OUT : c - r, H + 3), Q(x + e, s ? c + r : AISLE, H + 3), PALE, Look.Marble); }
      b.sheet(14, 1, (u, v) => Q(x - 2.2 + 4.4 * v, c - Math.cos(u * Math.PI) * r, 14.6 + Math.sin(u * Math.PI) * r), "e9dfc8", Look.Coffer, [10, 4.4]);
      if (x > 60) { block(b, A, x - 2, x + 2, 0, 3.2, 1.6, GREY); niche(b, A, x, 3.4, 7.4, 1.9, 3.8); } // popes' tombs
    }
    [57, 79.5, 102].forEach((x, i) => { // chapels off the aisle; the Pietà is in the first on the right
      const deep = i === 2 ? 16 : 12, C: Flat = (u, w, y) => Q(x + u, OUT + 1.6 + w, y), far: Flat = (u, w, y) => Q(x + u, OUT + 1.6 + deep + w, y); b.dim = 0.75;
      for (const s of [-1, 1]) { b.quad(C(s * 4.2, 0, 0), C(s * 6.5, 0, 0), C(s * 6.5, 0, 17), C(s * 4.2, 0, 17), WARM, Look.Marble); b.quad(C(s * 6.5, 0, 0), C(s * 6.5, deep, 0), C(s * 6.5, deep, 17), C(s * 6.5, 0, 17), WARM, Look.Marble); line(b, C, s * 4.2, 0, s * 6.5, 0); line(b, C, s * 6.5, 0, s * 6.5, deep); }
      b.quad(C(-6.5, deep, 0), C(6.5, deep, 0), C(6.5, deep, 17), C(-6.5, deep, 17), WARM, Look.Marble); line(b, C, -6.5, deep, 6.5, deep); b.sheet(14, 1, (u, v) => C(-Math.cos(u * Math.PI) * 6.5, deep * v, 17 + Math.sin(u * Math.PI) * 4), "c3a25c", Look.Mosaic, [15, deep]); for (const w of [0, deep]) b.sheet(14, 1, (u, v) => C(-Math.cos(u * Math.PI) * 6.5, w, 17 + Math.sin(u * Math.PI) * 4 * v), WARM, Look.Marble);
      if (i === 2 && qz === -1) pieta(b, far, C); else altar(b, far, 0, 5, 1.2); b.dim = 1;
    });
    b.dim = 1;
  }
}
/** Michelangelo's Pietà: Mary, seated, with her dead son across her lap. */
function pieta(b: Build, far: Flat, C: Flat): void {
  block(b, far, -5.6, 5.6, 1.2, 12, 0.2, "8a6a4c", Look.Marble); block(b, far, -0.3, 0.3, 4.4, 11.4, 0.45, "b59a6a"); block(b, far, -2.6, 2.6, 8.6, 9.2, 0.45, "b59a6a"); block(b, far, -1.7, 1.7, 0, 1.7, 3.9, "9a8f7c", Look.Marble); b.dim = 1.15; const M = "efe9dc", at = (u: number, w: number, y: number) => far(u, w, y);
  const o = far(0, 0, 0), t = far(0, -1, 0), f: D = [Math.sign(Math.round(t[0] - o[0])), Math.sign(Math.round(t[2] - o[2]))], L = (u: number, w: number, y: number, a: number, h: number, c: number, tilt = 0, nod = 0) => b.lump(at(u, w, y), a, h, c, f, M, Look.Plain, -tilt * (far(1, 0, 0)[0] > o[0] ? 1 : -1) * (f[1] || 1), nod);
  // Her robe spreads into a broad base, deep in folds.
  b.sheet(44, 10, (i, v) => { const a = i * 6.2832, k = 1 - v, fold = 1 + (0.09 * Math.sin(a * 9 + v * 3) + 0.05 * Math.sin(a * 5 - v * 5)) * (0.35 + k), r = 0.7 + 0.34 * k ** 0.8; return at(Math.cos(a) * r * fold * 1.05, -2.75 + Math.sin(a) * r * fold * 0.78, 1.7 + 0.9 * v); }, M, Look.Plain); L(0, -2.8, 2.6, 0.76, 0.17, 0.58);
  L(0, -2.5, 3.1, 0.31, 0.5, 0.23); L(0, -2.52, 3.38, 0.38, 0.27, 0.23); L(0.01, -2.62, 3.78, 0.115, 0.155, 0.13, 0, 0.2); L(0, -2.54, 3.8, 0.17, 0.21, 0.17, 0, 0.2); L(0, -2.45, 3.6, 0.27, 0.3, 0.19);
  L(-0.4, -2.65, 3.2, 0.11, 0.3, 0.13, 0.35); L(-0.5, -2.88, 3.0, 0.1, 0.1, 0.25); L(0.42, -2.6, 3.2, 0.1, 0.28, 0.12, -0.4); L(0.66, -2.8, 2.98, 0.2, 0.055, 0.07, 0.15); L(0.88, -2.9, 3.0, 0.09, 0.03, 0.055, 0.2); // her left hand, open
  // Her son: head back at her right arm, body sinking across her knees, legs hanging.
  L(-0.44, -3.1, 3.0, 0.2, 0.36, 0.19, 0.95); L(-0.6, -3.08, 3.12, 0.17, 0.2, 0.2, 0.9); L(-0.08, -3.14, 2.82, 0.17, 0.34, 0.17, 1.4); L(0.16, -3.14, 2.8, 0.18, 0.19, 0.18); L(-0.9, -3.04, 3.34, 0.11, 0.155, 0.125, 0.85); L(-0.77, -3.06, 3.23, 0.07, 0.12, 0.07, 0.8);
  L(0.42, -3.24, 2.82, 0.12, 0.33, 0.13, 1.45); L(0.42, -3.04, 2.87, 0.115, 0.33, 0.12, 1.5); L(0.76, -3.27, 2.5, 0.085, 0.36, 0.1, 0.18); L(0.8, -3.08, 2.55, 0.085, 0.36, 0.1, 0.25); L(0.84, -3.36, 2.14, 0.06, 0.07, 0.15); L(0.9, -3.18, 2.19, 0.06, 0.07, 0.15); L(-0.52, -3.33, 2.78, 0.065, 0.24, 0.07, 0.05); L(-0.5, -3.37, 2.4, 0.052, 0.22, 0.06, -0.1); L(-0.47, -3.39, 2.15, 0.05, 0.085, 0.035);
  // Wrapped from the shoulders to the shins in a linen shroud, though Michelangelo carved only a loincloth.
  { const way = [[-0.7, -3.08, 3.17, 0.2], [-0.45, -3.12, 3.02, 0.25], [-0.08, -3.15, 2.84, 0.225], [0.18, -3.15, 2.82, 0.225], [0.5, -3.14, 2.87, 0.215], [0.76, -3.17, 2.76, 0.2], [0.8, -3.19, 2.5, 0.185], [0.84, -3.24, 2.2, 0.2]]; b.sheet(20, 28, (u, v) => { const g = Math.min(way.length - 1.001, v * (way.length - 1)), i = Math.floor(g), t = (1 - Math.cos((g - i) * Math.PI)) / 2, A = way[i], B = way[i + 1], q = A.map((x, k) => x + (B[k] - x) * (k === 3 ? t : g - i)), a = u * 6.2832, r = (q[3] + 0.035) * (1 + 0.05 * Math.sin(v * 46 + a * 1.5)), D = [B[0] - A[0], B[2] - A[2]], l = Math.hypot(D[0], D[1]) || 1; return at(q[0] - (D[1] / l) * Math.sin(a) * r, q[1] + Math.cos(a) * r, q[2] + (D[0] / l) * Math.sin(a) * r); }, M, Look.Plain); }
  b.dim = 1; line(b, C, -6.5, 8.6, 6.5, 8.6); for (let i = -6; i <= 6; i++) { const q = C(i, 8.4, 0); b.turned(q[0], q[2], [[0.09, 0], [0.16, 0.3], [0.08, 0.6], [0.1, 0.9]], PALE, Look.Marble, 8); } block(b, (u, w, y) => C(u, 8.6 + w, y), -6.4, 6.4, 0.9, 1.05, 0.35, PALE);
}
function doors(b: Build): void {
  const P: Flat = (u, w, y) => [END + w, y, u]; b.quad(P(-W, 0, 0), P(W, 0, 0), P(W, 0, TOP), P(-W, 0, TOP), CREAM, Look.Marble); b.sheet(18, 1, (u, v) => P(-Math.cos(u * Math.PI) * W * v, 0, TOP + Math.sin(u * Math.PI) * RISE * v), CREAM, Look.Marble); beam(b, P, -W, W); line(b, P, -W, 0, W, 0);
  for (const [u, h, y] of [[0, 2, 7.6], [-7.4, 1.5, 6.4], [7.4, 1.5, 6.4]]) { block(b, P, u - h - 0.6, u + h + 0.6, 0, y + 0.8, 0.35, PALE); b.quad(P(u - h, -0.4, 0), P(u + h, -0.4, 0), P(u + h, -0.4, y), P(u - h, -0.4, y), u ? "5b4a30" : "cfd6da", u ? Look.Bronze : Look.Glow); if (!u) for (const s of [-1, 1]) b.quad(P(s * h, -0.4, 0), P(s * (h + 0.2), -2.3, 0), P(s * (h + 0.2), -2.3, y), P(s * h, -0.4, y), BRONZE, Look.Bronze); }
  for (const u of [-7.4, 0, 7.4]) { block(b, P, u - 2, u + 2, 14.4, 22.6, 0.3, PALE); b.quad(P(u - 1.5, -0.34, 15), P(u + 1.5, -0.34, 15), P(u + 1.5, -0.34, 22), P(u - 1.5, -0.34, 22), "ffffff", Look.Sky); } b.sheet(14, 1, (u, v) => P(-Math.cos(u * Math.PI) * 4.4 * v, -0.1, 34.6 + Math.sin(u * Math.PI) * 5.2 * v), "ffffff", Look.Sky); for (const u of [-3.6, 3.6]) pilaster(b, P, u, 1.1); for (const u of [-11.3, 11.3]) pilaster(b, P, u, 1);
  for (const s of [-1, 1]) { const x = 108, z = s * 10.9; b.turned(x, z, [[0.5, 0], [0.3, 0.3], [0.28, 0.9], [1.05, 1.35], [1.1, 1.5], [0.9, 1.45], [0, 1.3]], "c99a4e", Look.Marble); b.post(x, z, 1.1); for (const e of [-0.95, 0.95]) b.statue(x + e, z + s * 0.3, 0.4, 2.1); }
}

/** Bernini's bronze canopy over the papal altar, and the lamps around Peter's grave. */
function canopy(b: Build): void {
  const C = 4.7, dark = "4b371d", lit = "b5852f"; b.box(-6.6, 0, -6.6, 6.6, 0.18, 6.6, PALE, Look.Marble); b.box(-2.2, 0.18, -2.1, 1.2, 1.5, 2.1, "ded6c6", Look.Marble); b.box(-2.4, 1.5, -2.3, 1.4, 1.65, 2.3, "efe9dc", Look.Marble); b.wall(-2.6, -2.6, 1.6, -2.6); b.wall(1.6, -2.6, 1.6, 2.6); b.wall(1.6, 2.6, -2.6, 2.6); b.wall(-2.6, 2.6, -2.6, -2.6); for (const z of [-1.7, -1, 1, 1.7, 0]) b.turned(-0.4, z, [[0.13, 1.65], [0.04, 1.8], [0.05, z ? 2.5 : 2.9], [0, z ? 2.6 : 3.1]], GOLD, Look.Gold, 6);
  for (const x of [-C, C]) for (const z of [-C, C]) {
    b.box(x - 1.2, 0, z - 1.2, x + 1.2, 2.6, z + 1.2, "d9d0bf", Look.Marble); b.post(x, z, 1.55); b.box(x - 0.6, 1.1, z - 1.24, x + 0.6, 2.2, z + 1.24, GOLD, Look.Gold); b.box(x - 1.24, 1.1, z - 0.6, x + 1.24, 2.2, z + 0.6, GOLD, Look.Gold);
    b.turned(x, z, [[1.05, 2.6], [1.05, 2.9], [0.8, 3.2], [0.95, 3.5], [0.75, 3.8]], lit, Look.Gold, 16); const y0 = 3.8, y1 = 14.6, wind = (v: number): [number, number] => { const a = v * Math.PI * 2 * 3.1 + (x > 0 ? 0 : Math.PI), k = 0.36 * Math.min(1, v * 8, (1 - v) * 8); return [x + Math.cos(a) * k, z + Math.sin(a) * k * (z > 0 ? 1 : -1)]; };
    b.sheet(16, 72, (u, v) => { const [cx, cz] = wind(v), a = u * 6.2832, r = 0.6 - 0.1 * v; return [cx + Math.cos(a) * r, y0 + (y1 - y0) * v, cz + Math.sin(a) * r]; }, (u, v) => ( Math.abs(v - 0.31) < 0.012 || Math.abs(v - 0.65) < 0.012 ? lit : dark), Look.Bronze, [4, 11]);
    b.turned(x, z, [[0.55, 14.6], [0.85, 15], [0.7, 15.4], [0.95, 15.9], [1.05, 16.1]], lit, Look.Gold, 12); b.box(x - 1.15, 16.1, z - 1.15, x + 1.15, 18.1, z + 1.15, dark, Look.Bronze); b.box(x - 1.35, 18.1, z - 1.35, x + 1.35, 18.5, z + 1.35, lit, Look.Gold); b.statue(x, z, 18.5, 3.2, "b5852f", Look.Gold);
    b.sheet(3, 18, (u, v) => { const k = v < 0.5 ? 1 - 0.3 * Math.sin(v * Math.PI) - 0.1 * v : 0.65 * (1 - (v - 0.5) * 2) + 0.12, y = 18.5 + 6.6 * (v < 0.6 ? v * 0.75 : 0.45 + (v - 0.6) * 1.375), w = (u - 0.5) * 0.9; return [x * k + w * Math.sign(z), y, z * k - w * Math.sign(x)]; }, lit, Look.Gold, [1, 9]);
  }
  for (const s of [-1, 1]) for (const f of [0, 1]) { // valances with tassels between the columns
    const V = (u: number, y: number, o = 0): V => (f ? [u, y, s * (C + 0.7 + o)] : [s * (C + 0.7 + o), y, u]); b.quad(V(-3.6, 17.6), V(3.6, 17.6), V(3.6, 18.2), V(-3.6, 18.2), lit, Look.Gold); for (let i = 0; i < 5; i++) { const u = -3.6 + i * 1.44; b.sheet(8, 1, (a, v) => V(u + 1.44 * a, 17.6 - (1 + 0.55 * Math.sqrt(Math.max(0, 1 - (2 * a - 1) ** 2))) * v, 0.02), i % 2 ? dark : "5d4522", Look.Bronze); b.quad(V(u + 0.45, 16.5, 0.05), V(u + 0.99, 16.5, 0.05), V(u + 0.99, 17.3, 0.05), V(u + 0.45, 17.3, 0.05), lit, Look.Gold); }
  }
  b.quad([-5.4, 18.1, -5.4], [5.4, 18.1, -5.4], [5.4, 18.1, 5.4], [-5.4, 18.1, 5.4], "6b5a34", Look.Gold, [0, -1, 0]); b.turned(0, 0, [[1.3, 24.6], [1.1, 25.2], [0.5, 25.5]], lit, Look.Gold, 12); b.turned(0, 0, [[0.1, 25.4], [0.62, 25.7], [0.8, 26.2], [0.62, 26.75], [0.1, 27]], GOLD, Look.Gold, 14); b.box(-0.1, 27, -0.1, 0.1, 28.74, 0.1, GOLD, Look.Gold); b.box(-0.1, 27.9, -0.55, 0.1, 28.1, 0.55, GOLD, Look.Gold);
  // The Confession: a sunken court before the grave, with a railing and lamps that always burn.
  const x0 = 7.2, x1 = 15.6, z = 4.6, y = -3.2, down: V[] = [[x0, y, -z], [x1, y, -z], [x1, y, z], [x0, y, z]]; b.quad(down[0], down[1], down[2], down[3], "a88458", Look.Marble, [0, 1, 0]); for (let i = 0; i < 4; i++) { const a = down[i], c = down[(i + 1) % 4]; b.quad(a, c, [c[0], 0, c[2]], [a[0], 0, a[2]], i === 3 ? "b98a3a" : "a56f52", i === 3 ? Look.Gold : Look.Marble); }
  for (let i = 0; i < 9; i++) b.box(x1 - i * 0.4 - 0.4, y, -2, x1 - i * 0.4, y + 3.2 - i * 0.35, 2, PALE, Look.Marble);
  const rail = (ax: number, az: number, cx: number, cz: number) => { const n = Math.round(Math.hypot(cx - ax, cz - az) / 0.45); b.wall(ax, az, cx, cz); for (let i = 0; i <= n; i++) { const x = ax + ((cx - ax) * i) / n, q = az + ((cz - az) * i) / n; b.turned(x, q, [[0.1, 0], [0.16, 0.35], [0.07, 0.65], [0.1, 0.9]], "e6dfd0", Look.Marble, 6); if (i % 2 === 0) { b.turned(x, q, [[0.03, 1.05], [0.05, 1.4], [0.13, 1.5], [0.1, 1.6]], GOLD, Look.Gold, 6); b.turned(x, q, [[0.05, 1.6], [0.035, 1.72], [0, 1.8]], "ffd890", Look.Glow, 5); } } b.box(Math.min(ax, cx) - 0.2, 0.9, Math.min(az, cz) - 0.2, Math.max(ax, cx) + 0.2, 1.06, Math.max(az, cz) + 0.2, "e6dfd0", Look.Marble); };
  rail(x0 + 0.2, -z - 0.3, x1 + 0.3, -z - 0.3); rail(x1 + 0.3, -z - 0.3, x1 + 0.3, z + 0.3); rail(x0 + 0.2, z + 0.3, x1 + 0.3, z + 0.3); b.wall(x0, -z - 0.3, x0, z + 0.3);
}
/** The Chair of Peter at the far end: four bronze doctors of the church, the throne, and the dove in its window of gold light. */
function chair(b: Build): void {
  const P: Flat = (u, w, y) => [-70.7 - w, y, -u], X = 2.6; block(b, P, -6, 6, 0, 0.5, 9, PALE); block(b, P, -3, 3, 0.5, 1.9, 7, "ded6c6"); line(b, P, -6, -9.2, 6, -9.2); for (const s of [-1, 1]) { block(b, P, s * 4.4 - 1.5, s * 4.4 + 1.5, 0.5, 4.4, X + 2.2, s > 0 ? RED : GREEN); for (const w of [-1.6, -3.7]) { const q = P(s * (w < -3 ? 4.2 : 4.9), w, 0); b.statue(q[0], q[2], 4.4, w < -3 ? 5.3 : 5.5, "4a3a22", Look.Bronze, [1, 0]); } }
  { const B: Flat = (u, w, y) => P(u, w - 1.6, y); block(b, B, -1.5, 1.5, 6.6, 8, 1.8, BRONZE, Look.Bronze); block(b, B, -1.6, 1.6, 7.7, 8.1, 1.9, GOLD, Look.Gold); block(b, B, -1.5, 1.5, 8.1, 11.6, 0.35, BRONZE, Look.Bronze); block(b, B, -1.1, 1.1, 8.6, 11.1, 0.42, GOLD, Look.Gold); for (const s of [-1.45, 1.45]) { block(b, B, s - 0.16, s + 0.16, 5, 9.6, 1.8, "7a5a28", Look.Gold); const q = B(s * 0.9, -0.2, 0); b.statue(q[0], q[2], 11.6, 1.5, GOLD, Look.Gold); } }
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 2.2 + (i % 5) * 0.75, q = P(Math.cos(a) * r * 1.25, -0.9 - (i % 3) * 0.35, 0); b.sheet(8, 5, (u, v) => [q[0] + Math.cos(u * 6.2832) * Math.cos((v - 0.5) * 3.1416) * 0.75, 6 + (i % 7) * 0.45 + Math.sin((v - 0.5) * 3.1416) * 0.55, q[2] + Math.sin(u * 6.2832) * Math.cos((v - 0.5) * 3.1416) * 0.9], "c9a65a", Look.Gold); }
  const cy = 17.2; for (let i = 0; i < 48; i++) { const a = (i / 48) * 6.2832, h = 0.055, L = i % 3 === 0 ? 7 : i % 3 === 1 ? 5.6 : 6.3, p = (t: number, r: number): V => P(Math.cos(t) * r * 0.88, -1.15 - (r > 4 ? 0 : 0.2), cy + Math.sin(t) * r); b.quad(p(a - h, 2.7), p(a + h, 2.7), p(a + h * 0.3, L), p(a - h * 0.3, L), "e0b04a", Look.Gold); }
  b.sheet(28, 3, (u, v) => { const a = u * 6.2832; return P(Math.cos(a) * 2.1 * v, -1.5, cy + Math.sin(a) * 2.7 * v); }, (_u, v) => (v < 0.4 ? "fff0b8" : v < 0.8 ? "ffcf62" : "e89a2c"), Look.Glow); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; b.quad(P(Math.cos(a - 0.02) * 0.7, -1.55, cy + Math.sin(a - 0.02) * 0.9), P(Math.cos(a + 0.02) * 0.7, -1.55, cy + Math.sin(a + 0.02) * 0.9), P(Math.cos(a + 0.012) * 2.1, -1.55, cy + Math.sin(a + 0.012) * 2.7), P(Math.cos(a - 0.012) * 2.1, -1.55, cy + Math.sin(a - 0.012) * 2.7), "8a5a1c", Look.Gold); }
  b.sheet(28, 1, (u, v) => { const a = u * 6.2832, k = 1 + 0.12 * v; return P(Math.cos(a) * 2.1 * k, -1.6, cy + Math.sin(a) * 2.7 * k); }, GOLD, Look.Gold); for (const [u0, y0, u1, y1, u2, y2] of [[0, 0.25, -0.85, 0.5, -0.12, -0.15], [0, 0.25, 0.85, 0.5, 0.12, -0.15], [-0.13, 0.3, 0.13, 0.3, 0, -0.6]]) b.quad(P(u0, -1.7, cy + y0), P(u1, -1.7, cy + y1), P(u2, -1.7, cy + y2), P(u2, -1.7, cy + y2), "7a5320", Look.Bronze);
}
/** The old bronze Saint Peter, seated by the pier on the right, one foot worn smooth by hands. */
function peter(b: Build): void {
  const x = 26.4, z = -10.6; b.box(x - 1, 0, z - 0.9, x + 1, 1.5, z + 0.9, "c9b48a", Look.Marble, true); b.box(x - 0.7, 1.5, z - 0.8, x + 0.7, 2.5, z + 0.1, "e6dfd0", Look.Marble); b.box(x - 0.7, 2.5, z - 0.8, x + 0.7, 4, z - 0.6, "e6dfd0", Look.Marble); for (const s of [-1, 1]) b.box(x + s * 0.62 - 0.1, 2.5, z - 0.8, x + s * 0.62 + 0.1, 3.1, z, "e6dfd0", Look.Marble);
  const o = (dx: number, y: number, dz: number, a: number, h: number, c: number) => b.sheet(12, 7, (u, v) => [x + dx + Math.cos(u * 6.2832) * Math.cos((v - 0.5) * 3.1416) * a, y + Math.sin((v - 0.5) * 3.1416) * h, z + dz + Math.sin(u * 6.2832) * Math.cos((v - 0.5) * 3.1416) * c], "3a3226", Look.Bronze); o(0, 3, -0.3, 0.38, 0.65, 0.28); o(0, 3.78, -0.25, 0.16, 0.2, 0.17); o(-0.18, 2.55, 0.05, 0.2, 0.18, 0.45); o(0.18, 2.55, 0.05, 0.2, 0.18, 0.45); o(-0.18, 2, 0.4, 0.17, 0.55, 0.16); o(0.18, 2, 0.4, 0.17, 0.55, 0.16); o(0.2, 1.56, 0.72, 0.1, 0.08, 0.25); o(-0.2, 1.56, 0.6, 0.1, 0.08, 0.22); o(-0.4, 3.25, 0.05, 0.1, 0.32, 0.12); o(-0.36, 3.6, 0.15, 0.07, 0.16, 0.07);
  b.sheet(20, 1, (u, v) => [x + Math.cos(u * 6.2832) * 0.3, 4, z - 0.3 + Math.sin(u * 6.2832) * (0.24 + 0.06 * v)], GOLD, Look.Gold);
}

export const PETER: Plan = {
  id: "peter", name: "Inside St. Peter's", lat: 41.9021665, lon: 12.453379, turn: 0,
  about: `<p>Built from published measurements: 186 metres long, a nave vault 45.5 metres up, a dome 41.5 metres wide that rises to 117 metres inside, Bernini's canopy at 28.7 metres. The Latin around the dome and along the nave is the real text. The great order of pilasters, the chapels, statues and marble patterns were drawn by eye and simplified, and paintings and mosaics appear only as colour. The stairs to the dome and the grottoes are not included.</p>`,
  out: { lat: 41.90219, lon: 12.45535, heading: 270 }, start: { x: 108.5, z: 0, to: [0, 0] }, exit: { x: 114.6, z: 0, r: 2.2 },
  open: [{ at: [0, 60.8, 20.6], r: 2.6, face: [0, 0, -1] }, { at: [14.6, 60.8, 14.6], r: 2.6, face: [-1, 0, -1] }, { at: [-14.6, 60.8, 14.6], r: 2.6, face: [1, 0, -1] }, { at: [0, 100, 0], r: 11, face: [0, -1, 0] }, { at: [115, 36.5, 0], r: 4.6, face: [-1, -0.25, 0] }, { at: [68, 42.5, 10], r: 3.4, face: [0, -0.8, -1] }, { at: [68, 42.5, -10], r: 3.4, face: [0, -0.8, 1] }, { at: [-62, 26, 0], r: 6, face: [1, -0.3, 0] }],
  lamps: [[-62, 16, 0, 1.6], [0, 13, 0, 0.7], [11, 2.5, 0, 0.5], [40, 22, 0, 0.9], [68, 22, 0, 0.9], [96, 22, 0, 0.9], [-36, 22, 0, 0.8], [0, 22, 42, 0.9], [0, 22, -42, 0.9], [102, 6, -41, 0.7]], glow: [0.52, 0.2],
  words: ["TV ES PETRVS ET SVPER HANC PETRAM AEDIFICABO ECCLESIAM MEAM ET TIBI DABO CLAVES REGNI CAELORVM ", "QVODCVMQVE LIGAVERIS SVPER TERRAM ERIT LIGATVM ET IN COELIS ET QVODCVMQVE SOLVERIS SVPER TERRAM ERIT SOLVTVM ET IN COELIS ", "EGO ROGAVI PRO TE O PETRE VT NON DEFICIAT FIDES TVA ET TV ALIQVANDO CONVERSVS CONFIRMA FRATRES TVOS "],
  // Large panels of coloured marble between pale bands; a disc of porphyry inside the doors.
  floor: `vec3 pale=vein(vec3(.56,.53,.47),vP),gry=vein(vec3(.33,.34,.34),vP),red=vein(vec3(.36,.19,.14),vP),yel=vein(vec3(.55,.40,.21),vP); vec2 g=m/vec2(7.5,6.2); g.y+=.5; vec2 i=floor(g),q=(g-i-.5)*vec2(7.5,6.2),a=abs(q); float k=mod(i.x+i.y,2.),r=length(q),e=min(3.75-a.x,3.1-a.y);
    vec3 f=mix(pale,k<.5?gry:yel,edge(e-.45,px)); f=mix(f,pale,edge(e-.75,px)); f=mix(f,k<.5?red:gry,1.-edge(r-1.5,px)); f=mix(f,k<.5?yel:pale,1.-edge(r-.95,px)); float d=a.x/3.+a.y/2.3; if(k>.5) f=mix(f,red,edge(d-.98,px*.4)*(1.-edge(d-1.06,px*.4)));
    float p=length(m-vec2(104.,0.)); if(p<2.6) f=mix(mix(vein(vec3(.25,.07,.065),vP),pale,edge(p-1.3,px)),gry,edge(p-2.2,px)); return mix(f,vec3(.46,.40,.33),smoothstep(.6,2.6,px));`,
  stops: [
    { name: "The nave", note: "The largest church in the world: 186 metres from the doors to the far end", at: [106.5, 0], to: [0, 0], pitch: 7 },
    { name: "Porphyry disc", note: "Charlemagne knelt on this red stone in the old church to be crowned emperor, on Christmas Day 800", at: [107.4, 1.2], to: [104, 0], pitch: -24 },
    { name: "Michelangelo's Pietà", note: "Mary with her dead son, carved from one block when Michelangelo was 24. The only work he signed", at: [102, -38.3], to: [102, -44], pitch: 11 },
    { name: "Bronze Saint Peter", note: "Pilgrims have touched his right foot for centuries, and worn it smooth", at: [27.6, -6.4], to: [26.4, -10.6], pitch: 8 },
    { name: "Bernini's canopy", note: "Bronze on four twisted columns, almost 29 metres tall, over the altar where only the pope says Mass", at: [30, 1.4], to: [0, 0], pitch: 20 },
    { name: "Under Michelangelo's dome", note: "41.5 metres wide, 117 metres up to the lantern. The letters around its foot are about 2 metres tall", at: [17.5, -9], to: [0, 3], pitch: 66 },
    { name: "Peter's grave", note: "The sunken court before the altar. Lamps burn around it day and night", at: [18.6, 0], to: [8, 0], pitch: -8 },
    { name: "Chair of Peter", note: "Bernini set the old wooden throne inside bronze, under a dove in a window of gold light", at: [-44, 0], to: [-70, 0], pitch: 15 },
  ],
  build,
};
