import type { Put } from "./carve";
import type { Front } from "./fronts";
import type { Stop } from "./fronts3";
import { cornice, king, obelisk, papyrus, tower, wall, type P2, type Wound } from "./nile";
import { engrave } from "./carve";
import { linear, type V } from "./sculpt";

/** Luxor Temple. Walls from the mapped outline, sizes of courts, columns, gateway and statues from published descriptions; the places of single columns are worked out from their published numbers.
 *  Frame: w along the axis to the north-east, u to the right of someone who comes that way, from 25.6997 N 32.6390 E. The first court and its gateway are turned 6.3 degrees more.
 *  Carvings: Lepsius, Denkmaeler, division III, plates 74 and 149 (this temple), 147 and 148 (Karnak, same king), 160 and 161 (the same battle at the Ramesseum). */
const SAND = linear("cdb084"), WALL = linear("c6a97c"), PINK = linear("b5977f"), GREY = linear("8e8678");
const T = (6.3 * Math.PI) / 180, G: P2 = [-20.45, 94.5];
/** From the first court's own frame, straight at its gateway, to the temple's. */
const turn = (u: number, w: number): P2 => [G[0] + u * Math.cos(T) - w * Math.sin(T), G[1] + u * Math.sin(T) + w * Math.cos(T)];

type Col = { at: P2; r: number; h: number; kind: "bud" | "bundle" | "open"; wound: Wound[] };
/** First court: two rows of closed-bud columns all round, 74 of them. The mosque stands on those in the eastern corner. */
const MOSQUE = (p: P2) => { const [u, w] = turn(p[0], p[1]); return u < -20 && w > 54; };
function court(): P2[] {
  const o: P2[] = [], s = 26.2, w0 = -9.4, w1 = -57.4;
  for (const e of [-1, 1]) for (const i of [0, 1]) for (let k = 0; k < 11; k++) o.push([e * (s - i * 4.7), w0 + ((w1 - w0) * k) / 10]);
  for (const e of [-1, 1]) for (const i of [0, 1]) for (let k = 0; k < 4; k++) o.push([e * (5.2 + k * 3.9), i ? (w0 - 4.7) : w0], [e * (5.2 + k * 3.9), i ? w1 + 4.7 : w1]);
  // The triple chapel takes the place of some beside the gateway on the right.
  return o.filter((p) => !MOSQUE(p) && !(p[0] > 3 && p[0] < 17.5 && p[1] > -10));
}
const AX = -10.35;
const columns = (): Col[] => {
  const out: Col[] = [];
  court().forEach((p, i) => out.push({ at: turn(p[0], p[1]), r: 1.02, h: 8.9, kind: "bud", wound: [[i % 2 ? "ram-offer" : "ram-offer2", 3, i % 2 ? 5.2 : 5.2, i % 2 ? 1 : 0.72, (i * 5) % 3 / 3], ["lux-band", 2.3, 2.75, 0.45, (i * 7) % 5 / 5], ["lux-band", 5.5, 5.85, 0.5, (i * 3) % 7 / 7]] }));
  for (const e of [-1, 1]) for (let i = 0; i < 7; i++) out.push({ at: [AX - 0.3 + e * 4.75 - 0.004 * i, 19.2 - i * 7.15], r: 1.7, h: 16.2, kind: "open", wound: [["ram-offer2", 4.6, 8.9, 0.85, i / 7], ["lux-band", 3.4, 4.05, 0.55, i / 7], ["lux-band", 9.3, 9.9, 0.55, i / 5]] });
  const bundle = (u: number, w: number, h: number) => out.push({ at: [u, w], r: 0.88, h, kind: "bundle", wound: [] });
  for (const e of [-1, 1]) { for (const i of [0, 1]) for (let k = 0; k < 11; k++) bundle(AX + e * (15.7 + i * 5.2), -46.2 - k * 3.6, 8.7); for (const i of [0, 1]) for (let k = 0; k < 5; k++) bundle(AX + e * (5.6 + k * 3.85), -37.6 - i * 4.4, 8.7); }
  for (const e of [-1, 1]) for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) bundle(AX + 0.3 + e * (3.1 + k * 4), -85.4 - i * 4.1, 8.7);
  return out;
};
/** Walls: from, to, thickness, height, pictures on the left and on the right. */
type W = [P2, P2, number, number, ([string, number, number, number] | null)?, ([string, number, number, number] | null)?];
const RAM: [string, number, number, number] = ["ram-offer", 1.4, 4.4, 3], RAM2: [string, number, number, number] = ["ram-offer2", 1.4, 4.6, 2.085], ROOM: [string, number, number, number] = ["lux-room-c", 1.3, 4.1, 2.85], ROOMA: [string, number, number, number] = ["lux-room-a", 1.3, 4.5, 2.03];
const WALLS: W[] = [
  // First court.
  [turn(29.4, -6.5), turn(29.4, -61), 1.9, 7, RAM, RAM2], [turn(-29.4, -34), turn(-29.4, -61), 1.9, 6.4, RAM2, RAM], [turn(-29.4, -61), turn(-3.6, -61), 2.4, 8, RAM2, RAM], [turn(3.6, -61), turn(29.4, -61), 2.4, 8, RAM2, RAM],
  // The colonnade between its walls.
  [[-22.7, 24], [-22, -31], 2, 6.6, ROOM, RAM], [[0.4, 24], [1.7, -31], 2, 6.2, RAM, ROOM],
  // Second court.
  [[-22.7, -31.4], [-13.4, -31.4], 2.2, 7, null, RAM], [[-7.2, -31.4], [1.7, -31.4], 2.2, 7, null, RAM], [[-37.6, -33], [-22, -33], 1.7, 4.2], [[1.7, -33], [16.9, -35.2], 1.7, 4.2], [[-36.9, -33], [-35.7, -89.2], 1.7, 3.6], [[16.6, -35], [16.6, -89.1], 1.7, 3.6], [[-36, -89], [-28.6, -89], 1.5, 5], [[8.4, -89], [16.6, -89], 1.5, 5],
  // The columned hall and the rooms behind it.
  [[-28.4, -83.5], [-28.6, -132], 1.5, 8.2, ROOM, RAM], [[7.8, -83.5], [6.6, -143], 1.5, 8.2, RAM, ROOM], [[-27.8, -101], [-12.2, -101], 1.6, 8.6, ROOMA, ROOM], [[-7.6, -101], [7.4, -101], 1.6, 8.6, ROOMA, ROOM],
  [[-18.2, -102], [-18.2, -128], 1.2, 7.6, ROOM, ROOMA], [[-0.4, -102], [-0.4, -128], 1.2, 7.6, ROOMA, ROOM], [[-18.2, -114.6], [-12, -114.6], 1.1, 7.6, ROOM, ROOMA], [[-6.8, -114.6], [-0.4, -114.6], 1.1, 7.6, ROOM, ROOMA],
  [[-26.4, -128], [-11.4, -128], 1.1, 7.2, ROOMA, ROOM], [[-7.4, -128], [6.6, -128], 1.1, 7.2, ROOMA, ROOM], [[-26, -132], [-25.8, -146], 1.4, 6.6, ROOM, RAM], [[-24.6, -145.5], [-23, -160], 1.4, 6.2, ROOM, RAM], [[2, -143], [1.2, -153], 1.4, 6.2, RAM, ROOM], [[-1, -152.6], [-1, -160.2], 1.4, 6.2, RAM, ROOM], [[-23.6, -160], [-0.4, -160], 1.5, 6.2, RAM, ROOM], [[-18, -143], [-12, -143], 1.1, 6.4, ROOMA, ROOM], [[-7, -143], [1.8, -143], 1.1, 6.4, ROOMA, ROOM],
  // The granite room of Alexander's shrine.
  [[-12.4, -117.5], [-12.4, -125.5], 0.9, 5, ROOM, ROOM], [[-6.6, -117.5], [-6.6, -125.5], 0.9, 5, ROOM, ROOM],
];
export function luxor(f: Front): void {
  const m = f.sink, put: Put = (p) => f.at(p[0], p[1], p[2]), first: Put = (p) => { const [u, w] = turn(p[0], p[2]); return f.at(u, p[1], w); };
  // --- The gateway of Ramesses II, 65 m wide and 24 m high, his battle against the Hittites across it.
  tower(m, first, -31.8, -3.1, 0, 7.4, 0, 23.6, SAND, [["kadesh2", -29.4, -5.6, 4.2, 20.9], ["lux-band", -31, -3.6, 2.2, 3.1]], [-23.5, -11.2]);
  tower(m, first, 3.1, 31.8, 0, 7.4, 0, 23.2, SAND, [["kadesh1", 6, 28.5, 3.9, 20.9], ["lux-band", 3.6, 31, 2.2, 3.1]], [11.2, 23.5]);
  for (const s of [-1, 1]) { wall(m, first, [s * 3.9, 0.5], [s * 3.9, -8], 1.8, 0, 13.6, WALL, ["ram-offer", 1.6, 4.4, 3]); cornice(m, first, [s > 0 ? 3 : -4.8, 0.5], [s > 0 ? 4.8 : -3, 0.5], 13.6, 1.4, WALL); }
  // Six giants of the king before it, the single obelisk left and the foot of the one now in Paris.
  const stand = (u: number, w: number, y = 0): Put => (p) => first([u + p[0], y + p[1], w + p[2]]);
  king(m, stand(-7.6, 6.4), 13.8, GREY, "seated"); king(m, stand(7.6, 6.4), 13.8, GREY, "seated"); for (const u of [-24.8, -16, 16, 24.8]) king(m, stand(u, 4.4, 0.75), 10.6, PINK, "standing");
  obelisk(m, first, [-8.4, 13.4], 0, 25, 2.5, PINK, "lux-band"); obelisk(m, first, [8.4, 13.4], 0, 1.7, 2.4, PINK);
  // --- Columns and the beams they carry.
  const all = columns(); for (const c of all) papyrus(m, put, c.at, 0, c.h, c.r, SAND, c.kind, c.wound);
  const beam = (a: P2, b: P2, y: number, t: number, h: number, left?: W[4], right?: W[4]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: P2 = [((b[0] - a[0]) / l) * t * 0.6, ((b[1] - a[1]) / l) * t * 0.6]; lintel(put, m, [a[0] - d[0], a[1] - d[1]], [b[0] + d[0], b[1] + d[1]], t, y, h, left ?? null, right ?? null); };
  const c0 = court(), A1: W[4] = ["lux-arch1", 0.04, 1.3, 4.67], A2: W[4] = ["lux-arch2", 0.04, 1.3, 4.67];
  for (let i = 0; i < c0.length; i++) for (let j = i + 1; j < c0.length; j++) { const a = c0[i], b = c0[j], dx = Math.abs(a[0] - b[0]), dz = Math.abs(a[1] - b[1]); if ((dx < 0.1 && dz < 5.1 && Math.abs(a[0]) > 21) || (dz < 0.1 && dx < 5.2 && (a[1] > -15 || a[1] < -52) && Math.abs(a[0]) < 25)) beam(turn(...a), turn(...b), 8.9, 1.5, 1.35, (i + j) % 3 ? A1 : A2, (i + j) % 3 ? A2 : A1); }
  for (const e of [0, 7]) for (let i = 0; i < 6; i++) beam(all[c0.length + e + i].at, all[c0.length + e + i + 1].at, 16.2, 2, 2.2, ["lux-band", 0.5, 1.6, 30.5], ["lux-band", 0.5, 1.6, 30.5]);
  const late = all.filter((c) => c.kind === "bundle"); late.forEach((a, i) => late.forEach((b, j) => { if (j <= i) return; const du = Math.abs(a.at[0] - b.at[0]), dw = Math.abs(a.at[1] - b.at[1]), hall = a.at[1] < -83, n = a.at[1] > -45; if (hall !== b.at[1] < -83) return; if (hall ? dw < 0.1 && du < 4.3 : n ? dw < 0.1 && du < 4 : du < 0.1 && dw < 4.6) beam(a.at, b.at, 8.7, 1.35, 1.2, ["lux-band", 0.35, 0.85, 30.5], ["lux-band", 0.35, 0.85, 30.5]); }));
  // --- Standing kings between the columns of the first court's far end, and two enthroned where the colonnade begins.
  for (const e of [-1, 1]) { for (let k = 0; k < 3; k++) king(m, stand(e * (7.15 + k * 3.9), -52.7, 0.7), 6.6, k % 2 ? GREY : PINK, "standing", k === 1); for (let k = 0; k < 3; k++) king(m, (p) => first([e * (21.5 - p[2]), 0.7 + p[1], -50.2 + k * 4.8 + e * p[0]]), 6.6, PINK, "standing", k === 0); king(m, stand(e * 4.6, -48.6), 8, GREY, "seated"); }
  for (const [a, b, t, h, l, r] of WALLS) wall(m, put, a, b, t, 0, h, WALL, l ?? undefined, r ?? undefined);
  // The triple chapel, three doors in a front of red and white stone.
  wall(m, first, [3.6, -14.2], [17.6, -14.2], 1.2, 0, 5.2, SAND, undefined, ["ram-offer2", 1, 4.4, 2.085]); wall(m, first, [17.6, -7.4], [17.6, -14.2], 1.1, 0, 5.2, SAND); wall(m, first, [3.6, -7.4], [3.6, -14.2], 1.1, 0, 5.2, SAND);
  for (const u of [5.9, 10.6, 15.3]) engraveDoor(first, m, u, -13.56);
  for (let i = 0; i < 4; i++) papyrus(m, first, [4.6 + i * 4, -15.4], 0, 4.6, 0.5, PINK, "bundle");
}
/** A beam seen from below too. */
function lintel(put: Put, m: Front["sink"], a: P2, b: P2, t: number, y: number, h: number, left: W[4] | null, right: W[4] | null): void {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k: P2 = [((b[1] - a[1]) / l) * t * 0.5, (-(b[0] - a[0]) / l) * t * 0.5], c = SAND, P = (s: number, e: number, Y: number): V => [a[0] + (b[0] - a[0]) * s + k[0] * e, y + Y, a[1] + (b[1] - a[1]) * s + k[1] * e];
  const q = (p: V[], n: V, s = 1) => { const v = p.map((x) => { const g = put(x); return m.v(g[0], g[1], g[2], n, 2, c[0] * s, c[1] * s, c[2] * s); }); m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
  const o = put([0, 0, 0]), way = (u: number, w: number): V => { const g = put([u, 0, w]); return [g[0] - o[0], 0, g[2] - o[2]]; }, L = way((k[0] / t) * 2, (k[1] / t) * 2), D = way((b[0] - a[0]) / l, (b[1] - a[1]) / l), neg = (v: V): V => [-v[0], -v[1], -v[2]];
  q([P(1, 1, 0), P(0, 1, 0), P(0, 1, h), P(1, 1, h)], L); q([P(0, -1, 0), P(1, -1, 0), P(1, -1, h), P(0, -1, h)], neg(L)); q([P(0, 1, 0), P(0, -1, 0), P(0, -1, h), P(0, 1, h)], neg(D)); q([P(1, -1, 0), P(1, 1, 0), P(1, 1, h), P(1, -1, h)], D); q([P(0, 1, h), P(0, -1, h), P(1, -1, h), P(1, 1, h)], [0, 1, 0]); q([P(0, -1, 0), P(0, 1, 0), P(1, 1, 0), P(1, -1, 0)], [0, -1, 0], 0.8);
  for (const [s, g] of [[1, left], [-1, right]] as const) if (g) { const from = (Math.abs(Math.round(a[0] * 3 + a[1])) % 4) / 4, n = l / ((g[2] - g[1]) * g[3]); engrave(m, put, g[0], [g[2], g[1]].map((v) => (s > 0 ? [1, 0] : [0, 1]).map((e) => P(e, s * (1 + 0.03 / t), v))), [from, 0, from + n, 1]); }
}
function engraveDoor(put: Put, m: Front["sink"], u: number, w: number): void { const d = linear("2c241b"), v = ([[-0.7, 0], [0.7, 0], [0.7, 3.2], [-0.7, 3.2]] as P2[]).map(([x, y]) => { const g = put([u + x, y, w]), o = put([0, 0, 0]), n = put([0, 0, -1]); return m.v(g[0], g[1], g[2], [n[0] - o[0], 0, n[2] - o[2]], 2, d[0], d[1], d[2]); }); m.idx.push(v[1], v[0], v[3], v[1], v[3], v[2]); }

export const LUXOR_STOPS = (): Stop[] => {
  const o: Stop[] = columns().map((c): Stop => [c.at[0], c.at[1], c.at[0] + 0.05, c.at[1], c.r * 1.05, c.h]);
  for (const [a, b, t, h] of WALLS) o.push([a[0], a[1], b[0], b[1], t / 2, h]);
  const T1 = (a: P2, b: P2, t: number, h: number) => { const p = turn(...a), q = turn(...b); o.push([p[0], p[1], q[0], q[1], t, h]); };
  for (const s of [-1, 1]) { T1([s * 6.8, -3.7], [s * 28.1, -3.7], 3.7, 20); T1([s * 3.9, 0.5], [s * 3.9, -8], 0.9, 13); T1([s * 7.6, 4.6], [s * 7.6, 8], 2.4, 12); for (const u of [16, 24.8]) T1([s * u, 3.8], [s * u, 5], 1.7, 10); T1([s * 8.4, 13.4], [s * 8.4, 13.45], 1.9, s < 0 ? 24 : 1.7); for (let k = 0; k < 3; k++) { T1([s * (7.15 + k * 3.9), -52.7], [s * (7.15 + k * 3.9), -52.4], 0.8, 6); T1([s * 21.5, -50.2 + k * 4.8], [s * 21.5, -50 + k * 4.8], 0.8, 6); } T1([s * 4.6, -49.2], [s * 4.6, -47.4], 1.3, 7); }
  T1([3.6, -14.2], [17.6, -14.2], 0.6, 5); return o;
};
/** Where the ground was cleared down to the old floor, in the frame above. */
export const LUXOR = { lat: 25.6997, lon: 32.639, turn: 214.8, y: 76.6, ring: [-41, -164, 20, -164, 20, 24, 12.5, 118, -58, 118, -46, 22] };
