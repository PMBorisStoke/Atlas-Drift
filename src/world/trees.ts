import * as THREE from "three";
import { clamp, hash, lerp } from "../geo";
import { dressed } from "../render/materials";

export type Season = "summer" | "autumn" | "winter";
export interface Tree { x: number; y: number; z: number; h: number; r: number; ever: boolean }

export function seasonAt(d: Date): Season {
  const n = (d.getMonth() + 1) * 100 + d.getDate();
  return n >= 415 && n < 1008 ? "summer" : n >= 1008 && n < 1118 ? "autumn" : "winter";
}

const NEAR = 72;
const VARIANTS = 3;
const ATLAS = 256;

type Rng = () => number;
const rng = (seed: number): Rng => { let i = 0; return () => hash(seed, ++i, 77); };

class Tube {
  pos: number[] = []; nor: number[] = []; idx: number[] = [];
  add(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, sides: number): void {
    const d = b.clone().sub(a).normalize();
    const u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize();
    const v = new THREE.Vector3().crossVectors(d, u);
    const base = this.pos.length / 3;
    for (let k = 0; k <= sides; k++) {
      const t = (k / sides) * Math.PI * 2;
      const n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t));
      for (const [p, r] of [[a, ra], [b, rb]] as const) {
        this.pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
        this.nor.push(n.x, n.y, n.z);
      }
      if (k < sides) this.idx.push(base + k * 2, base + k * 2 + 2, base + k * 2 + 1, base + k * 2 + 1, base + k * 2 + 2, base + k * 2 + 3);
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setIndex(this.idx);
    return g;
  }
}

class Cards {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; idx: number[] = [];
  add(c: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, n: THREE.Vector3, tile: number): void {
    const b = this.pos.length / 3;
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.pos.push(c.x + right.x * s + up.x * t, c.y + right.y * s + up.y * t, c.z + right.z * s + up.z * t);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push((tile + (s + 1) / 2) / 2, (t + 1) / 2);
    }
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    return g;
  }
}

/** Trees are modelled one unit tall and one unit in crown radius, then scaled to each lidar crown. */
function broadleaf(seed: number, bare: boolean): { wood: THREE.BufferGeometry; leaf: THREE.BufferGeometry } {
  const r = rng(seed);
  const tube = new Tube();
  const cards = new Cards();
  const grow = (a: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, level: number) => {
    const steps = level === 0 ? 4 : 2;
    let p = a.clone();
    const d = dir.clone();
    for (let i = 0; i < steps; i++) {
      d.x += (r() - 0.5) * 0.22; d.z += (r() - 0.5) * 0.22; d.y += level ? 0.12 : 0;
      d.normalize();
      const q = p.clone().add(new THREE.Vector3(d.x * len / steps, d.y * len / steps, d.z * len / steps));
      const r0 = rad * (1 - (i / steps) * 0.5), r1 = rad * (1 - ((i + 1) / steps) * 0.5);
      tube.add(p, q, r0, r1, level === 0 ? 7 : level === 1 ? 5 : 3);
      const kids = level === 0 ? (i === 0 ? 0 : 3) : level === 1 ? 3 : level === 2 ? 1 : 0;
      for (let k = 0; k < kids; k++) {
        const t = r() * Math.PI * 2 + k * 2.1;
        const out = level === 0 ? 0.95 - i * 0.14 : 0.8;
        const nd = new THREE.Vector3(Math.cos(t) * out + d.x * 0.5, 0.45 + r() * 0.35 + d.y * 0.25, Math.sin(t) * out + d.z * 0.5).normalize();
        grow(p.clone().lerp(q, 0.3 + r() * 0.7), nd, len * (level === 0 ? 0.5 : 0.52) * (0.8 + r() * 0.4), r1 * 0.55, level + 1);
      }
      p = q;
    }
    if (level >= 2 || (level === 1 && r() < 0.8)) {
      const n = bare ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const c = p.clone().add(new THREE.Vector3((r() - 0.5) * 0.08, (r() - 0.5) * 0.06, (r() - 0.5) * 0.08));
        const nn = c.clone().sub(new THREE.Vector3(0, 0.58, 0)).normalize();
        nn.y = nn.y * 0.7 + 0.35;
        const s = (bare ? 0.1 : 0.115) * (0.8 + r() * 0.5);
        const t = r() * Math.PI * 2;
        const right = new THREE.Vector3(Math.cos(t), (r() - 0.5) * 0.5, Math.sin(t)).normalize();
        const up = bare ? new THREE.Vector3(d.x * 0.6, 0.9, d.z * 0.6).normalize() : new THREE.Vector3(r() - 0.5, r() * 0.8 + 0.2, r() - 0.5).normalize();
        cards.add(c.addScaledVector(up, bare ? s * 0.7 : 0), right.multiplyScalar(s), up.multiplyScalar(s), nn.normalize(), bare ? 1 : 0);
      }
    }
  };
  grow(new THREE.Vector3(0, -0.02, 0), new THREE.Vector3(0, 1, 0), 0.66, 0.026, 0);
  const wood = tube.geometry(), leaf = cards.geometry();
  fit([wood, leaf]);
  return { wood, leaf };
}

function conifer(seed: number): { wood: THREE.BufferGeometry; leaf: THREE.BufferGeometry } {
  const r = rng(seed);
  const tube = new Tube();
  const cards = new Cards();
  tube.add(new THREE.Vector3(0, -0.02, 0), new THREE.Vector3(0, 0.97, 0), 0.02, 0.003, 6);
  const rows = 15;
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1);
    const y = lerp(0.12, 0.965, Math.pow(t, 0.92));
    const reach = (0.31 * Math.pow(1 - t, 0.85) + 0.018) * (0.85 + r() * 0.3);
    const n = Math.max(4, Math.round(9 * (1 - t) + 3));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + i * 1.1 + r() * 0.3;
      const o = new THREE.Vector3(Math.cos(a), -0.38 - r() * 0.15, Math.sin(a)).normalize();
      const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      const c = new THREE.Vector3(0, y, 0).addScaledVector(o, reach * 0.52);
      cards.add(c, side.multiplyScalar(reach * 0.5 + 0.012), o.clone().multiplyScalar(-reach * 0.55), new THREE.Vector3(o.x, 0.75, o.z).normalize(), 0);
    }
  }
  const wood = tube.geometry(), leaf = cards.geometry();
  fit([wood, leaf]);
  return { wood, leaf };
}

function fit(gs: THREE.BufferGeometry[]): void {
  let rad = 0, top = 0;
  for (const g of gs) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { rad = Math.max(rad, Math.hypot(p.getX(i), p.getZ(i))); top = Math.max(top, p.getY(i)); }
  }
  for (const g of gs) { g.scale(0.93 / rad, 1 / top, 0.93 / rad); g.computeBoundingSphere(); }
}

/** Left half: a spray of leaves (or fir needles). Right half: bare winter twigs. */
function sprayTexture(kind: "leaf" | "fir", season: Season): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  const g = c.getContext("2d")!;
  const r = rng(kind === "fir" ? 5 : 9);
  if (kind === "leaf") {
    const pal = season === "autumn" ? ["#a8561f", "#c27a24", "#8e3b1c", "#b5912f", "#7a6a2c"] : ["#4b6b2a", "#5a7d31", "#3f5d25", "#6b8c3b", "#47702f"];
    for (let i = 0; i < 260; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 108;
      g.save();
      g.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d);
      g.rotate(r() * 6.3);
      g.fillStyle = pal[Math.floor(r() * pal.length)];
      g.beginPath();
      g.ellipse(0, 0, 10 + r() * 5, 5.5 + r() * 3, 0, 0, 7);
      g.fill();
      g.restore();
    }
  } else {
    g.lineCap = "round";
    const twig = (x: number, y: number, a: number, l: number, lev: number) => {
      const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l;
      g.strokeStyle = "#3d3524"; g.lineWidth = lev ? 2.5 : 5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke();
      const n = Math.floor(l / 2.6);
      for (let i = 0; i < n; i++) {
        const t = i / n, px = x + (x1 - x) * t, py = y + (y1 - y) * t;
        for (const s of [-1, 1]) {
          const b = a + s * (0.75 + r() * 0.35);
          g.strokeStyle = ["#2f4a2b", "#3b5a33", "#27402a", "#46653a"][Math.floor(r() * 4)];
          g.lineWidth = 2.6;
          const k = 12 + r() * 8;
          g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(b) * k, py + Math.sin(b) * k); g.stroke();
        }
      }
      if (!lev) for (let i = 1; i < 9; i++) for (const s of [-1, 1]) twig(x + (x1 - x) * (i / 9), y + (y1 - y) * (i / 9), a + s * 0.85, (1 - i / 10) * 105, 1);
    };
    twig(128, 6, Math.PI / 2, 236, 0);
  }
  g.lineCap = "round";
  const branch = (x: number, y: number, a: number, l: number, w: number) => {
    const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l;
    g.strokeStyle = r() < 0.5 ? "#5e5145" : "#6d6053"; g.lineWidth = w;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x1) / 2 + (r() - 0.5) * 10, (y + y1) / 2, x1, y1); g.stroke();
    if (w > 1.1) for (let i = 0; i < 3; i++) { const t = 0.35 + r() * 0.65; branch(x + (x1 - x) * t, y + (y1 - y) * t, a + (r() - 0.5) * 1.5, l * 0.62, w * 0.62); }
  };
  branch(384, 252, -Math.PI / 2, 105, 6);
  branch(384, 240, -Math.PI / 2 - 0.5, 90, 4);
  branch(384, 240, -Math.PI / 2 + 0.5, 90, 4);
  const t = new THREE.CanvasTexture(bleed(c));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Fills transparent pixels with the average leaf colour, so edges do not go dark when the texture is shrunk. */
function bleed(c: HTMLCanvasElement): HTMLCanvasElement {
  const g = c.getContext("2d")!;
  const im = g.getImageData(0, 0, c.width, c.height);
  const d = im.data;
  for (const half of [0, 1]) {
    const s = [0, 0, 0, 0];
    const each = (fn: (i: number) => void) => { for (let y = 0; y < c.height; y++) for (let x = (half * c.width) / 2; x < ((half + 1) * c.width) / 2; x++) fn((y * c.width + x) * 4); };
    each((i) => { if (d[i + 3] > 128) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; s[3]++; } });
    each((i) => { if (d[i + 3] < 8) { d[i] = s[0] / s[3]; d[i + 1] = s[1] / s[3]; d[i + 2] = s[2] / s[3]; d[i + 3] = 1; } });
  }
  g.putImageData(im, 0, 0);
  return c;
}

const ALPHA = `#include <map_fragment>
  { vec2 q=vMapUv*vec2(textureSize(map,0)); float mip=max(0.,.5*log2(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q)))));
    diffuseColor.a=clamp(diffuseColor.a*(1.+mip*.35),0.,1.); }`;

export class Trees {
  readonly group = new THREE.Group();
  private near: { wood: THREE.InstancedMesh; leaf: THREE.InstancedMesh; ever: boolean; v: number }[] = [];
  private far: THREE.Mesh[] = [];
  private cells = new Map<string, number[]>();
  private centre = { value: new THREE.Vector4(1e9, 0, 1e9, NEAR) };
  private atlas: THREE.WebGLRenderTarget | null = null;
  private season: Season = "summer";
  private ready = false;

  constructor(readonly list: Tree[]) {
    list.forEach((t, i) => {
      const k = `${Math.floor(t.x / 32)},${Math.floor(t.z / 32)}`;
      const c = this.cells.get(k);
      if (c) c.push(i);
      else this.cells.set(k, [i]);
    });
  }

  /** Builds the models for a season and photographs them for the distant copies. */
  setSeason(season: Season, renderer: THREE.WebGLRenderer): void {
    if (this.ready && season === this.season) return;
    this.season = season;
    this.ready = true;
    this.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); });
    this.group.clear();
    this.near = [];
    this.far = [];
    const bark = dressed(new THREE.MeshLambertMaterial({ color: season === "winter" ? "#6e6256" : "#5c4d3f" }), "bark");
    const spray = { leaf: sprayTexture("leaf", season), fir: sprayTexture("fir", season) };
    const leafMat = (map: THREE.Texture) => {
      const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, alphaToCoverage: true });
      return dressed(m, "leaf", (s) => {
        s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
          #ifdef USE_INSTANCING
          { vec3 ip=instanceMatrix[3].xyz; transformed.xz+=sin(uTime*1.3+ip.x*.7+position.yx*7.)*.012*position.y; }
          #endif`).replace("#include <common>", "#include <common>\nuniform float uTime;");
        s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", ALPHA)
          .replace("#include <normal_fragment_begin>", "vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;");
      });
    };
    const mats = { leaf: leafMat(spray.leaf), fir: leafMat(spray.fir) };
    const models: { wood: THREE.BufferGeometry; leaf: THREE.BufferGeometry; ever: boolean }[] = [];
    for (let v = 0; v < VARIANTS; v++) models.push({ ...broadleaf(11 + v * 7, season === "winter"), ever: false });
    for (let v = 0; v < VARIANTS; v++) models.push({ ...conifer(31 + v * 5), ever: true });
    this.photograph(models, spray, season, renderer);
    models.forEach((m, i) => {
      const wood = new THREE.InstancedMesh(m.wood, bark, 400);
      const leaf = new THREE.InstancedMesh(m.leaf, m.ever ? mats.fir : mats.leaf, 400);
      leaf.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.ever ? spray.fir : spray.leaf, alphaTest: 0.35 });
      for (const q of [wood, leaf]) { q.castShadow = true; q.receiveShadow = true; q.frustumCulled = false; q.count = 0; this.group.add(q); }
      this.near.push({ wood, leaf, ever: m.ever, v: i % VARIANTS });
    });
    this.buildFar();
    this.centre.value.x = 1e9;
  }

  private photograph(models: { wood: THREE.BufferGeometry; leaf: THREE.BufferGeometry; ever: boolean }[], spray: { leaf: THREE.Texture; fir: THREE.Texture }, season: Season, renderer: THREE.WebGLRenderer): void {
    this.atlas?.dispose();
    const n = models.length;
    const rt = (this.atlas = new THREE.WebGLRenderTarget(ATLAS * n, ATLAS * 2, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4, colorSpace: THREE.SRGBColorSpace }));
    rt.texture.anisotropy = 4;
    const scene = new THREE.Scene();
    const key = new THREE.DirectionalLight(0xffffff, 1);
    key.position.set(0.3, 1, 0.6);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 2.6), key);
    models.forEach((m, i) => {
      const w = new THREE.Mesh(m.wood, new THREE.MeshLambertMaterial({ color: season === "winter" ? "#6e6256" : "#5c4d3f" }));
      const l = new THREE.Mesh(m.leaf, new THREE.MeshLambertMaterial({ map: m.ever ? spray.fir : spray.leaf, alphaTest: 0.3, side: THREE.DoubleSide }));
      w.position.x = l.position.x = i * 2;
      scene.add(w, l);
    });
    const cam = new THREE.OrthographicCamera(-1, n * 2 - 1, 1.02, -0.01, -10, 10);
    const keep = { tone: renderer.toneMapping, clear: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), sh: renderer.shadowMap.enabled };
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(season === "winter" ? 0x6a5f54 : 0x44602c, 0);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    renderer.toneMapping = keep.tone;
    renderer.shadowMap.enabled = keep.sh;
    renderer.setClearColor(keep.clear, keep.a);
  }

  private buildFar(): void {
    const n = VARIANTS * 2;
    const quad = new THREE.BufferGeometry();
    quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    quad.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    quad.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    const m = dressed(new THREE.MeshLambertMaterial({ map: this.atlas!.texture, alphaTest: 0.38, alphaToCoverage: true, side: THREE.DoubleSide }), "farTree", (s) => {
      s.uniforms.uCentre = this.centre;
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>
          uniform vec4 uCentre; attribute vec4 at; attribute vec2 kind; varying vec2 vQ; varying float vTone;`)
        .replace("#include <uv_vertex>", `vMapUv=vec2((kind.x+uv.x)/${n}.,uv.y); vQ=uv*2.-1.; vTone=kind.y;`)
        .replace("#include <beginnormal_vertex>", `vec2 toCam=normalize(cameraPosition.xz-at.xz); vec3 objectNormal=vec3(toCam.x,0.,toCam.y);`)
        .replace("#include <begin_vertex>", `float rad=abs(at.w); float ht=kind.x<0.?0.:at.w; vec3 transformed;
          { vec2 side=vec2(toCam.y,-toCam.x); vec2 sz=size; float hide=step(uCentre.w,distance(at.xz,uCentre.xz));
            transformed=vec3(at.x+side.x*position.x*sz.x*hide,at.y+position.y*sz.y*hide-.15,at.z+side.y*position.x*sz.x*hide); }`)
        .replace("attribute vec2 kind;", "attribute vec2 kind; attribute vec2 size;")
        .replace("float rad=abs(at.w); float ht=kind.x<0.?0.:at.w; ", "");
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vQ; varying float vTone;")
        .replace("#include <map_fragment>", `${ALPHA} diffuseColor.rgb*=vTone;`)
        .replace("#include <normal_fragment_begin>", `
          vec3 normal; { vec3 f=normalize(vNormal); vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 sd=normalize(cross(up,f));
          normal=normalize(f*.55+sd*vQ.x*.9+up*(vQ.y*.6+.35)); } vec3 nonPerturbedNormal=normal;`);
    });
    const bins = new Map<string, Tree[]>();
    for (const t of this.list) {
      const k = `${Math.floor(t.x / 256)},${Math.floor(t.z / 256)}`;
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k)!.push(t);
    }
    for (const list of bins.values()) {
      const g = new THREE.InstancedBufferGeometry();
      g.index = quad.index;
      for (const k of ["position", "normal", "uv"]) g.setAttribute(k, quad.attributes[k]);
      const at = new Float32Array(list.length * 4), kind = new Float32Array(list.length * 2), size = new Float32Array(list.length * 2);
      const box = new THREE.Box3();
      list.forEach((t, i) => {
        at.set([t.x, t.y, t.z, 0], i * 4);
        kind.set([variant(t) + (t.ever ? VARIANTS : 0), tone(t)], i * 2);
        size.set([t.r, t.h], i * 2);
        box.expandByPoint(new THREE.Vector3(t.x - t.r, t.y, t.z - t.r)).expandByPoint(new THREE.Vector3(t.x + t.r, t.y + t.h, t.z + t.r));
      });
      g.setAttribute("at", new THREE.InstancedBufferAttribute(at, 4));
      g.setAttribute("kind", new THREE.InstancedBufferAttribute(kind, 2));
      g.setAttribute("size", new THREE.InstancedBufferAttribute(size, 2));
      g.instanceCount = list.length;
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(g, m);
      this.group.add(mesh);
      this.far.push(mesh);
    }
  }

  update(x: number, z: number, force = false): void {
    const c = this.centre.value;
    if (!this.near.length || (!force && Math.hypot(c.x - x, c.z - z) < 9)) return;
    c.set(x, 0, z, NEAR);
    const n = new Array(this.near.length).fill(0);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    for (let i = Math.floor((x - NEAR) / 32); i <= Math.floor((x + NEAR) / 32); i++)
      for (let j = Math.floor((z - NEAR) / 32); j <= Math.floor((z + NEAR) / 32); j++)
        for (const k of this.cells.get(`${i},${j}`) ?? []) {
          const t = this.list[k];
          if (Math.hypot(t.x - x, t.z - z) >= NEAR) continue;
          const v = variant(t) + (t.ever ? VARIANTS : 0);
          if (n[v] >= 400) continue;
          m.compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromAxisAngle(up, hash(Math.round(t.x * 10), Math.round(t.z * 10)) * 6.28), new THREE.Vector3(t.r, t.h, t.r));
          this.near[v].wood.setMatrixAt(n[v], m);
          this.near[v].leaf.setMatrixAt(n[v], m);
          this.near[v].leaf.setColorAt(n[v]++, col.setScalar(tone(t)));
        }
    this.near.forEach((s, i) => {
      for (const p of [s.wood, s.leaf]) { p.count = n[i]; p.instanceMatrix.needsUpdate = true; p.visible = n[i] > 0; }
      if (s.leaf.instanceColor) s.leaf.instanceColor.needsUpdate = true;
    });
  }

  /** Trunks are solid. */
  resolve(p: { x: number; z: number }, radius: number): void {
    for (let i = Math.floor((p.x - 2) / 32); i <= Math.floor((p.x + 2) / 32); i++)
      for (let j = Math.floor((p.z - 2) / 32); j <= Math.floor((p.z + 2) / 32); j++)
        for (const k of this.cells.get(`${i},${j}`) ?? []) {
          const t = this.list[k];
          const need = radius + clamp(t.h * 0.016, 0.1, 0.45);
          const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz);
          if (d < need && d > 1e-4) { p.x = t.x + (dx / d) * need; p.z = t.z + (dz / d) * need; }
        }
  }
}

const variant = (t: Tree) => Math.floor(hash(Math.round(t.x * 7), Math.round(t.z * 7), 3) * VARIANTS);
const tone = (t: Tree) => 0.78 + 0.4 * hash(Math.round(t.x * 5), Math.round(t.z * 5), 8);
