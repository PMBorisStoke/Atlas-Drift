import * as THREE from "three";
import { clamp } from "../geo";
import { dressed, shared } from "../render/materials";
import { rgb } from "../render/mesh";
import { Model } from "./trees";

const MOST = 26, SCARE = 3.4, v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** What the birds need to know about a place: where paving is free, and how high it lies. */
export interface Paving { free: (x: number, z: number) => boolean; height: (x: number, z: number) => number }
interface Bird { x: number; y: number; z: number; dir: number; pace: number; wait: number; peck: number; fly: number; vx: number; vy: number; vz: number; delay: number; size: number }

/** One bird, a third of a metre long, looking along +z. The wings carry a mark so that the shader can beat them. */
function shape(): THREE.BufferGeometry {
  const m = new Model(), grey = rgb("#7f8791"), dark = rgb("#4b525c"), neck = rgb("#46605a");
  m.blob(v(0, 0.135, 0), 0.056, 0.052, 3, grey); for (let i = 2; i < m.pos.length; i += 3) m.pos[i] *= 1.75;
  m.tube(v(0, 0.15, 0.04), v(0, 0.235, 0.1), 0.04, 0.026, 5, neck); m.tube(v(0, 0.225, 0.095), v(0, 0.24, 0.125), 0.027, 0.02, 5, dark); m.tube(v(0, 0.236, 0.12), v(0, 0.226, 0.155), 0.008, 0.002, 3, dark);
  m.tube(v(0, 0.14, -0.03), v(0, 0.105, -0.185), 0.045, 0.018, 4, dark);
  for (const s of [-1, 1]) m.tube(v(s * 0.02, 0, 0.012), v(s * 0.02, 0.09, 0), 0.006, 0.008, 3, rgb("#a0584e"));
  const pick = (a: number[]) => m.idx.flatMap((i) => a.slice(i * 3, i * 3 + 3)), pos = pick(m.pos), nor = pick(m.nor), col = pick(m.col), wing = new Array(pos.length / 3).fill(0) as number[];
  // Drawn spread out; at rest the shader folds them along the back.
  for (const s of [-1, 1]) for (const t of [[[0.04, 0.05], [0.04, -0.07], [0.19, 0.045]], [[0.19, 0.045], [0.04, -0.07], [0.2, -0.045]], [[0.19, 0.045], [0.2, -0.045], [0.34, -0.03]]]) for (const [x, z] of s > 0 ? t : [t[0], t[2], t[1]]) { pos.push(x * s, 0.165, z); nor.push(0, 1, 0); col.push(...(x > 0.3 ? dark : grey)); wing.push(s); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("wing", new THREE.Float32BufferAttribute(wing, 1));
  return g;
}

/** A flock on the paving near the visitor. It strolls and pecks, and bursts into the air when someone comes too close. */
export class Pigeons {
  readonly mesh: THREE.InstancedMesh;
  onFlight: (near: number) => void = () => {};
  private birds: Bird[] = []; private air: THREE.InstancedBufferAttribute; private next = 0; private turn = 0;
  constructor() {
    const g = shape(); this.air = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2); g.setAttribute("air", this.air);
    const mat = dressed(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), "pigeon", (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime; attribute float wing; attribute vec2 air;").replace("#include <begin_vertex>", `#include <begin_vertex>
        if(wing!=0.){ float x=abs(position.x)-.04; if(air.x>.5){ float a=sin(uTime*46.+air.y)*1.05+.15; transformed.y+=sin(a)*x; transformed.x=wing*(.04+cos(a)*x); } else { transformed.x=wing*(.058-x*.12); transformed.z=position.z*.55-x*.5+.02; transformed.y=.17-x*.12-(position.z<0.?.03:0.); } }
        else if(air.x>.5&&position.y<.085) transformed.y=.09;
        else if(air.x<=.5&&position.y>.16&&position.z>.03) { float k=air.y; transformed.y-=k*.17*smoothstep(.15,.24,position.y); transformed.z+=k*.05; }`);
      s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;");
    });
    this.mesh = new THREE.InstancedMesh(g, mat, MOST); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.count = 0; this.mesh.visible = false;
  }
  clear(): void { this.birds.length = 0; this.mesh.visible = false; this.next = 2; }
  shift(x: number, z: number): void { for (const b of this.birds) { b.x += x; b.z += z; } }
  /** `town` is asked only when a new flock is due. */
  update(dt: number, me: { x: number; z: number; heading: number; quick: number }, p: Paving, town: () => boolean): void {
    this.next -= dt;
    const all = this.birds;
    if (all.length && all.every((b) => Math.hypot(b.x - me.x, b.z - me.z) > 75)) all.length = 0;
    if (!all.length) { if (this.next < 0) { this.next = 2.5; if (shared.uNight.value < 0.35 && town()) this.settle(me, p); } if (!all.length) { this.mesh.visible = false; return; } }
    const reach = SCARE + Math.min(9, me.quick * 0.8); let burst = 1e9;
    for (const b of all) if (!b.fly && !b.delay) { const d = Math.hypot(b.x - me.x, b.z - me.z); if (d < reach) burst = Math.min(burst, d); }
    if (burst < 1e9) { let n = 0; for (const b of all) if (!b.fly && !b.delay) { const d = Math.hypot(b.x - me.x, b.z - me.z); if (d < reach + 3.5) { b.delay = 0.02 + (d / 9) * 0.35 + Math.random() * 0.18; n++; } } if (n > 1) this.onFlight(burst); }
    this.turn = (this.turn + 1) % Math.max(1, all.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = v(1, 1, 1), at = v(0, 0, 0);
    for (let i = all.length - 1; i >= 0; i--) {
      const b = all[i];
      if (b.delay > 0) { b.delay -= dt; if (b.delay <= 0) { b.delay = 0; b.fly = 0.001; const a = Math.atan2(b.x - me.x, b.z - me.z) + (Math.random() - 0.5) * 0.9, k = 3.5 + Math.random() * 2; b.dir = a; b.vx = Math.sin(a) * k; b.vz = Math.cos(a) * k; b.vy = 3.4 + Math.random() * 1.6; } }
      if (b.fly) {
        // Up steeply, then away in a wide turn with the wind behind it.
        b.fly += dt; b.dir += dt * 0.35 * (b.size > 1 ? 1 : -1); const k = Math.min(12, 4.5 + b.fly * 3);
        b.vx += (Math.sin(b.dir) * k + shared.uWind.value.x * 0.3 - b.vx) * dt * 2; b.vz += (Math.cos(b.dir) * k + shared.uWind.value.y * 0.3 - b.vz) * dt * 2; b.vy += ((b.fly < 2.4 ? 3.6 : 0.8) - b.vy) * dt * 1.6;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (b.fly > 9) { all.splice(i, 1); continue; }
      } else {
        b.wait -= dt;
        if (b.wait < 0) { const r = Math.random(); if (r < 0.45) { b.pace = 0; b.peck = 1; b.wait = 0.5 + Math.random() * 1.4; } else { b.peck = 0; b.pace = r < 0.6 ? 0 : 0.16 + Math.random() * 0.24; b.dir += (Math.random() - 0.5) * 2.4; b.wait = 0.7 + Math.random() * 2; } }
        if (b.pace) { const x = b.x + Math.sin(b.dir) * b.pace * dt * 3, z = b.z + Math.cos(b.dir) * b.pace * dt * 3; if (i === this.turn && !p.free(x, z)) { b.dir += Math.PI * (0.8 + Math.random() * 0.4); } else { b.x += Math.sin(b.dir) * b.pace * dt; b.z += Math.cos(b.dir) * b.pace * dt; } if (i === this.turn) b.y = p.height(b.x, b.z); }
      }
      if (b.fly) e.set(-clamp(b.vy * 0.12, -0.2, 0.7), Math.atan2(b.vx, b.vz), 0, "YXZ"); else e.set(0, b.dir, 0);
      at.set(b.x, b.y, b.z); const fade = b.fly > 7.5 ? Math.max(0.01, (9 - b.fly) / 1.5) : 1; s.setScalar(b.size * fade); m.compose(at, q.setFromEuler(e), s);
      const g = i; this.mesh.setMatrixAt(g, m);
      this.air.setXY(g, b.fly ? 1 : 0, b.fly ? i * 1.7 : b.peck ? clamp(Math.sin((b.wait + i) * 9) * 1.4, 0, 1) : b.pace ? Math.max(0, Math.sin(b.wait * 14)) * 0.12 : 0);
    }
    this.mesh.count = all.length; this.mesh.visible = all.length > 0; this.mesh.instanceMatrix.needsUpdate = true; this.air.needsUpdate = true;
  }
  /** Looks for open paving some way ahead. */
  private settle(me: { x: number; z: number; heading: number }, p: Paving): void {
    for (let t = 0; t < 14; t++) {
      const a = me.heading + (Math.random() - 0.5) * 2.2, d = 13 + Math.random() * 24, x = me.x + Math.sin(a) * d, z = me.z - Math.cos(a) * d;
      if (![[0, 0], [2.6, 0], [-2.6, 0], [0, 2.6], [0, -2.6]].every(([u, w]) => p.free(x + u, z + w))) continue;
      const n = 9 + Math.floor(Math.random() * (MOST - 9));
      for (let i = 0; i < n; i++) { const c = Math.random() * 6.3, r = Math.sqrt(Math.random()) * 3.1, bx = x + Math.cos(c) * r, bz = z + Math.sin(c) * r; if (p.free(bx, bz)) this.birds.push({ x: bx, z: bz, y: p.height(bx, bz), dir: Math.random() * 6.3, pace: 0, wait: Math.random(), peck: 0, fly: 0, vx: 0, vy: 0, vz: 0, delay: 0, size: 0.92 + Math.random() * 0.18 }); }
      return;
    }
  }
}
