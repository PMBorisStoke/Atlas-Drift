import { finish, Mat, type Finish, type V2 } from "../render/mesh";
import type { Look } from "./facade";
import type { Hero } from "./heroes";
import { redrawn, type Hole, type Plan, type Way } from "./kit";

/**
 * Landmarks in town. Walls and roofs are placed from the 2017 lidar; fronts follow photographs on Wikimedia Commons
 * (named at each building), used for reference only. Backs and sides that no photograph shows are kept plain.
 * Every frame here has u pointing east and v south, except the Dobbin House, which stands at an angle.
 */
const P = (hex: string) => finish(Mat.Plain, hex), B = (hex: string) => finish(Mat.Brick, hex), S = (hex: string) => finish(Mat.Seam, hex);
const WHITE = P("#eceae3"), SHAKE = finish(Mat.Slate, "#5d5750"), GREY = finish(Mat.Ashlar, "#96928a"), NIGHT = P("#2c3034"), SIX = { across: 3, up: 2, down: 2 }, TWO = { across: 2, up: 1, down: 1 };
const look = (wall: Finish, more: Partial<Look> = {}): Look => ({ wall, trim: WHITE, door: P("#6d2a26"), lintel: "none", panes: SIX, cornice: 0, winW: 0.9, winH: 1.6, ...more });
const w = (at: number, y: number, W = 0.9, h = 1.6, shutters = false): Hole => ({ at, y, w: W, h, shutters });
const door = (at: number, y: number, W = 1, h = 2.1): Hole => ({ at, y, w: W, h, kind: "door" });
const each = (ats: number[], make: (at: number) => Hole) => ats.map(make);

/** A half-round head over a window: trim, then glass. */
function head(p: Plan, way: Way, d: number, at: number, y: number, W: number, trim: Finish, glass: Finish = NIGHT): void {
  const o = way[0] === "+" ? 1 : -1;
  p.disc(way, d + o * 0.03, at, y - 0.02, W / 2 + 0.1, trim, 0, Math.PI); p.disc(way, d + o * 0.05, at, y, W / 2, glass, 0, Math.PI);
}

/** Gettysburg Lincoln Railroad Station from Carlisle Street 2013.jpg; Gettysburg Station and tracks.jpg. */
const STATION = redrawn(30, -124, 0, 28.8, look(B("#c08f34"), { trim: P("#46563c"), panes: TWO, door: P("#46563c"), lintel: "stone", lintelFinish: P("#46563c") }), S("#80524b"), [[-23.2, -15.4, -4.2, 6.5, 8.6], [-15.4, 2, -3.6, 6.3, 3.6]], (p) => {
  const OCHRE = p.look.wall, GREEN = P("#46563c"), RUST = P("#6b3a30"), v0 = -4.2, v1 = 6.5, bays = [-2.9, 0.35, 2.1, 5.2];
  p.block({ u: [-23.2, -15.4], v: [v0, v1], roof: [[v0, 8.6], [v1, 8.6]], eave: 0, verge: 0, wall: OCHRE, base: [0.25, GREY], open: { "-u": [...each(bays, (v) => w(v, 5, 0.85, 1.6)), door(-2.9, 0.25, 1, 2.75), w(0.35, 0.9, 0.95, 2.1), w(2.1, 0.9, 0.95, 2.1), door(5.2, 0.25, 1, 2.75)], "-v": each([-21, -17.6], (u) => w(u, 5, 0.85, 1.6)), "+v": each([-21, -17.6], (u) => w(u, 5, 0.85, 1.6)) } });
  for (const v of bays) { head(p, "-u", -23.2, v, 6.6, 0.85, GREEN, RUST); p.box(-23.3, v, 3.15, 0.3, 0.35, 1.3, GREEN, ""); }
  for (const u of [-21, -17.6]) { head(p, "-v", v0, u, 6.6, 0.85, GREEN, RUST); head(p, "+v", v1, u, 6.6, 0.85, GREEN, RUST); }
  for (const v of [v0 + 0.3, -1.4, 3.7, v1 - 0.3]) p.box(-23.3, v, 0, 0.3, 7.6, 0.6, OCHRE, ""); // brick piers between the bays
  const cu = -19.3, cv = (v0 + v1) / 2, du = 7.8, dv = v1 - v0;
  p.box(cu, cv, 7.55, du + 0.3, 0.55, dv + 0.3, GREEN, ""); p.box(cu, cv, 8.1, du + 0.12, 0.5, dv + 0.12, OCHRE, ""); p.box(cu, cv, 8.6, du + 1.9, 0.22, dv + 1.9, GREEN, "");
  if (p.near) for (let i = 0; i < 9; i++) p.box(-23.5, v0 + 0.3 + ((dv - 0.6) * i) / 8, 8, 0.65, 0.6, 0.2, GREEN, "");
  p.hip(cu - du / 2 - 0.95, cu + du / 2 + 0.95, v0 - 0.95, v1 + 0.95, 8.82, 9.9, p.cover);
  p.block({ u: [-24.1, -20], v: [-1.6, 3.9], roof: [[-1.6, 8.8], [1.15, 9.95], [3.9, 8.8]], wall: GREEN, from: 8.7, eave: 0.1, verge: 0.1 });
  // the belfry
  const bu = -18.8, bv = 1.5; p.box(bu, bv, 9, 3, 1.4, 3, OCHRE, "");
  for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(bu + a * 1.1, bv + b * 1.1, 10.4, 0.6, 2.7, 0.6, OCHRE, "");
  p.box(bu, bv, 12.8, 2.9, 0.5, 2.9, OCHRE, ""); p.box(bu, bv, 13.3, 4, 0.2, 4, GREEN, ""); p.hip(bu - 2, bu + 2, bv - 2, bv + 2, 13.5, 14.5, p.cover); p.box(bu, bv, 14.4, 0.07, 1, 0.07, GREEN, "");
  // the low waiting room, then an open platform roof on posts
  p.block({ u: [-15.4, 2], v: [-3.4, 6.3], roof: [[-3.4, 4], [1.6, 5], [6.3, 4]], wall: OCHRE, base: [0.25, GREY], eave: 1.4, open: { "-v": [w(-13, 1, 1.9, 1.9), w(-10, 1), door(-8, 0.25), w(-5.6, 1), w(-3.4, 1), door(-1.4, 0.25), w(0.6, 1)], "+v": each([-12, -8, -4, 0], (u) => w(u, 1)), "+u": [door(1.5, 0.2, 1.5, 2.3)] } });
  p.chimney(-9, 2, 4.6, 6.2, 0.6, 0.6, OCHRE);
  p.block({ u: [2, 24.6], v: [-3.4, 6.3], roof: [[-3.4, 3.8], [1.6, 4.8], [6.3, 3.75]], wall: OCHRE, skip: ["+u", "-u", "+v", "-v"], eave: 0.8 });
  for (let u = 4; u < 25; u += 4) for (const v of [-2.6, 5.4]) { p.box(u, v, -0.5, 0.2, 4.4, 0.2, GREEN, ""); }
  p.rail(2, -2.6, 24, -2.6, -0.1, 1, NIGHT); p.rail(2, 5.4, 24, 5.4, -0.1, 1, NIGHT);
});

/** Adams PA Courthouse 1.JPG and 2.JPG; Adams County Courthouse.jpg. */
const COURTHOUSE = redrawn(-35, 151, 0, 37, look(B("#9b5140"), { panes: TWO, lintel: "stone", lintelFinish: P("#8d867b") }), S("#6d7274"), [[-19.2, 20.6, -7.4, 8.6, 12], [-19.2, -7.7, -13.2, 15.4, 12], [20.6, 21.6, -4.2, 5.4, 12]], (p) => {
  const BRICK = p.look.wall, up = (a: number) => w(a, 6.5, 1.15, 2.9), low = (a: number) => w(a, 1.7, 1.15, 2.5), vent = (a: number): Hole => ({ at: a, y: -0.45, w: 0.9, h: 0.5 }), both = (ats: number[]) => ats.flatMap((a) => [up(a), low(a), vent(a)]);
  const north = [18, 14.3, 10.6, 6.9, 3.2, -0.5, -4.4], base: [number, Finish] = [0.35, GREY], mid = 0.6;
  p.block({ u: [-13, 20.6], v: [-7.4, 8.6], roof: [[-7.4, 12.2], [mid, 14.8], [8.6, 12.2]], wall: BRICK, base, eave: 0.9, verge: 0.9, open: { "-v": both(north), "+v": both(north), "+u": [up(-5.8), up(7)] } });
  p.block({ u: [-19.2, -7.7], v: [-13.2, 15.4], ridge: "v", roof: [[-19.2, 12.1], [-13.5, 14.5], [-7.7, 12]], wall: BRICK, base, eave: 0.9, verge: 0.9, open: { "-v": both([-17, -13.5, -10]), "+v": both([-17, -13.5, -10]), "+u": [up(-10.3), { at: -10.3, y: 1.2, w: 1.7, h: 2.9, kind: "panel", fill: P("#b7b3aa") }], "-u": both([-11, -6, -1, 4, 9, 13]) } });
  for (const u of north) { p.disc("-v", -7.43, u, 9.4, 0.57, WHITE, 0, Math.PI); p.disc("+v", 8.63, u, 9.4, 0.57, WHITE, 0, Math.PI); }
  for (const v of [-5.8, 7]) head(p, "+u", 20.6, v, 9.4, 1.15, WHITE);
  for (let i = 0; i <= north.length; i++) for (const [v, o] of [[-7.4, -1], [8.6, 1]]) p.box(20.05 - i * 3.72, v + o * 0.1, 0.35, 0.65, 10.8, 0.28, BRICK, "");
  // white entablature and brackets all round
  const band = (u0: number, u1: number, v0: number, v1: number) => { p.box((u0 + u1) / 2, (v0 + v1) / 2, 11.1, u1 - u0 + 0.35, 0.35, v1 - v0 + 0.35, WHITE, ""); p.box((u0 + u1) / 2, (v0 + v1) / 2, 11.85, u1 - u0 + 1.5, 0.3, v1 - v0 + 1.5, WHITE, ""); };
  band(-13, 20.6, -7.4, 8.6); band(-19.2, -7.7, -13.2, 15.4);
  if (p.near) for (let u = -7; u <= 20.6; u += 1.23) for (const v of [-7.7, 8.9]) p.box(u, v, 11.35, 0.18, 0.55, 0.6, WHITE, "");
  // the entrance pavilion, its pediment and door
  p.block({ u: [15, 21.6], v: [-4.2, 5.4], roof: [[-4.2, 12.6], [mid, 14.9], [5.4, 12.6]], wall: BRICK, gable: [10.9, WHITE], eave: 0.7, verge: 0.8, open: { "+u": [w(mid, 5.9, 1.5, 2.7), door(mid, -0.1, 1.7, 2.6)] } });
  for (const v of [-2.55, 3.75]) p.box(21.65, v, -1.5, 0.24, 1.85, 3.3, GREY, "");
  head(p, "+u", 21.6, mid, 8.6, 1.5, WHITE); head(p, "+u", 21.6, mid, 2.55, 1.8, WHITE);
  p.box(21.85, mid, 4.05, 0.7, 0.45, 3.4, WHITE, ""); for (const v of [-0.9, 2.1]) p.box(21.75, v, -0.1, 0.35, 4.1, 0.4, WHITE, "");
  for (const v of [-3.7, -1.5, 2.7, 4.9]) p.box(21.7, v, 0.35, 0.3, 10.5, 0.8, BRICK, "");
  p.box(21.9, mid, 12.3, 1.3, 0.32, 11.1, WHITE, ""); if (p.near) for (let v = -4; v <= 5.3; v += 1.15) p.box(21.95, v, 11.75, 0.6, 0.55, 0.2, WHITE, "");
  for (let i = 0; i < 4; i++) p.box(22.1 + i * 0.35, mid, -1.2, 0.36, 1.1 - i * 0.25, 3.6, GREY, "");
  // the clock tower
  const tu = 18.2, sq = (r: number): V2[] => [[-r, -r], [r, -r], [r, r], [-r, r]], frus = (r0: number, y0: number, r1: number, y1: number, f: Finish) => sq(r0).forEach((a, i) => { const b = sq(r0)[(i + 1) % 4], c = sq(r1)[(i + 1) % 4], d = sq(r1)[i]; p.sheet([tu + a[0], mid + a[1], y0], [tu + b[0], mid + b[1], y0], [tu + c[0], mid + c[1], y1], [tu + d[0], mid + d[1], y1], f); });
  const PALE = P("#e2e0da"); p.box(tu, mid, 13, 6.2, 1.9, 6.2, PALE, ""); p.box(tu, mid, 14.9, 5.5, 0.7, 5.5, PALE, ""); frus(2.5, 15.6, 2.2, 21, PALE); p.box(tu, mid, 21, 4.9, 0.3, 4.9, WHITE, ""); p.box(tu, mid, 21.3, 4.4, 1.6, 4.4, PALE, "");
  const LOUVRE = P("#3e423f"), DIAL = P("#7d2b30");
  for (const [way, ax] of [["+u", tu], ["-u", tu], ["+v", mid], ["-v", mid]] as const) {
    const o = way[0] === "+" ? 1 : -1, c = way[1] === "u" ? mid : tu, d = ax + o * 2.5, face: V2[] = [[c - 0.8, 16.3], [c + 0.8, 16.3], [c + 0.8, 18.7], [c - 0.8, 18.7]];
    p.wall(way, d, face, LOUVRE); p.disc(way, d, c, 18.7, 0.8, LOUVRE, 0, Math.PI);
    p.disc(way, ax + o * 2.35, c, 22.6, 1.75, WHITE); p.disc(way, ax + o * 2.4, c, 22.55, 1.15, DIAL); p.disc(way, ax + o * 2.42, c, 22.55, 0.72, P("#c9b9ae")); p.disc(way, ax + o * 2.43, c, 22.55, 0.6, DIAL);
    if (way[1] === "u") p.box(tu + o * 1.4, mid, 22.9, 1.9, 1.35, 2.4, PALE, ""); else p.box(tu, mid + o * 1.4, 22.9, 2.4, 1.35, 1.9, PALE, "");
  }
  p.lathe(tu, mid, [[1.3, 23.8], [0.75, 25], [0.45, 26.4], [0.12, 27.6], [0.2, 27.8], [0.03, 28], [0.03, 29.4]], PALE, 10);
});

/** Jenny Wade House.jpg; JennieWadeHouseGettysburg.jpg. The gable end faces Baltimore Street. */
const WADE = redrawn(27, 842, 0, 44.7, look(B("#8d5742"), { door: P("#7a3026"), shutter: P("#e8e6df"), winW: 0.8, winH: 1.3 }), SHAKE, [[-3.5, 5.3, -4.2, 5, 4]], (p) => {
  const BRICK = p.look.wall, s = (v: number, y: number) => w(v, y, 0.8, 1.25, true);
  p.block({ u: [-3.5, 5.3], v: [-4.2, 5], roof: [[-4.2, 3.8], [0.7, 6.45], [5, 3.9]], wall: BRICK, eave: 0.3, verge: 0.25, open: { "-u": [door(-2.5, 0.6, 0.95, 2.05), s(-0.4, 1.4), s(1.7, 1.4), door(3.6, 0.6, 0.95, 2.05), s(-0.35, 3.85), s(1.7, 3.85)], "+u": [s(-1, 1.4), s(2.4, 1.4), s(0.7, 3.85)], "-v": [s(-1.5, 1.4), s(3, 1.4)], "+v": [s(-1.5, 1.4), door(1.2, 0.6), s(3.6, 1.4)] } });
  p.block({ u: [-3.4, 5.2], v: [5, 7.2], roof: [[5, 3.6], [7.2, 2.6]], wall: BRICK, skip: ["+u", "-u", "+v", "-v"], eave: 0.1, verge: 0.2 }); for (const u of [-3.2, 1, 5]) p.post(u, 7.1, -0.2, 2.7, 0.14, WHITE);
  p.chimney(-1, 0.4, 5.8, 7.7, 0.95, 1.1, BRICK); p.chimney(4.8, 0.4, 5.8, 7.8, 0.7, 1.1, BRICK);
});

/** Dobbin House.jpg; Dobbin Gettysburg 2.JPG. The rear additions are only known from above. */
const DOBBIN = redrawn(-144.5, 907.5, -29.8, 40.35, look(finish(Mat.Fieldstone, "#877459"), { door: P("#7e1f24"), shutter: P("#eceae3"), winW: 0.95, winH: 1.4 }), finish(Mat.Slate, "#716c63"), [[-7.6, 10.6, -5.6, 5.3, 6], [-3, 20, -22, -5.6, 5.5]], (p) => {
  const ROCK = p.look.wall, ats = [-0.6, 1.7, 4, 6.2, 8.5], line: V2[] = [[-5.6, 6.2], [-0.5, 9.85], [5.3, 6.1]], f = 5.3;
  const front = [...each(ats, (u) => w(u, 4.15, 0.9, 1.35)), ...each([ats[0], ats[1], ats[3], ats[4]], (u) => w(u, 1.45, 0.95, 1.5, true)), door(4, 0.55, 1.05, 2.15)], ends = [w(-2.4, 6.6, 0.6, 0.9), w(1.6, 6.6, 0.6, 0.9)];
  p.block({ u: [-7.6, 10.6], v: [-5.6, f], roof: line, wall: ROCK, skip: ["+v", "-u"], eave: 0.35, verge: 0.2, open: { "+u": ends } });
  // the front, with the two-storey corner porch cut out of its left end
  p.wall("+v", f, [[-2.8, -2], [10.6, -2], [10.6, 6.1], [-2.8, 6.1]], ROCK, front); p.wall("+v", f, [[-7.6, -2], [-2.8, -2], [-2.8, 2.9], [-7.6, 2.9]], ROCK, [door(-3.7, 0.55, 0.85, 1.9), w(-5.6, 1.2, 0.8, 1.1)]);
  p.wall("-u", -7.6, [[-5.6, -2], [f, -2], [f, 2.9], [2.7, 2.9], [2.7, 7.75], [-0.5, 9.85], [-5.6, 6.2]], ROCK, [w(-2.4, 4.1), w(-2.4, 1.4)]);
  p.wall("+v", 2.7, [[-7.6, 2.9], [-2.8, 2.9], [-2.8, 7.7], [-7.6, 7.7]], WHITE, [w(-5.3, 3.8, 0.8, 1.3), door(-3.7, 3, 0.85, 1.95)]); p.wall("-u", -2.8, [[2.7, 2.9], [f, 2.9], [f, 6.1], [2.7, 7.75]], WHITE); p.box(-5.2, 4, 2.75, 4.8, 0.16, 2.6, WHITE, "");
  p.box(-7.5, f - 0.12, 2.9, 0.2, 3.3, 0.2, WHITE, ""); for (const h of [3.3, 3.65, 4]) { p.box(-5.2, f - 0.1, h, 4.8, 0.14, 0.07, WHITE, ""); p.box(-7.5, 4, h, 0.07, 0.14, 2.6, WHITE, ""); } p.box(-5.2, f - 0.1, 5.85, 4.8, 0.3, 0.2, WHITE, "");
  p.chimney(-1.9, -0.8, 9, 10.9, 0.95, 0.8, B("#8f4a38")); p.chimney(10, -1.2, 8.8, 11, 0.8, 1, B("#8f4a38"));
  // white board fence, and what the lidar shows behind and beside
  for (const [a, b] of [[-8.5, 3], [5, 12]]) { for (const h of [0.85, 1.15, 1.45]) p.box((a + b) / 2, 8.4, h, b - a, 0.14, 0.05, WHITE, ""); for (let u = a; u <= b + 0.01; u += (b - a) / Math.round((b - a) / 2.3)) p.box(u, 8.4, -0.3, 0.14, 2, 0.14, WHITE, ""); }
  const SIDING = finish(Mat.Clapboard, "#e4e1d8");
  p.block({ u: [-3, 11], v: [-8.6, -5.6], roof: [[-8.6, 5.9], [-5.6, 6.2]], wall: ROCK, skip: ["+v"], open: { "-v": each([0, 4, 8], (u) => w(u, 3.6)) } });
  p.block({ u: [11, 14.4], v: [-6, 5.2], roof: [[-6, 6.9], [-4, 7.1], [5.2, 3.8]], wall: SIDING, eave: 0.5, open: { "+v": [{ at: 12.7, y: 0.6, w: 2.6, h: 2.3, kind: "gap" }] } });
  p.block({ u: [3, 20], v: [-21.5, -8.6], roof: [[-21.5, 5.5], [-15, 6.6], [-8.6, 5.5]], wall: SIDING, open: { "-v": each([5, 8.5, 12, 15.5, 18], (u) => w(u, 1.4)), "+u": each([-18, -14.5, -11], (v) => w(v, 1.4)), "-u": each([-18, -14.5, -11], (v) => w(v, 1.4)) } });
});

/** Journey Through Hallowed Ground Byway - The Shriver House Museum (National Archives 7719712). */
const SHRIVER = redrawn(-18, 482.6, 0, 36.9, look(B("#a06a50"), { door: P("#d9d5ca"), shutter: P("#456a8c"), winW: 0.95, winH: 1.75, lintel: "wood" }), S("#6c6f70"), [[0.6, 10.7, -5.8, 5.7, 7], [-6.8, 0.6, -5.8, -0.6, 6], [-2.6, 0.6, 1.6, 5.7, 6]], (p) => {
  const BRICK = p.look.wall, ats = [-4.6, -2.4, 0, 2.4, 4.6];
  p.block({ u: [0.6, 10.7], v: [-5.8, 5.7], ridge: "v", roof: [[0.6, 7.1], [6, 9], [10.7, 7.1]], wall: BRICK, eave: 0.35, verge: 0.05, open: { "+u": [...each(ats, (v) => w(v, 4.95, 0.95, 1.6, true)), ...each([-4.6, -2.4, 2.4, 4.6], (v) => w(v, 1.9, 0.95, 1.8, true)), door(0, 1.35, 1.1, 2.5), ...each([-4.6, -2.4, 2.4, 4.6], (v) => w(v, 0.15, 0.85, 0.7))], "-v": [w(8.6, 5), w(3.5, 5)], "+v": [w(8.6, 5), w(3.5, 5)], "-u": each([-3.2, 0.5, 3.6], (v) => w(v, 5)) } });
  p.box(10.95, -0.05, 6.75, 0.5, 0.32, 11.6, WHITE, "");
  p.block({ u: [-6.8, 0.6], v: [-5.8, -0.6], roof: [[-5.8, 6.7], [-0.6, 6.2]], wall: BRICK, skip: ["+u"], eave: 0.2, open: { "+v": [w(-5, 4), w(-2.2, 4), w(-5, 1), door(-2.2, 0.2)], "-u": [w(-3.2, 4), w(-3.2, 1)] } });
  p.block({ u: [-2.6, 0.6], v: [1.6, 5.7], roof: [[1.6, 6.4], [5.7, 6.6]], wall: BRICK, skip: ["+u"], eave: 0.2, open: { "-u": [w(3.6, 4), w(3.6, 1)] } });
  for (const v of [-5.2, 5.1]) p.chimney(6, v, 8.4, 10.2, 1, 0.75, BRICK);
  const STEP = P("#a7a49b"); p.box(11.4, 0, -0.5, 1.4, 1.8, 1.7, STEP, ""); for (let i = 0; i < 6; i++) p.box(11.4, 0.85 + i * 0.28 + 0.14, -0.5, 1.4, 1.6 - i * 0.22, 0.28, STEP, "");
  p.rail(12, -0.8, 12, 0.85, 1.3, 0.95, WHITE); p.rail(10.8, -0.8, 12, -0.8, 1.3, 0.95, WHITE);
});

/** The Farnsworth House Inn.jpg shows the street front; the rest is from the lidar. */
const FARNSWORTH = redrawn(-22, 583, 0, 35.2, look(B("#a4513b"), { door: P("#5a1f22"), shutter: P("#2b2833"), trim: P("#34303a"), panes: TWO, winW: 1, winH: 1.8 }), S("#5b5e60"), [[3.4, 11.4, -4.6, 5, 7], [-14.6, 3.4, -3.6, 3.6, 5]], (p) => {
  const BRICK = p.look.wall;
  p.block({ u: [3.4, 11.4], v: [-4.6, 5], ridge: "v", roof: [[3.4, 7], [8.2, 8.9], [11.4, 7.2]], wall: BRICK, eave: 0.45, verge: 0.15, open: { "+u": [...each([-3.1, 0.2, 3.5], (v) => w(v, 4.75, 1, 1.7, true)), w(-3.1, 1.25, 1.05, 2, true), w(0.2, 1.25, 1.05, 2, true), door(3.5, 0.55, 1.05, 2.6)], "+v": [w(5.4, 4.75), w(9, 4.75), w(8.2, 1.3)], "-v": [w(5.4, 4.75), w(9, 4.75)] } });
  p.block({ u: [-3.4, 3.4], v: [-3.6, 3.6], roof: [[-3.6, 6.2], [3.6, 5.9]], wall: BRICK, skip: ["+u"], eave: 0.25, open: { "+v": [w(-1.8, 3.9, 0.9, 1.4), w(1.4, 3.9, 0.9, 1.4), w(-1.8, 1), door(1.4, 0.3)], "-v": [w(-1.8, 3.9, 0.9, 1.4), w(1.4, 3.9, 0.9, 1.4)] } });
  p.block({ u: [-14.6, -3.4], v: [-3.6, 3.6], roof: [[-3.6, 4.4], [0, 5.1], [3.6, 4.4]], wall: finish(Mat.Clapboard, "#d8d4c8"), skip: ["+u"], open: { "+v": [w(-12, 1.1), w(-9, 1.1), door(-6, 0.3)], "-u": [w(0, 1.1)] } });
  p.box(12, 3.5, -0.6, 1.3, 1.15, 1.6, GREY, ""); p.box(12.8, 3.5, -0.6, 0.4, 0.85, 1.6, GREY, ""); p.box(13.15, 3.5, -0.6, 0.35, 0.6, 1.6, GREY, "");
  for (const v of [-4, 4.4]) p.chimney(7.6, v, 8, 10.4, 0.9, 0.7, BRICK);
});

/** Old Dorm postcard (66571); Pennsylvania Hall on Gettysburg Campus at twilight; the 2013 commencement. */
const PENNSYLVANIA_HALL = redrawn(-270, -452.5, -1, 29.8, look(finish(Mat.PaintedBrick, "#efece3"), { door: P("#e6e3da"), winW: 1, winH: 1.7 }), S("#ab433b"), [[-28.8, 22.6, -2.4, 9.2, 14], [-28.8, -17.5, -7.6, 11.4, 14], [11.2, 22.6, -7.6, 11.4, 14], [-12.2, 1.8, 9.2, 16.6, 3]], (p) => {
  const WALL = p.look.wall, rows = (ats: number[]) => ats.flatMap((a) => [w(a, 0.5, 1, 1.3), w(a, 3.6, 1, 1.9), w(a, 7.1, 1, 1.8), w(a, 10.4, 1, 1.6)]), M = -5.2;
  p.block({ u: [-28.8, 22.6], v: [-2.4, 9.2], roof: [[-2.4, 13.4], [3.4, 15.2], [9.2, 13.4]], wall: WALL, eave: 0.6, verge: 0.4, open: { "+v": [...rows([-15.6, -13.4, 3, 5.6, 8.4]), w(-9, 3.6, 1, 1.9), w(-1.4, 3.6, 1, 1.9), door(M, 2.8, 1.7, 3.2), ...each([-9, M, -1.4], (a) => w(a, 7.6, 1, 1.8))], "-v": rows([-15, -11.5, -8, -4.5, -1, 2.5, 6, 9.5]) } });
  for (const [a, b] of [[-28.8, -17.5], [11.2, 22.6]]) {
    const m = (a + b) / 2, side = rows([-5, -1, 3, 8]);
    p.block({ u: [a, b], v: [-7.6, 11.4], roof: [[-7.6, 13.4], [1.9, 15.1], [11.4, 13.4]], wall: WALL, eave: 0.6, verge: 0.5, open: { "+v": rows([m - 3.6, m, m + 3.6]), "-v": rows([m - 3.6, m, m + 3.6]), "-u": a < 0 ? side : [], "+u": a > 0 ? side : [] } });
    for (const v of [-4, 7.6]) p.chimney(a < 0 ? a + 0.8 : b - 0.8, v, 13, 16.4, 0.8, 1.6, WALL);
  }
  // the portico on its high base, four plain Doric columns, and the wide stair
  p.box(M, 12.9, -1, 14, 3.7, 7.6, WALL, ""); p.box(M, 12.9, 2.6, 14.4, 0.2, 8, WHITE, "");
  for (const u of [-5.7, -1.95, 1.95, 5.7]) { p.box(M + u, 15.8, 2.8, 1.35, 0.25, 1.35, WHITE, ""); p.lathe(M + u, 15.8, [[0.58, 3.05], [0.57, 6], [0.46, 10.6], [0.46, 10.7], [0.66, 10.95], [0.66, 11.05]], WHITE, 18); p.box(M + u, 15.8, 11.05, 1.4, 0.25, 1.4, WHITE, ""); }
  p.box(M, 12.9, 11.3, 13.6, 1.7, 7.4, WHITE, ""); p.box(M, 12.95, 13, 14.8, 0.3, 8.5, WHITE, "");
  p.block({ u: [M - 7.2, M + 7.2], v: [3, 16.9], ridge: "v", roof: [[M - 7.2, 13.3], [M, 15.5], [M + 7.2, 13.3]], wall: WHITE, from: 13.2, eave: 0.15, verge: 0.4 });
  for (let i = 0; i < 14; i++) p.box(M, 16.9 + i * 0.34, -1, 9.4, 3.6 - i * 0.2, 0.35, P("#b9b4a8"), "");
  for (const s of [-1, 1]) { p.box(M + s * 5.3, 18, -1, 1.1, 3.7, 2.4, WALL, ""); p.box(M + s * 5.3, 20.3, -1, 1.1, 2.4, 2.4, WALL, ""); }
  // round cupola with its gallery
  const cv = 3.2; p.box(M, cv, 14.4, 6.6, 1.6, 6.6, WALL, ""); p.lathe(M, cv, [[2.75, 16], [2.75, 20.7], [3.3, 21.1], [3.3, 21.35], [0, 21.35]], WHITE, 24);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39, q = p.turn(M, cv, (a * 180) / Math.PI); q.wall("+u", 2.78, [[-0.4, 17.6], [0.4, 17.6], [0.4, 19.2], [-0.4, 19.2]], NIGHT); q.disc("+u", 2.78, 0, 19.2, 0.4, NIGHT, 0, Math.PI); }
  if (p.near) for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; p.post(M + Math.cos(a) * 3.15, cv + Math.sin(a) * 3.15, 21.35, 22.3, 0.06, NIGHT); }
  p.lathe(M, cv, [[3.11, 22.25], [3.2, 22.25], [3.2, 22.33], [3.11, 22.33]], NIGHT, 24); p.post(M, cv, 21.3, 27.5, 0.09, WHITE);
});

/** White-painted brick beside the station, seen in the station photographs; its window layout is not measured. */
const MAJESTIC: Hero = { look: look(finish(Mat.PaintedBrick, "#e9e7e1"), { lintel: "stone", lintelFinish: P("#dcdad2"), cornice: 0.5, panes: TWO }) };

export const TOWN: Record<string, Hero> = { w785779503: MAJESTIC, w453171438: STATION, w776604892: COURTHOUSE, w369365253: WADE, w817733974: DOBBIN, w451729114: SHRIVER, w451707951: FARNSWORTH, w777729852: PENNSYLVANIA_HALL };
