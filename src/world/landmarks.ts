import { finish, Mat, MeshBuilder, type Finish, type V2, type V3 } from "../render/mesh";
import type { Band, Opening } from "./facade";
import { chimney, type Hero } from "./heroes";
import { sign } from "./signs";

/**
 * Well-known buildings away from the square. Outlines, floor levels and roof heights are measured from the
 * lidar. The Codori barn and Dobbin House follow photographs; other materials and colours are general knowledge still to be
 * checked against pictures. Window positions are typical, not surveyed.
 */
const P = (hex: string) => finish(Mat.Plain, hex), B = (hex: string) => finish(Mat.Brick, hex);
const WHITE = P("#ebe8de"), FIELD = finish(Mat.Fieldstone, "#958a7a"), SHAKE = finish(Mat.Slate, "#5d5750"), SEAM = finish(Mat.Seam, "#6b7885");
const RED = finish(Mat.Clapboard, "#6d2f2e"), BARN = finish(Mat.Clapboard, "#74503f");
const X: V3 = [1, 0, 0], Z: V3 = [0, 0, 1];
const cm = (...v: number[]) => v.map((q) => Math.round(q * 100));
const SIX = { across: 3, up: 2, down: 2 };

const spread = (len: number, n: number, make: (at: number, i: number) => Opening | null): Opening[] =>
  Array.from({ length: n }, (_, i) => make((len * (i + 0.5)) / n, i)).filter((o): o is Opening => !!o);

/** A Pennsylvania bank barn: stone below, boards above with louvred vents, big doors on the uphill side. */
const barn = (upper: Finish, lower: Finish, step = 3.2) => (len: number, y: number, top: number, ground: number): Band[] => {
  const up = ground - y, bands: Band[] = [], cellar = Math.min(2.5, (top - y) * 0.5), n = Math.max(1, Math.round(len / step));
  if (up < -0.8) bands.push({ y0: ground, y1: y, open: [], wall: lower });
  bands.push({ y0: y, y1: y + cellar, wall: lower, open: up > 0.9 ? [] : spread(len, n, (at, i) => i % 3 === 1 ? { at, sill: Math.max(0.05, up), w: 1.1, h: 1.95 - Math.max(0, up), kind: "door" } : { at, sill: Math.max(0.9, up + 0.2), w: 0.9, h: 0.8, kind: "garage" }) });
  const rest = top - y - cellar, wide = len > 14 && up > 0.4 && rest > 3.2;
  bands.push({ y0: y + cellar, y1: top, wall: upper, open: rest < 1.6 ? [] : [
    ...spread(len, n, (at) => wide && Math.abs(at - len / 2) < 3 ? null : { at, sill: rest * 0.2, w: 0.7, h: Math.min(1.5, rest * 0.5), kind: "garage" }),
    ...(wide ? [{ at: len / 2, sill: 0.05, w: 4.4, h: Math.min(3.6, rest - 0.4), kind: "garage" as const }] : [])] });
  return bands;
};

/** Louvred ventilators with spires along a ridge from a to b. */
function vents(m: MeshBuilder, a: V2, b: V2, y: number, at: number[], s = 1): void {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), r: V3 = [(b[0] - a[0]) / l, 0, (b[1] - a[1]) / l], f: V3 = [-r[2], 0, r[0]];
  for (const t of at) {
    const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
    m.box([x, y - 0.6, z], r, f, 1.05 * s, 1.0 * s, 1.05 * s, WHITE); m.box([x, y - 0.6 + 1.0 * s, z], r, f, 0.8 * s, 1.0 * s, 0.8 * s, P("#b9b6ac")); m.box([x, y - 0.6 + 2.0 * s, z], r, f, 1.15 * s, 0.1, 1.15 * s, WHITE);
    pyramid(m, [x, y - 0.5 + 2.0 * s, z], r, f, 0.6 * s, 0.75 * s, SHAKE); m.box([x, y + 0.2 + 2.0 * s, z], r, f, 0.05, 0.9 * s, 0.05, WHITE);
  }
}
function pyramid(m: MeshBuilder, o: V3, r: V3, f: V3, half: number, h: number, s: Finish): void {
  const c = (u: number, v: number): V3 => [o[0] + r[0] * u + f[0] * v, o[1], o[2] + r[2] * u + f[2] * v], q = [c(-half, half), c(half, half), c(half, -half), c(-half, -half)];
  for (let i = 0; i < 4; i++) m.tri(q[i], q[(i + 1) % 4], [o[0], o[1] + h, o[2]], s);
}
/** An open belfry: base, posts, cornice and a small dome. */
function cupola(m: MeshBuilder, x: number, z: number, y: number, w: number, h: number, body: Finish, cap: Finish): void {
  m.box([x, y, z], X, Z, w, h * 0.34, w, body); m.box([x, y + h * 0.34, z], X, Z, w * 1.12, 0.18, w * 1.12, WHITE);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; m.box([x + Math.cos(a) * w * 0.4, y + h * 0.34, z + Math.sin(a) * w * 0.4], X, Z, 0.24, h * 0.36, 0.24, WHITE); }
  m.box([x, y + h * 0.34, z], X, Z, w * 0.5, h * 0.36, w * 0.5, P("#4a5350"));
  m.box([x, y + h * 0.7, z], X, Z, w * 1.08, 0.24, w * 1.08, WHITE);
  const n = 10; // dome
  for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) {
    const p = (a: number, b: number): V3 => { const t = (a / n) * Math.PI * 2, e = (b / 4) * Math.PI / 2; return [x + Math.cos(t) * Math.cos(e) * w * 0.46, y + h * 0.7 + 0.24 + Math.sin(e) * h * 0.24, z + Math.sin(t) * Math.cos(e) * w * 0.46]; };
    m.quad(p(i + 1, j), p(i, j), p(i, j + 1), p(i + 1, j + 1), cap);
  }
  m.box([x, y + h * 0.92, z], X, Z, 0.08, h * 0.16, 0.08, WHITE);
}

const house = (wall: Finish, more: Partial<Hero["look"]> = {}, roof: Finish = SHAKE): Hero => ({ look: { wall, trim: WHITE, door: P("#5a2a24"), lintel: "wood", panes: SIX, cornice: 0, awning: undefined, ...more }, roof });

// The visitor center: a stone drum for the Cyclorama, a crescent of galleries round it, and two long halls.
const C: V2 = [433.5, 2146.5], round = (r: number, t: number): V2 => [C[0] + Math.sin(t) * r, C[1] - Math.cos(t) * r];
const T0 = -0.171, T1 = -2.56, SEG = 6, arc = (i: number) => T0 + ((T1 - T0) * i) / SEG;
const VC_STONE = finish(Mat.Fieldstone, "#a39783"), VC_WOOD = finish(Mat.Clapboard, "#7b6759");
const slab = (pts: V2[], g: number, e: number, y = 20.6) => ({ p: cm(...pts.flat()), y, g, t: "flat" as const, e, r: e });
const long = (nw: V2, ne: V2, se: V2, sw: V2, e: number, r: number) => ({ p: cm(...nw, ...ne, ...se, ...sw), y: 20.6, g: 24.3, t: "gable" as const, e, r, ax: 1, a: Math.atan2(ne[1] - nw[1], ne[0] - nw[0]) });

const GATE = { a: [142.9, 1122] as V2, b: [147.9, 1129] as V2, y: 55.4 };
const around = (c: V2, half: number, u: V2): number[] => { const v: V2 = [-u[1], u[0]]; return cm(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([i, j]) => [c[0] + (u[0] * i + v[0] * j) * half, c[1] + (u[1] * i + v[1] * j) * half])); };
const GU: V2 = [0.581, 0.814];

export const LANDMARKS: Record<string, Hero> = {
  r15013271: {
    parts: [
      slab(Array.from({ length: 12 }, (_, i) => round(23.4, (i / 12) * Math.PI * 2)), 24.3, 44),
      ...Array.from({ length: SEG }, (_, i) => slab([round(47.6, arc(i)), round(23, arc(i)), round(23, arc(i + 1)), round(47.6, arc(i + 1))].reverse(), 21.4, 29)),
      long([456.3, 2101.2], [470.5, 2100.8], [473.7, 2152.5], [459.2, 2153.3], 32.6, 36.2),
      slab([[470.5, 2101], [474.6, 2101], [476.2, 2153], [473.7, 2153]], 24.3, 30.8),
      long([432, 2209.2], [424.5, 2196.8], [482.5, 2159.2], [489.2, 2171.2], 34.2, 38.3),
      slab([[427.5, 2113.5], [457, 2113.5], [459.2, 2153], [476, 2153], [481, 2160], [427, 2195], [416.5, 2176], [419, 2165]], 24.3, 31),
      slab([[429.3, 2181.3], [450, 2168], [457, 2178], [436.3, 2190]], 24.3, 35.6),
    ],
    look: { wall: VC_WOOD, base: VC_STONE, trim: P("#5c5a55"), door: P("#3a3a3a"), lintel: "none", panes: { across: 2, up: 1, down: 1 }, cornice: 0, winW: 1.5, winH: 1.9 },
    roof: SEAM, parapet: 0.25,
    fill: (len, y, top, ground) => {
      const bands: Band[] = [], stone = Math.min(top, y + (top - y > 15 ? 8.6 : 3.8)), n = Math.max(1, Math.round(len / 4.2)), up = ground - y;
      if (up < -0.5) bands.push({ y0: ground, y1: y, open: [], wall: VC_STONE });
      const glass = len > 18 && top - y < 13;
      bands.push({ y0: y, y1: stone, wall: VC_STONE, open: spread(len, n, (at, i) => up > 1.4 ? null : glass && i % 3 === 1 ? { at, sill: 0.1, w: 3.2, h: 3, kind: "shop" } : { at, sill: Math.max(1, up + 0.2), w: 1.2, h: 1.8 - Math.max(0, up - 0.8), kind: "window", shutters: false }), course: 0.2 });
      if (top - stone > 0.4) bands.push({ y0: stone, y1: top, wall: VC_WOOD, open: top - stone > 3 && len < 16 && top > 43 ? [] : top - stone > 2.6 ? spread(len, n, (at) => ({ at, sill: 0.7, w: 1.3, h: 1.3, kind: "window", shutters: false })) : [] });
      return bands;
    },
    build: (m) => {
      const up = (p: V2, y: number): V3 => [p[0], y, p[1]];
      for (let i = 0; i < 12; i++) { // the drum's faceted cone and its lantern
        const a = round(24.6, (i / 12) * Math.PI * 2), b = round(24.6, ((i + 1) / 12) * Math.PI * 2), c = round(1.7, (i / 12) * Math.PI * 2), d = round(1.7, ((i + 1) / 12) * Math.PI * 2);
        m.quad(up(b, 44), up(a, 44), up(c, 50), up(d, 50), SEAM); m.quad(up(a, 43.7), up(b, 43.7), up(b, 44), up(a, 44), P("#4d5258")); m.quad(up(c, 49.6), up(d, 49.6), up(d, 53), up(c, 53), P("#4d5258")); m.tri(up(d, 53), up(c, 53), up(C, 54), SEAM); m.tri(up(a, 43.7), up(C, 43.7), up(b, 43.7), VC_WOOD);
      }
      for (let i = 0; i < SEG; i++) { // the crescent leans up against the drum
        const a = round(48.6, arc(i)), b = round(48.6, arc(i + 1)), c = round(24.4, arc(i)), d = round(24.4, arc(i + 1));
        m.quad(up(a, 29.15), up(b, 29.15), up(d, 37.6), up(c, 37.6), SEAM); m.quad(up(b, 28.8), up(a, 28.8), up(a, 29.15), up(b, 29.15), P("#4d5258"));
      }
      for (const [t, s] of [[T0, 1], [T1, -1]]) { const a = up(round(47.6, t), 28.9), b = up(round(24, t), 28.9), c = up(round(24, t), 37.4); if (s > 0) m.tri(b, a, c, VC_WOOD); else m.tri(a, b, c, VC_WOOD); }
    },
  },
  w1122659184: { look: { wall: BARN, base: VC_STONE, trim: P("#5c5a55"), door: P("#3a3a3a"), lintel: "none", cornice: 0 }, roof: SEAM },
  // 1855: the brick gateway Elizabeth Thorn kept while the battle was fought around it.
  w778778066: {
    ...house(B("#91503f"), { lintel: "arch", lintelFinish: P("#d9d2c2"), panes: SIX, winW: 0.8 }, finish(Mat.Seam, "#8d918f")),
    parts: [GATE.a, GATE.b].map((c) => ({ p: around(c, 2.15, GU), y: GATE.y - 0.3, g: GATE.y, t: "flat" as const, e: GATE.y + 7.6, r: GATE.y + 7.6 })), parapet: 0,
    build: (m) => {
      const v: V3 = [-GU[1], 0, GU[0]], u: V3 = [GU[0], 0, GU[1]], y = GATE.y, brick = B("#91503f"), mid: V2 = [(GATE.a[0] + GATE.b[0]) / 2, (GATE.a[1] + GATE.b[1]) / 2], half = 2.2;
      const at = (a: number, h: number, d: number): V3 => [mid[0] + u[0] * a + v[0] * d, y + h, mid[1] + u[2] * a + v[2] * d], n = 12, spring = 3.6, r = half;
      for (let i = 0; i < n; i++) { // the arch between the towers, and its underside
        const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI, p = (t: number): V2 => [-Math.cos(t) * r, spring + Math.sin(t) * r * 0.95];
        const [a0, h0] = p(a), [a1, h1] = p(b);
        m.quad(at(a1, h1, 1.3), at(a0, h0, 1.3), at(a0, 6.9, 1.3), at(a1, 6.9, 1.3), brick, [a0, h0]); m.quad(at(a0, h0, -1.3), at(a1, h1, -1.3), at(a1, 6.9, -1.3), at(a0, 6.9, -1.3), brick, [a0, h0]);
        m.quad(at(a0, h0, 1.3), at(a1, h1, 1.3), at(a1, h1, -1.3), at(a0, h0, -1.3), brick);
      }
      m.box(at(0, 6.85, 0), u, v, 4.6, 0.3, 3, WHITE);
      for (const c of [GATE.a, GATE.b]) { m.box([c[0], y + 7.3, c[1]], u, v, 5, 0.4, 5, WHITE); pyramid(m, [c[0], y + 7.7, c[1]], u, v, 2.5, 0.9, finish(Mat.Seam, "#8d918f")); }
      for (const d of [1, -1]) sign(m, ["EVERGREEN CEMETERY"], at(0, 6.25, 1.34 * d), [u[0] * d, 0, u[2] * d], 3.4, 0.4, "#8a4c3c", "#e8e2d2");
    },
  },
  w710678007: { ...house(finish(Mat.Clapboard, "#eceae2"), { winW: 0.75, winH: 1.2 }), build: (m) => chimney(m, -85.2, 1821.8, 45, 47.2, 0.7, 0.9, B("#8b5546")) }, // Lydia Leister's: Meade's headquarters
  w779833686: { look: { wall: RED, base: FIELD, trim: WHITE, door: WHITE, lintel: "none", cornice: 0 }, roof: SHAKE, fill: barn(RED, FIELD), build: (m) => vents(m, [-783.5, 2211.5], [-801.8, 2231.3], 55.8, [0.14, 0.5, 0.86], 1.25) }, // Codori
  w779833687: { look: { wall: RED, base: FIELD, trim: WHITE, door: P("#7a3b38"), lintel: "none" }, roof: SHAKE, fill: barn(RED, FIELD) },
  w779244442: { look: { wall: B("#7f4a3c"), base: FIELD, trim: P("#d5cfc0"), door: P("#8a8577"), lintel: "none", cornice: 0 }, roof: SHAKE, fill: barn(B("#7f4a3c"), FIELD, 3.6) }, // Trostle
  w779244444: house(finish(Mat.Clapboard, "#e6e2d5")),
  w453157380: house(B("#96584a"), { lintel: "stone", lintelFinish: P("#c9c2b3") }), // Sherfy
  w710894139: { look: { wall: finish(Mat.Clapboard, "#a63f33"), base: FIELD, trim: WHITE, door: WHITE, lintel: "none" }, roof: SHAKE, fill: barn(finish(Mat.Clapboard, "#a63f33"), FIELD) },
  w451797629: house(finish(Mat.Clapboard, "#eceae2")), // Klingel
  w453156093: house(FIELD), w451707950: house(finish(Mat.Clapboard, "#f0eee6")), // Rose, Bryan
  w453139006: { look: { wall: finish(Mat.Clapboard, "#eceae2"), base: FIELD, trim: WHITE, door: P("#d8d4c8"), lintel: "none" }, roof: SHAKE, fill: barn(finish(Mat.Clapboard, "#eceae2"), FIELD) },
  w710675406: house(finish(Mat.Clapboard, "#eceae2")),
  w711547748: { // Schmucker Hall, the Seminary Ridge Museum
    ...house(B("#a0604b"), { lintel: "stone", lintelFinish: P("#b9ad98"), winW: 0.95, winH: 1.75 }, finish(Mat.Slate, "#4b5057")),
    parts: [{ p: cm(-1148.7, -151.1, -1130.8, -154.3, -1124.8, -121.2, -1142.7, -118), y: 42.9, g: 43.6, t: "gable", e: 56.4, r: 60, ax: 1, a: -0.177 }],
    build: (m) => { cupola(m, -1136.8, -136.2, 58.8, 4, 8.2, WHITE, finish(Mat.Seam, "#7fa090")); for (const z of [-149, -143.5, -128.5, -123]) for (const s of [-1, 1]) chimney(m, -1136.8 + s * 4.6 - (z + 136) * 0.177, z, 56, 61, 1.1, 0.8, B("#8f5341")); },
  },
  w711547735: house(FIELD), // Mary Thompson's: Lee's headquarters
  w711545174: { look: { wall: FIELD, base: FIELD, trim: WHITE, door: P("#e2dfd5"), lintel: "none", cornice: 0 }, roof: SHAKE, fill: barn(finish(Mat.Clapboard, "#e7e4da"), FIELD),
    parts: [{ p: cm(-1736, -685.7, -1717.9, -675.2, -1728.4, -657.3, -1746.4, -667.7), y: 40.7, g: 41.8, t: "gable", e: 46.4, r: 52, ax: 1, a: 0.5257 }] }, // McPherson
  w369365253: house(B("#8f5040"), { winW: 0.8, winH: 1.4, door: P("#e0dccf"), lintel: "stone", lintelFinish: P("#c9c2b3") }), // where Jennie Wade died
  w817733974: { // Dobbin House, 1776
    ...house(finish(Mat.Fieldstone, "#8d7259"), { door: P("#6b1f22"), shutter: WHITE, winH: 1.55 }),
    parts: [
      { p: cm(-155.5, 909.1, -137.2, 898.5, -133.5, 905.3, -151.5, 916.3), y: 39.8, g: 40.35, t: "gable", e: 46.6, r: 50.3, ax: 0, a: Math.atan2(898.5 - 909.1, 18.3) },
      slab([[-152, 907], [-146.3, 891.2], [-133.5, 876.5], [-116.6, 891.2], [-131, 901.5], [-137.2, 898.6]], 40.35, 46.2, 39.8),
    ],
    build: (m) => { for (const t of [0.12, 0.72]) chimney(m, -153.5 + 18.2 * t, 912.7 - 10.8 * t, 48, 51.6, 1.2, 0.8, B("#8f4a38")); },
  },
  w453171438: { ...house(B("#a35a45"), { lintel: "hood", lintelFinish: P("#d8cdb4"), trim: P("#d8cdb4"), panes: { across: 2, up: 1, down: 1 }, cornice: 0.6 }, finish(Mat.Seam, "#8a4439")), build: (m) => cupola(m, 11.6, -123.5, 37.6, 2.6, 4.4, P("#d8cdb4"), finish(Mat.Seam, "#8a4439")) },
  w777729852: { // Pennsylvania Hall
    ...house(finish(Mat.PaintedBrick, "#efece3"), { shutter: P("#23342c"), winW: 1.1, winH: 2 }, finish(Mat.Seam, "#b5473c")),
    parts: [
      { p: cm(-305, -454.2, -250, -457.4, -249.3, -444.2, -304.2, -441), y: 29.3, g: 29.8, t: "hip", e: 43.2, r: 46, ax: 0, a: -0.058 },
      { p: cm(-286.4, -461.4, -270.8, -462.3, -269.6, -441.2, -285.2, -440.3), y: 29.3, g: 29.8, t: "gable", e: 43.2, r: 46.4, ax: 1, a: -0.058 },
    ],
    build: (m) => {
      const y = 29.8;
      m.box([-277.2, y - 0.6, -437.3], [0.998, 0, -0.058], [0.058, 0, 0.998], 14.6, 1.8, 6.6, FIELD);
      for (let i = 0; i < 6; i++) { const x = -283.6 + i * 2.6, z = -434.6 - (i - 2.5) * 0.15; m.box([x, y + 1.2, z], X, Z, 1.1, 0.3, 1.1, WHITE); tube(m, x, z, y + 1.5, y + 11.9, 0.46, WHITE); m.box([x, y + 11.9, z], X, Z, 1.2, 0.4, 1.2, WHITE); }
      m.box([-277.2, y + 12.3, -437.3], [0.998, 0, -0.058], [0.058, 0, 0.998], 15.4, 1.3, 7.4, WHITE);
      const e = (u: number, h: number, d: number): V3 => [-277.2 + u * 0.998 + d * 0.058, y + h, -437.3 - u * 0.058 + d * 0.998];
      m.tri(e(-7.6, 13.6, 3.6), e(7.6, 13.6, 3.6), e(0, 16.6, 3.6), WHITE);
      m.quad(e(7.8, 13.55, 3.9), e(7.8, 13.55, -4), e(0, 16.75, -4), e(0, 16.75, 3.9), finish(Mat.Seam, "#b5473c")); m.quad(e(-7.8, 13.55, -4), e(-7.8, 13.55, 3.9), e(0, 16.75, 3.9), e(0, 16.75, -4), finish(Mat.Seam, "#b5473c"));
      cupola(m, -279.2, -450, 45, 4.6, 9, WHITE, P("#d9d6cc"));
    },
  },
  w776604892: { // the 1859 county courthouse
    ...house(B("#97563f"), { lintel: "arch", lintelFinish: P("#d6cdba"), winW: 1.2, winH: 3.2, cornice: 0.8, trim: P("#d6cdba") }, finish(Mat.Seam, "#5d6462")),
    build: (m) => { m.box([-17.8, 37, 150.9], X, Z, 5, 14.5, 5, B("#97563f"), "u"); m.box([-17.8, 51.5, 150.9], X, Z, 5.5, 0.5, 5.5, P("#d6cdba")); cupola(m, -17.8, 150.9, 52, 4.2, 8, P("#d6cdba"), finish(Mat.Seam, "#5d6462")); },
  },
  w451729114: house(B("#8d4f40"), { shutter: P("#23342c") }), w451707951: house(B("#8b4a3c"), { shutter: P("#efece2"), door: P("#efece2") }),
  w778735889: { ...house(finish(Mat.Fieldstone, "#9b907f")), fill: () => [] },
};

function tube(m: MeshBuilder, x: number, z: number, y0: number, y1: number, r: number, f: Finish): void {
  const n = 12;
  for (let i = 0; i < n; i++) {
    const p = (k: number, y: number, s: number): V3 => { const a = (k / n) * Math.PI * 2; return [x + Math.sin(a) * r * s, y, z + Math.cos(a) * r * s]; };
    m.quad(p(i, y0, 1), p(i + 1, y0, 1), p(i + 1, y1, 0.86), p(i, y1, 0.86), f);
  }
}
