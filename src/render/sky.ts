import * as THREE from "three";
import { clamp, lerp, smooth } from "../geo";
import type { SkyState } from "./sun";

interface Key {
  e: number; zenith: string; horizon: string; glow: string; sun: string; sunI: number; amb: number; exp: number;
}
/** Colours of a clear Pennsylvania sky by sun elevation in degrees. */
const KEYS: Key[] = [
  { e: -18, zenith: "#070b1c", horizon: "#141c33", glow: "#1b2440", sun: "#9fb6e8", sunI: 0, amb: 3, exp: 1.6 },
  { e: -9, zenith: "#0d1836", horizon: "#2c3a5e", glow: "#5a4a5e", sun: "#9fb6e8", sunI: 0, amb: 2, exp: 1.45 },
  { e: -3, zenith: "#263f80", horizon: "#977f96", glow: "#ff7d4a", sun: "#ff8a4a", sunI: 0, amb: 0.9, exp: 1.25 },
  { e: 1, zenith: "#3a5fa8", horizon: "#eeb088", glow: "#ffa24a", sun: "#ff8840", sunI: 2.2, amb: 0.85, exp: 1.12 },
  { e: 8, zenith: "#3a75c4", horizon: "#e6d6bc", glow: "#ffdb98", sun: "#ffb868", sunI: 4.2, amb: 0.95, exp: 1.0 },
  { e: 22, zenith: "#2f73cc", horizon: "#c3d9ea", glow: "#fff2d8", sun: "#ffdcae", sunI: 5.0, amb: 1.0, exp: 0.95 },
  { e: 60, zenith: "#2468c6", horizon: "#b9d6ee", glow: "#ffffff", sun: "#fff0d8", sunI: 5.2, amb: 1.0, exp: 0.9 },
];

export interface Atmosphere {
  zenith: THREE.Color; horizon: THREE.Color; glow: THREE.Color; sun: THREE.Color;
  sunIntensity: number; ambient: number; exposure: number; night: number;
}

export function atmosphereAt(elevation: number): Atmosphere {
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].e < elevation) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = clamp((elevation - a.e) / (b.e - a.e), 0, 1);
  const mix = (p: string, q: string) => new THREE.Color(p).lerp(new THREE.Color(q), t);
  return {
    zenith: mix(a.zenith, b.zenith), horizon: mix(a.horizon, b.horizon), glow: mix(a.glow, b.glow), sun: mix(a.sun, b.sun),
    sunIntensity: lerp(a.sunI, b.sunI, t), ambient: lerp(a.amb, b.amb, t), exposure: lerp(a.exp, b.exp, t),
    night: 1 - smooth(-4, 1.5, elevation),
  };
}

export class Sky {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
      uniforms: {
        uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
        uGround: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uMoon: { value: new THREE.Vector3() }, uMoonLit: { value: 1 },
        uNight: { value: 0 }, uTime: { value: 0 }, uSid: { value: 0 }, uCloud: { value: 0.46 }, uVeil: { value: 0 },
      },
      vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
      fragmentShader: `
        varying vec3 vD; uniform vec3 uZenith,uHorizon,uGlow,uGround,uSun,uMoon; uniform float uNight,uTime,uSid,uMoonLit,uCloud,uVeil;
        float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
        float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
        void main(){
          vec3 d=normalize(vD); float y=max(d.y,0.); float sd=dot(d,uSun);
          vec3 c=mix(uHorizon,uZenith,pow(y,.48));
          float low=1.-smoothstep(0.,.5,y);
          c=mix(c,uGlow,pow(max(sd,0.),5.)*low*.75);
          c+=uGlow*pow(max(sd,0.),90.)*.35*(1.-uNight);
          if(uNight>.02&&d.y>0.){
            float cs=cos(uSid),sn=sin(uSid); vec3 a=vec3(d.x,d.y*.767+d.z*.641,-d.y*.641+d.z*.767); a.xz=mat2(cs,-sn,sn,cs)*a.xz;
            vec3 g=a*170.; vec3 id=floor(g); float r=h13(id); vec3 f=fract(g)-.5;
            float st=smoothstep(.988,1.,r)*smoothstep(.32,.0,length(f))*(.35+.65*h13(id+9.));
            c+=vec3(.85,.9,1.)*st*uNight*smoothstep(0.,.25,y)*1.4;
          }
          float md=dot(d,uMoon);
          { float disc=smoothstep(.99992,.99996,md);
            vec3 mx=normalize(cross(uMoon,vec3(0,1,0))); vec2 q=vec2(dot(d,mx),d.y-uMoon.y)*110.;
            float mare=.75+.25*vn(q*3.+4.);
            float side=sign(dot(mx,uSun)); float ph=q.x*side*1.1+uMoonLit*2.-1.;
            c=mix(c,vec3(1.,.97,.9)*mare*mix(.75,1.9,uNight),disc*smoothstep(-.12,.12,ph)*smoothstep(-.02,.05,d.y)); }
          c+=vec3(.5,.6,.85)*pow(max(md,0.),380.)*.12*uNight*uMoonLit;
          // Fair-weather cloud, flattened toward the horizon.
          if(d.y>.02){
            vec2 p=d.xz/(d.y+.13)*1.05+uTime*vec2(.0022,.0011);
            float n=fbm(p*1.35+3.); float cov=smoothstep(1.-uCloud,1.-uCloud+.26,n);
            float n2=fbm(p*1.35+3.+uSun.xz*.16); float lit=clamp(.62+(n-n2)*2.6,0.,1.);
            vec3 day=mix(mix(uHorizon,uZenith,.35)*.95,mix(vec3(1.02),uGlow,.35)*1.08,lit);
            vec3 cl=mix(day,uHorizon*.8+vec3(.012,.014,.02),uNight);
            c=mix(c,cl,max(cov*smoothstep(.02,.2,d.y)*mix(.82,1.,uVeil),uVeil*.9*smoothstep(.0,.05,d.y)));
          }
          c+=uGlow*smoothstep(.99985,.99993,sd)*14.*(1.-uVeil)*(1.-uNight)*smoothstep(-.02,.01,d.y);
          if(d.y<0.) c=mix(uHorizon,uGround,smoothstep(0.,.18,-d.y));
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }

  update(state: SkyState, a: Atmosphere, time: number): void {
    const u = this.mat.uniforms;
    u.uZenith.value.copy(a.zenith);
    u.uHorizon.value.copy(a.horizon);
    u.uGlow.value.copy(a.glow);
    u.uGround.value.copy(a.horizon).multiplyScalar(0.32).lerp(new THREE.Color("#3b3a30").multiplyScalar(1 - a.night * 0.93), 0.6);
    u.uSun.value.copy(state.sun);
    u.uMoon.value.copy(state.moon);
    u.uMoonLit.value = state.moonLit;
    u.uNight.value = a.night;
    u.uSid.value = state.sidereal;
    u.uTime.value = time;
  }

  /** Share of the sky under cloud, and how closed that cloud is. Without news of the weather: fair. */
  cover(cloud: number | null, veil: number): void {
    const u = this.mat.uniforms;
    u.uCloud.value = cloud === null ? 0.46 : cloud < 0.4 ? 0.12 + cloud * 0.85 : 0.46 + (cloud - 0.4) * 0.9;
    u.uVeil.value = veil;
  }

  set time(t: number) {
    this.mat.uniforms.uTime.value = t;
  }
}
