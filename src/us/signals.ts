import * as THREE from "three";
import { surfaceMaterial } from "../render/materials";
import type { Shine } from "./glow";
import { finish, Mat, MeshBuilder, type V3 } from "../render/mesh";

const STEEL = finish(Mat.Plain, "#7d8482"), CASE = finish(Mat.Plain, "#20221f");
const LAMPS = [new THREE.Color("#ff3b28"), new THREE.Color("#ffb629"), new THREE.Color("#3dff9a")], HUES: [number, number, number][] = [[1, 0.13, 0.07], [1, 0.5, 0.08], [0.12, 1, 0.5]], OFF = new THREE.Color("#141512");

/** Traffic lights on masts that reach over the lanes. All lights of one direction change together. */
export class Signals {
  readonly group = new THREE.Group();
  private list: number[] = [];
  private at = { x: 1e9, z: 1e9 };
  private mesh: THREE.Mesh | null = null;
  private bulbs: THREE.InstancedMesh | null = null;
  private phase: number[] = [];
  private shown = -1;
  /** the bulbs, for their glow; `built` counts how often they were set up anew */ readonly shine: Shine[] = []; built = 0;

  set(list: number[]): void { this.list = list; this.at.x = 1e9; }

  update(x: number, z: number): void {
    if (Math.hypot(x - this.at.x, z - this.at.z) > 60) this.build(x, z);
    const t = Math.floor(performance.now() / 500) % 100;
    if (t !== this.shown && this.bulbs) { this.shown = t; this.light(t / 2); }
  }
  /** Red, amber or green for a direction, at a second of the 50-second cycle. */
  get cycle(): number { return (Math.max(0, this.shown) / 2) % 50; }
  private light(t: number): void {
    const b = this.bulbs!;
    for (let i = 0; i < this.phase.length; i++) { const u = (t + (this.phase[i] ? 25 : 0)) % 50, on = u < 20 ? 2 : u < 23.5 ? 1 : 0; for (let k = 0; k < 3; k++) b.setColorAt(i * 3 + k, on === k ? LAMPS[k] : OFF); }
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
  }
  private build(x: number, z: number): void {
    this.at = { x, z };
    for (const o of [this.mesh, this.bulbs]) if (o) { this.group.remove(o); o.geometry.dispose(); }
    this.mesh = this.bulbs = null; this.phase = []; this.shine.length = 0; this.built++;
    const m = new MeshBuilder(), spots: V3[] = [], turn: number[] = [];
    for (let i = 0; i < this.list.length; i += 6) {
      const [px, py, pz, a, arm, lanes] = this.list.slice(i, i + 6);
      if (Math.hypot(px - x, pz - z) > 420) continue;
      // `a` faces oncoming traffic: out = toward it, across = from the mast over the road.
      const out: V3 = [Math.sin(a), 0, -Math.cos(a)], X: V3 = [-out[2], 0, out[0]], R: V3 = [out[2], 0, -out[0]];
      const heads = Math.max(1, Math.min(3, lanes)), short = Math.abs(arm) < 1;
      if (short) m.lathe([px, py, pz], [[0.08, 0], [0.06, 0.1], [0.06, 3.5], [0, 3.52]], STEEL, 7);
      else { m.lathe([px, py, pz], [[0.17, 0], [0.14, 0.1], [0.1, 6.2], [0, 6.25]], STEEL, 7);
      m.box([px + X[0] * arm * 0.5, py + 5.75, pz + X[2] * arm * 0.5], R, out, Math.abs(arm), 0.12, 0.12, STEEL); }
      const put = (hx: number, hy: number, hz: number) => {
        m.box([hx, hy, hz], R, out, 0.36, 1.06, 0.2, CASE);
        for (let k = 0; k < 3; k++) { spots.push([hx + out[0] * 0.12, hy + 0.87 - k * 0.33, hz + out[2] * 0.12]); turn.push(a); this.shine.push({ x: hx + out[0] * 0.14, y: hy + 0.87 - k * 0.33, z: hz + out[2] * 0.14, ground: py, rgb: HUES[k], size: 1.5, out: [out[0], out[2]], phase: Math.abs(Math.sin(a)) > 0.707 ? 1 : 0, k }); }
        this.phase.push(Math.abs(Math.sin(a)) > 0.707 ? 1 : 0);
      };
      for (let h = 0; h < heads; h++) { const d = Math.abs(arm) - 0.4 - h * 3.2, k = Math.sign(arm) * d; if (d > 1.5) put(px + X[0] * k, py + 5.25, pz + X[2] * k); }
      put(px + out[0] * 0.2, py + (short ? 2.45 : 2.9), pz + out[2] * 0.2);
    }
    if (m.empty) return;
    this.mesh = new THREE.Mesh(m.geometry(), (this.steel ??= surfaceMaterial()));
    this.mesh.castShadow = true;
    const b = new THREE.InstancedMesh(new THREE.CircleGeometry(0.125, 12), new THREE.MeshBasicMaterial({ toneMapped: false }), spots.length), q = new THREE.Matrix4(), r = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    spots.forEach((s, i) => b.setMatrixAt(i, q.compose(new THREE.Vector3(...s), r.setFromAxisAngle(up, Math.PI - turn[i]), one)));
    b.frustumCulled = false;
    this.bulbs = b; this.shown = -1;
    this.group.add(this.mesh, b);
  }
  private steel: THREE.Material | null = null;
}
