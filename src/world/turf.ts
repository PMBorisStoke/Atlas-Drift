import * as THREE from "three";
import { hash } from "../geo";
import { dressed } from "../render/materials";

/** Grass at a point: its height, how the ground tilts there, its colour (linear) and how tall it stands. Null where none grows, undefined where the world is not in yet. */
export interface Lawn { y: number; dx: number; dz: number; r: number; g: number; b: number; tall: number }
export type Lawns = (x: number, z: number) => Lawn | null | undefined;

const PHONE = matchMedia("(pointer: coarse)").matches, STEP = PHONE ? 0.23 : 0.2, SIDE = PHONE ? 78 : 124, BLADES = PHONE ? 9 : 12, REACH = (SIDE * STEP) / 2;

/** Blades of grass on a carpet that travels with the visitor. Only the strip just come into reach is looked up anew; wind and feet bend them on the graphics card. */
export class Turf {
  readonly mesh: THREE.Mesh;
  private spot = new THREE.InstancedBufferAttribute(new Float32Array(SIDE * SIDE * 4), 4);
  private tilt = new THREE.InstancedBufferAttribute(new Float32Array(SIDE * SIDE * 2), 2);
  private hue = new THREE.InstancedBufferAttribute(new Float32Array(SIDE * SIDE * 4), 4);
  private cell = new Int32Array(SIDE * SIDE * 2).fill(1 << 30);
  private feet = { value: new THREE.Vector4(0, 0, 0, 0.7) };
  private at = { i: 1 << 30, j: 1 << 30, left: false };
  private fresh = true;

  constructor() {
    const g = new THREE.InstancedBufferGeometry(), p: number[] = [], n: number[] = [];
    for (let k = 0; k < BLADES; k++) {
      const a = k * 2.4, o = Math.sqrt((k + 0.5) / BLADES) * STEP * 0.95, x = Math.cos(a) * o, z = Math.sin(a) * o, t = hash(k, 3, 5) * 6.28, w = 0.015 + 0.011 * hash(k, 4, 5), h = 0.5 + 0.5 * hash(k, 5, 5), l = 0.03 + 0.05 * hash(k, 6, 5);
      p.push(x - Math.cos(t) * w, 0, z - Math.sin(t) * w, x + Math.cos(t) * w, 0, z + Math.sin(t) * w, x - Math.sin(t) * l, h, z + Math.cos(t) * l);
      for (let i = 0; i < 3; i++) n.push(0, 1, 0); // lit like the ground they stand on
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute("spot", this.spot); g.setAttribute("tilt", this.tilt); g.setAttribute("hue", this.hue);
    g.instanceCount = SIDE * SIDE;
    const m = dressed(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), "turf", (s) => {
      s.uniforms.uFeet = this.feet;
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 spot,hue; attribute vec2 tilt; uniform vec4 uFeet; uniform vec2 uWind; uniform float uTime,uSnow; varying vec4 vBlade;")
        .replace("#include <begin_vertex>", `float ca=cos(spot.w*6.283),sa=sin(spot.w*6.283); vec3 b=vec3(ca*position.x-sa*position.z,position.y,sa*position.x+ca*position.z);
          float tall=hue.a*(.7+.6*fract(spot.w*7.31))*(1.-smoothstep(${(REACH * 0.55).toFixed(2)},${(REACH * 0.98).toFixed(2)},distance(spot.xz,uFeet.xy)))*(1.-.9*uSnow);
          b.xz=b.xz*vec2(1.)+(b.xz*b.y*min(tall,.4)*.9); vec3 transformed=spot.xyz+vec3(b.x,b.y*tall+dot(b.xz,tilt)-.012,b.z);
          float gust=length(uWind); vec2 wd=uWind/max(gust,.1); float wave=sin(dot(transformed.xz,wd)*.7-uTime*(1.4+gust*.12)+spot.w*1.6)*.6+sin(dot(transformed.xz,wd.yx)*1.9-uTime*3.1+spot.w*5.)*.25;
          transformed.xz+=wd*b.y*b.y*tall*min(gust,12.)*(.022+.03*wave);
          vec2 away=transformed.xz-uFeet.xy; float l=length(away),push=(1.-smoothstep(uFeet.w*.3,uFeet.w,l))*b.y; transformed.xz+=away/max(l,.01)*push*min(tall,.25); transformed.y-=push*tall*.75;
          if(tall<.004) transformed=vec3(0.,-1e5,0.);
          vBlade=vec4(hue.rgb,b.y);`)
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec4 vBlade;")
        .replace("#include <color_fragment>", "diffuseColor.rgb=vBlade.rgb*mix(vec3(.56,.66,.62),vec3(1.62,1.52,1.02),vBlade.a);")
        .replace("#include <normal_fragment_begin>", "vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;")
        .replace("#include <emissivemap_fragment>", "{ float s=max(dot(normalize(vWorld-cameraPosition),uSunDir),0.); totalEmissiveRadiance+=diffuseColor.rgb*uFogSun*vBlade.a*s*s*.5*(1.-uNight); }");
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
  }

  /** Forgets everything: the world under it has changed or moved. */
  clear(): void { this.cell.fill(1 << 30); this.at.i = 1 << 30; this.fresh = true; }

  /** `room` is how wide the visitor treads, `most` how many tufts may be looked up now. */
  update(x: number, z: number, lawn: Lawns | null, room = 0.7, most = 700): void {
    this.mesh.visible = !!lawn;
    if (!lawn) return;
    this.feet.value.set(x, z, 0, room);
    const ci = Math.round(x / STEP), cj = Math.round(z / STEP);
    if (ci === this.at.i && cj === this.at.j && !this.at.left) return;
    this.at.i = ci; this.at.j = cj; this.at.left = false;
    const H = SIDE >> 1, wrap = (v: number) => ((v % SIDE) + SIDE) % SIDE;
    if (this.fresh) { most = 1e9; this.fresh = false; }
    let did = 0;
    for (let j = cj - H; j < cj + H; j++) for (let i = ci - H; i < ci + H; i++) {
      const o = wrap(j) * SIDE + wrap(i);
      if (this.cell[o * 2] === i && this.cell[o * 2 + 1] === j) continue;
      if (did >= most) { this.at.left = true; j = 1e9; break; }
      did++;
      this.cell[o * 2] = i; this.cell[o * 2 + 1] = j;
      const a = hash(i, j, 1), px = (i + hash(i, j, 2) * 0.7) * STEP, pz = (j + hash(i, j, 3) * 0.7) * STEP, q = lawn(px, pz);
      if (q === undefined) { this.cell[o * 2] = 1 << 30; this.at.left = true; }
      if (!q) { this.hue.array[o * 4 + 3] = 0; continue; }
      this.spot.array.set([px, q.y, pz, a], o * 4); this.tilt.array.set([q.dx, q.dz], o * 2);
      const k = 0.86 + 0.28 * hash(i, j, 4);
      this.hue.array.set([q.r * k, q.g * k, q.b * k, q.tall], o * 4);
    }
    if (did) this.spot.needsUpdate = this.tilt.needsUpdate = this.hue.needsUpdate = true;
  }
}
