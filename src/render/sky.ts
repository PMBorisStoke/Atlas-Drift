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

/** Cloud stuff, tiling: soft wisps in red, heaped rounds like cauliflower in green. Made once, so the sky costs a phone only a few lookups. */
function wool(): THREE.DataTexture {
  const S = 256, out = new Uint8Array(S * S * 4);
  const rnd = (x: number, y: number, k: number) => { let h = (x * 374761393 + y * 668265263 + k * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const soft = (n: number, k: number) => {
    const g = new Float32Array(n * n).map((_, i) => rnd(i % n, (i / n) | 0, k));
    return (u: number, v: number) => {
      const x = u * n, y = v * n, i = x | 0, j = y | 0, a = smooth(0, 1, x - i), b = smooth(0, 1, y - j), p = (i + 1) % n, q = ((j + 1) % n) * n, r = j * n;
      return lerp(lerp(g[r + i], g[r + p], a), lerp(g[q + i], g[q + p], a), b);
    };
  };
  const round = (n: number, k: number) => {
    const px = new Float32Array(n * n), py = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) { px[i] = rnd(i % n, (i / n) | 0, k); py[i] = rnd(i % n, (i / n) | 0, k + 50); }
    return (u: number, v: number) => {
      const x = u * n, y = v * n, i = x | 0, j = y | 0;
      let best = 9;
      for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
        const c = ((j + b + n) % n) * n + ((i + a + n) % n), dx = i + a + px[c] - x, dy = j + b + py[c] - y, d = dx * dx + dy * dy;
        if (d < best) best = d;
      }
      return Math.max(0, 1 - best);
    };
  };
  const w = [4, 8, 16, 32, 64].map((n, i) => soft(n, i + 1)), r = [6, 13, 27].map((n, i) => round(n, i + 11));
  for (let y = 0, o = 0; y < S; y++) for (let x = 0; x < S; x++, o += 4) {
    const u = x / S, v = y / S;
    let a = 0;
    for (let i = 0; i < 5; i++) a += w[i](u, v) * 0.516 * 0.5 ** i;
    out[o] = a * 255;
    out[o + 1] = (r[0](u, v) * 0.56 + r[1](u, v) * 0.29 + r[2](u, v) * 0.15) * 255;
    out[o + 3] = 255;
  }
  const t = new THREE.DataTexture(out, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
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
        uNight: { value: 0 }, uTime: { value: 0 }, uSid: { value: 0 }, uCloud: { value: 0.46 }, uWool: { value: wool() }, uVeil: { value: 0 }, uTown: { value: 0 },
      },
      vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
      fragmentShader: `
        varying vec3 vD; uniform vec3 uZenith,uHorizon,uGlow,uGround,uSun,uMoon; uniform float uNight,uTime,uSid,uMoonLit,uCloud,uVeil,uTown;
        float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
        float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
        uniform sampler2D uWool;
        float wisp(vec2 p){ return texture2D(uWool,p).r*.76+texture2D(uWool,p*3.7+.4).r*.17+texture2D(uWool,p*13.+.7).r*.07; }
        float heap(vec2 p){ return texture2D(uWool,p).g*.72+texture2D(uWool,p*2.9+.3).g*.28; }
        // Heaps standing on a level base, seen from the side: more than nothing inside a cloud.
        float bank(vec2 q,float base,float tall,float k){ float w=texture2D(uWool,vec2(q.x*.5+k,k*.7)).r; float top=tall*smoothstep(.74-.58*uCloud,.92-.44*uCloud,w);
          return top-(q.y-base)+(heap(vec2(q.x,q.y*1.5+k))-.72)*tall*.95*smoothstep(0.,tall*.3,q.y-base+.01); }
        // Three tones, as a painter would lay them, with soft joins.
        float tones(float l){ return .5*(smoothstep(.2,.42,l)+smoothstep(.55,.8,l)); }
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
          // A town lights the air over it, and the clouds more than the clear sky.
          vec3 lamps=vec3(.24,.165,.105)*uTown*uNight*exp(-y*4.); c+=lamps*.3;
          float md=dot(d,uMoon);
          { float disc=smoothstep(.99992,.99996,md);
            vec3 mx=normalize(cross(uMoon,vec3(0,1,0))); vec2 q=vec2(dot(d,mx),d.y-uMoon.y)*110.;
            float mare=.75+.25*vn(q*3.+4.);
            float side=sign(dot(mx,uSun)); float ph=q.x*side*1.1+uMoonLit*2.-1.;
            c=mix(c,vec3(1.,.97,.9)*mare*mix(.75,1.9,uNight),disc*smoothstep(-.12,.12,ph)*smoothstep(-.02,.05,d.y)); }
          c+=vec3(.5,.6,.85)*pow(max(md,0.),380.)*.12*uNight*uMoonLit;
          float shut=0.;
          if(d.y>.0){
            float az=atan(d.z,d.x)*.1591549, toSun=pow(max(sd,0.),3.);
            c*=1.+(wisp(vec2(az*2.,y*2.6))-.5)*.10*(1.-uNight); // the brush in the open sky
            vec3 shade=mix(mix(uHorizon,uZenith,.42)*.86,uGlow*.62,.22*toSun)*mix(1.,.8,smoothstep(.3,.02,uSun.y)), lit=mix(mix(vec3(.98,.97,.95)*max(uHorizon.g,uHorizon.r)*1.12,vec3(1.04),.35),uGlow*1.08,.22+.5*toSun);
            vec3 dark=uHorizon*.8+vec3(.012,.014,.02)+lamps*(.42+.4*uVeil);
            float fair=1.-uVeil;
            // High, combed cloud.
            { vec2 p=(d.xz/(y+.22))*.16+uTime*vec2(.00012,.00006); float n=wisp(vec2(dot(p,vec2(.8,.6)),dot(p,vec2(-.6,.8))*4.2)+wisp(p*.7)*.35);
              float k=smoothstep(.56-.16*uCloud,.86,n)*smoothstep(.06,.3,y)*.5*fair*smoothstep(.1,.3,uCloud); c=mix(c,mix(lit,dark,uNight),k); }
            // Cloud overhead, seen from below.
            { vec2 p=d.xz/(y+.13)*.2+uTime*vec2(.0004,.0002); float n=wisp(p)*.72+heap(p*1.6)*.28, m=wisp(p+uSun.xz*.035)*.72+heap(p*1.6+uSun.xz*.05)*.28;
              float at=.80-.42*uCloud; float cov=smoothstep(at,at+.075,n)*smoothstep(.1,.3,y);
              float l=tones(clamp(.60+(n-m)*3.4-(n-at-.1)*1.1,0.,1.)); vec3 cl=mix(mix(shade,lit,l),dark,uNight);
              cov*=mix(.94,1.,uVeil); c=mix(c,cl,cov); shut=cov; }
            // Heaps standing along the horizon, the far ones low and pale.
            if(y<.5&&uCloud>.14&&fair>.02) for(int i=0;i<2;i++){
              float near=float(i), k=.17+near*.36; vec2 q=vec2(az*(near>.5?3.:5.)+uTime*.00012*(1.+near),y*(near>.5?.75:1.25));
              float base=.035+near*.03, tall=(.11+.13*near)*(.55+.9*uCloud); float n=bank(q,base,tall,k);
              float body=smoothstep(0.,.012,n)*smoothstep(base-.012,base+.012,q.y);
              if(body>0.){
                vec2 to=normalize(vec2(dot(normalize(vec2(-d.z,d.x)),uSun.xz),max(uSun.y,.12)+.25))*.03; float m=bank(q+to,base,tall,k);
                float l=tones(clamp(.33+(n-m)*9.+smoothstep(0.,tall*.75,q.y-base)*.5+(.03-n)*1.5,0.,1.)); vec3 cl=mix(mix(shade,lit,l),dark,uNight);
                cl=mix(cl,uHorizon,mix(.5,.2,near)*(1.-smoothstep(base,base+tall*1.2,q.y)*.75));
                c=mix(c,cl,body*fair*.96); shut=max(shut,body*fair); } }
            // Closed cloud: a lid with folds in it.
            if(uVeil>0.){ vec2 p=d.xz/(y+.16)*.19+uTime*vec2(.0003,.00015); float n=wisp(p+wisp(p*.8)*.3);
              vec3 lid=mix(uHorizon,uZenith,.3)*mix(.74,1.14,tones(clamp((n-.5)*3.4+.5,0.,1.))); lid=mix(lid,uHorizon,1.-smoothstep(.04,.34,y));
              c=mix(c,mix(lid,dark,uNight),uVeil*.94*smoothstep(0.,.05,y)); }
          }
          c+=uGlow*smoothstep(.99985,.99993,sd)*14.*(1.-uVeil)*(1.-.92*shut)*(1.-uNight)*smoothstep(-.02,.01,d.y);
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

  set town(t: number) { const u = this.mat.uniforms.uTown; u.value += (t - u.value) * 0.05; }
  set time(t: number) {
    this.mat.uniforms.uTime.value = t;
  }
}
