import * as THREE from "three";
import layerInfo from "../../public/tex/layers.json";

/** Uniforms shared by every material, so one write updates the whole world. */
export const shared = {
  uAlbedo: { value: null as THREE.DataArrayTexture | null },
  uDetail: { value: null as THREE.DataArrayTexture | null },
  uTile: { value: layerInfo.map((l) => l[1] as number) },
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uFogNear: { value: new THREE.Color() },
  uFogSun: { value: new THREE.Color() },
  uFogDensity: { value: 0.0006 },
  /** 0 by day, 1 once the street lamps and windows are on. */
  uNight: { value: 0 },
  /** Lamp irradiance baked on a grid: r = strength, g/b = direction to the lamps, a = lamp height. */
  uLampMap: { value: null as THREE.Texture | null },
  uLampRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  uLampColor: { value: new THREE.Color("#ffc27a") },
  /** Height of the sun's shadow edge over the whole map, for shade beyond the near shadow map. */
  uShade: { value: null as THREE.Texture | null },
  uShadeRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  uShadeOn: { value: 0 },
};

const blank = new THREE.DataTexture(new Uint8Array([0, 128, 128, 0]), 1, 1);
blank.needsUpdate = true;
shared.uLampMap.value = blank;
shared.uShade.value = blank;

export async function loadTextures(base: string, onProgress: (f: number) => void): Promise<void> {
  const size = 512;
  const n = layerInfo.length;
  const albedo = new Uint8Array(size * size * 4 * n);
  const detail = new Uint8Array(size * size * 4 * n);
  let done = 0;
  const one = async (prefix: string, layer: number, into: Uint8Array) => {
    const blob = await (await fetch(`${base}tex/${prefix}_${layer}.webp`)).blob();
    const bmp = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0);
    into.set(ctx.getImageData(0, 0, size, size).data, layer * size * size * 4);
    bmp.close();
    onProgress(++done / (n * 2));
  };
  const jobs: Promise<void>[] = [];
  for (let i = 0; i < n; i++) jobs.push(one("a", i, albedo), one("n", i, detail));
  await Promise.all(jobs);
  const make = (data: Uint8Array) => {
    const t = new THREE.DataArrayTexture(data as Uint8Array<ArrayBuffer>, size, size, n);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  shared.uAlbedo.value = make(albedo);
  shared.uDetail.value = make(detail);
}

const COMMON = /* glsl */ `
uniform vec3 uSunDir; uniform vec3 uFogNear; uniform vec3 uFogSun; uniform float uFogDensity;
uniform float uNight; uniform sampler2D uLampMap; uniform vec4 uLampRect; uniform vec3 uLampColor;
uniform sampler2D uShade; uniform vec4 uShadeRect; uniform float uShadeOn;
varying vec3 vWorld;
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
vec3 lampLight(vec3 p, vec3 n){
  if(uNight<.01) return vec3(0.);
  vec2 uv=(p.xz-uLampRect.xy)/uLampRect.zw;
  if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return vec3(0.);
  vec4 l=texture2D(uLampMap,uv);
  vec2 d=l.gb*2.-1.;
  vec3 dir=normalize(vec3(d.x,.75,d.y));
  float lam=max(dot(n,dir)*.75+.25,0.);
  return uLampColor*(l.r*l.r*4.*lam*uNight);
}
float farShade(vec3 p){
  if(uShadeOn<.5) return 1.;
  float far=smoothstep(48.,66.,distance(p,cameraPosition));
  if(far<=0.) return 1.;
  vec2 uv=(p.xz+uSunDir.xz*1.6-uShadeRect.xy)/uShadeRect.zw;
  if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return 1.;
  float h=texture2D(uShade,uv).r;
  return mix(1.,smoothstep(-.6,.9,p.y-h),far);
}
`;

const FOG = /* glsl */ `
{ vec3 vd=vWorld-cameraPosition; float dist=length(vd); vd/=max(dist,.001);
  float s=pow(max(dot(vd,uSunDir),0.),6.);
  float f=1.-exp(-dist*uFogDensity*exp(-max(vWorld.y-cameraPosition.y,0.)*.006));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(uFogNear,uFogSun,s),f); }
`;

/** Beyond the near shadow map the whole-map shade height takes over. */
const LIGHTS = (() => {
  const src = THREE.ShaderChunk.lights_fragment_begin;
  const at = src.indexOf("RE_Direct( directLight", src.indexOf("NUM_DIR_LIGHTS > 0"));
  return `${src.slice(0, at)}directLight.color*=farShade(vWorld);\n${src.slice(at)}`;
})();

type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];

function patchCommon(s: Shader): void {
  Object.assign(s.uniforms, shared);
  s.vertexShader = s.vertexShader
    .replace("#include <common>", `#include <common>\nvarying vec3 vWorld;`)
    .replace("#include <fog_vertex>", `
      #ifdef USE_INSTANCING
        vWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #else
        vWorld=(modelMatrix*vec4(transformed,1.)).xyz;
      #endif`);
  s.fragmentShader = s.fragmentShader
    .replace("#include <common>", `#include <common>\n${COMMON}`)
    .replace("#include <lights_fragment_begin>", LIGHTS)
    .replace("#include <fog_fragment>", "")
    .replace("#include <opaque_fragment>", `#include <opaque_fragment>\n${FOG}`);
}

/** The one opaque material used for streets, buildings, terrain and monuments. */
export function surfaceMaterial(opts: { ground?: boolean; doubleSide?: boolean } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = (s) => {
    patchCommon(s);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 tint; attribute float layer;
        varying vec4 vTint; varying vec2 vMet; flat varying float vLayer;`)
      .replace("#include <uv_vertex>", `vTint=vec4(tint.rgb*tint.rgb,tint.a*tint.a); vMet=uv; vLayer=layer;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform mediump sampler2DArray uAlbedo; uniform mediump sampler2DArray uDetail; uniform float uTile[${layerInfo.length}];
        varying vec4 vTint; varying vec2 vMet; flat varying float vLayer;
        vec3 gN; float gR;`)
      .replace("#include <map_fragment>", `
        int L=int(vLayer+.5);
        vec2 st=vMet/uTile[L];
        vec3 a=texture(uAlbedo,vec3(st,vLayer)).rgb;
        vec3 dt=texture(uDetail,vec3(st,vLayer)).rgb;
        ${opts.ground ? `
        // A second, rotated, larger sample breaks up the repeat on big open ground.
        if(L==11||L==12||L==8||L==14||L==15){
          vec2 s2=mat2(.8,.6,-.6,.8)*st*.37;
          float k=smoothstep(.35,.65,vnoise(vMet*.35));
          a=mix(a,texture(uAlbedo,vec3(s2,vLayer)).rgb,k*.75);
          dt=mix(dt,texture(uDetail,vec3(s2,vLayer)).rgb,k*.75);
        }` : ""}
        a=a*a*4.;
        float macro=vnoise(vMet*.23)*.6+vnoise(vMet*.061+7.)*.4;
        diffuseColor.rgb=vTint.rgb*a*(.86+.28*macro);
        ${opts.ground ? "if(L==11){ diffuseColor.rgb*=mix(vec3(1.12,1.02,.8),vec3(.88,1.,.92),smoothstep(.3,.7,vnoise(vMet*.09+31.))); }" : ""}
        gR=dt.b; gN=vec3(dt.rg*2.-1.,0.); gN.z=sqrt(max(1.-dot(gN.xy,gN.xy),.05));`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor=clamp(gR,.25,1.);`)
      .replace("#include <normal_fragment_maps>", `
        { vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(vMet),s1=dFdy(vMet);
          vec3 q1p=cross(q1,normal),q0p=cross(normal,q0);
          vec3 T=q1p*s0.x+q0p*s1.x, B=q1p*s0.y+q0p*s1.y;
          float det=max(dot(T,T),dot(B,B)); float sc=det==0.?0.:inversesqrt(det);
          float fade=1.-smoothstep(25.,90.,length(vViewPosition));
          normal=normalize(T*(gN.x*sc*fade)+B*(gN.y*sc*fade)+normal*gN.z); }`)
      .replace("#include <aomap_fragment>", `
        reflectedLight.indirectDiffuse*=vTint.a; reflectedLight.indirectSpecular*=vTint.a;
        { vec3 wn=inverseTransformDirection(normal,viewMatrix);
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*lampLight(vWorld,wn)*mix(.5,1.,vTint.a); }`);
  };
  m.customProgramCacheKey = () => `surface${opts.ground ? "G" : ""}`;
  return m;
}

/**
 * Window glass. Reflects the sky by day and shows a small furnished room behind the pane by
 * intersecting a box in the shader, so windows have depth without any extra geometry.
 * attribute win: x,y = position on the pane in metres from its lower left, z = pane width, w = pane height
 * attribute room: x = seed, y = kind (0 house, 1 shop, 2 dark), z,w = unused
 */
export function glassMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x0b0e10, roughness: 0.07, metalness: 0, envMapIntensity: 1.25 });
  m.onBeforeCompile = (s) => {
    patchCommon(s);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 win; attribute vec2 room; varying vec4 vWin; flat varying vec2 vRoom; varying vec3 vWN;`)
      .replace("#include <uv_vertex>", `vWin=win; vRoom=room; vWN=mat3(modelMatrix)*normal;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec4 vWin; flat varying vec2 vRoom; varying vec3 vWN;
        vec3 roomColor(out float lit){
          vec3 N=normalize(vWN), R=normalize(cross(vec3(0,1,0),N));
          vec3 v=normalize(vWorld-cameraPosition);
          vec3 d=vec3(dot(v,R),v.y,-dot(v,N));
          float shop=step(.5,vRoom.y);
          float depth=mix(3.4,6.,shop), pad=mix(.7,.15,shop);
          vec3 lo=vec3(-pad,-mix(.8,.5,shop),0.), hi=vec3(vWin.z+pad,vWin.w+mix(.45,.5,shop),depth);
          vec3 o=vec3(vWin.xy,0.);
          vec3 t3=(mix(lo,hi,step(0.,d))-o)/(d+sign(d)*1e-4+1e-6);
          float t=min(t3.x,min(t3.y,t3.z)); vec3 h=o+d*t;
          float s1=hash12(vec2(vRoom.x,1.7)), s2=hash12(vec2(vRoom.x,5.1)), s3=hash12(vec2(vRoom.x,9.4));
          vec3 wall=mix(vec3(.55,.48,.38),mix(vec3(.42,.5,.48),vec3(.6,.55,.5),s2),s1);
          vec3 c=wall;
          if(t==t3.y) c=d.y>0.?vec3(.75):mix(vec3(.2,.12,.07),vec3(.25,.2,.17),s3);
          else if(t==t3.z){ // back wall: shelves in shops, a picture or doorway in houses
            vec2 q=h.xy;
            if(shop>.5){ float sh=step(.12,fract(q.y*1.7)); float item=hash12(floor(vec2(q.x*4.,q.y*1.7))+vRoom.x);
              c=mix(vec3(.12,.08,.05),mix(wall,vec3(item,hash12(vec2(item,2.)),hash12(vec2(item,3.)))*.7,step(.3,item)),sh); }
            else { vec2 e=abs(q-vec2(vWin.z*s2,vWin.w*.62)); if(e.x<.35&&e.y<.28) c=e.x>.3||e.y>.23?vec3(.15,.1,.06):vec3(.3,.36,.34)*(.6+s3); }
          }
          float fall=1.-.55*h.z/depth;
          // Curtains and blinds: closer to the glass, so no parallax.
          float cur=0.; vec3 cc=mix(vec3(.72,.7,.64),vec3(.62,.58,.5),s2);
          if(shop<.5){
            float side=mix(.14,.3,s1); float f=vWin.x/vWin.z;
            float ed=min(f,1.-f); if(s3<.72&&ed<side) cur=.92*(.8+.2*sin(f*vWin.z*42.));
            if(s2>.45&&vWin.y>vWin.w*(1.-.55*s1)){ cur=.95; cc=vec3(.74,.72,.66)*(.9+.1*step(.5,fract(vWin.y*14.))); }
          }
          float on=step(mix(.55,.18,shop),hash12(vec2(vRoom.x,uNight>.5?3.3:8.8)));
          if(vRoom.y>1.5) on=0.;
          lit=on;
          vec3 lamp=mix(vec3(1.,.72,.42),vec3(1.,.84,.62),shop);
          vec3 day=c*fall*.10, night=c*fall*lamp*on*1.5+c*.006;
          vec3 inside=mix(day,night,uNight);
          vec3 cloth=mix(cc*.24,cc*(lamp*on*.8+.02),uNight);
          return mix(inside,cloth,cur);
        }`)
      .replace("#include <emissivemap_fragment>", `float lit; totalEmissiveRadiance+=roomColor(lit);`)
      .replace("#include <normal_fragment_maps>", `
        { // Old glass is never perfectly flat, so reflections wobble a little from pane to pane.
          vec2 w=vec2(vnoise(vWin.xy*2.3+vRoom.x*9.),vnoise(vWin.xy*2.3+vRoom.x*17.))-.5;
          normal=normalize(normal+(viewMatrix*vec4(w.x,w.y*.6,w.x,0.)).xyz*.045); }`);
  };
  m.customProgramCacheKey = () => "glass";
  return m;
}

/** Instanced or plain material with ordinary attributes that still gets our fog, lamps and far shade. */
export function dressed<T extends THREE.Material>(m: T, key: string, extra?: (s: Shader) => void): T {
  m.onBeforeCompile = (s) => {
    patchCommon(s);
    extra?.(s);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
