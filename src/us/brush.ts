import * as THREE from "three";
import { hash } from "../geo";
import { dressed, leafy } from "../render/materials";
import { rgb } from "../render/mesh";
import { Model } from "../world/trees";

/** Low plants and stones. The numbers follow on from the kinds of tree. */
export const SAGE = 10, CREOSOTE = 11, BUSH = 12, BOULDER = 13, YUCCA = 14, OCOTILLO = 15, TUFT = 16;
export interface Shrub { x: number; y: number; z: number; h: number; r: number; kind: number; /** a stone's colour, six bits each */ rgb: number }

const PHONE = matchMedia("(pointer: coarse)").matches, NEAR = PHONE ? 24 : 38, FAR = PHONE ? 150 : 260, MANY = PHONE ? 2600 : 6500, FEW = 420;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const LOOK: Record<number, string> = { [SAGE]: "#8d8e72", [CREOSOTE]: "#666b3c", [BUSH]: "#566b3b", [BOULDER]: "#ffffff", [YUCCA]: "#7d8a5a", [OCOTILLO]: "#6f7350", [TUFT]: "#a3935f" };

function model(kind: number): THREE.BufferGeometry {
  const m = new Model(), c = rgb(LOOK[kind]), r = (() => { let i = 0; return () => hash(kind, ++i, 41); })();
  const blade = (a: THREE.Vector3, b: THREE.Vector3, w: number, k = 1) => { const d = b.clone().sub(a), s = v(-d.z, 0, d.x).normalize().multiplyScalar(w); if (s.lengthSq() < 1e-9) s.set(w, 0, 0); const n = v(d.x, 0.9, d.z).normalize(), i = m.vert(a.clone().add(s), n, c, k * 0.7); m.vert(a.clone().sub(s), n, c, k * 0.7); m.vert(b, n, c, k); m.idx.push(i, i + 1, i + 2); };
  if (kind === BOULDER) m.blob(v(0, 0.3, 0), 1, 0.72, 4, c);
  else if (kind === SAGE || kind === BUSH) for (let i = 0; i < 5; i++) { const a = i * 2.4, q = i ? 0.5 : 0; m.blob(v(Math.cos(a) * q, 0.42 + r() * 0.14 - q * 0.2, Math.sin(a) * q), 0.42 + r() * 0.14, 0.34 + r() * 0.12, i + kind * 7, c); }
  else if (kind === CREOSOTE) for (let i = 0; i < 20; i++) { const a = i * 2.4, o = 0.25 + 0.75 * Math.sqrt(i / 20), e = v(Math.cos(a) * o, 1 - o * 0.35 + r() * 0.1, Math.sin(a) * o); m.twig(v(0, 0, 0), e, 0.018, a, rgb("#5a4d40")); for (let k = 0; k < 11; k++) { const p = e.clone().multiplyScalar(0.5 + k * 0.05); blade(p, p.clone().add(v((r() - 0.5) * 0.3, 0.03 + r() * 0.12, (r() - 0.5) * 0.3)), 0.04, 0.8 + r() * 0.5); } }
  else if (kind === YUCCA) { m.tube(v(0, 0, 0), v(0, 0.45, 0), 0.13, 0.11, 6, rgb("#7a6a52")); for (let i = 0; i < 44; i++) { const a = i * 2.4, up = 1 - (i / 43) * 1.35, s = Math.sqrt(Math.max(0.05, 1 - up * up)); blade(v(0, 0.45, 0), v(Math.cos(a) * s, 0.45 + up * 0.5, Math.sin(a) * s), 0.05, 0.75 + r() * 0.5); } }
  else if (kind === OCOTILLO) for (let i = 0; i < 12; i++) { const a = i * 2.4, o = 0.45 + r() * 0.55, mid = v(Math.cos(a) * o * 0.45, 0.5, Math.sin(a) * o * 0.45); m.tube(v(0, 0, 0), mid, 0.03, 0.024, 3, c); m.tube(mid, v(Math.cos(a) * o, 0.85 + r() * 0.15, Math.sin(a) * o), 0.024, 0.012, 3, c); }
  else for (let i = 0; i < 26; i++) { const a = i * 2.4, o = 0.2 + r() * 0.8; blade(v(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12), v(Math.cos(a) * o, 1 - o * 0.45, Math.sin(a) * o), 0.05, 0.75 + r() * 0.5); }
  return m.geometry();
}
/** What stands in for any of them further off: a small rounded heap. */
function heap(): THREE.BufferGeometry { const g = new THREE.IcosahedronGeometry(1, 0).translate(0, 0.35, 0).scale(0.9, 0.75, 0.9); g.setAttribute("color", new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(0.85), 3)); g.deleteAttribute("uv"); const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const q = v(p.getX(i), p.getY(i) + 0.2, p.getZ(i)).normalize(); n.setXYZ(i, q.x, q.y, q.z); } return g; }

export class Brush {
  readonly group = new THREE.Group();
  private close = new Map<number, THREE.InstancedMesh>();
  private rest: THREE.InstancedMesh;
  private cells = new Map<string, Shrub[]>();
  private at = { x: 1e9, z: 1e9 };
  private view = { value: new THREE.Vector4(0, 0, FAR, 0) };

  constructor() {
    const mat = dressed(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), "brush", (s) => {
      s.uniforms.uView = this.view;
      // They grow out of the ground at the edge of sight instead of jumping up.
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform vec4 uView;").replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\ntransformed*=1.-smoothstep(uView.z*.8,uView.z*.96,distance(instanceMatrix[3].xz,cameraPosition.xz));\n#endif");
      s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;");
      leafy(s);
    });
    const add = (g: THREE.BufferGeometry, n: number) => { const q = new THREE.InstancedMesh(g, mat, n); q.setColorAt(0, new THREE.Color(1, 1, 1)); q.frustumCulled = false; q.receiveShadow = true; q.count = 0; this.group.add(q); return q; };
    for (const k of Object.keys(LOOK).map(Number)) { const q = add(model(k), FEW); q.castShadow = true; this.close.set(k, q); }
    this.rest = add(heap(), MANY);
  }
  replace(list: Shrub[]): void {
    this.cells.clear(); this.at.x = 1e9;
    for (const t of list) { const k = `${Math.floor(t.x / 32)},${Math.floor(t.z / 32)}`, c = this.cells.get(k); if (c) c.push(t); else this.cells.set(k, [t]); }
  }
  update(x: number, z: number, force = false): void {
    if (!force && Math.hypot(this.at.x - x, this.at.z - z) < 7) return;
    this.at = { x, z };
    const seen: { t: Shrub; d: number }[] = [], C = Math.ceil(FAR / 32), i0 = Math.floor(x / 32), j0 = Math.floor(z / 32);
    if (this.cells.size) for (let j = -C; j <= C; j++) for (let i = -C; i <= C; i++) for (const t of this.cells.get(`${i0 + i},${j0 + j}`) ?? []) { const d = Math.hypot(t.x - x, t.z - z); if (d < FAR) seen.push({ t, d }); }
    let far = FAR; if (seen.length > MANY) { seen.sort((a, b) => a.d - b.d); far = seen[MANY - 1].d; seen.length = MANY; }
    this.view.value.z = far;
    const n = new Map<number, number>(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = v(0, 1, 0), p = v(0, 0, 0), s = v(1, 1, 1), c = new THREE.Color(), own = new THREE.Color(); let r = 0;
    for (const { t, d } of seen) {
      const a = Math.abs(Math.sin(t.h * 91.7 + t.r * 57.3) * 4375.85) % 1, k = n.get(t.kind) ?? 0, near = d < NEAR && k < FEW;
      m.compose(p.set(t.x, t.y - 0.05, t.z), q.setFromAxisAngle(up, a * 6.28), s.set(t.r, t.h, t.r * (t.kind === BOULDER ? 0.7 + a * 0.5 : 1)));
      own.setRGB(((t.rgb >> 12) & 63) / 63, ((t.rgb >> 6) & 63) / 63, (t.rgb & 63) / 63, THREE.SRGBColorSpace);
      if (t.kind === BOULDER) c.copy(own); else c.setScalar(0.85 + a * 0.3);
      const o = near ? this.close.get(t.kind)! : this.rest;
      if (!near && t.kind !== BOULDER) c.multiply(own.set(LOOK[t.kind]));
      if (near) n.set(t.kind, k + 1);
      const i = near ? k : r++;
      o.setMatrixAt(i, m); o.setColorAt(i, c);
    }
    for (const [k, o] of [...this.close, [0, this.rest] as [number, THREE.InstancedMesh]]) { o.count = o === this.rest ? r : n.get(k) ?? 0; o.visible = o.count > 0; o.instanceMatrix.needsUpdate = true; o.instanceColor!.needsUpdate = true; }
  }
}
