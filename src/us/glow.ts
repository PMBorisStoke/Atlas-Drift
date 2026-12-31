import * as THREE from "three";
import { shared } from "../render/materials";

/** A light to be seen: where, the ground below it, colour, size, and for traffic lights the direction, the phase and which of the three it is. */
export interface Shine { x: number; y: number; z: number; ground: number; rgb: [number, number, number]; size: number; out?: [number, number]; phase?: number; k?: number }

/** Halos around lamps and traffic lights after dark, and their long reflections on a wet street. Two draws for any number of lights. */
export class Glow {
  readonly group = new THREE.Group();
  private u = { uNight: shared.uNight, uWet: shared.uWet, uFogDensity: shared.uFogDensity, uCycle: { value: 0 }, uTime: shared.uTime };
  private halo: THREE.Mesh; private streak: THREE.Mesh;

  constructor() {
    const quad = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1) as never) as THREE.InstancedBufferGeometry;
    quad.instanceCount = 0;
    const lit = `attribute vec4 at; attribute vec4 ink; attribute vec4 way; uniform float uNight,uWet,uFogDensity,uCycle; varying vec2 vQ; varying vec3 vC;
      float on(){ if(way.z<0.) return uNight; float u=mod(uCycle+way.z*25.,50.); return u<20.?step(1.5,way.w):u<23.5?step(.5,way.w)*step(way.w,1.5):step(way.w,.5); }
      float seen(vec3 p){ if(way.z<0.) return 1.; vec2 v=cameraPosition.xz-p.xz; return smoothstep(.05,.5,dot(v/max(length(v),.01),way.xy)); }`;
    const make = (vertex: string, fragment: string) => {
      const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, vertexShader: `${lit}\nvoid main(){ vQ=position.xy*2.; ${vertex} }`, fragmentShader: `varying vec2 vQ; varying vec3 vC; uniform float uTime; void main(){ ${fragment} }` }));
      m.frustumCulled = false; m.renderOrder = 15; this.group.add(m); return m;
    };
    // Damp air spreads the light further.
    this.halo = make(`vec4 v=viewMatrix*vec4(at.xyz,1.); float d=length(v.xyz); v.xyz*=1.-min(.4/d,.5); v.xy+=position.xy*ink.w*(1.+.5*uWet)*(1.+d*.006);
      vC=ink.rgb*on()*seen(at.xyz)*mix(.35,1.,uNight)*exp(-d*uFogDensity)*smoothstep(330.,220.,d); gl_Position=projectionMatrix*v;`,
      `float r=length(vQ); if(r>1.) discard; float a=.9*exp(-r*r*60.)+.30*exp(-r*r*9.)+.10*(1.-r)*(1.-r); gl_FragColor=vec4(vC*a*smoothstep(1.,.8,r),1.);`);
    // Where the mirrored lamp would be, drawn out towards the eye by the roughness of the street.
    this.streak = make(`vec2 to=at.xz-cameraPosition.xz; float d=length(to); to/=max(d,.01); float h=max(cameraPosition.y-at.w,.4),H=at.y-at.w; float t=mix(h/(h+H*2.4),h/(h+H*.12),position.y+.5)*d;
      float wide=(.5+.012*d)*(.7+.12*ink.w); vec2 p=cameraPosition.xz+to*t+vec2(-to.y,to.x)*position.x*2.*wide;
      vC=ink.rgb*on()*seen(at.xyz)*uWet*mix(.12,1.,uNight)*exp(-d*uFogDensity)*smoothstep(130.,70.,d)*smoothstep(2.,6.,d);
      vec4 v=viewMatrix*vec4(p.x,at.w+.06,p.y,1.); v.xyz*=.992; gl_Position=projectionMatrix*v;`,
      `float x=vQ.x+.16*sin(vQ.y*19.+uTime*1.3)+.09*sin(vQ.y*47.-uTime*2.1); float a=exp(-x*x*7.)*smoothstep(-1.,.15,vQ.y)*smoothstep(1.,.55,vQ.y)*smoothstep(1.,.75,abs(vQ.x)); a*=.72+.28*sin(vQ.y*31.+x*3.); gl_FragColor=vec4(vC*a*.42,1.);`);
  }

  set(list: Shine[]): void {
    const n = list.length, at = new Float32Array(n * 4), ink = new Float32Array(n * 4), way = new Float32Array(n * 4);
    list.forEach((s, i) => { at.set([s.x, s.y, s.z, s.ground], i * 4); ink.set([...s.rgb, s.size], i * 4); way.set([s.out?.[0] ?? 0, s.out?.[1] ?? 0, s.phase ?? -1, s.k ?? 0], i * 4); });
    const g = this.halo.geometry as THREE.InstancedBufferGeometry;
    g.dispose(); // the old lists are let go of
    g.setAttribute("at", new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute("ink", new THREE.InstancedBufferAttribute(ink, 4)); g.setAttribute("way", new THREE.InstancedBufferAttribute(way, 4));
    g.instanceCount = n;
  }

  /** `cycle` is the second within the 50-second turn of the traffic lights. */
  update(cycle: number): void {
    this.u.uCycle.value = cycle;
    this.halo.visible = shared.uNight.value > 0.01 || shared.uWet.value > 0.01;
    this.streak.visible = shared.uWet.value > 0.01;
  }
}
