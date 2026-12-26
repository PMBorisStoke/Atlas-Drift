import { finish, Mat, MeshBuilder, type Finish, type V2, type V3 } from "../render/mesh";
import type { Band, Opening } from "./facade";
import type { Hero } from "./heroes";
import { SEMINARY } from "./seminary";
import { GATEHOUSE } from "./gatehouse";
import { SALOON, VISITOR_CENTER } from "./visitor";
import { TOWN } from "./town";
import { FARMS } from "./farms";
import { MCPHERSON } from "./mcpherson";

/**
 * Well-known buildings away from the square. The ones redrawn from photographs live in files of their own; what is
 * left here are helpers for plainer barns, whose window positions are typical, not surveyed.
 */
const P = (hex: string) => finish(Mat.Plain, hex);
const WHITE = P("#ebe8de"), FIELD = finish(Mat.Fieldstone, "#958a7a"), SHAKE = finish(Mat.Slate, "#5d5750");
const RED = finish(Mat.Clapboard, "#6d2f2e");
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
const house = (wall: Finish, more: Partial<Hero["look"]> = {}, roof: Finish = SHAKE): Hero => ({ look: { wall, trim: WHITE, door: P("#5a2a24"), lintel: "wood", panes: SIX, cornice: 0, awning: undefined, ...more }, roof });

export const LANDMARKS: Record<string, Hero> = {
  w779833686: { look: { wall: RED, base: FIELD, trim: WHITE, door: WHITE, lintel: "none", cornice: 0 }, roof: SHAKE, fill: barn(RED, FIELD), build: (m) => vents(m, [-783.5, 2211.5], [-801.8, 2231.3], 55.8, [0.14, 0.5, 0.86], 1.25) }, // Codori
  ...FARMS, ...TOWN, r15013271: VISITOR_CENTER, w1122659184: SALOON, w778778066: GATEHOUSE, w711547748: SEMINARY, w711545174: MCPHERSON,
  w778735889: { ...house(finish(Mat.Fieldstone, "#9b907f")), fill: () => [] },
};
