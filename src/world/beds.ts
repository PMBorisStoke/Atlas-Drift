import { finish, Mat, type MeshBuilder } from "../render/mesh";

const LEAVES = ["#4a6b33", "#557a3a", "#3f5d31"].map((c) => finish(Mat.Plain, c)), YEW = finish(Mat.Plain, "#3d5a2c"), POT = finish(Mat.Plain, "#2f5597"), STONE = finish(Mat.Plain, "#dedbd2");
type Height = (x: number, z: number) => number;

/** Low evergreen planting inside a stone border, given by its outer edge. */
export function plant(m: MeshBuilder, beds: [number, number][][], height: Height): void {
  for (const bed of beds) {
    const xs = bed.map((p) => p[0]), zs = bed.map((p) => p[1]), deep = (x: number, z: number) => { let into = false, d = 9; bed.forEach(([a, b], i) => { const [c, e] = bed[(i + 1) % bed.length]; if (b > z !== e > z && x < ((c - a) * (z - b)) / (e - b) + a) into = !into; const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (e - b)) / ((c - a) ** 2 + (e - b) ** 2))); d = Math.min(d, Math.hypot(a + (c - a) * t - x, b + (e - b) * t - z)); }); return into ? d : 0; };
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.34) for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.34) {
      const r = Math.abs(Math.sin(x * 127.1 + z * 311.7) * 43758.5) % 1, q = Math.abs(Math.sin(x * 269.5 + z * 183.3) * 24634.6) % 1, px = x + r * 0.2, pz = z + q * 0.2; if (deep(px, pz) < 0.55) continue;
      m.lathe([px, height(px, pz) - 0.04, pz], [[0.2, 0], [0.26 + r * 0.06, 0.12], [0.15, 0.24 + q * 0.12], [0, 0.32 + q * 0.16]], LEAVES[Math.floor(q * 3)], 6, r * 6);
    }
  }
}

/** Clipped evergreens in blue pots, and a big white six-sided pot: stands as in an open photograph of the square's north-west corner. */
export function pots(m: MeshBuilder, small: [number, number][], big: [number, number][], height: Height): void {
  for (const [x, z] of small) {
    const y = height(x, z), r = Math.abs(Math.sin(x * 91.7) * 4375.5) % 1;
    m.lathe([x, y, z], [[0.15, 0], [0.22, 0.36], [0.25, 0.38], [0.25, 0.42], [0.18, 0.42]], POT, 10);
    m.lathe([x, y + 0.4, z], [[0.12, 0], [0.33, 0.22], [0.31, 0.7], [0.17, 1.25], [0, 1.6 + r * 0.25]], YEW, 9);
  }
  for (const [x, z] of big) {
    const y = height(x, z);
    m.lathe([x, y, z], [[0.62, 0], [0.92, 0.98], [0.92, 0.98], [1.0, 0.98], [1.0, 1.14], [1.0, 1.14], [0.88, 1.14], [0.84, 1.02], [0, 1.02]], STONE, 6);
    for (const [a, b, h] of [[-0.3, 0.1, 1.7], [0.28, -0.12, 1.9], [0, 0.35, 1.3]]) m.lathe([x + a, y + 1, z + b], [[0.2, 0], [0.36, 0.3], [0.22, h * 0.7], [0, h]], YEW, 8);
  }
}
