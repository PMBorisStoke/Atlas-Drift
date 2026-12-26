import { finish, Mat, type Finish, type V2 } from "../render/mesh";
import type { Look } from "./facade";
import type { Hero } from "./heroes";
import { redrawn, type Block, type Hole, type Plan } from "./kit";

/**
 * The battlefield farms. Outlines and roof lines are read off the 2017 lidar; openings, colours and materials were
 * set by eye against photographs of each building (Stone Sentinels' farm pages, for reference only). Sides that no
 * photograph shows are kept plain, and are noted.
 */
const P = (hex: string) => finish(Mat.Plain, hex), B = (hex: string) => finish(Mat.Brick, hex), C = (hex: string) => finish(Mat.Clapboard, hex);
const WHITE = P("#eceae3"), BOARD = C("#eae8e0"), RED = C("#7e2b2c"), STONE = finish(Mat.Fieldstone, "#8f8474"), TAWNY = finish(Mat.Fieldstone, "#a08f74"), SHAKE = finish(Mat.Slate, "#625b53");
const GREEN = P("#2f6b45"), BRICK = B("#94573f"), CHIMNEY = B("#8a4f3e"), NIGHT = P("#15140f"), GREY = P("#8c8880");
const SIX = { across: 3, up: 2, down: 2 };
const look = (wall: Finish, more: Partial<Look> = {}): Look => ({ wall, trim: WHITE, door: P("#e4e1d8"), lintel: "none", panes: SIX, cornice: 0, winW: 0.8, winH: 1.4, ...more });

const win = (at: number, y: number, w = 0.8, h = 1.45): Hole => ({ at, y, w, h });
const door = (at: number, y = 0.1, w = 0.95, h = 2): Hole => ({ at, y, w, h, kind: "door" });
const board = (at: number, y: number, w: number, h: number, fill = WHITE): Hole => ({ at, y, w, h, kind: "panel", fill });
const each = (ats: number[], make: (at: number) => Hole) => ats.map(make);

/** The outline of a wall under a roof line, from a to b. */
const under = (line: V2[], a: number, b: number, from: number): V2[] => {
  const h = (p: number) => { const i = Math.max(1, line.findIndex((q) => q[0] >= p)), [s, e] = [line[i - 1], line[i]]; return s[1] + ((e[1] - s[1]) * (p - s[0])) / (e[0] - s[0]); };
  return [[a, from], [b, from], [b, h(b)], ...line.filter((q) => q[0] > a && q[0] < b).reverse(), [a, h(a)]];
};
const roofOnly = (b: Omit<Block, "wall" | "skip">): Block => ({ ...b, wall: WHITE, skip: ["+u", "-u", "+v", "-v"] });

const SHERFY_BARN = redrawn(-1546.1, 3076.8, 29.2, 45.73, look(RED), SHAKE, [[-4.7, 13.3, -5.6, 7.5, 7], [-10.2, -4.7, -3.2, 7.2, 3.4]], (p) => {
  const line: V2[] = [[-5.6, 6.85], [1.55, 10.95], [8.8, 6.85]];
  p.block({ u: [-4.7, 13.3], v: [-5.6, 8.8], roof: line, wall: RED, upright: true, from: 2, skip: ["-v", "+v", "+u", "-u"] });
  for (const [way, u] of [["+u", 13.3], ["-u", -4.7]] as const) p.wall(way, u, under(line, -5.6, 8.8, 1.95), RED, way === "+u" ? [...each([-3, -1.6, 4.6, 6], (v) => board(v, 5.4, 0.8, 1.1)), ...each([-3, -1.6, 4.6, 6], (v) => board(v, 3.5, 0.8, 1.1)), board(1.55, 8.2, 0.8, 1.3)] : [board(1.55, 8.2, 0.8, 1.3)], true);
  const rows = [-3.1, -0.3, 2.2, 6.05, 8.5, 11.25];
  p.wall("+v", 8.8, [[-4.7, 1.95], [13.3, 1.95], [13.3, 6.85], [-4.7, 6.85]], RED, [...each(rows, (u) => board(u, 5.4, 0.85, 1.15)), ...each(rows, (u) => board(u, 3.6, 0.85, 1.15)), board(4.2, 2.05, 2.1, 2.55)], true);
  p.box(1.65, 8.85, 1.85, 12.8, 0.22, 0.1, WHITE);
  p.box(4.3, 8.1, 1.9, 18, 0.06, 1.4, P("#4c4238"));
  // The uphill side, onto the bank: the great doors are typical, not photographed
  p.wall("-v", -5.6, [[-4.7, -2], [13.3, -2], [13.3, 6.85], [-4.7, 6.85]], RED, [board(4.2, 2.1, 4, 3.6)], true);
  p.wall("+v", 7.4, [[-4.7, -2], [8, -2], [8, 1.95], [-4.7, 1.95]], STONE, [board(-2.4, -0.25, 1.15, 2), board(-0.35, 0.85, 1.2, 0.85), board(1.8, -0.25, 1.2, 2), board(5.35, -0.25, 3.1, 2)]);
  p.wall("+u", 8, [[-5.6, -2], [7.4, -2], [7.4, 1.95], [-5.6, 1.95]], STONE); // the open wagon bay at the road end
  p.wall("+v", -5.4, [[8, -2], [13.3, -2], [13.3, 1.95], [8, 1.95]], P("#3a322a"));
  p.wall("+u", 13.3, [[-5.6, -2], [8.8, -2], [8.8, 1.95], [-5.6, 1.95]], RED, [], true); p.wall("-u", 13.2, [[-5.6, -2], [8.8, -2], [8.8, 1.95], [-5.6, 1.95]], P("#3a322a"));
  p.box(12.95, 8.75, -1.5, 0.7, 3.5, 0.1, RED);
  p.wall("-u", -4.7, [[-5.6, -2], [7.4, -2], [7.4, 1.95], [-5.6, 1.95]], STONE);
  p.block({ u: [-10.2, -4.7], v: [-3.2, 7.2], ridge: "v", roof: [[-10.2, 2.9], [-4.7, 5.45]], wall: RED, upright: true, skip: ["+u"], open: { "+v": [board(-8.9, 0.75, 0.75, 1.1), board(-5.9, -0.2, 1.55, 2.5)] } });
});

const SHERFY_HOUSE = redrawn(-1542.2, 3006, 23.6, 45.86, look(BRICK, { lintel: "stone", lintelFinish: P("#c9c2b3"), shutter: GREEN, winW: 0.9 }), SHAKE, [[-0.3, 6.5, 0.9, 10.8, 6], [-6.6, -0.3, 1, 10.6, 5.4]], (p) => {
  const bays = [2, 4, 5.9, 7.8, 9.7];
  p.block({ u: [-0.3, 6.5], v: [0.9, 10.8], ridge: "v", roof: [[-0.3, 5.7], [3.1, 7.8], [6.5, 5.7]], wall: BRICK, open: { "+u": [...each(bays, (v) => win(v, 3.4, 0.9, 1.5)), ...each([2, 4, 7.8, 9.7], (v) => win(v, 0.7, 0.9, 1.6)), door(5.9, 0.2, 1, 2.2)], "+v": [...each([1.4, 4.8], (u) => win(u, 3.4, 0.9, 1.5)), ...each([1.4, 4.8], (u) => win(u, 0.7, 0.9, 1.6))] } });
  p.block({ u: [-6.6, -0.3], v: [1, 10.6], roof: [[1, 5], [5.9, 6.2], [10.6, 5]], wall: BRICK, skip: ["+u"], open: { "-u": [win(3.4, 3.1), win(8.2, 3.1), win(3.4, 0.7), door(6, 0.2)] } });
  for (const v of [1.5, 10.2]) p.chimney(3.1, v, 6.8, 8.9, 0.9, 0.6, CHIMNEY);
});

const TROSTLE_BARN = redrawn(-982, 3187.2, 42.1, 35.39, look(BRICK), SHAKE, [[-7.3, 7.6, -10.7, -2.7, 4], [-5, 7.6, -2.7, 2, 5], [-7.3, 7.6, 2, 10.7, 4], [-7.2, 9, 10.7, 14.7, 3]], (p) => {
  const line: V2[] = [[-7.3, 4], [1.7, 9.7], [9.3, 4.9]], EDGE = 5.6, PAINTED = finish(Mat.PaintedBrick, "#e3dfd4");
  const notch: V2[] = [[-5, 5.45], [1.7, 9.7], [9.3, 4.9]];
  p.block(roofOnly({ u: [-7.3, 9.3], v: [-10.7, -2.7], ridge: "v", roof: line, verge: 0.12 })); p.block(roofOnly({ u: [-5, 9.3], v: [-2.7, 2], ridge: "v", roof: notch, verge: 0 })); p.block(roofOnly({ u: [-7.3, 9.3], v: [2, 10.7], ridge: "v", roof: line, verge: 0.12 }));
  for (const [way, v] of [["+v", 10.7], ["-v", -10.7]] as const) {
    p.wall(way, v, under(line, -7.3, EDGE, 0.9), BRICK, [{ at: 1.7, y: 7.75, w: 0.45, h: 0.75, kind: "gap" }]);
    p.wall(way, v, [[-7.3, -2.2], [7.6, -2.2], [7.6, 0.9], [-7.3, 0.9]], STONE); p.wall(way, v, under(line, EDGE, 9.3, 1.3), BOARD, [], true);
    if (p.near) for (const c of [0.75, 2.65]) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) // diamonds of missing bricks, for air
      if (Math.abs(i) + Math.abs(j) <= 3) p.box(c + i * 0.13, v + (way === "+v" ? 0.012 : -0.012), 6.45 + j * 0.17, 0.075, 0.09, 0.02, NIGHT, "");
  }
  p.box(2.2, 10.71, 5.3, 0.28, 0.24, 0.02, NIGHT, ""); // the cannonball hole
  for (const [a, b] of [[-10.7, -2.7], [2, 10.7]]) { p.wall("-u", -7.3, [[a, 0.9], [b, 0.9], [b, 4], [a, 4]], BRICK); p.wall("-u", -7.3, [[a, -1.5], [b, -1.5], [b, 0.9], [a, 0.9]], STONE); }
  p.wall("+v", -2.7, under(line, -7.3, -5, -1), BRICK); p.wall("-v", 2, under(line, -7.3, -5, -1), BRICK);
  p.wall("-u", -5, [[-2.7, 1], [2, 1], [2, 5.45], [-2.7, 5.45]], BOARD, [board(-0.35, 1.9, 3.8, 3.3)], true);
  p.wall("+u", 9.3, [[-10.7, 1.3], [10.7, 1.3], [10.7, 4.9], [-10.7, 4.9]], BOARD, [], true); p.box(8.4, 0, 1.24, 1.8, 0.06, 21.4, P("#5b5147"));
  p.wall("+u", 7.6, [[-10.7, -2.2], [10.7, -2.2], [10.7, 1.3], [-10.7, 1.3]], PAINTED, [...each([-9, -4.6, -0.2, 4.2, 8.6], (v) => board(v, -0.85, 1.15, 1.95)), ...each([-6.8, -2.4, 2, 6.4], (v) => win(v, 0, 0.8, 0.8))]);
  p.block({ u: [-7.2, 9], v: [10.7, 14.7], roof: [[10.7, 4.9], [14.7, 2.6]], wall: BOARD, skip: ["-v"], open: { "+v": [board(1.2, -0.5, 2.6, 2.6, P("#e3e1d9")), board(7.4, -0.8, 2, 2.9, P("#e3e1d9"))] } });
});

const TROSTLE_HOUSE = redrawn(-944.6, 3239.1, -59, 32.15, look(BOARD, { shutter: GREEN, door: P("#77706a"), winW: 0.9 }), SHAKE, [[-14.2, 1.3, -4.7, 4.7, 5.5]], (p) => {
  p.block({ u: [-14.2, 1.3], v: [-4.7, 4.7], roof: [[-4.7, 5.35], [0, 8], [4.7, 5.35]], wall: BOARD, open: { "-v": [...each([-10.7, -4.4, -0.8], (u) => win(u, 3.2, 0.9, 1.5)), win(-10.7, 0.75, 0.9, 1.6), door(-8.5, 0.15), win(-4.4, 0.75, 0.9, 1.6)], "-u": [...each([-2.2, 1.6], (v) => win(v, 3.2, 0.9, 1.5)), win(-2.2, 0.75, 0.9, 1.6), { ...win(0, 6.1, 0.5, 0.8), shutters: false }], "+v": [...each([-11, -6, -1.5], (u) => win(u, 3.2, 0.9, 1.5)), ...each([-11, -1.5], (u) => win(u, 0.75, 0.9, 1.6)), door(-3.4, 0.15)] } });
  for (const [v, w, u0, u1] of [[-4.7, -6.4, -5.6, -1.4], [4.7, 6.8, -5.4, 0.3]]) { // porches
    p.block(roofOnly({ u: [u0, u1], v: v < 0 ? [w, v] : [v, w], roof: v < 0 ? [[w, 2.5], [v, 3.3]] : [[v, 3.5], [w, 2.6]], eave: 0.15 }));
    for (const u of [u0 + 0.1, (u0 + u1) / 2, u1 - 0.1]) p.post(u, w * 0.98, -0.8, 2.6, 0.13, WHITE);
    p.box((u0 + u1) / 2, (v + w) / 2, -0.9, u1 - u0, 1, Math.abs(w - v), GREY);
  }
  for (const u of [-5, 0.6]) p.chimney(u, -0.4, 7.2, 8.7, 0.7, 0.6, CHIMNEY);
});

const KLINGEL = redrawn(-1296.2, 2739.1, 41.2, 49.65, look(BOARD, { winW: 0.85 }), SHAKE, [[-4.2, 4.2, -3.7, 5.4, 5]], (p) => {
  const LOG = finish(Mat.Clapboard, "#efede7"), ups = [-2.3, 0.7, 3.4];
  p.block({ u: [-4.2, 4.2], v: [-3.7, 5.4], ridge: "v", roof: [[-4.2, 4.85], [0, 7.1], [4.2, 4.85]], wall: LOG, open: { "-u": [...each(ups, (v) => win(v, 3, 0.85, 1.5)), door(-2.2, 0.15, 1, 2.1), win(0.7, 0.8, 0.85, 1.55), win(3.4, 0.8, 0.85, 1.55)], "-v": [door(-1.2, 0.1, 0.95, 2), board(0.3, 5.6, 0.5, 0.6, P("#dcd9d0"))], "+u": [win(-1.5, 3), win(3, 3), win(3, 0.8), door(0.4, 0.15)] } });
  p.block(roofOnly({ u: [-5.8, -4.2], v: [-3.5, 0.1], ridge: "v", roof: [[-5.8, 2.35], [-4.2, 2.95]], eave: 0.15, verge: 0.1 })); for (const v of [-3.4, 0]) p.post(-5.7, v, -0.4, 2.4, 0.13, WHITE); p.box(-5, -1.7, -0.5, 1.6, 0.6, 3.6, GREY);
  p.block(roofOnly({ u: [-1.9, -0.5], v: [-4.5, -3.7], roof: [[-4.5, 2.25], [-3.7, 2.6]], eave: 0.1, verge: 0.1 }));
  p.chimney(0, 4.95, 6.6, 8.2, 0.95, 0.7, CHIMNEY);
});

const BRYAN_HOUSE = redrawn(-348.1, 1699.8, -5.5, 53.94, look(BOARD, { winW: 0.75 }), SHAKE, [[-5.5, 1.5, 0.4, 6.5, 3.5]], (p) => {
  p.block({ u: [-5.5, 1.5], v: [0.4, 4.3], roof: [[0.4, 4.3], [2.45, 5.6], [4.3, 4.6]], wall: BOARD, eave: 0.2, open: { "-u": [{ ...win(1.5, 3.25, 0.4, 0.7), panes: { across: 2, up: 1, down: 1 } }, { ...win(3.6, 3.25, 0.4, 0.7), panes: { across: 2, up: 1, down: 1 } }], "-v": [win(-3.6, 1), win(-0.2, 1)] } });
  p.block({ u: [-5.5, 1.5], v: [4.3, 6.5], roof: [[4.3, 4.15], [6.5, 2.7]], wall: BOARD, skip: ["-v"], open: { "+v": [win(-3.4, 0.95, 0.75, 1.15), door(-1.4, 0.15, 0.9, 1.95), win(0.05, 0.95, 0.75, 1.15)] } });
  p.chimney(1.0, 2.6, 5.1, 6.4, 0.75, 0.6, CHIMNEY);
});

const BRYAN_BARN = redrawn(-376.7, 1709, -2.5, 51.54, look(BOARD), SHAKE, [[-9.8, 2.2, 0.2, 9.3, 4]], (p) => {
  const line: V2[] = [[0.2, 4.25], [4.2, 6.5], [9.3, 3.65]];
  p.block({ u: [-9.8, 2.2], v: [0.2, 9.3], roof: line, wall: BOARD, upright: true, skip: ["+v"], open: { "-v": [board(-3.8, 0.3, 3.4, 3.2, P("#e2e0d8"))] } });
  p.wall("+v", 9.3, [[-9.8, -2], [-2.6, -2], [-2.6, 2.2], [1.9, 2.2], [1.9, -2], [2.2, -2], [2.2, 3.65], [-9.8, 3.65]], BOARD, [board(-7.4, 0.4, 1.3, 2.1, P("#e2e0d8"))], true);
  p.wall("+v", 6.6, [[-2.6, -2], [2.1, -2], [2.1, 3.6], [-2.6, 3.6]], P("#c9c6bc"), [board(-0.8, 0.2, 1.2, 1.9, P("#b9b6ac"))], true);
  p.wall("+u", -2.55, [[6.6, -2], [9.3, -2], [9.3, 3.6], [6.6, 3.6]], BOARD, [], true); p.wall("-u", 2.1, [[6.6, -2], [9.3, -2], [9.3, 3.6], [6.6, 3.6]], BOARD, [], true);
});

const LEISTER = redrawn(-84.6, 1826, -7.4, 42.84, look(BOARD, { winW: 0.8 }), SHAKE, [[-5.6, 2.5, -2.7, 2.6, 3.5], [0.75, 2.5, 2.6, 4.6, 2.6]], (p) => {
  p.block({ u: [-5.6, 2.5], v: [-2.7, 2.6], roof: [[-2.7, 3.4], [0.45, 4.95], [2.6, 4]], wall: BOARD, eave: 0.18, open: { "-v": [win(-3.7, 0.8, 0.7, 1.1), win(0.4, 0.8, 0.7, 1.1)], "+v": [win(-3.1, 0.75, 0.75, 1.3), door(-1.95, 0.1, 0.95, 2), win(-0.1, 0.75, 0.75, 1.3)] } });
  p.block(roofOnly({ u: [-5.8, 2.7], v: [2.6, 4.7], roof: [[2.6, 3.55], [4.7, 2.6]], eave: 0.15, verge: 0.1 }));
  p.block({ u: [0.75, 2.5], v: [2.6, 4.6], roof: [[2.6, 3.5], [4.6, 2.6]], wall: BOARD, upright: true, skip: ["-v"] });
  p.box(-2.45, 3.65, -1.3, 6.3, 1.3, 2, GREY); for (const u of [-5.5, -2.9, -1.6, 0.65]) p.post(u, 4.55, 0, 2.6, 0.12, WHITE);
  for (const [a, b] of [[-5.5, -2.9], [-1.6, 0.65]]) for (const h of [0.45, 0.8]) p.box((a + b) / 2, 4.55, h, b - a, 0.14, 0.04, WHITE, "");
  p.chimney(-4.5, 0.45, 4.6, 5.95, 0.65, 0.7, CHIMNEY);
});

const LEE = redrawn(-1197, -448.3, 29, 42.6, look(TAWNY, { door: WHITE, winW: 0.85 }), SHAKE, [[-3.7, 7, -4.6, 5.2, 4]], (p) => {
  const line: V2[] = [[-5.6, 3.15], [1.35, 7.05], [8.7, 3.15]];
  p.block(roofOnly({ u: [-5.6, 8.7], v: [-4.6, 5.2], ridge: "v", roof: line, eave: 0.1 }));
  for (const [way, v] of [["+v", 5.2], ["-v", -4.6]] as const) p.wall(way, v, under(line, -3.7, 7, -2), TAWNY, [win(-0.2, 3.7, 0.75, 1.2), win(2.9, 3.7, 0.75, 1.2), ...(way === "+v" ? [door(4.6, 0.3), win(-1.8, 0.9)] : [win(-1.2, 0.9), win(4.4, 0.9)])]);
  p.wall("+u", 7, [[-4.6, -2], [5.2, -2], [5.2, 4.1], [-4.6, 4.1]], TAWNY, [win(2, 0.9, 0.9, 1.5), door(-1.1, 0.15, 1, 2.1), win(-2.9, 0.9, 0.9, 1.5)]);
  p.wall("-u", -3.7, [[-4.6, -2], [5.2, -2], [5.2, 4.2], [-4.6, 4.2]], TAWNY, [win(3.1, 0.9, 0.9, 1.5), door(1.2, 0.15, 0.95, 2.1), win(-2, 0.9, 0.9, 1.5)]);
  p.box(7.85, 0.3, -1, 1.7, 1.1, 9.8, GREY); for (const v of [-4.4, -2, 0.4, 2.8, 5]) p.post(8.55, v, 0, 3.2, 0.13, WHITE);
  for (const v of [-4.1, 4.7]) p.chimney(1.35, v, 6.3, 8.2, 0.95, 0.75, CHIMNEY);
});

const ROSE = redrawn(-1552.8, 3769.6, 67.4, 35.85, look(TAWNY, { shutter: GREEN, door: WHITE, winW: 0.95 }), SHAKE, [[-0.3, 10.6, -6.3, 5.2, 6], [-9.2, -0.3, -4.9, 5.3, 3.5]], (p) => {
  const bays = [-5, -2.7, -0.5, 1.7, 4];
  p.block({ u: [-0.3, 10.6], v: [-6.3, 5.2], ridge: "v", roof: [[-0.3, 5.85], [5.3, 9.2], [10.6, 6]], wall: TAWNY, open: { "+u": [...each(bays, (v) => win(v, 3.5, 0.95, 1.6)), ...each([-5, -2.7, 1.7, 4], (v) => win(v, 0.7, 0.95, 1.7)), door(-0.5, 0.15, 1.1, 2.3)], ...Object.fromEntries((["+v", "-v"] as const).map((w) => [w, [...each([2.6, 7.8], (u) => win(u, 3.5, 0.95, 1.6)), ...each([2.6, 7.8], (u) => win(u, 0.7, 0.95, 1.7)), { ...win(5.3, 6.7, 0.7, 1), shutters: false }]])) } });
  p.block({ u: [-9.2, -0.3], v: [-4.9, 5.3], roof: [[-4.9, 2.75], [1.4, 5.85], [5.3, 3.9]], wall: TAWNY, skip: ["+u"], open: { "-v": [{ ...win(-7.4, 0.7, 0.85, 1.4), shutters: false }, door(-4.8, 0.1), { ...win(-2.2, 0.7, 0.85, 1.4), shutters: false }], "+v": [{ ...win(-7.2, 0.7), shutters: false }, { ...win(-3, 0.7), shutters: false }], "-u": [{ ...win(1.4, 3.3, 0.7, 1.1), shutters: false }] } });
  p.block({ u: [-5.6, -4], v: [-3.6, -0.6], roof: [[-3.6, 4.85], [-0.6, 5.2]], wall: BOARD, from: 3, eave: 0.12, verge: 0.12, open: { "-v": [{ ...win(-4.8, 3.65, 0.7, 0.95), shutters: false }] } });
  p.block(roofOnly({ u: [10.6, 12.3], v: [-6.2, 5.1], ridge: "v", roof: [[10.6, 3.6], [12.3, 3]], eave: 0.15 })); p.box(11.5, -0.55, -1.5, 1.7, 1.5, 11.3, GREY); for (const v of [-6, -3.3, -0.6, 2.2, 4.9]) p.post(12.2, v, 0, 3, 0.14, WHITE);
  for (const v of [-5.7, 4.6]) p.chimney(5.3, v, 8.2, 10.4, 1, 0.75, CHIMNEY);
});

const HUMMELBAUGH = redrawn(-41.1, 2547, 17, 34.83, look(BOARD, { winW: 0.8 }), SHAKE, [[-3.7, 5.3, -0.3, 8.3, 4]], (p) => {
  p.block({ u: [-3.7, 5.3], v: [-0.3, 8.3], ridge: "v", roof: [[-3.7, 3], [2, 6.75], [5.3, 4.75]], wall: BOARD, open: { "+u": [win(6.6, 2.9), win(1.5, 2.9), win(6.6, 0.6), door(5, 0.1), win(1.5, 0.6)], "+v": [win(2.8, 2.7, 0.8, 1.45), board(2.4, 4.9, 0.7, 0.8, P("#d5d2c8")), win(-0.6, 0.6, 0.7, 1.35), door(-1.9, 0.05, 0.85, 1.9), win(-1.9, 2.25, 0.6, 0.9)] } });
  p.chimney(2, 7.7, 6.2, 8.1, 0.85, 0.65, CHIMNEY);
});

const WEIKERT = redrawn(-333.8, 3223.6, -41.8, 38.56, look(TAWNY, { winW: 0.85, door: WHITE }), SHAKE, [[-6.7, 2.8, -4.3, 3.4, 5]], (p) => {
  p.block({ u: [-6.7, 2.8], v: [-4.3, 3.4], roof: [[-4.3, 5.5], [-0.5, 7.9], [3.4, 5.2]], wall: TAWNY, gable: [5.2, BOARD], open: { "-v": [...each([-5, -2, 1], (u) => win(u, 3.3)), win(-5, 0.8), door(-2, 0.1), win(1, 0.8)], "+v": [...each([-5, 1], (u) => win(u, 3.3)), ...each([-5, 1], (u) => win(u, 0.8)), door(-2, 0.1)], ...Object.fromEntries((["+u", "-u"] as const).map((w) => [w, [win(-2.3, 3.3), win(1.5, 3.3), win(-2.3, 0.8), win(1.5, 0.8), win(-0.5, 5.7, 0.8, 1.2)]])) } });
  p.block(roofOnly({ u: [-6.5, 2.6], v: [3.4, 5.2], roof: [[3.4, 3.6], [5.2, 2.8]], eave: 0.15 })); for (const u of [-6.3, -3.4, -0.5, 2.4]) p.post(u, 5.1, -0.4, 2.8, 0.13, WHITE);
  for (const u of [-6.1, 2.2]) p.chimney(u, -0.5, 7.3, 8.8, 0.65, 0.8, CHIMNEY);
});

/** The brick Codori house: massing measured through the trees; only its colour and corner show in photographs. */
const CODORI_HOUSE = redrawn(-762, 2173.2, 34, 44.4, look(BRICK, { lintel: "stone", lintelFinish: P("#c9c2b3"), shutter: GREEN, winW: 0.95 }), SHAKE, [[-5.6, 8.6, -1.7, 3.7, 7], [-5.6, -0.3, 3.7, 9, 7], [-0.3, 8.3, 3.7, 6.8, 4]], (p) => {
  const two = (ats: number[]) => [...each(ats, (a) => win(a, 4, 0.95, 1.7)), ...each(ats, (a) => win(a, 0.8, 0.95, 1.8))];
  p.block({ u: [-5.6, 8.6], v: [-1.7, 3.7], roof: [[-1.7, 6.9], [1, 8.35], [3.7, 6.9]], wall: BRICK, open: { "-v": two([-4, -1.2, 1.6, 4.4, 7.2]), "+u": two([-0.2, 2.2]), "-u": two([1]) } });
  p.block({ u: [-5.6, -0.3], v: [2, 9], ridge: "v", roof: [[-5.6, 6.8], [-2.95, 8.25], [-0.3, 6.8]], wall: BRICK, skip: ["-v"], open: { "-u": [...two([7.6]), win(4.6, 4, 0.95, 1.7), door(4.6, 0.2, 1.1, 2.4)], "+v": two([-4.4, -1.5]) } });
  p.block({ u: [-0.3, 8.3], v: [3.7, 6.8], roof: [[3.7, 5.2], [6.8, 4]], wall: BRICK, skip: ["-u", "-v"], open: { "+v": [win(1.5, 0.8), door(4, 0.2), win(6.5, 0.8)] } });
  for (const u of [-5, 8]) p.chimney(u, 1, 7.6, 9.5, 0.7, 0.9, CHIMNEY);
});

const shed = (x: number, z: number, yaw: number, floor: number, u: [number, number], v: [number, number], line: V2[]): Hero => redrawn(x, z, yaw, floor, look(RED), SHAKE, [[u[0], u[1], v[0], v[1], 3.5]], (p) => {
  const mid = (v[0] + v[1]) / 2, tall = [board(mid - 1.5, 0.4, 0.45, 2.4), board(mid, 1.5, 0.5, 3), board(mid + 1.5, 0.4, 0.45, 2.4)];
  p.block({ u, v, roof: line, wall: RED, open: { "-u": tall, "+u": tall } });
  for (const a of u) for (const b of v) p.box(a, b, -2, 0.2, line[0][1] + 2, 0.2, WHITE);
});

/** Red boards on a stone footing. The stone lean-to end faces the house. */
const KLINGEL_BARN = redrawn(-1284.6, 2766.2, 43, 48.25, look(RED), SHAKE, [[-4.9, 5.8, -7, 11.6, 5]], (p) => {
  const base: [number, Finish] = [0.7, STONE];
  p.block({ u: [-4.9, 5.8], v: [-2.6, 11.6], ridge: "v", roof: [[-4.9, 4.7], [0.2, 7.45], [5.8, 4.7]], wall: RED, base, upright: true, open: { "-u": [board(4.5, 0.75, 3.4, 3.2), board(-0.6, 0.75, 1.1, 2)], "+u": [board(4.5, 0.75, 3.4, 3.2)], "-v": [board(0.3, 5.3, 0.9, 1.1)], "+v": [board(0.3, 5.3, 0.9, 1.1), board(-2.6, 0.75, 1.1, 2)] } });
  p.block({ u: [-3.8, 3.6], v: [-7, -2.6], roof: [[-7, 3.6], [-2.6, 5]], wall: RED, base, upright: true, skip: ["+v"], open: { "-v": [board(-1.6, 0.75, 1.1, 2), board(1.6, 1.3, 0.8, 0.9)] } });
});

const ROSE_SHED = redrawn(-1541.6, 3759.2, 23.6, 35.7, look(BOARD), SHAKE, [[-0.3, 5.2, -0.6, 5.2, 3.5]], (p) => {
  p.block({ u: [-0.3, 5.2], v: [-0.6, 5.2], ridge: "v", roof: [[-0.3, 3.1], [2.4, 4.7], [5.2, 3.1]], wall: BOARD, open: { "-v": [board(2.4, 0.1, 1, 2, P("#dcd9d0"))], "+v": [win(2.4, 0.9, 0.7, 1)] } });
});

export const FARMS: Record<string, Hero> = {
  w710894139: SHERFY_BARN, w453157380: SHERFY_HOUSE, w779244442: TROSTLE_BARN, w779244444: TROSTLE_HOUSE, w451797629: KLINGEL,
  w451707950: BRYAN_HOUSE, w453139006: BRYAN_BARN, w710678007: LEISTER, w711547735: LEE, w453156093: ROSE, w710675406: HUMMELBAUGH, w776823596: WEIKERT,
  w779833688: CODORI_HOUSE, w710894140: KLINGEL_BARN, w778490272: ROSE_SHED,
  w779833687: shed(-765.7, 2212.3, 34.1, 42.08, [-4.3, 5.3], [0.1, 9.9], [[0.1, 3.5], [5.2, 5.95], [9.9, 3.75]]),
  w779833685: shed(-810, 2238, 42, 42.4, [-5.5, 7.6], [0.5, 10.3], [[0.5, 4.8], [5.5, 7.3], [10.3, 4.8]]),
};
