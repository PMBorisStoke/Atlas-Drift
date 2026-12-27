import { finish, Mat, type V2, type V3 } from "../render/mesh";
import type { Look } from "./facade";
import type { Hero } from "./heroes";
import { redrawn, type Hole, type Plan } from "./kit";

/**
 * The Codori barns and Spangler's Spring. Position, footprint and roof lines are from the lidar (the mapped outlines
 * sit 3 to 4 m off); boards, vents, doors and stonework are read from photographs of the east and south sides of the
 * barn and the front of the spring. The barn's north end is assumed to match its south end.
 */
const P = (hex: string) => finish(Mat.Plain, hex);
const WHITE = P("#eceae3"), RED = finish(Mat.Clapboard, "#7b2b2d"), STONE = finish(Mat.Fieldstone, "#8f8474"), TAN = P("#b48a74"), SHAKE = finish(Mat.Slate, "#625b53"), NIGHT = P("#15140f"), PLATE = P("#33342f");
const GRANITE = P("#a9a7a0"), JOINT = P("#c8bda6"), CUT = finish(Mat.Plain, "#a8a59c"), FLAG = P("#a3836b");
const look: Look = { wall: RED, trim: WHITE, door: WHITE, lintel: "none", panes: { across: 3, up: 4, down: 0 }, cornice: 0, winW: 0.8, winH: 1.5 };
const board = (at: number, y: number, w: number, h: number, fill = WHITE): Hole => ({ at, y, w, h, kind: "panel", fill });

/** A louvred ventilator with a hipped cap and a spire. */
function vent(p: Plan, u: number, v: number, foot: number, w: number, h: number): void {
  p.box(u, v, foot, w, h, w, WHITE); p.box(u, v, foot + h * 0.3, w * 1.02, h * 0.5, w * 0.5, P("#c9c6bc")); p.box(u, v, foot + h * 0.3, w * 0.5, h * 0.5, w * 1.02, P("#c9c6bc"));
  p.hip(u - w * 0.72, u + w * 0.72 + 0.01, v - w * 0.72, v + w * 0.72, foot + h, foot + h + w * 0.5, SHAKE); p.post(u, v, foot + h + w * 0.4, foot + h + w * 0.5 + 1.3, 0.07, WHITE);
}

const BARN = redrawn(-792.7, 2221.4, 132.7, 42, look, SHAKE, [[-9.6, 16.1, -8.8, 6.8, 8]], (p) => {
  const roof: V2[] = [[-10.2, 8], [-1.8, 13.3], [6.9, 7.9]], N = -9.7, S = 16.2;
  p.block({ u: [N, S], v: [-10.2, 6.9], roof, wall: RED, upright: true, from: 3.3, skip: ["-v", "+v", "+u", "-u"], eave: 0.35, verge: 0.35 });
  const gable: V2[] = [[-10.2, 3.3], [6.9, 3.3], [6.9, 7.9], [-1.8, 13.3], [-10.2, 8]];
  for (const [way, u] of [["+u", S], ["-u", N]] as const) {
    p.wall(way, u, gable, RED, [board(-3.45, 8.6, 1.05, 1.4), board(-0.15, 8.6, 1.05, 1.4), board(-1.8, 10, 1.9, 1.85), { at: -1.8, y: 10.3, w: 0.8, h: 1.55, kind: "window" }], true);
    p.disc(way, u * 1.004, -1.8, 11.85, 0.95, WHITE, 0, Math.PI);
    p.wall(way, u * 0.999, [[-8.8, -1.5], [6.9, -1.5], [6.9, 3.3], [-8.8, 3.3]], STONE);
    p.box(u, -1.65, 3.2, 0.12, 0.2, 17.1, WHITE); for (const v of [-10.1, 6.8]) p.box(u, v, 3.3, 0.12, 4.6, 0.2, WHITE);
  }
  // towards the fields: boards hung out over a low storey of doors
  const cols = [14.5, 11.2, 8.3, 5, 2.5, -1.1, -4, -7.5];
  p.wall("-v", -10.2, [[N, 3.3], [S, 3.3], [S, 8], [N, 8]], RED, [...cols.map((u) => board(u, 6.35, 0.95, 1.4)), ...cols.map((u) => (Math.abs(u - 6.65) < 1.8 || Math.abs(u - 0.7) < 1.85 ? board(u + (u > 6.65 || (u < 2 && u > 0.7) ? 0.2 : u < 0 || u === 5 ? -0.2 : 0.2), 4.3, 0.7, 1.7) : board(u, 4.3, 0.95, 1.7))), board(6.65, 3.35, 1.85, 2.4), board(0.7, 3.35, 1.9, 2.4)], true);
  p.box((N + S) / 2, -10.22, 3.15, S - N, 0.2, 0.1, WHITE); p.box((N + S) / 2, -9.4, 3.25, S - N, 0.06, 1.6, P("#4c4238"));
  const lower = RED;
  p.wall("-v", -8.8, [[N, -1.5], [S, -1.5], [S, 3.3], [N, 3.3]], TAN, [...[14.6, 11.6, 5.6, -2.3, -7.6].map((u) => board(u, 0.45, 1.15, 2.4, lower)), ...[13, 8, -4.8].map((u) => board(u, 1.5, 1.5, 0.9)), { at: 1.8, y: 0.4, w: 3, h: 2.6, kind: "gap" }]);
  // towards the road: boards to the bank, stone showing only at the lower south end, and the great doors
  p.wall("+v", 6.9, [[N, -1], [S, -1], [S, 7.9], [N, 7.9]], RED, [...[15.1, 13.5, -6.4, -8.6].flatMap((u) => [board(u, 6, 0.5, 1.5), board(u, 3.6, 0.5, 1.6)]), board(-5, 2.6, 0.6, 2.2)], true);
  for (const u of [-3.4, 0.2, 3.8, 7.4, 11.6]) p.box(u, 6.95, 2.4, 0.1, 5.3, 0.06, WHITE);
  p.wall("+v", 6.97, [[11.9, -1], [S, -1], [S, 3.1], [11.9, 3.1]], STONE, [board(15, 1.5, 0.6, 1.3), board(13.4, 1.5, 0.6, 1.3)]); p.box(14, 7, 3.05, 4.4, 0.2, 0.1, WHITE);
  vent(p, -8.3, -1.8, 12.9, 0.95, 1.7); vent(p, 3.2, -1.8, 12.8, 1.6, 2.5); vent(p, 14.7, -1.8, 12.9, 0.95, 1.7);
});

const NORTH_SHED = redrawn(-769, 2216, 38, 42, look, SHAKE, [[-3.4, 5.4, -4.7, 4.7, 4]], (p) => {
  p.block({ u: [-3.6, 5.6], v: [-4.9, 4.9], roof: [[-4.9, 3.8], [0, 6], [4.9, 3.8]], wall: RED, base: [0.5, CUT], eave: 0.2, verge: 0.2, open: { "+u": [board(2.4, 2.3, 1.6, 0.8), board(-0.1, 4.6, 0.8, 0.8), { at: 2.4, y: 2.45, w: 1.3, h: 0.5, kind: "gap" }], "-u": [board(-2, 0.9, 2.2, 2.4), board(2, 0.9, 2.2, 2.4)] } });
});
const SOUTH_SHED = redrawn(-813.5, 2242, 43.7, 42, look, SHAKE, [[-5.2, 7.1, -4.1, 4.6, 5]], (p) => {
  p.block({ u: [-5.4, 7.3], v: [-4.3, 4.8], roof: [[-4.3, 5.1], [0.2, 7.7], [4.8, 5.1]], wall: RED, eave: 0.25, verge: 0.3, open: { "-u": [board(-2.2, 4.3, 0.45, 1.3), board(0.2, 4.3, 0.45, 2), board(2.6, 4.3, 0.45, 1.3)], "+u": [board(0.2, 4.9, 0.8, 1.1)] } });
  for (const v of [-4.2, -1.4, 0.2, 1.8, 4.7]) p.box(-5.44, v, 0.5, 0.06, 4.3, 0.14, WHITE);
  for (const v of [-4.25, 4.75]) p.box(7.33, v, -0.5, 0.06, 5.5, 0.16, WHITE);
});

/** A rough granite hood over a coursed niche, between short flights of steps. Its size is fitted to the lidar's bump. */
const SPRING = redrawn(1181.7, 1819.5, -30, 12.4, look, SHAKE, [[-1.5, 1.5, -0.8, 0.1, 2]], (p) => {
  const k = 0.8, R = 0.56, S = 1.2, n = 12, at = (u: number, v: number, h: number): V3 => [u * k, v * k, h * k];
  const arch: V2[] = Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * Math.PI) * R, S + Math.sin((i / n) * Math.PI) * R]);
  const side: V2[] = [[1.85, 0], [1.85, 0.72], [1.55, 0.86], [1.3, 1.12], [1.06, 1.22], [0.66, 1.9], [0.53, 2.06], [0.28, 2.17], [0, 2.2]];
  const over = [...side, ...side.slice(0, -1).reverse().map(([u, h]): V2 => [-u, h])];
  p.wall("+v", 0.1 * k, [...over, [-R, 0] as V2, ...arch.slice().reverse(), [R, 0] as V2].map(([u, h]): V2 => [u * k, h * k]), GRANITE);
  for (let i = 0; i + 1 < over.length; i++) { const [a, b] = over[i], [c, d] = over[i + 1]; p.sheet(at(a, 0.1, b), at(c, 0.1, d), at(c, -0.9, d), at(a, -0.9, b), GRANITE); }
  p.wall("-v", -0.9 * k, over.map(([u, h]): V2 => [u * k, h * k]), GRANITE);
  // the niche: four courses round a half circle, closed by a quarter dome
  const rows: [number, number][] = [[0, 1], [0.3, 1], [0.6, 1], [0.9, 1], [S, 1], [S + R * 0.38, 0.924], [S + R * 0.71, 0.707], [S + R * 0.92, 0.383], [S + R, 0]];
  for (let e = 0; e + 1 < rows.length; e++) for (let i = 0; i < 8; i++) {
    const q = (j: number, [h, c]: [number, number]) => at(Math.cos((j / 8) * Math.PI) * R * c, 0.1 - Math.sin((j / 8) * Math.PI) * R * c, h);
    p.sheet(q(i, rows[e]), q(i + 1, rows[e]), q(i + 1, rows[e + 1]), q(i, rows[e + 1]), (e + (i >> 1)) % 2 ? CUT : P("#95928a"));
  }
  const strip = (a: V2, b: V2, w: number) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (-(b[1] - a[1]) / l) * w, y = ((b[0] - a[0]) / l) * w; p.sheet(at(a[0], 0.115, a[1]), at(b[0], 0.115, b[1]), at(b[0] + x, 0.115, b[1] + y), at(a[0] + x, 0.115, a[1] + y), JOINT); };
  for (const s of [-1, 1]) {
    strip([s * 0.33, 1.68], [s * 0.6, 2.0], 0.025); strip([s * R, 1.2], [s * 1.12, 1.2], 0.025); strip([s * R, 0.76], [s * 1.8, 0.76], 0.025); strip([s * R, 0.44], [s * 1.85, 0.44], 0.025);
    p.sheet(at(s * 0.68, 0.13, 0.84), at(s * 1.5, 0.13, 0.84), at(s * 1.24, 0.13, 1.1), at(s * 0.68, 0.13, 1.1), PLATE);
    for (let i = 0; i < 3; i++) p.box(s * (0.98 + i * 0.36) * k, 1.0 * k, -0.6, 0.36 * k, 0.6 + (0.16 + i * 0.19) * k, 1.75 * k, CUT);
    p.sheet(at(s * 0.62, 1.95, 0.24), at(s * 2.0, 1.5, 0.86), at(s * 2.0, 1.78, 0.86), at(s * 0.62, 2.23, 0.24), CUT);
    p.sheet(at(s * 0.62, 2.23, -0.6), at(s * 2.0, 1.78, -0.6), at(s * 2.0, 1.78, 0.86), at(s * 0.62, 2.23, 0.24), CUT);
    p.sheet(at(s * 0.62, 1.95, -0.6), at(s * 2.0, 1.5, -0.6), at(s * 2.0, 1.5, 0.86), at(s * 0.62, 1.95, 0.24), CUT);
  }
  p.sheet(at(-0.38, 0.13, 1.82), at(0.38, 0.13, 1.82), at(0.5, 0.13, 2.02), at(-0.5, 0.13, 2.02), PLATE);
  p.box(0, 0.6 * k, -0.6, 1.66 * k, 0.74, 3 * k, FLAG); p.box(0, -0.15 * k, -0.6, 1.1 * k, 0.72, 0.9 * k, FLAG); p.box(0, 0, 0.12, 0.24, 0.05, 0.2, NIGHT);
});

export const CODORI: Record<string, Hero> = { w779833686: BARN, w779833687: NORTH_SHED, w779833685: SOUTH_SHED, w778735889: SPRING };
