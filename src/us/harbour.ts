import { Front } from "./fronts";
import { linear, type V } from "./sculpt";
import type { Stop } from "./fronts3";

/** The Sydney Harbour Bridge of 1932. Span 503 m, top of the arch 134 m above the sea, two trusses of 28 panels, 18 m deep in the middle and 57 m at the ends, pylons 89 m: published figures; its axis is mapped.
 *  By eye: thickness of the members and steps of the pylons. u runs along the bridge to the north, w to the east side. */
const STEEL = "6e7577", LIGHT = "848b8d", GRANITE = "b8aa92", PALE = "cbbfa8", DARK = "978a75", K = "26282a";
const HALF = 251.5, SIDE = 14.9, DECK = 56;
export const HARBOUR = { lat: -33.852283, lon: 151.210673, turn: -62.5 };
/** Height of the roadway so far along the bridge, for the roads the map puts on it. */
export const roadway = (u: number): number => DECK - Math.max(0, Math.abs(u) - 283) * 0.032;
const lower = (x: number): number => 9 + 107 * (1 - x * x), upper = (x: number): number => 67 + 67 * (1 - x * x);

export function harbour(f: Front): void {
  const Y = -f.foot, put = (p: V, n: V, c: V): number => f.sink.v(p[0], p[1], p[2], n, 2, c[0], c[1], c[2]);
  /** A square steel member from one joint to the next. */
  const bar = (a: V, b: V, t: number, s: number, hex: string): void => {
    const k = linear(hex), d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, across = Math.abs(d[2]) / L > 0.7, h: V = across ? [1, 0, 0] : [0, 0, 1], q: V = [(d[1] * h[2] - d[2] * h[1]) / L, (d[2] * h[0] - d[0] * h[2]) / L, (d[0] * h[1] - d[1] * h[0]) / L], o = f.at(0, 0, 0);
    const P = (e: V, i: number, j: number): V => { const r = f.at(e[0] + q[0] * i * t + h[0] * j * s, e[1] + Y + q[1] * i * t + h[1] * j * s, e[2] + q[2] * i * t + h[2] * j * s); return r; }, N = (i: number, j: number): V => { const r = f.at(q[0] * i + h[0] * j, q[1] * i + h[1] * j, q[2] * i + h[2] * j); return [r[0] - o[0], r[1] - o[1], r[2] - o[2]]; };
    for (const [i0, j0, i1, j1, ni, nj] of [[-1, 1, 1, 1, 0, 1], [1, 1, 1, -1, 1, 0], [1, -1, -1, -1, 0, -1], [-1, -1, -1, 1, -1, 0]]) { const n = N(ni, nj), v = [put(P(a, i0, j0), n, k), put(P(b, i0, j0), n, k), put(P(b, i1, j1), n, k), put(P(a, i1, j1), n, k)]; f.sink.idx.push(v[0], v[1], v[2], v[0], v[2], v[3], v[0], v[2], v[1], v[0], v[3], v[2]); }
  };
  const at = (i: number): number => -HALF + (i / 28) * HALF * 2, lo = (i: number): number => lower(at(i) / HALF), hi = (i: number): number => upper(at(i) / HALF);
  for (const s of [-1, 1]) {
    const w = s * SIDE;
    for (let i = 0; i < 28; i++) {
      bar([at(i), lo(i), w], [at(i + 1), lo(i + 1), w], 1.25, 0.75, STEEL); bar([at(i), hi(i), w], [at(i + 1), hi(i + 1), w], 0.8, 0.7, STEEL);
      // Diagonals fall toward the middle.
      if (i < 14) bar([at(i), hi(i), w], [at(i + 1), lo(i + 1), w], 0.55, 0.5, LIGHT); else bar([at(i + 1), hi(i + 1), w], [at(i), lo(i), w], 0.55, 0.5, LIGHT);
    }
    for (let i = 0; i <= 28; i++) { bar([at(i), lo(i), w], [at(i), hi(i), w], 0.6, 0.5, LIGHT); if (lo(i) > DECK + 3) bar([at(i), DECK - 1, w], [at(i), lo(i), w], 0.3, 0.3, LIGHT); else if (lo(i) < DECK - 4) bar([at(i), lo(i), w], [at(i), DECK - 1, w], 0.5, 0.5, LIGHT); }
    bar([-HALF - 30, DECK - 3.2, w * 1.02], [HALF + 30, DECK - 3.2, w * 1.02], 1.7, 0.4, STEEL); bar([-HALF - 30, DECK - 2.2, s * 23.8], [HALF + 30, DECK - 2.2, s * 23.8], 1, 0.35, STEEL); bar([-HALF - 30, DECK + 1.3, s * 24], [HALF + 30, DECK + 1.3, s * 24], 0.09, 0.09, LIGHT);
  }
  // Bracing between the two trusses, and the cross girders under the road.
  for (let i = 0; i <= 28; i++) { bar([at(i), hi(i), -SIDE], [at(i), hi(i), SIDE], 0.5, 0.5, LIGHT); if (Math.abs(lo(i) - DECK) > 6) bar([at(i), lo(i), -SIDE], [at(i), lo(i), SIDE], 0.5, 0.5, LIGHT); bar([at(i), DECK - 3.4, -23.8], [at(i), DECK - 3.4, 23.8], 1.3, 0.3, STEEL); if (i < 28) { bar([at(i), hi(i), -SIDE], [at(i + 1), hi(i + 1), SIDE], 0.3, 0.3, LIGHT); bar([at(i), hi(i), SIDE], [at(i + 1), hi(i + 1), -SIDE], 0.3, 0.3, LIGHT); if (lo(i) > DECK + 12 && lo(i + 1) > DECK + 12 || lo(i) < DECK - 8 && lo(i + 1) < DECK - 8) { bar([at(i), lo(i), -SIDE], [at(i + 1), lo(i + 1), SIDE], 0.35, 0.3, LIGHT); bar([at(i), lo(i), SIDE], [at(i + 1), lo(i + 1), -SIDE], 0.35, 0.3, LIGHT); } } }
  // Underside of the roadway, from edge to edge.
  f.block(-HALF - 30, HALF + 30, DECK - 1.6 + Y, DECK - 0.45 + Y, -24, 24, "70757a");
  // The flags of Australia and New South Wales fly on the very top.
  for (const s of [-1, 1]) { f.shift(0).body(0, s * SIDE, [[0.14, 134 + Y], [0.08, 149 + Y]], LIGHT, 6); const g = new Front(f.sink, f.at(0, 0, s * SIDE)[0], f.foot, f.at(0, 0, s * SIDE)[2], f.turn + 90); for (const q of [g, g.side(2)]) { const d = q === g ? 1 : -1; q.flat(Math.min(0, d * 5), Math.max(0, d * 5), 145.6 + Y, 148.6 + Y, 0.02, "1f2f6b"); q.flat(Math.min(0, d * 2.3), Math.max(0, d * 2.3), 147.2 + Y, 148.6 + Y, 0.05, s > 0 ? "b22a34" : "c9ccd6"); } }
  // Four pylons of concrete faced with granite from Moruya, in pairs at each shore, on one broad abutment.
  for (const e of [-1, 1]) {
    f.block(e * 283 - 14.5, e * 283 + 14.5, -6 + Y, DECK - 8 + Y, -30, 30, GRANITE); f.block(e * 283 - 15, e * 283 + 15, DECK - 9.5 + Y, DECK - 8 + Y, -30.4, 30.4, PALE);
    for (const s of [-1, 1]) {
      const p = f.at(e * 283, 0, s * 26.2), g = new Front(f.sink, p[0], f.foot, p[2], f.turn);
      const tier = (a: number, b: number, y0: number, y1: number, c: string): void => g.block(-a, a, y0 + Y, y1 + Y, -b, b, c);
      tier(12.6, 5.6, -6, 46, GRANITE); tier(12.9, 5.9, 46, 47.2, PALE); tier(11.6, 5, 47, 78, GRANITE); tier(11.9, 5.3, 78, 79, PALE); tier(10.9, 4.6, 79, 84.4, GRANITE); tier(11.2, 4.9, 84.4, 85.4, PALE); tier(9.6, 3.9, 85.4, 89, GRANITE);
      for (const q of [g, g.side(2)]) { const o = 5.04; for (const x of [-6.6, 0, 6.6]) { q.flat(x - 1.15, x + 1.15, 51 + Y, 74 + Y, o, DARK); q.flat(x - 0.5, x + 0.5, 54 + Y, 71 + Y, o + 0.04, K); } for (const x of [-9.9, -3.3, 3.3, 9.9]) q.block(x - 0.8, x + 0.8, 48 + Y, 77 + Y, o - 0.3, o + 0.35, PALE); q.hole(0, 3, DECK + Y, DECK + 7 + Y, o + 0.37, [PALE, K], 1, 0.2); }
      for (const q of [g.side(1), g.side(3)]) { q.flat(-1.6, 1.6, 51 + Y, 74 + Y, 11.65, DARK); q.flat(-0.6, 0.6, 54 + Y, 71 + Y, 11.69, K); }
    }
  }
}
/** The broad stair of the Opera House, 86 m wide, from the forecourt up to the podium: its foot is the mapped edge. */
export function operaStair(f: Front): void { for (let i = 0; i < 30; i++) { const y = i * 0.3, w = -i * 1; f.flat(-43, 43, y, y + 0.3, w, "a58d78"); f.block(-43, 43, y, y + 0.3, w - 1.02, w, i % 2 ? "bda58e" : "b79f88"); } for (const s of [-1, 1]) f.block(s * 43.4 - 0.5, s * 43.4 + 0.5, 0, 9.05, -30, -14, "b39c86"); }
export const OPERA_FLOORS: [number, number, number, number, number, number][] = [[-43, 43, -30.7, 0.1, 9, 0]];
export const HARBOUR_STOPS = (): Stop[] => [-1, 1].flatMap((e) => [-1, 1].flatMap((s): Stop[] => [[e * 283 - 12, s * 21.4, e * 283 + 12, s * 21.4, 0.3, 90]]));
