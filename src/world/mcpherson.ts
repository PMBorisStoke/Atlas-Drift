import * as THREE from "three";
import { finish, Mat, type Finish, type MeshBuilder, type V2, type V3 } from "../render/mesh";
import type { Hero } from "./heroes";

/**
 * The McPherson barn, from the Park Service's 1978 restoration drawings (HABS PA-5139, public domain) and set on the
 * lidar, which matches their roof to within about 15 cm. Lengths are in feet as drawn: `s` runs west from the front
 * of the forebay, `t` north from the south gable, and heights count from the threshing floor.
 * Not yet checked against a colour photograph: the paint on the boards and doors.
 */
const FT = 0.3048, YAW = 0.5113, FLOOR = 44.37, CORNER: V2 = [-1729.66, -659.43];
const EAST: V2 = [Math.cos(YAW), Math.sin(YAW)], NORTH: V2 = [Math.sin(YAW), -Math.cos(YAW)];
const at = (s: number, t: number, h: number): V3 => [CORNER[0] + (NORTH[0] * t - EAST[0] * s) * FT, FLOOR + h * FT, CORNER[1] + (NORTH[1] * t - EAST[1] * s) * FT];

const LONG = 60.5, STONE_E = 6.08, STONE_W = 36.7, SHED_W = 59.4, DOORS_W = 56.4, SOUTH_SHED = 18.96, NORTH_SHED = 41.1, BURIED = -13;
const STONE = finish(Mat.Fieldstone, "#978b79"), BOARDS = finish(Mat.Clapboard, "#dedbd0"), TRIM = finish(Mat.Plain, "#d6d3c8");
const DARK = finish(Mat.Plain, "#14130f"), DOOR = finish(Mat.Clapboard, "#d3d0c5"), SHINGLE = finish(Mat.Slate, "#5f5952");

const PROFILE: V2[] = [[-0.9, 10.4], [21.4, 24.3], [STONE_W, 14.6], [60.3, 7.1]];
const roof = (s: number): number => {
  const i = s < PROFILE[1][0] ? 0 : s < PROFILE[2][0] ? 1 : 2, [a, b] = [PROFILE[i], PROFILE[i + 1]];
  return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0]);
};

type Way = "E" | "N" | "S" | "W";
const OUT: Record<Way, V2> = { E: EAST, W: [-EAST[0], -EAST[1]], N: NORTH, S: [-NORTH[0], -NORTH[1]] };
const box4 = (a0: number, a1: number, h0: number, h1: number): V2[] => [[a0, h0], [a1, h0], [a1, h1], [a0, h1]];

/** A flat face `depth` feet along its own axis, with holes. Points are [position along the wall, height]. */
function face(m: MeshBuilder, way: Way, depth: number, outline: V2[], f: Finish, upright = false, holes: V2[][] = []): void {
  const across = way === "E" || way === "W", right = way === "E" || way === "N" ? 1 : -1, n: V3 = [OUT[way][0], 0, OUT[way][1]];
  const v2 = (p: V2) => new THREE.Vector2(p[0], p[1]), pts = [outline, ...holes].flat(), base = m.pos.length / 3;
  for (const [a, h] of pts) m.vert(across ? at(depth, a, h) : at(a, depth, h), n, (upright ? h : a * right) * FT, (upright ? a * right : h) * FT, f);
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(outline.map(v2), holes.map((q) => q.map(v2)))) {
    const [A, B, C] = [pts[i], pts[j], pts[k]], turn = ((B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])) * right;
    if (turn > 0) m.idx.push(base + i, base + j, base + k); else m.idx.push(base + i, base + k, base + j);
  }
}

/** The sides of an opening, `deep` feet into the wall, and what fills it. */
function recess(m: MeshBuilder, way: Way, depth: number, deep: number, [[a0, h0], , [a1, h1]]: V2[], side: Finish, fill: Finish, upright = false): void {
  const across = way === "E" || way === "W", inward = way === "E" || way === "S" ? deep : -deep, p = (a: number, h: number, d: number) => across ? at(depth + d, a, h) : at(a, depth + d, h);
  const ring: V2[] = way === "E" || way === "N" ? [[a0, h0], [a0, h1], [a1, h1], [a1, h0]] : [[a1, h0], [a1, h1], [a0, h1], [a0, h0]];
  ring.forEach((q, i) => { const r = ring[(i + 1) % 4]; m.quad(p(q[0], q[1], 0), p(q[0], q[1], inward), p(r[0], r[1], inward), p(r[0], r[1], 0), side); });
  face(m, way, depth + inward, box4(a0, a1, h0, h1), fill, upright);
}

function barn(m: MeshBuilder, near: boolean): void {
  const X: V3 = [-EAST[0], 0, -EAST[1]], T: V3 = [NORTH[0], 0, NORTH[1]];
  const beam = (s: number, t: number, h: number, ds: number, dh: number, dt: number, f = TRIM) => m.box(at(s, t, h), X, T, ds * FT, dh * FT, dt * FT, f);
  const louvres = (way: Way, depth: number, [[a0, h0], , [a1, h1]]: V2[]) => { // slats across an airway
    if (near) for (let h = h0 + 0.1; h < h1 - 0.1; h += 0.34) face(m, way, depth, box4(a0, a1, h, h + 0.22), TRIM);
  };

  // Stone gables: three rows of slits for air, and two airways into the stable
  const mid = (STONE_E + STONE_W) / 2;
  const slits = [...[-8.25, 0, 8.25].map((a) => [a, 3.1]), ...[-4.125, 4.125].map((a) => [a, 9]), [0, 14.8]].map(([a, h]) => box4(mid + a - 0.17, mid + a + 0.17, h, h + 2.42));
  const airways = [box4(14, 17.1, -6.1, -3.5), box4(25.5, 28.6, -6.1, -3.5)];
  for (const [way, t] of [["S", 0], ["N", LONG]] as [Way, number][]) {
    face(m, way, t, [[STONE_E, BURIED], [STONE_W, BURIED], [STONE_W, roof(STONE_W)], [PROFILE[1][0], roof(PROFILE[1][0])], [STONE_E, roof(STONE_E)]], STONE, false, [...slits, ...airways]);
    for (const q of slits) recess(m, way, t, 0.7, q, STONE, DARK);
    for (const q of airways) { recess(m, way, t, 0.5, q, STONE, DARK); louvres(way, t + (way === "S" ? 0.2 : -0.2), q); }
    // Forebay ends, and the wagon sheds on their low stone walls
    face(m, way, t, [[0, -1.2], [STONE_E, -1.2], [STONE_E, roof(STONE_E)], [0, roof(0)]], BOARDS, true);
    face(m, way, t, [[STONE_W, -4.5], [SHED_W, -4.5], [SHED_W, roof(SHED_W)], [STONE_W, roof(STONE_W)]], BOARDS, way === "N");
    face(m, way, t, box4(STONE_W, SHED_W, BURIED, -4.5), STONE);
  }

  // Stable front under the forebay: six doors and four airways
  const doors = [4.5, 13.5, 22.5, 29.4, 40.5, 52.6].map((t) => box4(t, t + 3.95, -9.5, -1.5)), vents = [10.2, 18.7, 35.8, 47.3].map((t) => box4(t, t + 2.25, -5.5, -3.2));
  face(m, "E", STONE_E, box4(0, LONG, BURIED, -0.9), STONE, false, [...doors, ...vents]);
  for (const q of doors) { recess(m, "E", STONE_E, 0.6, q, STONE, DOOR, true); if (near) beam(STONE_E + 0.3, (q[0][0] + q[1][0]) / 2, -5.6, 0.5, 0.12, 3.9, DARK); }
  for (const q of vents) { recess(m, "E", STONE_E, 0.5, q, STONE, DARK); louvres("E", STONE_E + 0.2, q); }
  const hay = box4(29.3, 33.5, -0.9, 6.1);
  face(m, "E", 0, box4(0, LONG, -1.2, roof(0)), BOARDS, true, [hay]);
  recess(m, "E", 0, 0.15, hay, TRIM, DOOR, true);
  m.quad(at(0, 0, -1.2), at(STONE_E, 0, -1.2), at(STONE_E, LONG, -1.2), at(0, LONG, -1.2), finish(Mat.Plain, "#6d655a"));
  for (const t of [0.5, LONG - 0.5]) beam(0.5, t, BURIED, 0.67, -1.2 - BURIED, 0.67);

  // West side: two sheds with the threshing-floor doors set back between them
  face(m, "W", SHED_W, box4(NORTH_SHED, LONG, -4.5, roof(SHED_W)), BOARDS, true);
  face(m, "W", SHED_W, box4(0, SOUTH_SHED, -4.5, roof(SHED_W)), BOARDS);
  for (const [a, b] of [[NORTH_SHED, LONG], [0, SOUTH_SHED]]) face(m, "W", SHED_W, box4(a, b, BURIED, -4.5), STONE);
  for (const [way, t] of [["S", NORTH_SHED], ["N", SOUTH_SHED]] as [Way, number][]) {
    face(m, way, t, [[DOORS_W, -4.5], [SHED_W, -4.5], [SHED_W, roof(SHED_W)], [DOORS_W, roof(DOORS_W)]], BOARDS, way === "S");
    face(m, way, t, box4(DOORS_W, SHED_W, BURIED, -4.5), STONE);
  }
  const big = box4(21.2, 38.9, -4.3, 6.8);
  face(m, "W", DOORS_W, box4(SOUTH_SHED, NORTH_SHED, BURIED, roof(DOORS_W)), BOARDS, true, [big]);
  recess(m, "W", DOORS_W, -0.2, big, TRIM, DOOR, true);
  const line = (a0: number, a1: number, h0: number, h1: number) => face(m, "W", DOORS_W - 0.17, box4(a0, a1, h0, h1), DARK);
  line(30, 30.1, -4.3, 6.8);
  if (near) { line(30.1, 34.2, 1.7, 1.78); line(34.2, 34.28, -4.3, 1.78); }

  // Wood shingles, carried a little past the gables
  const sheet = (s0: number, s1: number, t0: number, t1: number) => {
    const [a, b] = [roof(s0), roof(s1)], up = s1 <= PROFILE[1][0], q = (d: number) => up ? [at(s0, t0, a + d), at(s0, t1, a + d), at(s1, t1, b + d), at(s1, t0, b + d)] : [at(s1, t1, b + d), at(s1, t0, b + d), at(s0, t0, a + d), at(s0, t1, a + d)];
    const [A, B, C, D] = q(0.35), [e, f, g, h] = q(-0.12);
    m.quad(A, B, C, D, SHINGLE); m.quad(f, e, h, g, TRIM);
    m.quad(e, f, B, A, TRIM); m.quad(f, g, C, B, TRIM); m.quad(h, e, A, D, TRIM);
  };
  const [e, ridge, valley, w] = PROFILE.map((p) => p[0]), lip = 0.6;
  sheet(e, ridge, -lip, LONG + lip); sheet(ridge, valley, -lip, LONG + lip); sheet(valley, DOORS_W + 1, -lip, LONG + lip);
  sheet(DOORS_W + 1, w, -lip, SOUTH_SHED + 0.4); sheet(DOORS_W + 1, w, NORTH_SHED - 0.4, LONG + lip);
  for (const k of [-1, 1]) { // pole gutter that throws rain clear of the doors
    const a = at(54, 30, roof(54) + 0.35), b = at(57.4, 30 + k * 12, roof(57.4) + 0.35), l = Math.hypot(b[0] - a[0], b[2] - a[2]), r: V3 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l];
    m.box([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r, [-r[2], 0, r[0]], l, 0.1, 0.12, TRIM);
  }
}

const block = (s0: number, s1: number, t0: number, t1: number, e: number) => ({
  p: [at(s0, t1, 0), at(s0, t0, 0), at(s1, t0, 0), at(s1, t1, 0)].flatMap((v) => [Math.round(v[0] * 100), Math.round(v[2] * 100)]), y: 41, g: FLOOR, t: "flat" as const, e: FLOOR + e * FT, r: FLOOR + e * FT,
});

export const MCPHERSON: Hero = {
  parts: [block(STONE_E, STONE_W, 0, LONG, 17), block(STONE_W, DOORS_W, 0, LONG, 11), block(DOORS_W, SHED_W, 0, SOUTH_SHED, 8), block(DOORS_W, SHED_W, NORTH_SHED, LONG, 8)],
  bare: true, build: (m, _g, near) => barn(m, near),
};
