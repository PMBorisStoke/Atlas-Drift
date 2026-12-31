import { ball, brick3, engrave, limb, skin, type Put } from "./carve";
import type { Front } from "./fronts";
import type { Stop } from "./fronts3";
import { face, king, queen, type P2 } from "./nile";
import { Part, Site, type Art } from "./ptolemy";
import { linear, type Sink, type V } from "./sculpt";

/** Abu Simbel: the two temples Ramesses II cut into the rock, moved up the bank in 1968 and covered again with a hill.
 *  Fronts, plans and carvings: Lepsius, Denkmaeler III, plates 185 to 192. The hill's outline and the heights of the rooms are a guess. */
const ROCK = linear("c0935f"), LIT = linear("cda270"), DIM = linear("a47c50"), HILL = linear("b48d62"), ROOM = linear("d3a873"), FLOOR = linear("a98a66");
const shade = (c: V, k: number): V => [c[0] * k, c[1] * k, c[2] * k];
const rnd = (i: number, j = 0): number => { const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return v - Math.floor(v); };
/** A block whose front leans back by `lean` for each metre up. */
function lean(p: Part, u0: number, u1: number, y0: number, y1: number, w: number, deep: number, k: number, c: V): void {
  const m = p.s.m; if (!m) return; const a = w - y0 * k, b = w - y1 * k, z = w - deep, P = (u: number, y: number, W: number): V => [u, y, W];
  face(m, p.put, [P(u0, y0, a), P(u1, y0, a), P(u1, y1, b), P(u0, y1, b)], c, 2); face(m, p.put, [P(u1, y0, a), P(u1, y0, z), P(u1, y1, z), P(u1, y1, b)], c, 2); face(m, p.put, [P(u0, y0, z), P(u0, y0, a), P(u0, y1, b), P(u0, y1, z)], c, 2);
  face(m, p.put, [P(u0, y1, b), P(u1, y1, b), P(u1, y1, z), P(u0, y1, z)], c, 2); face(m, p.put, [P(u0, y0, z), P(u1, y0, z), P(u1, y0, a), P(u0, y0, a)], c, 2);
}
/** Art on a front leaning by `k`; `box` cuts it out of the drawing. */
const on = (p: Part, name: string, u0: number, u1: number, y0: number, y1: number, w: number, k: number, box?: [number, number, number, number]): void => { if (p.s.m) engrave(p.s.m, p.put, name, [y1, y0].map((y) => [u0, u1].map((u): V => [u, y, w - y * k + 0.04])), box); };
/** A broken lump of rock with flat faces. */
function lump(m: Sink, put: Put, o: V, r: V, c: V, seed: number): void { const n = 7, k = 4; skin(m, put, Array.from({ length: k + 1 }, (_, i) => { const t = (i / k - 0.5) * Math.PI; return Array.from({ length: n }, (_, j): V => { const a = (j / n) * Math.PI * 2 + seed, e = 0.78 + rnd(i * 7 + j, seed) * 0.5, x = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.55, z = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.55, f = Math.cos(t) ** 0.4; return [o[0] + f * x * r[0] * e, o[1] + Math.sin(t) * r[1] * (0.85 + rnd(i, seed) * 0.2), o[2] + f * z * r[2] * e]; }); }), c, (i, j) => 0.86 + rnd(i, j + seed) * 0.16); }
/** The hill behind and beside a front: half as wide as `R`, `D` deep, `H` high, with its cliff in the plane of the front around an opening. */
function hill(p: Part, R: number, D: number, H: number, half: number, top: number, w: number): void {
  const N = 26, K = 9, lean = 0.12, bump = (a: number, t: number) => 1 + 0.045 * Math.sin(a * 7 + t * 5) + 0.03 * Math.sin(a * 13.7 - t * 9);
  const y = (t: number) => H * Math.sin((t * Math.PI) / 2), k = (t: number) => Math.max(0, Math.cos((t * Math.PI) / 2)) ** 0.75;
  for (let i = 0; i <= N; i += 2) { const q = (j: number): P2 => { const a = (j / N) * Math.PI; return [Math.cos(a) * R * bump(a, 0), w - Math.sin(a) * D * bump(a, 0)]; }; if (i < N) p.stop(q(i), q(i + 2), 0.3, 60); }
  for (const s of [-1, 1]) p.stop([s * half, w], [s * R, w], 0.4, 60);
  const m = p.s.m; if (!m) return;
  skin(m, p.put, Array.from({ length: K + 1 }, (_, i) => { const t = i / K, Y = i ? y(t) : -5; return Array.from({ length: N + 1 }, (_, j): V => { const a = (j / N) * Math.PI, b = bump(a, t) * k(t), s = Math.sin(a); return [Math.cos(a) * R * b, Y, w - Math.max(0, Y) * lean - s * (D * b + 0.1)]; }); }).reverse(), HILL, (i, j) => 0.94 + rnd(i, j) * 0.1, true);
  // The cliff: columns of rock from the ground, or from above the front, to the edge of the hill.
  const edge: P2[] = [-1, 1].flatMap((s) => Array.from({ length: K + 1 }, (_, i): P2 => { const t = (s < 0 ? i : K - i) / K; return [s * R * bump(s > 0 ? 0 : Math.PI, t) * k(t), y(t)]; }));
  const high = (u: number): number => { for (let i = 1; i < edge.length; i++) if (u <= edge[i][0]) { const [a, b] = [edge[i - 1], edge[i]], g = (u - a[0]) / Math.max(1e-6, b[0] - a[0]); return a[1] + (b[1] - a[1]) * g; } return -3; };
  const us = [...new Set([...edge.map((e) => e[0]), -half, half, ...Array.from({ length: 25 }, (_, i) => (i / 12 - 1) * R * 0.97)])].sort((a, b) => a - b), inside = (u: number) => Math.abs(u) <= half + 0.01;
  // The roughness depends only on the place, so that neighbouring strips meet.
  const rows = 9, col = (u: number, foot: number): V[] => Array.from({ length: rows + 1 }, (_, i) => { const h = Math.max(high(u), foot), Y = foot + ((h - foot) * i) / rows, e = Math.min(1, (h - Y) / 4) * (Math.sin(u * 0.31 + Y * 0.12) + Math.sin(u * 0.83 - Y * 0.21 + 2) * 0.7) * 0.8; return [u, Y, w - Math.max(0, Y) * lean + (inside(u) ? -Math.abs(e) - 0.2 : e)]; });
  for (let i = 1; i < us.length; i++) { const f = inside(us[i - 1]) && inside(us[i]) ? top : -4, a = col(us[i - 1], f), b = col(us[i], f); skin(m, p.put, a.map((q, r) => [q, b[r]]), HILL, (r) => 0.92 + rnd(r, 3) * 0.1, true); }
}
const SMITE: Art = ["ab-smite", 0.7, 8.6, 0.829], TEXT: Art = ["ab-text", 0.7, 7.6, 1.84], GODS: Art = ["ab-gods", 0.7, 6.6, 1.271], ROWS: Art = ["ab-pillar", 0.6, 5.6, 0.403], BOAT: Art = ["ab-boat", 0.6, 4.6, 1.942];
/** One of the baboons that greet the rising sun. */
function baboon(m: Sink, put: Put, u: number, y: number, w: number): void { const c = LIT; ball(m, put, [u, y + 0.75, w - 0.1], [0.62, 0.95, 0.55], c, 8, 5); ball(m, put, [u, y + 1.75, w], [0.52, 0.5, 0.5], c, 8, 5); ball(m, put, [u, y + 1.65, w + 0.42], [0.2, 0.2, 0.3], DIM, 6, 4); for (const s of [-1, 1]) { limb(m, put, [[u + s * 0.5, y + 1.25, w + 0.1, 0.17], [u + s * 0.52, y + 0.85, w + 0.5, 0.15], [u + s * 0.42, y + 1.5, w + 0.68, 0.12]], c, 6); limb(m, put, [[u + s * 0.42, y + 0.2, w + 0.1, 0.24], [u + s * 0.42, y + 0.85, w + 0.55, 0.22], [u + s * 0.4, y, w + 0.6, 0.18]], c, 6); } }

function great(s: Site): Site {
  s.mat = 2; const p = s.at([0, 0], 0), m = s.m, B = 19, T = 26.8, k = 0.09, side = (y: number) => B - y * 0.0985, h = 9.2, D = 1.3;
  // The front, 38 m wide and 33 m high, leaning back as a temple gateway does; above the door a niche with the god of the sun.
  if (m) {
    const at = (u: number, y: number): V => [u, y, -y * k], pane = (y0: number, y1: number, hole: number) => { const g = (a: (y: number) => number, b: (y: number) => number) => face(m, p.put, [at(a(y0), y0), at(b(y0), y0), at(b(y1), y1), at(a(y1), y1)], ROCK, 2); if (!hole) g((y) => -side(y), side); else { g((y) => -side(y), () => -hole); g(() => hole, side); } };
    pane(-3, 6.3, D); pane(6.3, 13, 0); pane(13, 21.7, 2.7); pane(21.7, T, 0);
    for (const q of [-1, 1]) { limb(m, p.put, [[q * side(-1), -1, 0.1, 0.36], [q * side(T), T, -T * k, 0.36]], LIT, 8); face(m, p.put, q < 0 ? [[-B - 0.3, -3, -9], [-B - 0.3, -3, 0], [-side(T), T, -T * k], [-side(T), T, -9]] : [[B + 0.3, -3, 0], [B + 0.3, -3, -9], [side(T), T, -9], [side(T), T, -T * k]], DIM, 2); }
    p.box(-2.7, 2.7, 13, 21.7, -4.2, -3.6, DIM); for (const q of [-1, 1]) p.box(q * 2.7, q * 3, 13, 21.7, -3.8, -1.6, DIM); p.box(-2.7, 2.7, 21.7, 22, -3.8, -2, DIM); p.box(-2.7, 2.7, 12.7, 13, -3.8, -1.2, DIM);
    const god: Put = (v) => p.put([v[0], 13 + v[1], v[2] - 2.6]); king(m, god, 7, LIT, "standing", false); ball(m, god, [0, 7.6, 0], [0.9, 0.9, 0.35], LIT, 12, 6);
    on(p, "ab-lintel", -1.9, 1.9, 6.5, 7.7, 0, k, [0.02, 0, 0.98, 1]); on(p, "ab-top", -2.7, 2.7, 9.9, 11, 0, k, [0.1, 0.02, 0.4, 0.5]); on(p, "ab-smite", -5.4, -2.9, 14.6, 19, 0, k, [0.13, 0.17, 0.6, 0.85]); on(p, "ab-smite", 2.9, 5.4, 14.6, 19, 0, k, [0.6, 0.17, 0.13, 0.85]);
    const t = side(T) - 0.5, w = -T * k; on(p, "ab-top", -t + 0.4, t - 0.4, 24.4, 26.3, 0, k, [0.045, 0.665, 0.975, 0.975]);
    p.hollow([-t - 0.5, w], [t + 0.5, w], T, 2.9, LIT); engrave(m, p.put, "ab-top", [[0.8, 0.28], [0.65, 0.12], [0.4, 0.03], [0.14, 0]].map(([a, e]) => [-t, -t / 3, t / 3, t].map((u): V => [u, T + a * 2.9, w + e * 2.9 + 0.05])), [0.02, 0.02, 0.98, 0.5]);
    p.box(-t - 0.6, t + 0.6, T + 2.9, T + 3.5, w - 6, w + 1.1, LIT); p.box(-t, t, T + 3.5, T + 7, w - 6, w - 0.7, ROCK); for (let i = 0; i < 22; i++) if (i !== 1 && i !== 8 && i !== 9) baboon(m, p.put, -t + 0.8 + (i / 21) * (t * 2 - 1.6), T + 3.5, w - 0.1);
  }
  // Ramesses four times, 21 m tall. The second lost its upper half in an earthquake long ago; it lies where it fell.
  for (const q of [-1, 1]) { p.box(q * D, q * B, -3, 2, -0.2, 10, ROCK); p.stop([q * (D + 0.4), 9.6], [q * B, 9.6], 0.4, 40); p.stop([q * (D + 0.35), -1], [q * (D + 0.35), 9.6], 0.35, 40); p.stop([q * B, -1], [q * B, 9.6], 0.4, 40); on(p, "ab-band", q < 0 ? -B + 0.3 : D + 0.3, q < 0 ? -D - 0.3 : B - 0.3, 0.7, 1.55, 10, 0); }
  if (m) for (const [i, u] of [-13.2, -6, 6, 13.2].entries()) {
    const put: Put = (v) => p.put([u + v[0], 2 + v[1], 2.6 + v[2]]), cut = 8.6;
    if (i !== 1) king(m, put, 21.4, LIT, "seated"); else {
      // Heights are not kept by the sink, so the broken one is drawn through a copy that remembers them.
      const high: number[] = [], base = p.put([0, 2, 0])[1], spy: Sink = { v: (x, y, z, n, a, b, c, d) => { const g = m.v(x, y, z, n, a, b, c, d); high[g] = y - base + 0.9 * Math.sin(x * 1.7) * Math.cos(z * 1.3); return g; }, idx: [], carve: m.carve?.bind(m) };
      king(spy, put, 21.4, LIT, "seated"); for (let j = 0; j < spy.idx.length; j += 3) if (Math.max(high[spy.idx[j]], high[spy.idx[j + 1]], high[spy.idx[j + 2]]) < cut) m.idx.push(spy.idx[j], spy.idx[j + 1], spy.idx[j + 2]);
      lump(m, put, [0, cut - 0.9, -1.4], [2.5, 1.2, 1.9], ROCK, 3); lump(m, put, [0.7, cut + 0.2, -3.4], [2, 2.4, 1], DIM, 5); lump(m, put, [-1.3, cut - 0.2, -3], [1.2, 1.4, 1], ROCK, 8);
      for (const [a, y, w, r, g] of [[-7.6, 1, 13.4, 1.9, 0.4], [-4.6, 0.8, 14.6, 1.5, 1.1], [-9.6, 0.6, 15, 1.1, 2], [-6, 0.5, 16.6, 0.9, 0.7]]) lump(m, p.put, [a, y * 0.8, w], [r * 1.15, r * 0.85, r], g > 1 ? ROCK : LIT, Math.round(g * 10));
    }
  }
  for (const [a, w, r] of [[-7.6, 13.4, 2], [-4.6, 14.6, 1.6], [-9.6, 15, 1.2], [-6, 16.6, 1]]) p.stop([a, w], [a + 0.05, w], r, 3);
  // His mother, wives and children stand at his feet.
  if (m) for (const [u, w, a] of [[-17, 6.4, 5.6], [-9.6, 6.4, 6], [-2.5, 6.4, 6], [2.5, 6.4, 6], [9.6, 6.4, 6], [17, 6.4, 5.6], [-13.2, 7.6, 3.6], [-6, 7.6, 3.6], [6, 7.6, 3.6], [13.2, 7.6, 3.6]]) queen(m, (v) => p.put([u + v[0], 2 + v[1], w + v[2]]), a, LIT, a > 5);
  // Inside: a hall of eight pillars with the king before each, a second of four, a cross room, and the shrine where the sun reaches the gods twice a year.
  const E = -5.9, W1 = -23.6, half = 8.1; for (const q of [-1, 1]) {
    p.box(q * D, q * (D + 1.4), 0, 6.4, -0.05, E, ROOM); p.wall(q < 0 ? [-half - 0.9, E + 0.5] : [D, E + 0.5], q < 0 ? [-D, E + 0.5] : [half + 0.9, E + 0.5], 1, h, null, SMITE, ROOM);
    // The side walls, open near the front and back corners to the rooms for the treasure.
    const doors: [number, number][] = q > 0 ? [[-9.6, -11], [-19, -20.4]] : [[-20.4, -21.8]]; let from = E; for (const [a, b] of [...doors, [W1, W1] as [number, number]]) { if (from - a > 0.5) p.wall([q * (half + 0.45), from], [q * (half + 0.45), a], 0.9, h, q < 0 ? GODS : TEXT, q < 0 ? GODS : TEXT, ROOM); if (b < a) p.box(q * half, q * (half + 0.9), 3.4, h, a, b, ROOM); from = b; }
    for (let i = 0; i < 4; i++) { const w = -8.6 - i * 4.1, u = q * 4.3; p.box(u - 0.95, u + 0.95, 0, h, w - 0.95, w + 0.95, ROOM); p.stop([u - 0.5, w], [u + 0.5, w], 0.95, h); p.stop([q * 2.75, w - 0.5], [q * 2.75, w + 0.5], 0.6, 6);
      p.pic("ab-pillar", [u - 0.9, w + 0.98], [u + 0.9, w + 0.98], 0.9, 5.4); p.pic("ab-pillar", [u + 0.9, w - 0.98], [u - 0.9, w - 0.98], 0.9, 5.4); p.pic("ab-pillar", q > 0 ? [u + 0.98, w + 0.9] : [u - 0.98, w - 0.9], q > 0 ? [u + 0.98, w - 0.9] : [u - 0.98, w + 0.9], 0.9, 5.4);
      if (m) king(m, (v) => p.put([q * 3.35 - q * v[2], v[1] + 0.3, w + q * v[0]]), 8.6, LIT, "standing"); }
    p.beam([q * 4.3, E], [q * 4.3, W1], h - 0.9, 0.9, 1.7, ROOM); p.band(q > 0 ? [3.42, W1] : [-3.42, E], q > 0 ? [3.42, E] : [-3.42, W1], h - 0.85, 0.75, "ab-band", 18.7);
  }
  p.box(-D, D, 6.3, 7, -0.6, E, ROOM); p.box(-D, D, 5.6, h, E, E + 1, ROOM); p.box(-half - 1, half + 1, h, h + 0.6, E + 1, W1 - 1, DIM);
  for (const [w0, w1, wide] of [[-9.2, -12.4, 14], [-18, -21.7, 14]]) store(p, 1, w0, w1, wide); store(p, -1, -19.4, -22.8, 11);
  // Second hall.
  const H2 = 7.4, X = 5.9, A = -26.9, Z = -34.9; for (const q of [-1, 1]) { p.wall(q < 0 ? [-half - 1, W1 - 0.5] : [1.2, W1 - 0.5], q < 0 ? [-1.2, W1 - 0.5] : [half + 1, W1 - 0.5], 1, h, null, ROWS, ROOM); p.box(q * 1.2, q * 1.8, 0, H2, W1 - 1, A, ROOM); p.wall(q < 0 ? [-X, A + 0.4] : [1.2, A + 0.4], q < 0 ? [-1.2, A + 0.4] : [X, A + 0.4], 0.8, H2, null, ROWS, ROOM); p.wall([q * (X + 0.4), A + 1], [q * (X + 0.4), -39.9], 0.8, H2, BOAT, BOAT, ROOM);
    p.stop([q * 1.6, W1], [q * 1.6, A], 0.4, h);
    for (const w of [-29.5, -32.4]) { p.box(q * 2.7 - 0.75, q * 2.7 + 0.75, 0, H2, w - 0.75, w + 0.75, ROOM); p.stop([q * 2.7 - 0.2, w], [q * 2.7 + 0.2, w], 0.75, H2); for (const e of [-1, 1]) p.pic("ab-pillar", [q * 2.7 - e * 0.7, w + e * 0.78], [q * 2.7 + e * 0.7, w + e * 0.78], 0.8, 4.3); p.pic("ab-pillar", q > 0 ? [1.92, w - 0.7] : [-1.92, w + 0.7], q > 0 ? [1.92, w + 0.7] : [-1.92, w - 0.7], 0.8, 4.3); }
    // Three doors on to the cross room, and one to the shrine.
    p.wall([q * 1, Z - 0.7], [q * 3, Z - 0.7], 1.4, H2, ROWS, ROWS, ROOM); p.wall([q * 4.2, Z - 0.7], [q * X, Z - 0.7], 1.4, H2, null, null, ROOM); p.box(q * 3, q * 4.2, 3.2, H2, Z, Z - 1.4, ROOM);
    p.wall([q * 0.9, -39.65], [q * (X + 0.5), -39.65], 0.6, H2, ROWS, ROWS, ROOM); p.wall([q * 2.4, -39.6], [q * 2.4, -47.6], 0.8, H2, BOAT, BOAT, ROOM); }
  p.box(-1.2, 1.2, 4.6, h, W1, A, ROOM); p.box(-1, 1, 4, H2, Z, Z - 1.4, ROOM); p.box(-0.9, 0.9, 3.8, H2, -39.3, -40, ROOM); p.box(-X - 0.8, X + 0.8, H2, H2 + 0.6, W1 - 1, -48, DIM); p.wall([-2.8, -47.5], [2.8, -47.5], 0.8, H2, null, null, ROOM);
  // Ptah, Amun, Ramesses himself and Re-Horakhty.
  p.box(-2, 2, 0, 0.5, -45.2, -47.2, ROOM); p.stop([-2, -45.7], [2, -45.7], 0.7, 3); p.box(-0.45, 0.45, 0, 0.9, -42.8, -43.6, LIT); p.stop([-0.1, -43.2], [0.1, -43.2], 0.45, 1);
  if (m) [-1.5, -0.5, 0.5, 1.5].forEach((u, i) => { const put: Put = (v) => p.put([u + v[0], 0.5 + v[1], -46.3 + v[2]]); king(m, put, i === 1 ? 2.7 : 2.2, LIT, "seated", i === 1); if (i === 3) ball(m, put, [0, 2.4, -0.15], [0.26, 0.26, 0.1], LIT, 12, 6); });
  p.box(-24, 24, -0.4, 0.12, E + 6, -26, FLOOR); p.box(-7, 7, -0.4, 0.12, -26, -48, FLOOR);
  hill(p, 50, 72, 42, 18.2, 30, -1.4);
  return s;
}
/** A long low room for the treasure, off the hall. */
function store(p: Part, q: number, w0: number, w1: number, long: number): void { const a = 9, b = a + long, H = 3.8; p.wall([q * a, w0 + 0.3], [q * b, w0 + 0.3], 0.6, H, ROWS4, ROWS4, ROOM); p.wall([q * a, w1 - 0.3], [q * b, w1 - 0.3], 0.6, H, ROWS4, ROWS4, ROOM); p.wall([q * b, w0], [q * b, w1], 0.6, H, null, null, ROOM); p.box(q * a, q * (b + 0.3), H, H + 0.4, w0 + 0.6, w1 - 0.6, DIM); }
const ROWS4: Art = ["ab-lintel", 0.6, 3.2, 3.32];

function small(s: Site): Site {
  s.mat = 2; const p = s.at([0, 0], 0), m = s.m, k = 0.06, D = 0.78, X = (x: number) => (x - 812) * 0.026, L = (x: number) => (x / 1.6 - 174) / 670, T = (y: number) => (y / 1.6 - 102) / 303, Y = (y: number) => (650 - y) * 0.026;
  // Six figures ten metres high between leaning piers full of writing: the king, Nefertari as Hathor, the king, and the same again.
  if (m) {
    for (const [a, b, top] of [[283, 334, 212], [438, 484, 212], [592, 644, 258], [976, 1026, 258], [1133, 1186, 212], [1290, 1342, 212]]) { lean(p, X(a), X(b), -2, Y(top), 0, 5, k, ROCK); on(p, "ab-small", X(a) + 0.1, X(b) - 0.1, Y(622), Y(top + 6), 0, k, [L(a + 3), T(top + 6), L(b - 3), T(622)]); }
    for (const [a, b] of [[592, 748], [872, 1026]]) { lean(p, X(a), X(b), Y(258), Y(212), 0, 5, k, ROCK); on(p, "ab-small", X(a) + 0.1, X(b) - 0.1, Y(254), Y(215), 0, k, [L(a), T(215), L(b), T(254)]); }
    for (const q of [-1, 1]) lean(p, q < 0 ? X(748) : D, q < 0 ? -D : X(872), -2, 4.2, 0, 7, k, ROCK); lean(p, X(748), X(872), 4.2, Y(212), 0, 5, k, ROCK); on(p, "ab-small", X(750), X(870), 4.2, Y(216), 0, k, [L(750), T(216), L(870), T(488)]);
    for (const [a, b] of [[752, 780], [844, 870]]) on(p, "ab-small", X(a), X(b), Y(622), Y(494), 0, k, [L(a), T(494), L(b), T(622)]);
    lean(p, X(275), X(1350), Y(212), Y(163), 0.12, 6, k, LIT); on(p, "ab-small", X(287), X(1335), Y(206), Y(168), 0.12, k, [L(287), T(168), L(1335), T(206)]);
    p.box(X(275), -D, -2, Y(212), -5, -2.7, DIM); p.box(D, X(1350), -2, Y(212), -5, -2.7, DIM); p.box(X(275), X(748), -2, 0.65, -3, 0.5, ROCK); p.box(X(872), X(1350), -2, 0.65, -3, 0.5, ROCK);
    [388, 540, 697, 928, 1083, 1238].forEach((x, i) => { const her = i === 1 || i === 4, tall = i === 2 || i === 3 ? 9.4 : 10.4, put: Put = (v) => p.put([X(x) + v[0], 0.65 + v[1], -1.5 + v[2]]); if (her) queen(m, put, 10.6, LIT); else king(m, put, tall, LIT, "standing"); for (const q of [-1, 1]) queen(m, (v) => p.put([X(x) + q * 1.02 + v[0], 0.65 + v[1], -1.3 + v[2]]), her ? 2.7 : 3, ROCK, false); });
  }
  for (const q of [-1, 1]) { p.stop([q * (D + 0.4), 0], [q * 14, 0], 0.4, 12); p.stop([q * (D + 0.4), 0], [q * (D + 0.4), -6.7], 0.4, 12); }
  // Inside: six pillars with the face of Hathor, a cross room, and a shrine where she steps from the rock as a cow.
  const h = 4.6, E = -6.7, B = -17.5, W = 5.5, C: Art = ["ab-pillar", 0.4, 3.9, 0.403], S: Art = ["ab-smite", 0.4, 4.2, 0.829];
  for (const q of [-1, 1]) {
    p.wall(q < 0 ? [-W - 0.8, E + 0.4] : [D, E + 0.4], q < 0 ? [-D, E + 0.4] : [W + 0.8, E + 0.4], 0.8, h, null, S, ROOM); p.wall([q * (W + 0.4), E], [q * (W + 0.4), -20.5], 0.8, h, C, C, ROOM); p.box(q * D, q * (D + 0.5), 0, 4.2, -4.8, E, ROOM);
    for (let i = 0; i < 3; i++) { const u = q * 2.75, w = -9.2 - i * 2.9; p.box(u - 0.5, u + 0.5, 0, h, w - 0.5, w + 0.5, ROOM); p.stop([u, w], [u + 0.05, w], 0.52, h); p.pic("ab-hathor", q > 0 ? [2.22, w - 0.48] : [-2.22, w + 0.48], q > 0 ? [2.22, w + 0.48] : [-2.22, w - 0.48], 0.35, h - 0.7); p.pic("ab-pillar", [u - 0.45, w + 0.53], [u + 0.45, w + 0.53], 0.4, 2.65); p.pic("ab-pillar", [u + 0.45, w - 0.53], [u - 0.45, w - 0.53], 0.4, 2.65); }
    p.beam([q * 2.75, E], [q * 2.75, B], h - 0.6, 0.6, 1, ROOM); p.band(q > 0 ? [2.22, B] : [-2.22, E], q > 0 ? [2.22, E] : [-2.22, B], h - 0.55, 0.48, "ab-band", 18.7);
    p.wall([q * 0.75, B - 0.4], [q * 3, B - 0.4], 0.8, h, C, C, ROOM); p.wall([q * 4.1, B - 0.4], [q * W, B - 0.4], 0.8, h, null, null, ROOM); p.box(q * 3, q * 4.1, 2.6, h, B, B - 0.8, ROOM); p.wall([q * 0.7, -20.9], [q * (W + 0.8), -20.9], 0.6, h, C, C, ROOM); p.wall([q * 1.5, -21], [q * 1.5, -23.8], 0.6, h, null, null, ROOM);
  }
  p.box(-D, D, 4.1, 4.7, -2, E, ROOM); p.box(-D, D, 3.2, h, E, E + 0.8, ROOM); p.box(-0.75, 0.75, 3, h, B, B - 0.8, ROOM); p.box(-0.7, 0.7, 2.9, h, -20.6, -21.2, ROOM); p.box(-W - 0.8, W + 0.8, h, h + 0.4, E + 0.8, -24, DIM); p.wall([-1.8, -23.7], [1.8, -23.7], 0.6, h, null, null, ROOM); p.pic("ab-cow", [-1.18, -23.37], [1.18, -23.37], 0.5, 2.88);
  p.box(-6, 6, -0.4, 0.12, -0.5, -24, FLOOR);
  hill(p, 36, 42, 21, 13.6, 11.6, -1.2);
  return s;
}
const draw = (g: (s: Site) => Site) => (f: Front): void => { g(new Site(f.sink, (p) => f.at(p[0], p[1], p[2]))); };
export const ramesses = draw(great), nefertari = draw(small);
export const SIMBEL_STOPS = (): Stop[] => great(new Site(null, (p) => p)).stops;
export const NEFERTARI_STOPS = (): Stop[] => small(new Site(null, (p) => p)).stops;
