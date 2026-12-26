import * as THREE from "three";
import { surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder, type V3 } from "../render/mesh";
import { sign, signMesh } from "./signs";

const IRON = finish(Mat.Plain, "#1c2321");
const RED = finish(Mat.Plain, "#b42318");
const WHITE = finish(Mat.Plain, "#eceae4");
const YELLOW = finish(Mat.Plain, "#d6a93a");
const HYDRANT = finish(Mat.Plain, "#b42318");
const WOOD = finish(Mat.Wood, "#7a5a3c");

export interface FurnitureData {
  junctions?: { x: number; z: number; names: string[] }[];
  marks?: { kind: string; x: number; z: number }[];
  lamps?: [number, number][];
  benches?: [number, number][];
}

/** Street-name blades, stops, signals, hydrants, lamps and benches for a baked town. */
export class Furniture {
  readonly group = new THREE.Group();
  readonly posts: { x: number; z: number; r: number }[] = [];

  constructor(data: FurnitureData, height: (x: number, z: number) => number) {
    const m = new MeshBuilder();
    for (const j of data.junctions ?? []) {
      const y = height(j.x, j.z);
      m.lathe([j.x, y, j.z], [[0.04, 0], [0.04, 2.55], [0.03, 2.7]], IRON, 6);
      this.posts.push({ x: j.x, z: j.z, r: 0.08 });
      const names = j.names.filter(Boolean);
      if (names[0]) sign(m, [names[0].toUpperCase()], [j.x, y + 2.42, j.z], [1, 0, 0], Math.min(1.8, 0.18 * names[0].length + 0.5), 0.22, "#1f6b3a", "#f4f1ea");
      if (names[1]) sign(m, [names[1].toUpperCase()], [j.x, y + 2.16, j.z], [0, 0, 1], Math.min(1.8, 0.18 * names[1].length + 0.5), 0.22, "#1f6b3a", "#f4f1ea");
    }
    for (const mk of data.marks ?? []) {
      const y = height(mk.x, mk.z);
      if (mk.kind === "stop") {
        m.lathe([mk.x, y, mk.z], [[0.035, 0], [0.035, 2.1]], IRON, 6);
        octagon(m, [mk.x, y + 2.25, mk.z], 0.32, RED);
        sign(m, ["STOP"], [mk.x, y + 2.25, mk.z + 0.02], [1, 0, 0], 0.42, 0.18, "#b42318", "#ffffff");
        this.posts.push({ x: mk.x, z: mk.z, r: 0.08 });
      } else if (mk.kind === "signal") {
        m.lathe([mk.x, y, mk.z], [[0.06, 0], [0.06, 3.4]], IRON, 6);
        m.box([mk.x, y + 3.15, mk.z], [1, 0, 0], [0, 0, 1], 0.22, 0.7, 0.22, IRON);
        m.box([mk.x, y + 3.35, mk.z + 0.12], [1, 0, 0], [0, 0, 1], 0.12, 0.12, 0.04, RED);
        m.box([mk.x, y + 3.15, mk.z + 0.12], [1, 0, 0], [0, 0, 1], 0.12, 0.12, 0.04, YELLOW);
        m.box([mk.x, y + 2.95, mk.z + 0.12], [1, 0, 0], [0, 0, 1], 0.12, 0.12, 0.04, finish(Mat.Plain, "#2f9e44"));
        this.posts.push({ x: mk.x, z: mk.z, r: 0.1 });
      } else if (mk.kind === "hydrant") {
        m.lathe([mk.x, y, mk.z], [[0.12, 0], [0.12, 0.18], [0.09, 0.22], [0.09, 0.55], [0.13, 0.58], [0.08, 0.7], [0, 0.78]], HYDRANT, 8);
        this.posts.push({ x: mk.x, z: mk.z, r: 0.16 });
      } else if (mk.kind === "mailbox") {
        m.box([mk.x, y + 0.55, mk.z], [1, 0, 0], [0, 0, 1], 0.18, 0.7, 0.28, finish(Mat.Plain, "#2a4a7a"));
        this.posts.push({ x: mk.x, z: mk.z, r: 0.16 });
      }
    }
    for (const [x, z] of data.lamps ?? []) {
      const y = height(x, z);
      m.lathe([x, y, z], [[0.08, 0], [0.06, 0.2], [0.045, 3.4], [0.12, 3.5], [0.08, 3.7], [0, 3.78]], IRON, 8);
      this.posts.push({ x, z, r: 0.1 });
    }
    for (const [x, z] of data.benches ?? []) {
      const y = height(x, z);
      m.box([x, y + 0.42, z], [1, 0, 0], [0, 0, 1], 1.6, 0.06, 0.4, WOOD);
      this.posts.push({ x, z, r: 0.45 });
    }
    const mesh = new THREE.Mesh(m.geometry(), surfaceMaterial());
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    const words = signMesh(m);
    if (words) this.group.add(words);
  }

  setNight(_n: number): void {}
}

function octagon(m: MeshBuilder, c: V3, r: number, f: ReturnType<typeof finish>): void {
  const pts: V3[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * Math.PI / 4;
    pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]]);
  }
  for (let i = 1; i < 7; i++) m.tri(pts[0], pts[i], pts[i + 1], f);
}
