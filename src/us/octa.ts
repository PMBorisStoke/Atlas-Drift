import type { Front } from "./fronts";
import { slab } from "./indhall";

/** The same view turned about its middle in even steps. */
export function around(f: Front, n = 8): Front[] { const C = f.constructor as new (...a: unknown[]) => Front, p = f.at(0, 0, 0); return Array.from({ length: n }, (_, i) => new C(f.sink, p[0], p[1], p[2], f.turn + (i * 360) / n)); }
const T = Math.tan(Math.PI / 8);
/** An eight-sided stack with one flat side to the front: distance to the side and height, from below upward. */
export function octa(f: Front, rings: [number, number][], c: string): void {
  for (const g of around(f)) for (let i = 1; i < rings.length; i++) { const [r0, y0] = rings[i - 1], [r1, y1] = rings[i]; slab(g, r1 < 0.01 ? [[-r0 * T, y0, r0], [r0 * T, y0, r0], [0, y1, 0]] : [[-r0 * T, y0, r0], [r0 * T, y0, r0], [r1 * T, y1, r1], [-r1 * T, y1, r1]], c); }
}
