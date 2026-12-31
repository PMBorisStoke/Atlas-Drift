import { finish, Mat, MeshBuilder, type Finish, type V2, type V3 } from "../render/mesh";
import type { Band, GlassBuilder, Look, Opening, WallPen } from "./facade";
import type { Part } from "./buildings";
import { sign } from "./signs";

/**
 * Fronts drawn from photographs: KartaView street sequences 1299583 and 1578917 (CC BY-SA 4.0) and
 * Carol M. Highsmith's photographs in the Library of Congress. Overall sizes come from the lidar;
 * window counts, spacing, trim and colours are read from the photos.
 */
export interface WallInfo { part: Part; len: number; normal: V3; base: number; top: number; mid: V2 }

interface Row {
  /** Sill height above the pavement, opening height and width in metres. */
  s: number; h: number; w?: number;
  /** Evenly spaced count, or centres in metres from the left as seen from the street. */
  n?: number; x?: number[];
  kind?: Opening["kind"]; panes?: Opening["panes"]; shutters?: boolean; glass?: number;
  /** A small awning over each opening. */
  awning?: Finish;
}
interface Shop { h: number; f: Finish; units?: number; awning?: Finish; door?: boolean }
interface Wall {
  /** Pavement height; the lowest corner of the building when absent. */
  g?: number; rows?: Row[]; shop?: Shop; wall?: Finish; cornice?: Finish; extra?: (pen: WallPen, g: number) => void;
}
type Side = "N" | "E" | "S" | "W" | "C"; // C = a chamfered corner

export interface Hero {
  /** Replaces the fitted volumes where the real massing is known better. */
  parts?: (Pick<Part, "p" | "y" | "t" | "e" | "r" | "ax" | "m"> & { a?: number; g?: number })[];
  look?: Partial<Look>;
  roof?: Finish;
  parapet?: number;
  /** `build` draws all of it; the parts only stop walkers. */
  bare?: boolean;
  /** One spec per side, or a function when a side has several stretches. */
  walls?: Partial<Record<Side, Wall | ((w: WallInfo) => Wall | undefined)>>;
  /** Lays out a wall's openings where no photo was measured: length, floor level, top, ground outside, facing the street. */
  fill?: (len: number, y: number, top: number, ground: number, front: boolean) => Band[];
  build?: (m: MeshBuilder, g: GlassBuilder, near: boolean) => void;
}

const P = (hex: string) => finish(Mat.Plain, hex);
const B = (hex: string) => finish(Mat.Brick, hex);
const WHITE = P("#e9e6dc"), CREAM = P("#ddd6c4"), NAVY = P("#2c3560"), STONE = finish(Mat.Concrete, "#c9c2b3");
const ring = (...v: number[]) => v.map((q) => Math.round(q * 100));

export function sideOf(n: V3): Side {
  if (Math.abs(n[0]) > 0.35 && Math.abs(n[2]) > 0.35) return "C";
  return Math.abs(n[0]) > Math.abs(n[2]) ? (n[0] > 0 ? "E" : "W") : n[2] > 0 ? "S" : "N";
}

export function wallOf(h: Hero | undefined, w: WallInfo): Wall | undefined {
  const s = h?.walls?.[sideOf(w.normal)];
  return typeof s === "function" ? s(w) : s;
}

/** Turns a wall spec into the stacked bands the wall pen draws. */
export function bandsOf(s: Wall, w: WallInfo): Band[] {
  const g = s.g ?? w.base;
  const rows = (s.rows ?? []).filter((r) => g + r.s > w.base - 0.5 && g + r.s + r.h < w.top + 4).sort((a, b) => a.s - b.s);
  const bands: Band[] = [];
  let y = w.base;
  if (s.shop) {
    const top = g + s.shop.h, open: Opening[] = [];
    const n = s.shop.units ?? Math.max(1, Math.round(w.len / 6)), u = w.len / n;
    for (let k = 0; k < n; k++) {
      const door = s.shop.door !== false, a = u * k + 0.35, b = u * (k + 1) - 0.35;
      const dw = door && b - a > 2.6 ? 1.1 : 0, at = dw ? a + dw / 2 + (k % 2 ? b - a - dw : 0) : 0;
      if (dw) open.push({ at, sill: g - y + 0.12, w: dw, h: s.shop.h - 1.15, kind: "door", glass: 1 });
      const l = dw && k % 2 === 0 ? a + dw + 0.3 : a, r = dw && k % 2 ? b - dw - 0.3 : b;
      open.push({ at: (l + r) / 2, sill: g - y + 0.55, w: r - l, h: s.shop.h - 1.6, kind: "shop" });
    }
    bands.push({ y0: y, y1: top, open, wall: s.shop.f, course: 0.28, courseFinish: s.shop.f });
    y = top;
  }
  // Rows whose heights overlap, such as a door beside windows, share one band.
  const groups: Row[][] = [];
  let reach = -99;
  for (const r of rows) { if (r.s < reach) groups[groups.length - 1].push(r); else groups.push([r]); reach = Math.max(reach, r.s + r.h); }
  groups.forEach((rs, i) => {
    const top = Math.max(...rs.map((r) => r.s + r.h)), next = groups[i + 1], y1 = Math.min(w.top, next ? g + (top + next[0].s) / 2 : w.top), y0 = y;
    bands.push({ y0, y1, wall: s.wall, open: rs.flatMap((r) => (r.x ?? Array.from({ length: r.n ?? 1 }, (_, k) => (w.len * (k + 0.5)) / (r.n ?? 1)))
      .map((at) => ({ at, sill: g + r.s - y0, w: r.w ?? 1, h: r.h, kind: r.kind ?? "window" as const, panes: r.panes, shutters: r.shutters ?? false, glass: r.glass }))) });
    y = y1;
  });
  return bands;
}

export function dressWall(s: Wall, w: WallInfo, pen: WallPen): void {
  const g = s.g ?? w.base;
  if (s.shop?.awning) pen.awning(0.4, w.len - 0.4, g + s.shop.h - 0.3, 1.2, s.shop.awning);
  for (const r of s.rows ?? []) if (r.awning) {
    const xs = r.x ?? Array.from({ length: r.n ?? 1 }, (_, k) => (w.len * (k + 0.5)) / (r.n ?? 1));
    for (const x of xs) pen.awning(x - (r.w ?? 1) / 2 - 0.08, x + (r.w ?? 1) / 2 + 0.08, g + r.s + r.h + 0.12, 0.6, r.awning, 0.62);
  }
  s.extra?.(pen, g);
}

/** A gabled roof dormer: `o` is the middle of its sill, `n` the way it faces. */
export function dormer(m: MeshBuilder, g: GlassBuilder, o: V3, n: V3, w: number, h: number, deep: number, wall: Finish, roof: Finish): void {
  const r: V3 = [n[2], 0, -n[0]];
  const p = (x: number, y: number, z: number): V3 => [o[0] + r[0] * x + n[0] * z, o[1] + y, o[2] + r[2] * x + n[2] * z];
  m.box(p(0, 0, -deep / 2), r, n, w, h, deep, wall, "ub");
  m.tri(p(-w / 2, h, 0), p(w / 2, h, 0), p(0, h + w * 0.42, 0), wall);
  const e = w / 2 + 0.12, t = h + w * 0.42 + 0.06, k = h - 0.1;
  m.quad(p(e, k, 0.12), p(e, k, -deep), p(0, t, -deep), p(0, t, 0.12), roof);
  m.quad(p(-e, k, -deep), p(-e, k, 0.12), p(0, t, 0.12), p(0, t, -deep), roof);
  const q = p(-w * 0.32, 0.12, 0.02);
  g.pane(q, r, n, w * 0.64, h - 0.2, o[0] * 3.1 + o[2], 0);
  for (const [x, y, a, b] of [[0, h - 0.12, w * 0.74, 0.07], [0, 0.06, w * 0.74, 0.07], [0, h / 2 - 0.02, w * 0.64, 0.05], [-w * 0.34, 0.1, 0.06, h - 0.2], [w * 0.34, 0.1, 0.06, h - 0.2], [0, 0.1, 0.03, h - 0.2]]) m.box(p(x, y, 0.03), r, n, a, b, 0.05, WHITE, "b");
}

/** The short turned end of an eave on a gable front. */
function cornerReturn(p: WallPen, side: number, g: number): void {
  const x = side < 0 ? 0 : p.len - 0.9;
  p.block(x, g + 10.55, x + 0.9, g + 11.0, 0, 0.3, p.look.trim);
}

export function chimney(m: MeshBuilder, x: number, z: number, y0: number, y1: number, w: number, d: number, f: Finish): void {
  m.box([x, y0, z], [1, 0, 0], [0, 0, 1], w, y1 - y0, d, f, "u");
  m.box([x, y1, z], [1, 0, 0], [0, 0, 1], w + 0.16, 0.14, d + 0.16, STONE);
}

const pairs = (at: number[], gap = 0.56) => at.flatMap((x) => [x - gap, x + gap]);
const ONE = { across: 1, up: 1, down: 1 }, SIX = { across: 3, up: 2, down: 2 }, TWO = { across: 2, up: 1, down: 1 };
const HOTEL = finish(Mat.Plaster, "#cfc8b9"), RED = B("#a0614d"), RED_GREEN = finish(Mat.Seam, "#4f7a63");

/** Gettysburg Hotel's two-storey porch, with its balcony and sign. */
function hotelPorch(m: MeshBuilder): void {
  const g = 32.75, x0 = 14.1, x1 = 27.1, z0 = -36.1, z1 = -33.3, r: V3 = [1, 0, 0], d: V3 = [0, 0, 1], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  m.box([cx, g - 0.4, cz], r, d, x1 - x0, 1.2, z1 - z0, STONE, "ub");
  m.box([cx, g + 3.75, cz], r, d, x1 - x0 - 0.5, 0.35, z1 - z0 - 0.3, WHITE, "b");
  m.box([cx, g + 6.65, cz], r, d, x1 - x0 + 0.1, 1.5, z1 - z0, WHITE, "b");
  m.box([cx, g + 8.15, cz + 0.12], r, d, x1 - x0 + 0.6, 0.16, z1 - z0 + 0.24, WHITE, "b");
  for (let i = 0; i < 4; i++) {
    const x = x0 + 0.4 + ((x1 - x0 - 0.8) * i) / 3, z = z1 - 0.4;
    m.lathe([x, g + 0.8, z], [[0.34, 0], [0.34, 0.14], [0.34, 0.14], [0.27, 0.22], [0.27, 0.22], [0.22, 5.45], [0.22, 5.45], [0.31, 5.57], [0.31, 5.57], [0.33, 5.85]], WHITE, 12);
    m.lathe([x, g + 8.31, z], [[0.12, 0], [0.2, 0.18], [0.12, 0.38], [0, 0.45]], WHITE, 8);
  }
  for (const [y, h] of [[4.2, 0.07], [5.05, 0.09]]) {
    m.box([cx, g + y, z1 - 0.4], r, d, x1 - x0 - 0.9, h, 0.09, WHITE);
    for (const x of [x0 + 0.4, x1 - 0.4]) m.box([x, g + y, cz], r, d, 0.09, h, z1 - z0 - 0.6, WHITE);
  }
  for (let x = x0 + 0.6; x < x1 - 0.5; x += 0.2) m.box([x, g + 4.25, z1 - 0.4], r, d, 0.045, 0.8, 0.045, WHITE, "ut");
  for (let i = 0; i < 5; i++) m.box([x0 - 0.25 - i * 0.32, g - 0.4, cz + 0.2], r, d, 0.5, 1.2 - i * 0.17, 2, STONE, "u"); // steps down to the west
  sign(m, ["GETTYSBURG HOTEL"], [cx, g + 7.35, z1 + 0.02], [1, 0, 0], 5.3, 0.8, "#2f4a35", "#e8d9a2");
}

const MAROON = P("#4d1d24"), RAIL = P("#ece6d4");
/** The covered front of 17 on the Square: maroon posts and beam, and a balcony railing on its flat roof. Its outline is from the aerial, the rest from an open photograph. */
function shopfront(m: MeshBuilder): void {
  const g = 32.95, line: [number, number][] = [[-37.6, -35.3], [-35.3, -33], [-28.4, -33], [-28.4, -35.3]], y = g + 3.45;
  m.poly(line, [], () => y + 0.62, finish(Mat.Slate, "#8b8d8e")); m.poly(line, [], () => y - 0.02, MAROON, false);
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), r: V3 = [(b[0] - a[0]) / L, 0, (b[1] - a[1]) / L], d: V3 = [-r[2], 0, r[0]], at = (t: number, h: number): V3 => [a[0] + r[0] * t, h, a[1] + r[2] * t];
    m.box(at(L / 2, y - 0.02), r, d, L + 0.1, 0.62, 0.14, MAROON); m.box(at(L / 2, y + 0.6), r, d, L + 0.24, 0.1, 0.3, RAIL);
    for (const [h, t] of [[0.78, 0.07], [1.52, 0.1]]) m.box(at(L / 2, y + h), r, d, L, t, 0.1, RAIL);
    for (let t = 0.12; t < L - 0.05; t += 0.17) m.box(at(t, y + 0.84), r, d, 0.05, 0.7, 0.05, RAIL, "ub");
    for (const t of [0, ...(L > 4 ? [L / 3, (2 * L) / 3] : []), L]) m.box(at(t, y + 0.62), r, d, 0.16, 1.1, 0.16, RAIL, "b");
  }
  for (const [x, z] of [[-35.2, -33.08], [-31.8, -33.08], [-28.5, -33.08]]) m.box([x, g - 0.3, z], [1, 0, 0], [0, 0, 1], 0.2, 3.8, 0.2, MAROON, "ub");
  sign(m, ["17 ON THE SQUARE"], [-31.6, y + 0.3, -32.92], [1, 0, 0], 2.7, 0.5, "#e6d6ae", "#3b1c20");
}

export const HEROES: Record<string, Hero> = {
  // ---- north-east side
  w239252031: { // Gettysburg Hotel
    parts: [
      { p: ring(9.3, -66.5, 32.0, -66.5, 32.0, -36.1, 9.3, -36.1), y: 31.5, t: "flat", e: 46.6, r: 46.6 },
      { p: ring(9.6, -66.2, 31.7, -66.2, 31.7, -36.4, 25.7, -36.4, 25.7, -37.6, 14.9, -37.6, 14.9, -36.4, 9.6, -36.4), y: 46.5, t: "flat", e: 52.2, r: 52.2 },
    ],
    look: { wall: HOTEL, trim: P("#dcd7ca"), cornice: 1.0, corniceFinish: P("#3f3d40"), lintel: "none", lintelFinish: HOTEL, panes: SIX },
    parapet: 0.25,
    walls: {
      S: (w) => w.base > 40 ? { g: 32.75, cornice: HOTEL, rows: [14.15, 17.05].map((s) => ({ s, h: 1.45, w: 1.35, x: w.len > 8 ? [1.0, 3.6, 6.4, 9.1] : w.mid[0] < 20 ? [1.45, 3.35] : [2.1, 4.1], panes: { across: 2, up: 1, down: 1 } })) }
        : { g: 32.75, rows: [{ s: 1.0, h: 2.1, w: 1.4, x: [1.6, 3.5, 6.4, 8.4, 12, 14.2, 16.2, 19, 21.2] }, ...[4.85, 7.95, 11.0].map((s) => ({ s, h: 1.5, w: 0.8, x: [1.2, 3.5, 5.9, 8.2, 10.6, 13.3, 15.7, 18.7, 21.3], awning: NAVY }))] },
      W: (w) => w.base > 40 ? { g: 32.75, cornice: HOTEL, rows: [14.15, 17.05].map((s) => ({ s, h: 1.45, w: 1.35, n: 9, panes: { across: 2, up: 1, down: 1 } })) }
        : { g: 32.75, rows: [{ s: 0.7, h: 1.9, w: 1.9, x: [4, 11, 19, 26], awning: NAVY }, ...[4.85, 7.95, 11.0].map((s) => ({ s, h: 1.5, w: 0.8, n: 11, awning: NAVY }))] },
      E: (w) => ({ g: 32.75, cornice: w.base > 40 ? HOTEL : undefined, rows: (w.base > 40 ? [14.15, 17.05] : [4.85, 7.95, 11.0]).map((s) => ({ s, h: 1.45, w: 1.1, n: 9 })) }),
      N: (w) => ({ g: 32.75, cornice: w.base > 40 ? HOTEL : undefined, rows: (w.base > 40 ? [14.15, 17.05] : [4.85, 7.95, 11.0]).map((s) => ({ s, h: 1.45, w: 1.1, n: 7 })) }),
    },
    build: (m) => { hotelPorch(m); m.box([19.4, 52.3, -48], [1, 0, 0], [0, 0, 1], 5, 3.2, 6, HOTEL, "u"); },
  },
  w1071787672: { // One Lincoln
    look: { wall: RED, trim: WHITE, lintel: "arch", lintelFinish: B("#8c5040"), panes: ONE, shutter: undefined, cornice: 0.75, corniceFinish: CREAM },
    roof: RED_GREEN,
    walls: { W: { g: 32.9, cornice: CREAM, shop: { h: 3.7, f: CREAM, units: 5 }, rows: [{ s: 4.5, h: 2.05, w: 0.85, x: [3.4, 7.4, 11.4, 15.6, ...pairs([19.3], 0.4)] }, { s: 7.45, h: 1.95, w: 0.85, x: [3.4, 7.4, 11.4, 15.6, 19.7] }],
      extra: (p, g) => { // the long covered porch
        p.block(0, g + 3.5, p.len, g + 3.85, 0, 1.9, CREAM);
        for (let i = 0; i <= 8; i++) p.block((p.len - 0.2) * i / 8, g, (p.len - 0.2) * i / 8 + 0.2, g + 3.5, 1.6, 1.8, CREAM, "");
        p.block(21.85, g + 4, p.len, g + 10.9, 0, 0.9, p.look.wall);
        p.sign(["One", "food & spirits"], 22.6, g + 6.7, 0.8, 4.1, "#ece8dc", "#3a2c24", true, 0.93);
      } } },
    build: (m) => chimney(m, 38.4, -29.5, 43, 46, 1.3, 0.7, B("#a0614d")),
  },
  w1071787673: { // Codori's
    parts: [{ p: ring(33.7, -23.4, 43, -23.4, 43.1, -11.7, 35.8, -11.7, 33.8, -13.6), y: 32.6, t: "flat", e: 44.2, r: 44.2 }],
    look: { wall: RED, trim: WHITE, cornice: 1.15, corniceFinish: CREAM, lintel: "arch", lintelFinish: B("#8c5040"), panes: ONE },
    walls: {
      W: { g: 32.95, shop: { h: 3.9, f: CREAM, units: 2, awning: NAVY }, rows: [{ s: 4.5, h: 2, w: 0.66, x: pairs([2.4, 5.6, 8.7], 0.38) }, { s: 7.5, h: 1.95, w: 0.66, x: pairs([2.4, 5.6, 8.7], 0.38) }] },
      C: { g: 32.95, shop: { h: 3.9, f: CREAM, units: 1, door: false }, rows: [4.5, 7.5].map((s) => ({ s, h: 2.05, w: 1.0, n: 1 })) },
      S: { g: 32.95, shop: { h: 3.9, f: CREAM, units: 2 }, rows: [4.5, 7.5].map((s) => ({ s, h: 1.95, w: 0.66, x: pairs([2, 5.4], 0.38) })),
        extra: (p, g) => { p.sign(["Codori's"], 2, g + 2.7, 1.7, 0.5, "#23262a", "#efe9da"); p.blade("GETTYSBURG HOTEL", 0.35, g + 4.2, 0.75, 5.4, "#24463a", "#e8dcae"); } },
    },
  },
  w1071787674: { // Starbucks, the same brick block carried on along York Street
    parts: [{ p: ring(43, -27.8, 52.5, -27.8, 52.4, -11.7, 43.1, -11.7), y: 32.4, t: "flat", e: 44.0, r: 44.0 }],
    look: { wall: RED, trim: WHITE, cornice: 1.0, corniceFinish: CREAM, lintel: "arch", lintelFinish: B("#8c5040"), panes: ONE },
    walls: { S: { g: 32.7, shop: { h: 3.9, f: CREAM, units: 2 }, rows: [4.6, 7.6].map((s) => ({ s, h: 1.7, w: 0.8, x: [1.6, 3.6, 5.9, 7.9] })) } },
  },
  w1071787675: { // Hotel ballroom
    look: { wall: B("#b98d6c"), trim: STONE, lintel: "none", cornice: 0 },
    walls: { S: (w) => ({ g: 32.4, wall: w.len > 5 ? finish(Mat.Concrete, "#d9d3c5") : undefined, rows: [], extra: (p, g) => {
      if (p.len < 5) return;
      for (let i = 0; i <= 4; i++) p.block((p.len - 0.6) * i / 4, g, (p.len - 0.6) * i / 4 + 0.6, g + 6.6, 0, 0.7, finish(Mat.Concrete, "#d9d3c5"));
      p.block(0, g + 6.6, p.len, g + 9.4, 0, 0.75, finish(Mat.Concrete, "#ddd7ca"));
      p.sign(["GETTYSBURG HOTEL", "GRAND BALLROOM"], p.len / 2, g + 8, 6.4, 1.5, "#ddd7ca", "#39415a", false, 0.77);
    } }) },
  },
  w1071787676: { // Gallery 30
    look: { wall: B("#94705a"), trim: P("#6b2f2a"), door: P("#6b2f2a"), lintel: "none", lintelFinish: B("#8a6550"), panes: ONE, cornice: 0.4, corniceFinish: P("#5b2a26") },
    walls: { S: { g: 32.0, shop: { h: 3.2, f: P("#5b2a26"), units: 3 }, rows: [3.95, 6.3].map((s) => ({ s, h: 1.5, w: 0.78, x: [1.7, 2.5, 3.3, 7.6, 8.4, 11.8, 12.6, 16, 16.8] })), extra: (p, g) => { p.awning(0, p.len, g + 3.75, 1.1, finish(Mat.Slate, "#8c938d"), 1.1); p.sign(["GALLERY 30"], p.len / 2, g + 2.9, 3.2, 0.4, "#5b2a26", "#d9c9a0", false, 0.3); } } },
  },

  // ---- south-east side
  w803578269: { // David Wills House
    parts: [
      { p: ring(34.4, 7.7, 52, 7.7, 52, 20.5, 34.5, 20.5), y: 32.6, t: "gable", ax: 0, e: 44.0, r: 47.0 },
      { p: ring(52, 7.9, 57.4, 7.9, 57.4, 20.5, 52, 20.5), y: 32.5, t: "flat", e: 42.2, r: 42.2 },
    ],
    look: { wall: B("#93443f"), trim: P("#ece7da"), door: P("#23302b"), shutter: P("#1f2a26"), lintel: "stone", lintelFinish: B("#823a36"), panes: SIX, cornice: 0 },
    roof: finish(Mat.Slate, "#4d4b4a"),
    walls: {
      W: { g: 33.2, rows: [{ s: 1.1, h: 2.1, w: 1.1, x: [1.8, 4.05, 6.35, 8.7], shutters: true }, { s: 4.75, h: 1.85, w: 1.1, x: [1.9, 4.15, 6.4, 8.7, 11] }, { s: 8.1, h: 1.8, w: 1.1, x: [1.9, 4.15, 6.4, 8.7, 11] }],
        extra: (p, g) => { p.overlay(11.0, g + 0.15, 1.2, 2.6, 0, p.look.door, p.look.trim, 0); p.overlay(6.45, g + 11.2, 2.8, 0.05, 1.4, null, p.look.trim, 5); for (const s of [-1, 1]) cornerReturn(p, s, g); } },
      N: (w) => w.len < 10 ? { g: 32.6, rows: [{ s: 1, h: 1.8, n: 2 }, { s: 4.4, h: 1.7, n: 2 }, { s: 7.3, h: 1.5, n: 2 }] } : { g: 32.95, rows: [{ s: 1.1, h: 2.1, w: 1.1, x: [1.7, 4.4, 7.4, 13, 16], shutters: true }, { s: 4.85, h: 1.85, w: 1.1, x: [1.7, 4.4, 7.4, 10.3, 13, 16] }, { s: 8.2, h: 1.8, w: 1.1, x: [1.7, 4.4, 7.4, 10.3, 13, 16] }],
        extra: (p, g) => { p.overlay(10.3, g + 0.55, 1.3, 2.2, 0.65, p.look.door, p.look.trim, 0); for (let i = 0; i < 4; i++) p.block(9.3, g - 0.4, 11.3, g + 0.55 - i * 0.14, 0, 1.0 + i * 0.3, STONE); p.block(0, g + 10.65, p.len, g + 11.0, 0, 0.16, p.look.trim); } },
    },
    build: (m) => { chimney(m, 46.5, 12.6, 45, 48.4, 1.9, 0.75, B("#93443f")); chimney(m, 37, 15.7, 45, 47.7, 0.75, 1.5, B("#93443f")); },
  },
  w803578270: { // Masonic Building
    parts: [
      { p: ring(34.6, 20.6, 57.1, 20.5, 57.2, 35.8, 34.7, 35.8), y: 33.1, t: "hip", ax: 0, e: 46.3, r: 49.7 },
      { p: ring(34.8, 35.8, 51.9, 35.8, 52, 43.9, 34.8, 44), y: 33.4, t: "flat", e: 37.6, r: 37.6 },
    ],
    look: { wall: B("#8f7355"), trim: P("#6f2f27"), door: P("#2a2522"), lintel: "none", lintelFinish: P("#7a3a2e"), panes: ONE, cornice: 0.55, corniceFinish: P("#5f3529") },
    roof: finish(Mat.Slate, "#8b928e"),
    walls: {
      W: (w) => w.len < 12 ? undefined : { g: 33.6, shop: { h: 4.6, f: P("#33343a"), units: 3 }, rows: [],
      extra: (p, g) => {
        const t = p.look.trim, k = P("#7a3a2e"), wall = p.look.wall, c = p.len / 2;
        for (const x of [1.6, p.len - 1.6]) { p.overlay(x, g + 5.3, 0.95, 2.0, 0.48, "glass", k, 0); p.overlay(x, g + 8.8, 0.95, 1.95, 0.48, "glass", k, 0); }
        for (const x of [4.6, p.len - 4.6]) p.overlay(x, g + 5.3, 3.3, 0.7, 1.65, "glass", k, 3);
        for (const x of [3.4, 4.5, 5.6, p.len - 3.4, p.len - 4.5, p.len - 5.6]) p.overlay(x, g + 8.85, 0.72, 2.3, 0, "glass", k, 0);
        p.block(0, g + 8.2, p.len, g + 8.4, 0, 0.08, k);
        // The curved gable with its louvred window and finials.
        const y = g + 12.5, at = (x: number, h: number, z = 0.05): V3 => p.p(c + x, y + h, z);
        const edge: V2[] = [[2.5, 0], [2.05, 0.7], [1.75, 1.6], [1.3, 2.6], [0.75, 3.3], [0, 3.9]];
        for (let i = 0; i < edge.length - 1; i++) {
          const [a, h0] = edge[i], [b, h1] = edge[i + 1];
          if (b) p.m.quad(at(-a, h0), at(a, h0), at(b, h1), at(-b, h1), wall); else p.m.tri(at(-a, h0), at(a, h0), at(0, h1), wall);
          p.m.quad(at(a + 0.12, h0, 0.14), at(a + 0.12, h0, -4.5), at(b, h1 + 0.1, -4.5), at(b, h1 + 0.1, 0.14), t);
          p.m.quad(at(-a - 0.12, h0, -4.5), at(-a - 0.12, h0, 0.14), at(-b, h1 + 0.1, 0.14), at(-b, h1 + 0.1, -4.5), t);
        }
        p.overlay(c, y + 0.35, 0.9, 0.45, 0.45, P("#b7b4a8"), k, 0, 0.05);
        for (const [x, h] of [[0.3, 12.7], [p.len - 0.3, 12.7], [c - 2.6, 12.7], [c + 2.6, 12.7], [c, 16.3]]) p.m.lathe(p.p(x, g + h, -0.1), [[0.2, -0.4], [0.2, 0.5], [0.2, 0.5], [0.28, 0.6], [0.12, 0.72], [0.19, 0.95], [0.1, 1.2], [0, 1.45]], t, 8);
        p.sign(["MASONIC BUILDING"], 1.9, g + 2.95, 1.9, 0.34, "#5d6266", "#f0ece0");
      } },
      S: (w) => (w.len > 20 ? { g: 33.8, rows: [{ s: 5.3, h: 2.2, n: 5 }, { s: 8.8, h: 2, n: 5 }] } : undefined),
    },
    build: (m) => chimney(m, 38.5, 34.2, 45, 50.3, 1.1, 1.3, B("#7d4a3c")),
  },
  w239251561: { // Inn at Lincoln Square
    look: { wall: B("#7f4e40"), trim: P("#d9cfb8"), door: P("#2a2f2b"), lintel: "stone", lintelFinish: STONE, panes: TWO, shutter: P("#20302a") },
    roof: finish(Mat.Seam, "#5a7d6a"),
    walls: { N: { g: 33.75, rows: [{ s: 0.8, h: 1.95, x: [1.6, 4.3, 9.9], shutters: true }, { s: 0.2, h: 2.4, w: 1.1, x: [7.1], kind: "door" }, { s: 4.0, h: 1.75, x: [1.6, 4.3, 7.1, 9.9], shutters: true }].sort((a, b) => a.s - b.s) as Row[] } },
    build: (m, g) => { for (const x of [25.2, 30.4]) for (const s of [-1, 1]) dormer(m, g, [x, 41.7, 39.25 + s * 3.6], [0, 0, s], 1.35, 1.35, 2.4, WHITE, finish(Mat.Seam, "#5a7d6a")); chimney(m, 33, 39.2, 43, 46, 0.7, 1.3, B("#7f4e40")); },
  },
  w239251560: { // Blue & Gray Bar & Grill
    look: { wall: B("#c0996b"), trim: P("#d8c7a4"), door: P("#7e2f2a"), lintel: "stone", lintelFinish: B("#b1875b"), panes: ONE },
    roof: finish(Mat.Slate, "#6d747b"),
    walls: {
      W: { g: 34, shop: { h: 3.25, f: P("#6b6769"), units: 2 }, rows: [{ s: 4.25, h: 1.75, w: 0.85, x: [1.5, 3.4, 5.6, 7.4, 9.8, 11.7].map((x) => x) }],
        extra: (p, g) => { const R = P("#a63b32"); if (p.len > 10) { p.awning(0.5, 5.6, g + 3.1, 1.1, R, 0.7); p.awning(6, 12.4, g + 3.1, 1.1, R, 0.7); for (const x of [5.6, 6.5, 7.4]) p.overlay(x, g + 7.5, 0.75, 1.35, 0, "glass", p.look.trim, 0); } else p.awning(0.4, p.len - 0.4, g + 3.1, 1.1, R, 0.7); } },
      N: { g: 33.85, shop: { h: 3.25, f: P("#6b6769"), units: 2 }, rows: [{ s: 4.25, h: 1.75, w: 0.85, x: [1.4, 3.6, 5.8, 8, 10.4] }], extra: (p, g) => p.sign(["Blue & Gray", "BAR & GRILL"], p.len - 1.4, g + 5.2, 1.7, 1.1, "#a63b32", "#f1ead8", false, 0.5) },
    },
    build: (m) => chimney(m, 20.6, 40.4, 43, 46.4, 0.8, 1.5, B("#9b7550")),
  },
  ...orange(["w1071394819", "w1071394820"], 34.5, 10.6),
  ...orange(["w1071396260"], 35.4, 11.4),
  ...bays(["w1071394821", "w1071394822", "w1071396258"], 34.85),

  // ---- south-west side
  w239251671: { // Schick Building
    look: { wall: B("#a4613f"), trim: P("#56687a"), door: P("#2a2f3a"), lintel: "stone", lintelFinish: P("#5f6f80"), panes: SIX, cornice: 0 },
    roof: P("#57585a"),
    walls: {
      E: (w) => w.mid[0] < -12 ? undefined : w.mid[1] < 49 ? { g: 34.2, shop: { h: 3.6, f: P("#3a3a44"), units: 3, awning: P("#2f4f86") }, rows: [4.3, 7.75].map((s) => ({ s, h: 2.15, w: 1.05, n: 5 })) }
        : { g: 34.6, shop: { h: 3.6, f: P("#3b2a26"), units: 3, awning: P("#7c2b2c") }, rows: [4.4, 7.7].map((s) => ({ s, h: 2.0, w: 0.85, n: 6 })),
          extra: (p, g) => { for (const y of [4.1, 7.35]) { p.block(11.6, g + y, 14.6, g + y + 2.75, 0, 1.0, P("#3b2a26")); p.block(11.6, g + y, 14.6, g + y + 0.55, 0.02, 1.03, CREAM); for (const x of [12.35, 13.1, 13.85]) p.overlay(x, g + y + 0.75, 0.6, 1.6, 0, "glass", P("#241b1a"), 0, 1.02); } } },
      N: (w) => ({ g: 34, shop: { h: 3.6, f: P("#3a3a44"), units: w.len > 8 ? 2 : 1 }, rows: [4.3, 7.75].map((s) => ({ s, h: 2.1, w: 1.05, n: w.len > 8 ? 4 : 2 })) }),
    },
    build: (m) => { chimney(m, -14.8, 48.8, 45, 49.4, 0.8, 1.7, B("#8a4f35")); chimney(m, -14.8, 35, 45, 49.4, 0.8, 1.7, B("#8a4f35")); },
  },
  w239251672: { look: { wall: finish(Mat.PaintedBrick, "#c9c2b4"), trim: P("#3b3f45"), lintel: "none", panes: ONE }, walls: { N: { g: 33.85, shop: { h: 3.5, f: P("#3b3f45"), units: 1 }, rows: [{ s: 4.1, h: 1.5, n: 2 }] } } },
  w239251673: { // ACNB Bank
    look: { wall: finish(Mat.Ashlar, "#cdcac2"), trim: finish(Mat.Concrete, "#bdbab2"), door: P("#3b3226"), lintel: "hood", lintelFinish: finish(Mat.Concrete, "#c2bfb7"), panes: TWO, cornice: 1.5, corniceFinish: finish(Mat.Concrete, "#c6c3bb") },
    walls: { N: bank, E: bank, C: { g: 33.2, rows: [{ s: 0.15, h: 3.4, w: 1.7, n: 1, kind: "door", glass: 1 }, { s: 6.2, h: 2.9, w: 1.25, n: 1 }, { s: 11, h: 2.1, w: 1.15, n: 1 }] } },
  },
  w900475998: { // Bank annexe
    look: { wall: finish(Mat.Ashlar, "#cdcac2"), trim: finish(Mat.Concrete, "#bdbab2"), lintel: "stone", lintelFinish: finish(Mat.Concrete, "#c2bfb7"), panes: TWO, cornice: 0.9, corniceFinish: finish(Mat.Concrete, "#c6c3bb") },
    walls: { E: (w) => (w.mid[0] > -40 ? bank(w) : undefined), N: (w) => (w.mid[1] < 12 ? { g: 32.6, rows: [{ s: 0.9, h: 2.8, w: 1.3, n: 5 }] } : undefined) },
  },

  // ---- north-west side
  w239251729: white(33.05, { S: 2, E: 5 }),
  w1071356364: white(32.75, { S: 2 }, true),
  w1071356365: white(32.7, { S: 2 }, true),
  w1071333972: { // A Lit'le Irish Too
    look: { wall: finish(Mat.PaintedBrick, "#d3a63f"), trim: P("#7f6a4d"), door: P("#4a3627"), lintel: "hood", lintelFinish: P("#8a7657"), panes: TWO, cornice: 0.9, corniceFinish: P("#4e443c") },
    walls: { S: { g: 32.6, shop: { h: 3.4, f: P("#5d4a38"), units: 1, awning: P("#4b2f28") }, rows: [4.1, 7.0].map((s) => ({ s, h: 1.75, w: 0.95, n: 3 })) } },
  },
  w1071333971: { // Mamma Ventura
    look: { wall: finish(Mat.PaintedBrick, "#aba08d"), trim: P("#2f5e45"), door: P("#4d2b38"), lintel: "stone", lintelFinish: P("#2f5e45"), panes: ONE, cornice: 0.8, corniceFinish: P("#5b4a4a") },
    walls: { S: { g: 32.3, shop: { h: 3.4, f: P("#2f5e45"), units: 3 }, rows: [4.1, 7.0].map((s) => ({ s, h: 1.75, w: 1.0, n: 4 })), extra: (p, g) => p.sign(["Mamma Ventura"], p.len / 2, g + 3.05, 4, 0.45, "#2f5e45", "#efe7cf") } },
  },
  w239251730: { // 17 on the Square
    look: { wall: B("#8d5445"), trim: WHITE, door: P("#243a33"), lintel: "stone", lintelFinish: STONE, panes: SIX, shutter: P("#22302b") },
    roof: finish(Mat.Slate, "#5a5a5c"),
    walls: { E: (w) => (w.mid[1] > -40 ? { g: 33, rows: [{ s: 0.8, h: 2, n: 5 }, { s: 4.2, h: 1.8, n: 5, shutters: true }] } : undefined) },
    build: (m, g) => { for (const z of [-37.4, -33.3, -29.2]) dormer(m, g, [-39.1, 41.3, z], [1, 0, 0], 1.35, 1.4, 2.4, WHITE, finish(Mat.Slate, "#5a5a5c")); },
  },
  w1071356363: { // Mount Hope Estate & Winery; the shop front with the balcony is "17 on the Square"
    look: { wall: B("#a4543c"), trim: P("#e8e4d8"), door: P("#3b1c20"), lintel: "stone", lintelFinish: P("#b9a48f"), panes: ONE, cornice: 1.0, corniceFinish: P("#9cc6d4") },
    walls: { S: { g: 32.95, shop: { h: 3.45, f: MAROON, units: 3 }, rows: [{ s: 4.4, h: 1.9, x: [1.6, 4.8, 8.0] }, { s: 7.9, h: 1.8, x: [1.6, 4.8, 8.0] }],
      extra: (p, g) => { // blue and white striped awnings, and the stone arch over the middle window
        for (const y of [6.35, 9.8]) for (const x of [1.6, 4.8, 8.0]) for (let w = x === 4.8 ? 1.15 : 0.8, n = Math.round(w / 0.1), i = 0; i < n; i++) p.awning(x - w + (2 * w * i) / n, x - w + (2 * w * (i + 1)) / n, g + y, 0.95, i % 2 ? WHITE : P("#8fc7dc"), 0.95);
        for (let i = 0; i < 9; i++) { const a = (Math.PI * (i + 0.5)) / 9, x = 4.8 - Math.cos(a) * 1.0, y = g + 6.4 + Math.sin(a) * 0.85; p.block(x - 0.2, y - 0.17, x + 0.2, y + 0.17, 0, 0.09, P("#b9a48f")); }
      } } },
    build: (m) => shopfront(m),
  },
  w239251962: { // The Pub & Restaurant
    look: { wall: finish(Mat.Plaster, "#d9cda6"), trim: WHITE, door: P("#26221f"), shutter: P("#1f2123"), lintel: "none", panes: TWO },
    roof: finish(Mat.Seam, "#574f5e"),
    walls: {
      S: (w) => (w.mid[1] < -45 ? undefined : { g: 32.85, shop: { h: 3.3, f: P("#2c2a2c"), units: 2, awning: P("#2b2f45") }, rows: [{ s: 4.0, h: 1.75, w: 0.95, n: 3, shutters: true }],
        extra: (p, g) => { if (p.len > 8) for (const x of [3.6, 5.6]) p.overlay(x, g + 7.7, 0.8, 1.35, 0, "glass", WHITE, 0); } }),
      E: { g: 32.4, rows: [{ s: 0.9, h: 1.8, n: 5 }, { s: 4.4, h: 1.7, n: 6, shutters: true }] },
    },
    build: (m) => { chimney(m, -16.4, -41, 42, 45.2, 1.2, 0.75, B("#8f7a62")); chimney(m, -22.6, -40.8, 41, 43.6, 1.1, 0.7, B("#8f7a62")); },
  },
};

function bank(w: WallInfo): Wall {
  const n = Math.max(1, Math.round(w.len / 3.4));
  return { g: 33.2, rows: [{ s: 1.2, h: 3.4, w: 1.35, n, glass: 1 }, { s: 6.2, h: 2.9, w: 1.25, n }, { s: 11, h: 2.1, w: 1.15, n }],
    extra: (p, g) => { const f = finish(Mat.Concrete, "#c9c6be"); p.block(0, g - 0.3, p.len, g + 0.9, 0, 0.1, f); p.block(0, g + 5.3, p.len, g + 5.75, 0, 0.16, f); if (p.len > 4) for (let i = 0; i <= n; i++) { const x = ((p.len - 0.5) * i) / n; p.block(x, g + 5.75, x + 0.5, g + 14, 0, 0.1, f); } } };
}

/** The white-painted brick corner by Chambersburg Street and its neighbours. */
function white(g: number, count: Partial<Record<Side, number>>, bay = false): Hero {
  const trim = P("#7b8a92");
  const wall = (n: number, i: number): Wall => ({ g, shop: { h: 3.6, f: i ? P("#8b979c") : P("#7c6a50"), units: Math.max(1, Math.round(n / 2)), awning: bay ? P("#7e2b33") : undefined }, rows: [4.3, 7.4].map((s) => ({ s, h: 1.9, w: 0.95, n })),
    extra: bay ? (p, y) => { p.block(1.6, y + 3.9, 3.9, y + 9.6, 0, 0.7, trim); for (const k of [4.5, 7.4]) for (const x of [2.2, 3.3]) p.overlay(x, y + k, 0.85, 1.7, 0, "glass", P("#a9b6bc"), 0, 0.72); } : undefined });
  return {
    look: { wall: finish(Mat.PaintedBrick, "#dcdcd4"), trim, door: P("#5a4430"), lintel: "stone", lintelFinish: trim, panes: TWO, cornice: 0.95, corniceFinish: P("#474c50") },
    walls: Object.fromEntries(Object.entries(count).map(([k, n], i) => [k, wall(n, i)])),
  };
}

/** The golden-orange brick fronts with white bracketed cornices on Baltimore Street. */
function orange(ids: string[], g: number, h: number): Record<string, Hero> {
  const hero: Hero = {
    look: { wall: B("#c08a55"), trim: WHITE, door: P("#e4e0d5"), lintel: "hood", lintelFinish: WHITE, panes: ONE, cornice: 0.95, corniceFinish: WHITE },
    walls: { W: (w) => ({ g, shop: { h: 3.5, f: WHITE, units: 1 }, rows: [4.2, 7.2].map((s) => ({ s, h: 1.9, w: 0.85, n: Math.round(w.len / 1.85) })) }) },
  };
  const box = (x0: number, z0: number, x1: number, z1: number): Hero["parts"] => [{ p: ring(x0, z0, x1, z0, x1, z1, x0, z1), y: g - 0.3, t: "flat", e: g + h, r: g + h }];
  return Object.fromEntries(ids.map((id) => [id, { ...hero, parts: { w1071394819: box(9.7, 53.3, 20.8, 58.7), w1071394820: box(9.7, 58.7, 20.8, 64.3) }[id] }]));
}

/** White walls with deep green bay windows. */
function bays(ids: string[], g: number): Record<string, Hero> {
  const green = P("#2f6b50");
  const hero: Hero = {
    look: { wall: finish(Mat.PaintedBrick, "#e6e4dc"), trim: green, door: green, lintel: "stone", lintelFinish: green, panes: ONE, cornice: 0.7, corniceFinish: green },
    walls: { W: { g, shop: { h: 3.4, f: P("#cfd3c8"), units: 1, awning: P("#3b7a5e") }, rows: [{ s: 7.2, h: 1.7, w: 0.9, n: 2 }],
      extra: (p, y) => { const c = p.len / 2; for (const k of [4.0, 7.0]) { p.block(c - 1.25, y + k, c + 1.25, y + k + 2.5, 0, 0.8, green); for (const x of [-0.75, 0, 0.75]) p.overlay(c + x, y + k + 0.6, 0.6, 1.6, 0, "glass", P("#3f8263"), 0, 0.82); } } } },
  };
  return Object.fromEntries(ids.map((id) => [id, hero]));
}
