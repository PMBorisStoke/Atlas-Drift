import { Front } from "./fronts";
import { linear, type V } from "./sculpt";
import type { Floor, Stop } from "./fronts3";

/** Angkor Wat, Suryavarman II's temple of about 1113 to 1150, facing west. Galleries, stairs and towers stand where the map draws them; 65 m to the top of the middle tower and
 *  the sizes of the three rings are published. By eye: mouldings, number of pillars and windows, heights of the corner towers, and the reliefs, which are only hinted at.
 *  u runs south, w west, from the middle of the central tower; y counts from the grass. */
const STONE = "928b7c", DARK = "736d60", LIGHT = "a8a08f", LICHEN = "5f5b50", K = "1d1b18", PAVE = "8a8375";
type Way = [number, number, number, number];
/** Distances of the gallery walks from the middle: west, south, east, north. */
const OUTER: Way = [114.4, 84.5, 88, 87.4], SECOND: Way = [65, 46.5, 50, 50], BAKAN: Way = [25.5, 25, 24.5, 26];
const COURT = 1.6, WALK = 3.2, TERRACE = 11, TOP = 23;
const ends = (D: Way, q: number): [number, number] => [-D[(q + 3) % 4], D[(q + 1) % 4]];
/** From the sight of one side to the plan seen from the west. */
const plan = (q: number, u: number, w: number): [number, number] => (q === 0 ? [u, w] : q === 1 ? [w, -u] : q === 2 ? [-u, -w] : [-w, u]);

function quad(f: Front, p: [number, number, number][], n: [number, number, number], c: V): void {
  const o = f.at(0, 0, 0), q = f.at(...n), N: V = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], v = p.map((a) => { const s = f.at(...a); return f.sink.v(s[0], s[1], s[2], N, 2, c[0], c[1], c[2]); });
  const [a, b, d] = p.slice(0, 3).map((x) => f.at(...x)), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
  const face = (e[1] * g[2] - e[2] * g[1]) * N[0] + (e[2] * g[0] - e[0] * g[2]) * N[1] + (e[0] * g[1] - e[1] * g[0]) * N[2];
  for (let i = 1; i + 1 < v.length; i++) if (face > 0) f.sink.idx.push(v[0], v[i], v[i + 1]); else f.sink.idx.push(v[0], v[i + 1], v[i]);
}
/** A corbelled stone roof, carved like tiles, over a walk from u0 to u1; `half` leans it against the wall on the inner side. */
function vault(f: Front, u0: number, u1: number, w0: number, w1: number, y: number, rise: number, half = false, crest = true): void {
  const n = half ? 4 : 8, at = (i: number): [number, number] => { const t = i / n; return half ? [w0 + (w1 - w0) * t, y + rise * Math.cos((t * Math.PI) / 2) ** 0.8] : [w0 + (w1 - w0) * t, y + rise * Math.sin(Math.PI * t) ** 0.72]; };
  const k = Math.max(1, Math.round((u1 - u0) / 0.8)), A = linear(DARK), B = linear("6a6558");
  for (let j = 0; j < k; j++) { const a = u0 + ((u1 - u0) * j) / k, b = u0 + ((u1 - u0) * (j + 1)) / k; for (let i = 0; i < n; i++) { const [p, h] = at(i), [q, g] = at(i + 1), l = Math.hypot(q - p, g - h) || 1; quad(f, [[a, h, p], [b, h, p], [b, g, q], [a, g, q]], [0, (q - p) / l, -(g - h) / l], j % 2 ? A : B); } }
  f.block(u0, u1, y - 0.35, y + 0.05, w0 - 0.15, w1 + 0.25, STONE);
  if (crest && !half) { const m = (w0 + w1) / 2; f.block(u0, u1, y + rise - 0.1, y + rise + 0.2, m - 0.2, m + 0.2, STONE); const z = Math.round((u1 - u0) / 0.9); for (let i = 0; i < z; i++) { const u = u0 + ((i + 0.5) * (u1 - u0)) / z; for (const s of [1, -1]) quad(f, [[u - 0.2, y + rise + 0.2, m], [u + 0.2, y + rise + 0.2, m], [u, y + rise + 0.85, m]], [0, 0, s], linear(STONE)); } }
}
/** Steps of a moulded platform, widest at the foot and the brim. */
function plinth(f: Front, u0: number, u1: number, w: number, y0: number, y1: number, steps: number, lean: number): void {
  for (let i = 0; i < steps; i++) { const h = (y1 - y0) / steps, a = y0 + i * h, o = lean * (1 - i / steps); for (const [s, t, d, c] of [[0, 0.2, 0.35, LIGHT], [0.2, 0.42, 0.12, STONE], [0.42, 0.58, 0.3, DARK], [0.58, 0.8, 0.1, STONE], [0.8, 1, 0.4, LIGHT]] as [number, number, number, string][]) f.block(u0 - o - d, u1 + o + d, a + h * s, a + h * t, w - 3, w + o + d, c); }
}
function stairs(f: Front, u: number, half: number, w0: number, y0: number, w1: number, y1: number): void {
  const n = Math.max(2, Math.round((y1 - y0) / 0.3)); for (let i = 0; i < n; i++) { const y = y0 + ((y1 - y0) * (i + 1)) / n, w = w0 + ((w1 - w0) * (i + 1)) / n; f.block(u - half, u + half, y - (y1 - y0) / n, y, w1 - 0.5, w + (w0 - w1) / n, i % 2 ? STONE : PAVE); }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const y = y0 + ((y1 - y0) * (i + 1)) / 4, w = w0 + ((w1 - w0) * i) / 4; f.block(u + s * half - (s < 0 ? 0.9 : 0), u + s * half + (s > 0 ? 0.9 : 0), y0 - 0.2, y + 0.1, w1 - 0.5, w + 0.3, LIGHT); }
}
/** A window barred with turned stone posts. */
function barred(f: Front, u: number, y: number, wide: number, high: number, w: number, blind = false): void {
  f.flat(u - wide / 2 - 0.3, u + wide / 2 + 0.3, y - 0.3, y + high + 0.3, w + 0.03, LIGHT); f.flat(u - wide / 2, u + wide / 2, y, y + high, w + 0.05, blind ? DARK : K);
  const n = Math.round(wide / 0.34); for (let i = 0; i < n; i++) { const x = u + ((i + 0.5) / n - 0.5) * wide; f.body(x, w + 0.06, [[0.1, y], [0.13, y + high * 0.2], [0.09, y + high * 0.5], [0.13, y + high * 0.8], [0.1, y + high]], STONE, 5); }
}
/** The flame-edged gable over a porch. */
function pediment(f: Front, u: number, y: number, half: number, rise: number, w: number): void {
  const shape = (k: number): [number, number][] => [[u - half * k, y], [u + half * k, y], [u + half * k * 0.92, y + rise * k * 0.3], [u + half * k * 0.62, y + rise * k * 0.55], [u + half * k * 0.3, y + rise * k * 0.78], [u, y + rise * k], [u - half * k * 0.3, y + rise * k * 0.78], [u - half * k * 0.62, y + rise * k * 0.55], [u - half * k * 0.92, y + rise * k * 0.3]];
  f.tri(shape(1), w, LIGHT); f.tri(shape(0.8), w + 0.05, DARK); f.tri(shape(0.66), w + 0.1, STONE); f.side(2).tri(shape(1).map(([a, b]) => [-a, b]), -w + 0.3, STONE);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const p = shape(1)[2 + i], x = u + s * (p[0] - u); f.tri([[x - 0.25, p[1] - 0.1], [x + 0.25, p[1] - 0.1], [x + s * 0.12, p[1] + 0.6]], w + 0.02, LIGHT); }
}
/** A cross-shaped hall with a way through both ways, porches and gables on all sides. */
function hall(F: Front, u: number, w: number, r: number, y: number, h: number, gap = 1.1): void {
  const o = F.at(u, 0, w), g = new Front(F.sink, o[0], o[1], o[2], F.turn), e = y + h * 0.5, door = Math.min(3.1, h * 0.42), out = r * 1.55, arm = r * 0.66;
  for (let q = 0; q < 4; q++) {
    const s = g.side(q); s.block(gap, r, y, e, gap, r, STONE); // one corner of the core
    for (const d of [-1, 1]) { s.block(d < 0 ? -arm : gap, d < 0 ? -gap : arm, y, e - h * 0.08, r - 0.05, out, STONE); s.column(d * (gap + 0.22), out + 0.1, y, y + door, 0.14, LIGHT, 7); s.block(d * arm - 0.22, d * arm + 0.22, y, e - h * 0.08, out - 0.1, out + 0.14, LIGHT); }
    s.block(-gap, gap, y + door, e, gap, r, DARK); s.block(-gap, gap, y + door, e - h * 0.08, r, out, STONE); s.block(-gap - 0.5, gap + 0.5, y + door, y + door + 0.55, out - 0.1, out + 0.2, LIGHT);
    pediment(s, 0, e - h * 0.1, arm * 1.15, h * 0.42, out + 0.12); pediment(s, 0, e, r * 0.95, h * 0.5, r + 0.1);
    vault(s.side(1), -out, -r * 0.4, -arm, arm, e - h * 0.08, h * 0.26, false, false); vault(s.side(1), -r, 0, -r * 0.9, r * 0.9, e, h * 0.36, false, false);
  }
  g.block(-r, r, e - 0.3, e, -r, r, DARK);
}
/** A tower like a closed lotus: a chamber with porches, then nine storeys edged with leaves that draw together to a bud. `cut` leaves off the fallen top. */
function lotus(F: Front, u: number, w: number, r: number, y0: number, y1: number, cut = 1): void {
  const o = F.at(u, 0, w), g = new Front(F.sink, o[0], o[1], o[2], F.turn), H = y1 - y0, base = y0 + H * 0.27, n = 9, wide = (t: number): number => Math.sqrt(Math.max(0.02, 1 - t ** 1.75 * 0.975));
  // Plan of a square with corners stepped in twice.
  const body = (k: number, a: number, b: number, c: string): void => { for (const [x, z] of [[1, 0.56], [0.86, 0.86 * 0.9], [0.56, 1]]) g.block(-k * x, k * x, a, b, -k * z, k * z, c); };
  body(r * 1.08, y0, y0 + H * 0.02, LIGHT); body(r, y0 + H * 0.02, base, STONE); body(r * 1.1, base - H * 0.025, base, LIGHT);
  for (let q = 0; q < 4; q++) { const s = g.side(q), a = r * 0.5, d = r * 1.35; s.block(-a, a, y0, y0 + H * 0.15, r * 0.9, d, STONE); s.hole(0, a * 0.95, y0 + 0.1, y0 + H * 0.105, d + 0.03, [LIGHT, DARK, K], 0.02, 0.16); pediment(s, 0, y0 + H * 0.125, a * 1.25, H * 0.1, d + 0.06); pediment(s, 0, y0 + H * 0.17, a * 1.45, H * 0.14, r * 1.06); vault(s.side(1), -d, -r * 0.85, -a, a, y0 + H * 0.15, H * 0.05, false, false); }
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n; if (t1 > cut) break;
    const a = base + H * 0.64 * t0 ** 0.94, b = base + H * 0.64 * t1 ** 0.94, k = r * 0.97 * wide(t0), h = b - a;
    body(k * 0.93, a, a + h * 0.62, i % 2 ? STONE : DARK); body(k * 1.02, a + h * 0.62, b, LIGHT); body(k * 0.97, a + h * 0.72, a + h * 0.84, LICHEN);
    // Upright leaves along each ledge.
    const c = linear(LIGHT), e = linear(STONE); for (let q = 0; q < 4; q++) { const s = g.side(q); for (const [x, z, m] of [[0, 1.02, 0.25], [-0.36, 1.02, 0.17], [0.36, 1.02, 0.17], [-0.72, 0.88, 0.16], [0.72, 0.88, 0.16], [-0.93, 0.72, 0.13], [0.93, 0.72, 0.13]]) { const v = k * z * wide(t1) / wide(t0), l = k * m, up = h * (x ? 0.66 : 0.85); for (const d of [0.02, -0.14]) quad(s, [[x * k - l, b, v + d], [x * k + l, b, v + d], [x * k + l * 0.7, b + up * 0.55, v + d], [x * k, b + up, v + d], [x * k - l * 0.7, b + up * 0.55, v + d]], [0, 0, d > 0 ? 1 : -1], d > 0 ? c : e); } }
  }
  if (cut < 1) return;
  const k = r * 0.97 * wide(1), b = base + H * 0.64; g.body(0, 0, [[k, b], [k * 1.35, b + H * 0.02], [k * 1.2, b + H * 0.035], [k * 0.75, b + H * 0.04], [k * 1, b + H * 0.05], [k * 0.7, b + H * 0.062], [k * 0.4, b + H * 0.072], [0, b + H * 0.09]], LIGHT, 12);
}
/** A walk between two halls. kind 0: pillars outside and a carved wall behind them; 1: barred windows on both sides. */
function walk(f: Front, D: number, a: number, b: number, y: number, kind: 0 | 1): void {
  if (b - a < 1) return;
  if (!kind) {
    const n = Math.max(2, Math.round((b - a) / 2.35)); f.block(a, b, y, y + 4.4, D - 2.9, D - 2.1, STONE);
    f.flat(a, b, y + 0.9, y + 3.5, D - 2.08, LIGHT); for (const h of [0.9, 1.75, 2.6, 3.45]) f.flat(a, b, y + h, y + h + 0.07, D - 2.05, DARK);
    for (let i = 0; i <= n; i++) { const u = a + ((b - a) * i) / n; for (const [o, h] of [[1.7, 3.9], [4.5, 2.7]]) { f.block(u - 0.24, u + 0.24, y, y + h, D + o - 0.24, D + o + 0.24, STONE); f.block(u - 0.33, u + 0.33, y, y + 0.3, D + o - 0.33, D + o + 0.33, LIGHT); f.block(u - 0.34, u + 0.34, y + h - 0.3, y + h, D + o - 0.34, D + o + 0.34, LIGHT); } f.block(u - 0.15, u + 0.15, y + 2.5, y + 2.8, D + 1.7, D + 4.5, STONE); }
    f.block(a, b, y + 3.9, y + 4.5, D + 1.42, D + 1.98, STONE); f.block(a, b, y + 2.7, y + 3.15, D + 4.22, D + 4.78, STONE);
    vault(f, a, b, D + 1.8, D + 5.1, y + 3.2, 1.2, true); vault(f, a, b, D - 3.1, D + 2.2, y + 4.7, 2.5);
    const back = f.side(2), m = Math.round((b - a) / 5.2); for (let i = 0; i < m; i++) barred(back, -(a + ((i + 0.5) * (b - a)) / m), y + 1.3, 1.7, 1.9, -D + 2.9, true);
  } else {
    const h = 3.1, n = Math.max(1, Math.round((b - a) / 4.2)); for (const s of [0, 2]) { const g = f.side(s), e = s ? -1 : 1, w = s ? -D + 1.9 : D + 1.9, p = e > 0 ? a : -b, q = e > 0 ? b : -a; g.block(p, q, y, y + h, w - 0.7, w, STONE); g.block(p, q, y, y + 0.5, w, w + 0.15, LIGHT); for (let i = 0; i < n; i++) barred(g, p + ((i + 0.5) * (q - p)) / n, y + 0.9, 1.8, 1.55, w); }
    vault(f, a, b, D - 2.2, D + 2.2, y + h + 0.3, 2.5);
  }
}
/** Halls along each side: where they stand from the middle of it, and how large. */
const GATES: [Way, number, 0 | 1, (q: number) => [number, number, number][]][] = [
  [OUTER, WALK, 0, (q) => [[0, 4.4, 9.5], ...(q === 0 ? [[-23.7, 3.6, 8.4], [23.7, 3.6, 8.4]] as [number, number, number][] : [])]],
  [SECOND, TERRACE, 1, (q) => [[0, 3.4, 7.6], ...(q === 0 ? [[-23.7, 3, 7], [23.7, 3, 7]] as [number, number, number][] : [])]],
  [BAKAN, TOP, 1, () => [[0, 3, 8]]],
];
const CORNER = [5, 5.6, 5.9]; // half the width kept free of walks at the corners
const spans = (D: Way, q: number, halls: [number, number, number][], corner: number): [number, number][] => { const [lo, hi] = ends(D, q), cuts = halls.map(([u, r]) => [u - r * 1.5, u + r * 1.5]).sort((a, b) => a[0] - b[0]), out: [number, number][] = []; let from = lo + corner; for (const [a, b] of cuts) { out.push([from, a]); from = b; } out.push([from, hi - corner]); return out; };
const BASIN: [number, number][] = [[-17.7, -5.6], [5.6, 17.7]], LIBRARY: [number, number, number, number, number][] = [[-70, 89.5, 7.6, COURT, 1.6], [67, 89.5, 7.6, COURT, 1.6], [-14.9, 48.4, 4.8, TERRACE, 1.2], [14.2, 48.4, 4.8, TERRACE, 1.2]];
function library(F: Front, u: number, w: number, r: number, y: number, up: number): void {
  const o = F.at(u, 0, w), g = new Front(F.sink, o[0], o[1], o[2], F.turn + 90), L = r * 1.25; // long from west to east
  for (let q = 0; q < 4; q++) plinth(g.side(q), q % 2 ? -r * 0.62 : -L, q % 2 ? r * 0.62 : L, q % 2 ? L : r * 0.62, y, y + up, 1, 0.5);
  for (const s of [0, 2]) { const f = g.side(s); f.block(-L * 0.72, L * 0.72, y + up, y + up + r * 0.52, 0, r * 0.36, STONE); for (const x of [-0.45, -0.22, 0.22, 0.45]) barred(f, x * L, y + up + 0.7, L * 0.16, r * 0.24, r * 0.36); const p = f.side(1); p.block(-r * 0.24, r * 0.24, y + up, y + up + r * 0.42, L * 0.7, L * 0.95, STONE); p.hole(0, r * 0.3, y + up, y + up + r * 0.36, L * 0.95 + 0.03, [LIGHT, DARK, K], 0.02, 0.16); pediment(p, 0, y + up + r * 0.42, r * 0.34, r * 0.34, L * 0.95 + 0.06); stairs(p, 0, r * 0.2, L + up * 1.4, y, L, y + up); vault(f, -L * 0.72, L * 0.72, r * 0.3, r * 0.62, y + up + r * 0.34, r * 0.14, true); }
  vault(g, -L * 0.95, L * 0.95, -r * 0.34, r * 0.34, y + up + r * 0.55, r * 0.3);
}
export function angkor(f: Front): void {
  // Ground inside the first ring, a little above the grass outside, and the paved terrace of the second.
  f.block(-OUTER[3], OUTER[1], -1, COURT, -OUTER[2], OUTER[0], "77804f"); f.block(-SECOND[3], SECOND[1], COURT, TERRACE - 0.01, -SECOND[2], SECOND[0], PAVE); f.block(-BAKAN[3] - 3, BAKAN[1] + 3, TERRACE, TOP, -BAKAN[2] - 3, BAKAN[0] + 3, PAVE);
  for (const [D, y, kind, halls] of GATES) for (let q = 0; q < 4; q++) {
    const s = f.side(q), [lo, hi] = ends(D, q), i = y === WALK ? 0 : y === TERRACE ? 1 : 2, h = halls(q);
    if (i === 0) plinth(s, lo - 5, hi + 5, D[q] + 5.2, 0, WALK, 1, 0.8), s.block(lo, hi, COURT - 1, WALK, D[q] - 3.6, D[q] + 3, LIGHT);
    if (i === 1) plinth(s, lo - 2.4, hi + 2.4, D[q] + 2.6, COURT, TERRACE, 2, 1.6);
    if (i === 2) plinth(s, lo - 3.2, hi + 3.2, D[q] + 3.2, TERRACE, TOP, 3, 3.9);
    for (const [a, b] of spans(D, q, h, CORNER[i])) walk(s, D[q], a, b, y, kind);
    for (const [u, r, t] of h) hall(s, u, D[q], r, y, t);
    // The corner at the right-hand end.
    if (i === 0) hall(s, hi, D[q], 3.5, y, 9.5); else lotus(s, hi, D[q], i === 1 ? 4.5 : 4.9, y, i === 1 ? 31 : 47, i === 1 ? 0.5 : 1);
  }
  // The middle: covered ways in the shape of a cross, and the great tower over them.
  for (let q = 0; q < 4; q++) { const s = f.side(q), g = f.side(q + 1); for (const e of [-1, 1]) for (let i = 0; i < 3; i++) s.block(e * 1.9 - 0.3, e * 1.9 + 0.3, TOP, TOP + 3.4, 12 + i * 3.4, 12.6 + i * 3.4, STONE); vault(g, -BAKAN[q] + 3, -8, -2.6, 2.6, TOP + 3.7, 2.4); }
  lotus(f, 0, 0, 8.4, TOP, 65);
  for (let q = 0; q < 4; q++) { const s = f.side(q), [lo, hi] = ends(BAKAN, q); for (const u of [lo, 0, hi]) stairs(s, u, 1.9, BAKAN[q] + (q ? 8.6 : 10.6), TERRACE, BAKAN[q] + 3.4, TOP); stairs(s, 0, 2.6, OUTER[q] + 9.4, 0, OUTER[q] + 5.4, WALK); if (q) { stairs(s, 0, 2.2, SECOND[q] + 11.5, COURT, SECOND[q] + 3, TERRACE); stairs(s.side(2), 0, 2.2, -OUTER[q] + 7.8, COURT, -OUTER[q] + 3.6, WALK); } }
  // The cloister of the cross: three covered ways up to the second ring, one across them, and four sunken basins between.
  for (const u of [-23.7, 0, 23.7]) { f.block(u - 5.4, u + 5.4, COURT - 0.5, WALK, 66, 112, LIGHT); stairs(f, u, 2.6, 78, WALK, 68, TERRACE); }
  f.block(-29, 29, COURT - 0.5, WALK, 84, 95, LIGHT); for (const [a, b] of BASIN) for (const [c, d] of [[70, 84], [95, 110]]) f.block(a, b, COURT, COURT + 0.05, c, d, PAVE);
  for (const u of [-23.7, 0, 23.7]) { const g = f.side(1); // along w: u' = -w
    for (const [a, b] of [[-109, -94], [-85, -79]]) { const n = Math.round((b - a) / 2.5); for (let i = 0; i <= n; i++) { const x = a + ((b - a) * i) / n; for (const e of [-1, 1]) for (const [o, h] of [[1.9, 4.2], [4.4, 2.9]]) { g.block(x - 0.25, x + 0.25, WALK, WALK + h, u + e * o - 0.25, u + e * o + 0.25, STONE); g.block(x - 0.35, x + 0.35, WALK + h - 0.3, WALK + h, u + e * o - 0.35, u + e * o + 0.35, LIGHT); } } vault(g, a - 1, b + 1, u - 2.4, u + 2.4, WALK + 4.5, 2.6); vault(g, a - 1, b + 1, u + 2.1, u + 5, WALK + 3.2, 1.2, true); vault(g.side(2), -b - 1, -a + 1, -u + 2.1, -u + 5, WALK + 3.2, 1.2, true); }
    hall(f, u, 89.5, 3.6, WALK, 9); }
  for (const [a, b] of [[-18.2, -5.5], [5.5, 18.2]]) { const n = 5; for (let i = 0; i <= n; i++) { const x = a + ((b - a) * i) / n; for (const o of [-1.9, 1.9]) f.block(x - 0.25, x + 0.25, WALK, WALK + 4.2, 89.5 + o - 0.25, 89.5 + o + 0.25, STONE); } vault(f, a, b, 87.1, 91.9, WALK + 4.5, 2.6); }
  for (const e of [-1, 1]) { const g = f.side(e > 0 ? 1 : 3), D = 29; for (const [a, b] of [[69, 84], [95, 111]]) { const p = e > 0 ? -b : a, q = e > 0 ? -a : b; g.block(p, q, COURT, WALK + 4.2, D - 0.5, D + 0.3, STONE); const n = Math.round((q - p) / 4); for (let i = 0; i < n; i++) barred(g, p + ((i + 0.5) * (q - p)) / n, WALK + 1, 1.9, 1.8, D + 0.3, true); } }
  for (const l of LIBRARY) library(f, ...l);
  // The terrace of honour before the west door.
  f.block(-10.5, 10.5, 0, 2, 149, 157.5, LIGHT); f.block(-4.6, 4.6, 0, 2, 123.8, 175, STONE); for (const [a, b, c, d] of [[-10.5, 10.5, 149, 157.5], [-4.6, 4.6, 157.5, 175], [-4.6, 4.6, 124, 149]]) { f.block(a - 0.3, b + 0.3, 1.7, 2, c, d + 0.3, LIGHT); for (const u of [a + 0.3, b - 0.3]) f.block(u - 0.16, u + 0.16, 2.35, 2.65, c, d, DARK); }
  stairs(f, 0, 3.4, 178.6, 0, 175.3, 2); stairs(f, 0, 2.6, OUTER[0] + 8.4, 2, OUTER[0] + 5.4, WALK);
}
/** The covered gate in the outer wall, 235 m long, with three towers whose tops have fallen. Only the middle is a way through, as the doors for elephants at both ends are. */
export function angkorGate(f: Front): void {
  f.block(-116, 116, -1, 0.9, -5.6, 5.6, LIGHT);
  for (const [a, b] of [[-110, -35.5], [-24.5, -7.5], [7.5, 24.5], [35.5, 110]]) { const n = Math.round((b - a) / 2.5); f.block(a, b, 0.9, 5.1, -2.6, -1.9, STONE); const back = f.side(2), m = Math.round((b - a) / 5); for (let i = 0; i < m; i++) barred(back, -(a + ((i + 0.5) * (b - a)) / m), 2, 1.9, 1.8, 2.6); for (let i = 0; i <= n; i++) { const u = a + ((b - a) * i) / n; for (const [o, h] of [[1.8, 4], [4.4, 2.8]]) { f.block(u - 0.25, u + 0.25, 0.9, 0.9 + h, o - 0.25, o + 0.25, STONE); f.block(u - 0.34, u + 0.34, 0.6 + h, 0.9 + h, o - 0.34, o + 0.34, LIGHT); } } vault(f, a, b, 1.9, 5, 4.1, 1.2, true); vault(f, a, b, -2.9, 2.3, 5.5, 2.5); }
  for (const u of [-30, 0, 30]) { const o = f.at(u, 0, 0), g = new Front(f.sink, o[0], o[1], o[2], f.turn); hall(g, 0, 0, u ? 4 : 4.8, 0.9, u ? 9 : 10.5); lotus(g, 0, 0, u ? 3.4 : 4.2, u ? 7.4 : 8.4, u ? 26 : 30, u ? 0.5 : 0.62); for (const s of [0, 2]) stairs(g.side(s), 0, 2.4, u ? 8.4 : 9.6, 0, u ? 6.2 : 7.4, 0.9); }
  for (const e of [-1, 1]) { hall(f, e * 113, 0, 3.6, 0.9, 9.5, 1.6); for (const s of [0, 2]) { const g = f.side(s); f.block(e * 113 - 2, e * 113 + 2, -1, 0.9, 0, 0.1, LIGHT); quad(g, [[(s ? -e : e) * 113 - 2, 0, 9], [(s ? -e : e) * 113 + 2, 0, 9], [(s ? -e : e) * 113 + 2, 0.9, 5.5], [(s ? -e : e) * 113 - 2, 0.9, 5.5]], [0, 0.97, 0.25], linear(PAVE)); } }
}
export const angkorBook = (f: Front): void => { const g = f.side(3); library(g.side(1), 0, 0, 14, 0, 1.7); };

const corners = (q: number, u: number, w: number, r: number, top: number, gap = 1.1): Stop[] => { const m = (r + gap) / 2, k = (r - gap) / 2, out: Stop[] = []; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const [x, z] of [[a * m, b * m], [a * (gap + (r * 0.66 - gap) / 2), b * r * 1.27], [a * r * 1.27, b * (gap + (r * 0.66 - gap) / 2)]]) { const p = plan(q, u + x, w + z), h = Math.abs(x) === m && Math.abs(z) === m ? k : Math.max(0.3, (r * 0.66 - gap) / 2); out.push([p[0] - 0.01, p[1], p[0] + 0.01, p[1], h, top]); } return out; };
const wallOf = (q: number, a: number, b: number, w: number, half: number, top: number): Stop => [...plan(q, a, w), ...plan(q, b, w), half, top] as Stop;
/** An edge too high to step up, left open where stairs climb it. */
const edge = (q: number, a: number, b: number, w: number, top: number, gaps: [number, number][]): Stop[] => { const out: Stop[] = []; let from = a; for (const [u, h] of [...gaps].sort((x, y) => x[0] - y[0])) { out.push(wallOf(q, from, u - h, w, 0.15, top)); from = u + h; } out.push(wallOf(q, from, b, w, 0.15, top)); return out.filter((s) => Math.hypot(s[2] - s[0], s[3] - s[1]) > 0.5); };
export const ANGKOR_STOPS = (): Stop[] => {
  const out: Stop[] = [];
  for (const [D, y, kind, halls] of GATES) for (let q = 0; q < 4; q++) {
    const i = y === WALK ? 0 : y === TERRACE ? 1 : 2, [lo, hi] = ends(D, q), h = halls(q);
    for (const [a, b] of spans(D, q, h, CORNER[i])) if (!kind) { out.push(wallOf(q, a, b, D[q] - 2.5, 0.4, y + 6)); } else out.push(wallOf(q, a, b, D[q] + 1.55, 0.36, y + 5), wallOf(q, a, b, D[q] - 1.55, 0.36, y + 5));
    for (const [u, r] of h) out.push(...corners(q, u, D[q], r, y + 7));
    if (i === 0) { out.push(...corners(q, hi, D[q], 3.5, y + 7), ...edge(q, lo - 5, hi + 5, D[q] + 5.6, WALK - 0.4, [[0, 2.6]]), ...edge(q, lo, hi, D[q] - 3.6, WALK - 0.4, q ? [[0, 2.2]] : [[0, 5.4], [-23.7, 5.4], [23.7, 5.4]])); }
    else { const p = plan(q, hi, D[q]), r = i === 1 ? 3.6 : 4.4; out.push([p[0] - 0.01, p[1], p[0] + 0.01, p[1], r, y + 20]); }
    if (i === 1) out.push(...edge(q, lo - 2.4, hi + 2.4, D[q] + 3, TERRACE - 0.4, q ? [[0, 2.2]] : [[0, 2.6], [-23.7, 2.6], [23.7, 2.6]]));
    if (i === 2) out.push(...edge(q, lo - 3.4, hi + 3.4, D[q] + 3.6, TOP - 0.4, [[lo, 1.9], [0, 1.9], [hi, 1.9]]), ...edge(q, lo - 7, hi + 7, D[q] + 7.2, TERRACE + 3.4, [[lo, 2], [0, 2], [hi, 2]]));
  }
  out.push([-0.01, 0, 0.01, 0, 8.6, 60]);
  for (const e of [-1, 1]) for (const [a, b] of [[69, 84], [95, 111]]) out.push([e * 28.9, a, e * 28.9, b, 0.4, WALK + 5]);
  for (const u of [-23.7, 0, 23.7]) out.push(...corners(0, u, 89.5, 3.6, WALK + 6));
  for (const [u, w, r, y, up] of LIBRARY) out.push([u, w - r * 0.75, u, w + r * 0.75, r * 0.36, y + up + 5]);
  return out;
};
const ramp = (q: number, u: number, half: number, w0: number, y0: number, w1: number, y1: number): Floor => { const a = plan(q, u - half, w0), b = plan(q, u + half, w1), lo = (i: 0 | 1): number => Math.min(a[i], b[i]), hi = (i: 0 | 1): number => Math.max(a[i], b[i]), cross = q % 2, s = a[cross ? 0 : 1] < b[cross ? 0 : 1]; return [lo(0), hi(0), lo(1), hi(1), s ? y0 : y1, s ? y1 : y0, cross] as Floor; };
export const ANGKOR_FLOORS: Floor[] = [
  [-OUTER[3], OUTER[1], -OUTER[2], OUTER[0], COURT, COURT], [-SECOND[3] - 3, SECOND[1] + 3, -SECOND[2] - 3, SECOND[0] + 3, TERRACE, TERRACE], [-BAKAN[3] - 3.43, BAKAN[1] + 3.43, -BAKAN[2] - 3.43, BAKAN[0] + 3.43, TOP, TOP],
  [-OUTER[3] - 5.6, OUTER[1] + 5.6, OUTER[0] - 3.6, OUTER[0] + 5.6, WALK, WALK], [-OUTER[3] - 5.6, OUTER[1] + 5.6, -OUTER[2] - 5.6, -OUTER[2] + 3.6, WALK, WALK], [OUTER[1] - 3.6, OUTER[1] + 5.6, -OUTER[2], OUTER[0], WALK, WALK], [-OUTER[3] - 5.6, -OUTER[3] + 3.6, -OUTER[2], OUTER[0], WALK, WALK],
  ...[-23.7, 0, 23.7].flatMap((u): Floor[] => [[u - 5.4, u + 5.4, 66, 112, WALK, WALK], ramp(0, u, 2.6, 78, WALK, 68, TERRACE)]), [-29, 29, 84, 95, WALK, WALK],
  ...[0, 1, 2, 3].flatMap((q): Floor[] => { const [lo, hi] = ends(BAKAN, q); return [...[lo, 0, hi].map((u) => ramp(q, u, 1.9, BAKAN[q] + (q ? 8.6 : 10.6), TERRACE, BAKAN[q] + 3.4, TOP)), ...(q ? [ramp(q, 0, 2.6, OUTER[q] + 9.4, 0, OUTER[q] + 5.4, WALK), ramp(q, 0, 2.2, SECOND[q] + 11.5, COURT, SECOND[q] + 3, TERRACE), ramp(q, 0, 2.2, OUTER[q] - 7.8, COURT, OUTER[q] - 3.6, WALK)] : [])]; }),
  [-10.5, 10.5, 149, 157.5, 2, 2], [-4.6, 4.6, 121, 175.3, 2, 2], ramp(0, 0, 3.4, 178.6, 0, 175.3, 2), ramp(0, 0, 2.6, OUTER[0] + 8.4, 2, OUTER[0] + 5.4, WALK),
];
export const GATE_STOPS = (): Stop[] => [...[[-110, -35.5], [-24.5, -7.5], [7.5, 24.5], [35.5, 110]].map(([a, b]): Stop => [a, -2.25, b, -2.25, 0.4, 6]), ...[-30, 0, 30].flatMap((u) => corners(0, u, 0, u ? 4 : 4.8, 8)), ...[-113, 113].flatMap((u) => corners(0, u, 0, 3.6, 8, 1.6))];
export const GATE_FLOORS: Floor[] = [[-116, 116, -5.6, 5.6, 0.9, 0.9], ...[-30, 0, 30].flatMap((u) => [0, 2].map((q) => ramp(q, q ? -u : u, 2.4, u ? 8.4 : 9.6, 0, 5.4, 0.9))), ...[-113, 113].flatMap((u) => [0, 2].map((q) => ramp(q, q ? -u : u, 2, 9, 0, 5.4, 0.9)))];
export const BOOK_STOPS = (): Stop[] => [[0, -10.5, 0, 10.5, 5, 9]];
