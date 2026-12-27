import * as THREE from "three";
import { dressed, surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder, type V3 } from "../render/mesh";

const IRON = finish(Mat.Plain, "#1c2321");
const WOOD = finish(Mat.Wood, "#7a5a3c");

export interface SquareData { lamps: [number, number][]; flagpole: [number, number] }

/** Street furniture on Lincoln Square and the first blocks. */
export class Props {
  readonly group = new THREE.Group();
  readonly posts: { x: number; z: number; r: number }[] = [];
  private globe = new THREE.MeshBasicMaterial({ color: "#fff" });
  private glow: THREE.Points;
  private flag: THREE.Mesh;

  constructor(data: SquareData, height: (x: number, z: number) => number) {
    const m = new MeshBuilder();
    const post = lampPost();
    const at: number[] = [];
    for (const [x, z] of data.lamps) {
      const y = height(x, z);
      m.add(post, [x, y, z], 0);
      at.push(x, y + 3.78, z);
      this.posts.push({ x, z, r: 0.12 });
    }
    const [fx, fz] = data.flagpole;
    const fy = height(fx, fz);
    m.lathe([fx, fy, fz], [[0.42, 0], [0.42, 0.35], [0.42, 0.35], [0.3, 0.42], [0.11, 0.5], [0.1, 0.5], [0.045, 17.4], [0.045, 17.4], [0.1, 17.45], [0.12, 17.55], [0.08, 17.66], [0, 17.7]], finish(Mat.Plain, "#d9dadb"), 14);
    this.posts.push({ x: fx, z: fz, r: 0.45 });
    // Benches face the circle, along the plaza side of the walks.
    for (const [x, z] of [[-26.5, -29.2], [-32.3, -21.5], [22.3, -29.5], [29, -22.4], [24.4, 23.3], [18.8, 27.7], [-30.6, 20.1], [-23.4, 26.5]] as const) {
      const a = Math.atan2(-x, -z);
      bench(m, [x, height(x, z), z], a);
      this.posts.push({ x, z, r: 0.5 });
    }
    const mesh = new THREE.Mesh(m.geometry(), surfaceMaterial());
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);

    const pane = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.1, 0.42, 4), this.globe, at.length / 3);
    const mat = new THREE.Matrix4();
    for (let i = 0; i < at.length / 3; i++) pane.setMatrixAt(i, mat.makeTranslation(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]));
    pane.computeBoundingSphere();
    this.group.add(pane);

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const k = c.getContext("2d")!;
    const gr = k.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,214,150,.75)"); gr.addColorStop(0.18, "rgba(255,196,120,.28)"); gr.addColorStop(1, "rgba(255,180,90,0)");
    k.fillStyle = gr; k.fillRect(0, 0, 64, 64);
    this.glow = new THREE.Points(g, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 3.4, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.group.add(this.glow);

    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.55, 14, 4).translate(1.5, 0, 0), dressed(new THREE.MeshLambertMaterial({ map: stars(), emissiveMap: stars(), emissive: "#000", side: THREE.DoubleSide }), "flag", (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace("#include <begin_vertex>", `vec3 transformed=position; { float k=position.x/3.; transformed.z+=sin(position.x*3.2-uTime*4.2+position.y)*.2*k; transformed.y-=k*k*.35+sin(position.x*2.-uTime*3.)*.05*k; }`);
    }));
    this.flag.position.set(fx + 0.05, fy + 16.2, fz);
    this.flag.rotation.y = -0.6;
    this.flag.castShadow = true;
    this.group.add(this.flag);
  }

  setNight(n: number): void {
    this.globe.color.set("#ffdca6").multiplyScalar(0.55 + n * 2.2).lerp(new THREE.Color("#e9e7df"), 1 - n);
    (this.flag.material as THREE.MeshLambertMaterial).emissive.setScalar(n * 0.3); // floodlit after dark
    this.glow.visible = n > 0.02;
    (this.glow.material as THREE.PointsMaterial).opacity = n;
  }
}

/** The square's black lanterns: fluted base, slim post, four-sided glass with a finial. */
function lampPost(): MeshBuilder {
  const m = new MeshBuilder();
  m.lathe([0, 0, 0], [[0.21, 0], [0.21, 0.12], [0.21, 0.12], [0.15, 0.2], [0.13, 0.75], [0.16, 0.82], [0.09, 0.9], [0.07, 1.0], [0.05, 3.2], [0.05, 3.2], [0.09, 3.28], [0.05, 3.36], [0.05, 3.5], [0.11, 3.57]], IRON, 8);
  m.lathe([0, 3.99, 0], [[0.25, 0], [0.25, 0.03], [0.25, 0.03], [0.1, 0.17], [0.1, 0.17], [0.09, 0.24], [0.02, 0.28], [0.035, 0.34], [0, 0.42]], IRON, 4);
  for (let i = 0; i < 4; i++) { // corner bars of the lantern
    const a = (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), w = 0.014;
    const p = (r: number, y: number, k: number): V3 => [c * r - s * k, y, -s * r - c * k];
    m.quad(p(0.115, 3.57, -w), p(0.185, 4, -w), p(0.185, 4, w), p(0.115, 3.57, w), IRON);
    m.quad(p(0.115, 3.57, w), p(0.185, 4, w), p(0.185, 4, -w), p(0.115, 3.57, -w), IRON);
  }
  return m;
}

function bench(m: MeshBuilder, o: V3, a: number): void {
  const d: V3 = [Math.sin(a), 0, Math.cos(a)];
  const r: V3 = [d[2], 0, -d[0]];
  const p = (x: number, y: number, z: number): V3 => [o[0] + r[0] * x + d[0] * z, o[1] + y, o[2] + r[2] * x + d[2] * z];
  for (const z of [-0.14, 0, 0.14]) m.box(p(0, 0.42, z), r, d, 1.7, 0.035, 0.115, WOOD);
  for (const y of [0.54, 0.68, 0.82]) m.box(p(0, y, -0.25), r, d, 1.7, 0.1, 0.03, WOOD);
  for (const x of [-0.78, 0.78]) {
    m.box(p(x, 0, 0.18), r, d, 0.05, 0.62, 0.05, IRON);
    m.box(p(x, 0, -0.26), r, d, 0.05, 0.94, 0.05, IRON);
    m.box(p(x, 0.6, -0.04), r, d, 0.06, 0.04, 0.5, IRON);
  }
}

function stars(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 380; c.height = 200;
  const g = c.getContext("2d")!;
  const h = 200 / 13;
  for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? "#f4f1ea" : "#a8243a"; g.fillRect(0, i * h, 380, h + 1); }
  g.fillStyle = "#2a3560"; g.fillRect(0, 0, 152, h * 7);
  g.fillStyle = "#fff";
  for (let r = 0; r < 9; r++) for (let k = 0; k < (r % 2 ? 5 : 6); k++) {
    const x = (k + (r % 2 ? 1 : 0.5)) * 25.3, y = (r + 1) * 10.77;
    g.beginPath();
    for (let q = 0; q < 10; q++) { const a = (q * Math.PI) / 5 - Math.PI / 2, d = q % 2 ? 1.9 : 4.7; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
