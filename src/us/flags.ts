import * as THREE from "three";
import { surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder } from "../render/mesh";
import { banner } from "../world/flag";

/** Rings of flags that everyone knows. Washington Monument: fifty, on poles 25 ft high, 6 by 9 ft each (National Park Service, "Flag Display", 1992); how wide the ring is, is set to the plaza as mapped. */
const RINGS = [{ lat: 38.889484, lon: -77.035279, r: 39.6, n: 50, pole: 7.62, w: 2.74, h: 1.83 }];

export class Flags {
  readonly group = new THREE.Group();
  private at = -1; private mat: THREE.MeshLambertMaterial | null = null;
  /** Puts up what stands close by, once the ground there is known. */
  update(x: number, z: number, local: (lat: number, lon: number) => { x: number; z: number }, height: (x: number, z: number) => number | null, night: number): void {
    const i = RINGS.findIndex((r) => { const p = local(r.lat, r.lon); return Math.hypot(p.x - x, p.z - z) < 900; });
    if (this.mat) this.mat.emissive.setScalar(night * 0.3);
    if (i < 0) { if (this.at >= 0) this.clear(); return; }
    const r = RINGS[i], o = local(r.lat, r.lon);
    if (this.at === i) { this.group.position.set(o.x, 0, o.z); return; }
    const spots = Array.from({ length: r.n }, (_, k) => { const a = (k / r.n) * Math.PI * 2, u = Math.cos(a) * r.r, v = Math.sin(a) * r.r; return [u, height(o.x + u, o.z + v), v] as const; });
    if (spots.some((s) => s[1] === null)) return;
    this.clear(); this.at = i; this.group.position.set(o.x, 0, o.z);
    const m = new MeshBuilder(), c = finish(Mat.Plain, "#d9dadb");
    const cloth = new THREE.InstancedMesh(new THREE.PlaneGeometry(r.w, r.h, 10, 3).translate(r.w / 2 + 0.05, 0, 0), (this.mat ??= banner()), r.n);
    spots.forEach(([u, y, v], k) => { m.lathe([u, y! - 0.1, v], [[0.075, 0], [0.05, r.pole], [0.05, r.pole], [0.08, r.pole + 0.06], [0, r.pole + 0.14]], c, 7); cloth.setMatrixAt(k, new THREE.Matrix4().makeTranslation(u, y! + r.pole - r.h / 2 - 0.1, v)); });
    cloth.castShadow = true; cloth.computeBoundingSphere();
    const poles = new THREE.Mesh(m.geometry(), surfaceMaterial()); poles.castShadow = true;
    this.group.add(poles, cloth);
  }
  private clear(): void { for (const o of this.group.children) (o as THREE.Mesh).geometry.dispose(); this.group.clear(); this.at = -1; }
}
