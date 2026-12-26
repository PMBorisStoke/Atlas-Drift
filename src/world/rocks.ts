import * as THREE from "three";
import { hash } from "../geo";
import { surfaceMaterial } from "../render/materials";
import { Mat, MeshBuilder, type Finish, type V2, type V3 } from "../render/mesh";
import type { Pack } from "./pack";
import type { Solids } from "./solids";

/** Boulders and dry-stone walls, each the outer shape of its own lidar returns (tools/rocks.py). */
export class Rocks {
  readonly group = new THREE.Group();
  private material = surfaceMaterial();

  constructor(private solids: Solids) {}

  addTile(p: Pack, x: number, z: number): void {
    const { rv, rn, rf } = p.arrays;
    if (!rv) return;
    const total = rv.length / 3, m = new MeshBuilder();
    for (let k = 0, v = 0, f = 0; k < rn.length; k += 2) {
      const pts: V3[] = Array.from({ length: rn[k] }, (_, i) => [x + rv[v + i] / 100, rv[total + v + i] / 100, z + rv[2 * total + v + i] / 100]);
      const shade = 0.17 + 0.1 * hash(k, 3), warm = 0.012 * hash(k, 9);
      const look: Finish = { mat: Mat.Rock, color: [shade + warm, shade, shade * 0.9 - warm] };
      const planes: [number, number, number][] = []; // y = a + bx + cz on every face that looks up
      for (let i = 0; i < rn[k + 1]; i++) {
        const [a, b, c] = [0, 1, 2].map((q) => pts[rf[f * 3 + i * 3 + q]]);
        m.tri(a, b, c, look);
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        if (ny > 0.02 * Math.hypot(nx, ny, nz)) planes.push([a[1] + (nx * a[0] + nz * a[2]) / ny, -nx / ny, -nz / ny]);
      }
      // Rounding to centimetres can tip a sliver of a face; a true outer face has every corner beneath it.
      const roof = planes.filter(([a, b, c]) => pts.every((q) => q[1] < a + b * q[0] + c * q[2] + 0.08));
      v += rn[k]; f += rn[k + 1];
      const top = (px: number, pz: number) => roof.reduce((y, [a, b, c]) => Math.min(y, a + b * px + c * pz), Infinity);
      const ring = outline(pts.map((q): V2 => [q[0], q[2]]));
      const crown = Math.max(...pts.map((q) => q[1]));
      this.solids.floor({ ring, y: top });
      const mx = ring.reduce((a, q) => a + q[0], 0) / ring.length, mz = ring.reduce((a, q) => a + q[1], 0) / ring.length;
      // Looks a pace ahead: a gentle back can be walked up, a steep side cannot.
      this.solids.block({ ring, lo: -1e3, hi: (px, pz) => {
        const d = Math.hypot(mx - px, mz - pz), k = d > 0.6 ? 0.6 / d : 1;
        return Math.min(crown, top(px + (mx - px) * k, pz + (mz - pz) * k));
      } });
    }
    const mesh = new THREE.Mesh(m.geometry(), this.material);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
  }
}

/** Convex outline of points on the ground. */
function outline(p: V2[]): V2[] {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (q: V2[]) => {
    const h: V2[] = [];
    for (const c of q) {
      while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1]; if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break; h.pop(); }
      h.push(c);
    }
    return h.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())];
}
