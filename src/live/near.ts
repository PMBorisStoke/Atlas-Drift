import type { XY } from "./geom";

const CELL = 16;
const key = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);

/**
 * Sorts shapes into a coarse grid, so that a test at one point only visits the shapes that could matter there.
 * `pad` is how far outside its outline a shape still counts. Shapes keep their order.
 */
export class Near<T> {
  private cells = new Map<number, T[]>();

  constructor(items: readonly T[], line: (t: T) => XY[], pad: (t: T) => number, closed = true) {
    for (const t of items) {
      const l = line(t), r = pad(t) + 0.01;
      if (closed) this.put(t, l, 0, l.length, r);
      else for (let i = 0; i + 1 < l.length; i++) this.put(t, l, i, i + 2, r); // a long street only fills the cells it runs through
    }
  }

  private put(t: T, l: XY[], from: number, to: number, r: number): void {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = from; i < to; i++) { const [x, z] = l[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    for (let i = Math.floor((x0 - r) / CELL); i <= Math.floor((x1 + r) / CELL); i++)
      for (let j = Math.floor((z0 - r) / CELL); j <= Math.floor((z1 + r) / CELL); j++) {
        const k = key(i, j), had = this.cells.get(k);
        if (!had) this.cells.set(k, [t]);
        else if (had[had.length - 1] !== t) had.push(t);
      }
  }

  at(x: number, z: number): readonly T[] {
    return this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
  }
}
