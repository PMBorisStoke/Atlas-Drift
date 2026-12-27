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
  junctions?: { x: number; z: number; names: string[]; heading?: number; blades?: { name: string; dir: [number, number] }[] }[];
  marks?: { kind: string; x: number; z: number; heading?: number }[];
  lamps?: ([number, number] | { x: number; z: number })[];
  benches?: ([number, number] | { x: number; z: number })[];
  drive?: number[][][];
  walk?: number[][][];
}

const xz = (p: [number, number] | { x: number; z: number }): [number, number] => Array.isArray(p) ? p : [p.x, p.z];
const rad = (deg = 0) => (deg * Math.PI) / 180;
const dirOf = (deg = 0): V3 => [Math.sin(rad(deg)), 0, -Math.cos(rad(deg))];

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
      const blades = j.blades?.length ? j.blades : (j.names ?? []).filter(Boolean).map((name, i) => ({ name, dir: (i ? [0, 1] : [1, 0]) as [number, number] }));
      blades.slice(0, 2).forEach((b, i) => {
        const along: V3 = [b.dir[0], 0, b.dir[1]];
        sign(m, [b.name.toUpperCase()], [j.x, y + 2.42 - i * 0.26, j.z], along, Math.min(1.8, 0.18 * b.name.length + 0.5), 0.22, "#1f6b3a", "#f4f1ea");
      });
    }
    for (const mk of data.marks ?? []) {
      const y = height(mk.x, mk.z);
      const face = dirOf(mk.heading ?? 0);
      const right: V3 = [-face[2], 0, face[0]];
      if (mk.kind === "stop" || mk.kind === "sign") {
        m.lathe([mk.x, y, mk.z], [[0.035, 0], [0.035, 2.1]], IRON, 6);
        octagon(m, [mk.x, y + 2.25, mk.z], 0.32, RED, face);
        sign(m, ["STOP"], [mk.x + face[0] * 0.02, y + 2.25, mk.z + face[2] * 0.02], right, 0.42, 0.18, "#b42318", "#ffffff");
        this.posts.push({ x: mk.x, z: mk.z, r: 0.08 });
      } else if (mk.kind === "signal") {
        m.lathe([mk.x, y, mk.z], [[0.06, 0], [0.06, 3.4]], IRON, 6);
        m.box([mk.x, y + 3.15, mk.z], right, face, 0.22, 0.7, 0.22, IRON);
        m.box([mk.x + face[0] * 0.12, y + 3.35, mk.z + face[2] * 0.12], right, face, 0.12, 0.12, 0.04, RED);
        m.box([mk.x + face[0] * 0.12, y + 3.15, mk.z + face[2] * 0.12], right, face, 0.12, 0.12, 0.04, YELLOW);
        m.box([mk.x + face[0] * 0.12, y + 2.95, mk.z + face[2] * 0.12], right, face, 0.12, 0.12, 0.04, finish(Mat.Plain, "#2f9e44"));
        this.posts.push({ x: mk.x, z: mk.z, r: 0.1 });
      } else if (mk.kind === "hydrant") {
        m.lathe([mk.x, y, mk.z], [[0.12, 0], [0.12, 0.18], [0.09, 0.22], [0.09, 0.55], [0.13, 0.58], [0.08, 0.7], [0, 0.78]], HYDRANT, 8);
        this.posts.push({ x: mk.x, z: mk.z, r: 0.16 });
      } else if (mk.kind === "mailbox") {
        m.box([mk.x, y + 0.55, mk.z], [1, 0, 0], [0, 0, 1], 0.18, 0.7, 0.28, finish(Mat.Plain, "#2a4a7a"));
        this.posts.push({ x: mk.x, z: mk.z, r: 0.16 });
      }
    }
    for (const lamp of data.lamps ?? []) {
      const [x, z] = xz(lamp);
      const y = height(x, z);
      m.lathe([x, y, z], [[0.08, 0], [0.06, 0.2], [0.045, 3.4], [0.12, 3.5], [0.08, 3.7], [0, 3.78]], IRON, 8);
      this.posts.push({ x, z, r: 0.1 });
    }
    for (const bench of data.benches ?? []) {
      const [x, z] = xz(bench);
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

function octagon(m: MeshBuilder, c: V3, r: number, f: ReturnType<typeof finish>, face: V3): void {
  const right: V3 = [-face[2], 0, face[0]];
  const pts: V3[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * Math.PI / 4;
    pts.push([c[0] + right[0] * Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + right[2] * Math.cos(a) * r]);
  }
  for (let i = 1; i < 7; i++) m.tri(pts[0], pts[i], pts[i + 1], f);
}
