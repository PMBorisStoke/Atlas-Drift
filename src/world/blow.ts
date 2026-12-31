import * as THREE from "three";
import { shared } from "../render/materials";

export interface Dunes { /** colour of the sand at a place, or null off the sand */ sand: (x: number, z: number) => [number, number, number] | null; height: (x: number, z: number) => number }
const N = 170;

/** Sand on the wind: plumes off the crests of dunes and wisps along the ground. Nothing moves below about five metres a second, as in life. */
export class Blow {
  readonly mesh: THREE.Points;
  private pos = new Float32Array(N * 3); private look = new Float32Array(N * 2); private ink = new Float32Array(N * 3);
  private v = new Float32Array(N * 3); private age = new Float32Array(N).fill(9); private life = new Float32Array(N).fill(1); private size = new Float32Array(N);
  private next = 0; private due = 0; private lx = 0; private lz = 0; private px = { value: 1 };
  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("look", new THREE.BufferAttribute(this.look, 2)); g.setAttribute("ink", new THREE.BufferAttribute(this.ink, 3));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uPx: this.px, uFogNear: shared.uFogNear, uWind: shared.uWind }, transparent: true, depthWrite: false, fog: false,
      vertexShader: "attribute vec2 look; attribute vec3 ink; uniform float uPx; uniform vec2 uWind; varying float vA; varying vec2 vD; varying vec3 vC; void main(){ vC=ink; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); vec4 e=projectionMatrix*modelViewMatrix*vec4(position+vec3(uWind.x,.6,uWind.y)*.08,1.); vD=e.xy/e.w-gl_Position.xy/gl_Position.w; vD.x*=projectionMatrix[1][1]/projectionMatrix[0][0]; vD=normalize(vD+vec2(1e-5,0.)); vA=look.y*smoothstep(1.5,6.,gl_Position.w); gl_PointSize=clamp(uPx*look.x/gl_Position.w,1.,240.); }",
      fragmentShader: `uniform vec3 uFogNear; varying float vA; varying vec2 vD; varying vec3 vC; void main(){ vec2 q=gl_PointCoord*2.-1.; q.y=-q.y; q=vec2(dot(q,vD),dot(q,vec2(-vD.y,vD.x))); q.y*=3.2+1.4*q.x; float a=1.-dot(q,q); if(a<=0.) discard; a*=a*vA; if(a<.004) discard; gl_FragColor=vec4(vC*mix(vec3(dot(uFogNear,vec3(.3,.59,.11))),uFogNear,.35)*2.1+.02,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 19; this.mesh.visible = false;
  }
  update(dt: number, at: { x: number; z: number; heading: number }, px: number, d: Dunes | null): void {
    const wx = shared.uWind.value.x, wz = shared.uWind.value.y, w = Math.hypot(wx, wz), much = d && shared.uWet.value < 0.1 && shared.uSnow.value < 0.1 ? Math.min(1, (w - 4.5) / 6) : 0;
    if (Math.hypot(at.x - this.lx, at.z - this.lz) > 200) this.age.fill(9);
    this.lx = at.x; this.lz = at.z; this.px.value = px; dt = Math.min(dt, 0.1);
    this.due = much > 0 ? Math.min(12, this.due + dt * (18 + 70 * much)) : 0;
    for (let tries = 0; d && this.due >= 1 && tries < 30; tries++) {
      const a = at.heading + (Math.random() - 0.5) * 2.4, r = 5 + 105 * Math.random(), x = at.x + Math.sin(a) * r, z = at.z - Math.cos(a) * r, c = d.sand(x, z);
      if (!c) { this.due -= 0.2; continue; }
      const h = d.height(x, z), ux = (wx / w) * 4, uz = (wz / w) * 4, on = d.height(x + ux, z + uz), crest = 2 * h - d.height(x - ux, z - uz) - on;
      if (crest < 0.35 && Math.random() > 0.1) { this.due -= 0.05; continue; }
      const i = this.next = (this.next + 1) % N, high = crest >= 0.35;
      this.pos.set([x, h + (high ? 0.5 : 0.35), z], i * 3); this.age[i] = 0; this.life[i] = high ? 1.8 + Math.random() : 1.3; this.size[i] = high ? 3 + 2.6 * Math.random() : 2.4;
      this.v.set([wx * 0.75, high ? 0.25 + 0.05 * w : ((on - h) / 4) * w * 0.75, wz * 0.75], i * 3); this.ink.set(c, i * 3); this.due--;
    }
    let any = false;
    for (let i = 0; i < N; i++) {
      this.age[i] += dt; const t = this.age[i] / this.life[i]; if (t >= 1) { this.look[i * 2 + 1] = 0; continue; }
      any = true; for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.v[i * 3 + k] * dt;
      this.v[i * 3 + 1] -= dt * 0.35; this.look[i * 2] = this.size[i] * (1 + t * 1.8); this.look[i * 2 + 1] = Math.min(1, t * 6) * (1 - t) * (0.2 + 0.28 * much);
    }
    this.mesh.visible = any;
    if (any) for (const k of ["position", "look", "ink"]) this.mesh.geometry.attributes[k].needsUpdate = true;
  }
}
