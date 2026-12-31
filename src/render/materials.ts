import * as THREE from "three";

/** Uniforms shared by every material, so one write updates the whole world. */
export const shared = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uZenith: { value: new THREE.Color() },
  uFogNear: { value: new THREE.Color() },
  uFogSun: { value: new THREE.Color() },
  uFogDensity: { value: 0.0006 },
  /** 0 by day, 1 once the street lamps and windows are on. */
  uNight: { value: 0 },
  /** The wind where the visitor is: metres a second towards the east and the south. */
  uWind: { value: new THREE.Vector2(2.2, 0.8) },
  /** How much of a town is around, 0 to 1: its many lamps brighten the streets a little, seen or not. */
  uTown: { value: 0 },
  /** How wet the streets are, 0 to 1. */
  uWet: { value: 0 },
  /** How well snow covers what faces up, 0 to 1. */
  uSnow: { value: 0 },
  /** Lamplight baked on a grid: r = strength, g/b = direction to the lamps. */
  uLampMap: { value: null as THREE.Texture | null },
  uLampRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  uLampColor: { value: new THREE.Color("#ffdfb8") },
  /** Height of the sun's shadow edge around the player, for shade beyond the near shadow map. */
  uShade: { value: null as THREE.Texture | null },
  uShadeRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  uShadeOn: { value: 0 },
  /** Distance over which the sharp shadow map hands over to the coarse one. */
  uShadeFrom: { value: new THREE.Vector2(48, 66) },
};

const blank = new THREE.DataTexture(new Uint8Array([0, 128, 128, 0]), 1, 1);
blank.needsUpdate = true;
shared.uLampMap.value = blank;
shared.uShade.value = blank;

const COMMON = /* glsl */ `
uniform vec3 uSunDir,uFogNear,uFogSun,uZenith; uniform float uFogDensity;
uniform float uNight; uniform sampler2D uLampMap; uniform vec4 uLampRect; uniform vec3 uLampColor;
uniform sampler2D uShade; uniform vec4 uShadeRect; uniform float uShadeOn; uniform vec2 uShadeFrom;
varying vec3 vWorld; uniform float uSnow,uWet,uTime,uTown; float snowKeep=1.;
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
// Short dabs of a brush: x is the tone of the dab at a place, y how far its middle is.
vec2 dab(vec2 p){ vec2 i=floor(p),f=p-i,o=step(.5,f)-1.; float best=9.,v=0.;
  for(int j=0;j<2;j++) for(int k=0;k<2;k++){ vec2 c=o+vec2(k,j); vec2 h=vec2(hash12(i+c),hash12(i+c+71.)); vec2 e=c+.22+.56*h-f; float d=dot(e,e); if(d<best){ best=d; v=h.x; } }
  return vec2(v,sqrt(best)); }
// A painter's hand: washes that drift warm and cool, and strokes laid over them. The average colour stays as it was.
vec3 wash(vec3 c,vec2 q,float k){
  float a=vnoise(q*.21),b=vnoise(q*.13+31.),s=vnoise((q+a*2.4)*vec2(1.1,3.7)+b*3.);
  c*=1.+(a-.5)*.32+(s-.5)*.3*k;
  return c*mix(vec3(1.07,1.005,.91),vec3(.94,.995,1.09),smoothstep(.2,.8,b)); }
// Walls are painted along whichever of east or south they follow; round things pass softly from one to the other.
vec3 brush(vec3 c,vec3 p,vec3 n){
  float k=1./(1.+distance(p,cameraPosition)*.03); if(abs(n.y)>.6) return wash(c,p.xz,k);
  float w=smoothstep(.3,.7,n.x*n.x/(n.x*n.x+n.z*n.z+1e-5));
  if(w<.01) return wash(c,p.xy,k); if(w>.99) return wash(c,p.zy,k); return mix(wash(c,p.xy,k),wash(c,p.zy,k),w); }
vec3 lampLight(vec3 p, vec3 n){
  if(uNight<.01) return vec3(0.);
  vec3 all=vec3(1.,.74,.5)*.17*uTown*uNight*(.7+.3*n.y)*exp(-max(p.y-cameraPosition.y,0.)*.05);
  vec2 uv=(p.xz-uLampRect.xy)/uLampRect.zw;
  if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return all;
  vec4 l=texture2D(uLampMap,uv);
  vec2 d=l.gb*2.-1.;
  vec3 dir=normalize(vec3(d.x,.75,d.y));
  float lam=max(dot(n,dir)*.75+.25,0.);
  return all+uLampColor*(l.r*l.r*4.*lam*uNight*exp(-max(p.y-cameraPosition.y-3.,0.)*.12));
}
float farShade(vec3 p){
  if(uShadeOn<.5) return 1.;
  float far=smoothstep(uShadeFrom.x,uShadeFrom.y,distance(p,cameraPosition));
  if(far<=0.) return 1.;
  vec2 uv=(p.xz+uSunDir.xz*1.6-uShadeRect.xy)/uShadeRect.zw;
  if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return 1.;
  float h=texture2D(uShade,uv).r;
  return mix(1.,smoothstep(-.6,.9,p.y-h),far);
}

// A wet street: darker, and a mirror at a low angle. Light from lamps and shop windows runs down it towards the eye.
float gloss=0.;
vec3 shine(vec3 p,vec3 n){
  vec3 v=normalize(p-cameraPosition); float pool=smoothstep(.52,.72,vnoise(p.xz*.33)*.75+vnoise(p.xz*1.7)*.25),e=mix(.05,.012,pool),far=exp(-distance(p,cameraPosition)*.05);
  vec3 r=reflect(v,normalize(n+vec3(vnoise(p.xz*9.+uTime*2.)-.5,0.,vnoise(p.xz*9.+37.-uTime*2.)-.5)*e*2.*far)); r.y=max(r.y,.02);
  float F=min(.03+.97*pow(1.-max(-dot(v,n),0.),5.),.55)*mix(.36,1.,pool);
  vec3 sky=mix(uFogNear*.62,uZenith*.8+uFogNear*.2,smoothstep(.02,.75,r.y)); vec3 c=sky*F;
  if(uNight>.01){ vec2 k=r.xz/r.y; float s=0.; for(int i=0;i<3;i++){ vec2 uv=(p.xz+k*(.7+1.3*float(i))-uLampRect.xy)/uLampRect.zw; if(uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.){ float l=texture2D(uLampMap,uv).r; s+=l*l*l; } } c+=uLampColor*vec3(1.,.8,.55)*s*uNight*(.05+F)*1.5; }
  return c; }
`;

const FOG = /* glsl */ `
{ vec3 vd=vWorld-cameraPosition; float dist=length(vd); vd/=max(dist,.001);
  float s=pow(max(dot(vd,uSunDir),0.),6.);
  float f=1.-exp(-dist*uFogDensity*exp(-max(vWorld.y-cameraPosition.y,0.)*.006));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(mix(uFogNear,uZenith,.3*(1.-f)*(1.-uNight)),uFogSun,s),f); } // what is not quite so far turns blue before it pales
`;

/** Beyond the near shadow map the coarse shade height takes over. */
const LIGHTS = (() => {
  const src = THREE.ShaderChunk.lights_fragment_begin;
  const at = src.indexOf("RE_Direct( directLight", src.indexOf("NUM_DIR_LIGHTS > 0"));
  return `${src.slice(0, at)}directLight.color*=farShade(vWorld);\n${src.slice(at)}`;
})();

/**
 * Every surface is drawn by these few lines instead of image files: brick courses, clapboards, paving
 * and slates at their real size in metres. Patterns melt into their average colour before they can shimmer.
 */
const PATTERN = /* glsl */ `
float line(float x,float w,float f){ // a stripe of half-width w at every whole x; f = size of a pixel in x
  float d=.5-abs(fract(x)-.5); return mix(1.-smoothstep(w-f*.5,w+f*.5+1e-4,d),2.*w,clamp(f*2.-.35,0.,1.)); }
float near(float f){ return 1.-clamp(f*2.-.3,0.,1.); } // 1 while single bricks are visible
vec2 PF=vec2(-1.); // the size of a pixel, set by those who call from inside a branch, where it cannot be measured
vec3 pattern(int L,vec2 m,vec3 c){
  vec2 f=PF.x>0.?PF:fwidth(m)+1e-5; vec2 q,g; float o,t;
  float big=vnoise(m*.31)*.55+vnoise(m*.083+7.)*.45;
  if(L<=1){ // brick, painted brick
    q=m/vec2(.215,.0752); g=f/vec2(.215,.0752); o=floor(q.y); q.x+=.5*mod(o,2.);
    t=hash12(vec2(floor(q.x),o)); float mor=max(line(q.y,.075,g.y),line(q.x,.026,max(g.x,g.y)));
    if(L==0) return mix(c*(1.+(t-.5)*.42*near(g.y))*(.93+.14*big),c*.45+vec3(.17,.155,.135),mor*.62);
    return c*(1.-.13*mor)*(.95+.1*big); }
  if(L==2){ q.y=m.y/.115; g.y=f.y/.115; t=fract(q.y); // clapboard: each board shades the one below
    return c*mix(.93,(.9+.12*t)*(1.-.42*(1.-smoothstep(.0,.13+g.y,1.-t))),near(g.y)); }
  if(L==4||L==5){ // cut stone, rubble
    vec2 s=L==4?vec2(.92,.44):vec2(.44,.21); q=m/s; g=f/s; if(L==5) q+=(vec2(vnoise(m*2.3),vnoise(m*2.3+9.))-.5)*.7;
    o=floor(q.y); q.x+=.5*mod(o,2.)+hash12(vec2(o,3.))*.3; t=hash12(vec2(floor(q.x),o));
    float mor=max(line(q.y,.02,g.y),line(q.x,.01,max(g.x,g.y))); float k=L==4?.12:.42;
    return c*(1.+(t-.5)*k*near(g.y))*(1.-mor*(L==4?.34:.5))*(.94+.12*big); }
  if(L==6){ q=m/1.52; g=f/1.52; t=hash12(floor(q)); // concrete walks, scored in slabs
    return c*(1.+(t-.5)*.08*near(max(g.x,g.y)))*(1.-.3*max(line(q.x,.007,g.x),line(q.y,.007,g.y)))*(.92+.16*big); }
  if(L==7){ q=m/vec2(.2,.1); g=f/vec2(.2,.1); o=floor(q.y); q.x+=.5*mod(o,2.); t=hash12(vec2(floor(q.x),o)); // brick paving
    return c*(1.+(t-.5)*.38*near(g.y))*(1.-.36*max(line(q.y,.05,g.y),line(q.x,.025,max(g.x,g.y))))*(.92+.16*big); }
  if(L==8){ t=vnoise(m*31.)*near(max(f.x,f.y)*31.); return c*(.95+.06*t)*(.88+.24*big); } // asphalt
  if(L==9){ q=m/vec2(.27,.2); g=f/vec2(.27,.2); o=floor(q.y); q.x+=.5*mod(o,2.); t=hash12(vec2(floor(q.x),o)); // shingles and slate
    return c*(1.+(t-.5)*.3*near(g.y))*(1.-.32*max(line(q.y,.06,g.y),line(q.x,.03,max(g.x,g.y))))*(.93+.14*big); }
  if(L==10){ return c*(1.-.36*line(m.x/.42,.055,f.x/.42)+.12*line(m.x/.42+.08,.05,f.x/.42)); } // standing seam
  if(L==11||L==12){ // grass, leaf litter
    float p=max(f.x,f.y); float a=vnoise(m*1.3)*near(p*1.3),b=vnoise(m*vec2(17.,11.))*near(p*17.);
    float e=vnoise(m*.027+3.);
    if(L==11) { float d=near(p*7.)>.01?(dab(vec2(m.x*7.+m.y*2.,m.y*2.8-m.x)+2.*a).x-.5)*near(p*7.):0.; return c*(.8+.26*big+.1*a+.12*b+.24*d)*mix(vec3(1.09,1.02,.84),vec3(.92,1.,.95),e); }
    return c*(.72+.3*big+.16*a+.36*b); }
  if(L==13){ o=floor(m.y/.14); return c*(.88+.2*hash12(vec2(o,1.))*near(f.y/.14))*(1.-.4*line(m.y/.14,.04,f.y/.14)); } // boards
  if(L==14){ return c*(.86+.18*big+.18*vnoise(m*23.)*near(max(f.x,f.y)*23.)); } // gravel
  if(L==15){ return c*(.68+.5*big+.22*vnoise(m*5.)*near(max(f.x,f.y)*5.)); } // boulders
  if(L>=18&&L<=20){ // the many windows of a tall building; m counts bays across and storeys up
    q=fract(m); g=f; o=max(g.x,g.y); t=hash12(floor(m)+7.); vec3 pane=mix(vec3(.018,.026,.034),vec3(.10,.13,.16),t*t); vec2 lo,hi;
    if(L==18){ lo=vec2(.27,.24); hi=vec2(.73,.8); } else if(L==19){ lo=vec2(.02,.34); hi=vec2(.98,.84); } else { lo=vec2(.035,.06); hi=vec2(.965,.97); pane=mix(pane,c*.32,.55); }
    vec2 e=smoothstep(lo-g*.5,lo+g*.5,q)*(1.-smoothstep(hi-g*.5,hi+g*.5,q)); float w=mix(e.x*e.y,(hi.x-lo.x)*(hi.y-lo.y),clamp(o*2.-.5,0.,1.));
    if(L==18){ float sash=line(q.y*1.-.02,.018,g.y); pane=mix(pane,c*.55,sash*.0); c*=1.-.18*smoothstep(lo.y-.06,lo.y,q.y)*(1.-step(lo.y,q.y))*e.x; }
    return mix(c*(.95+.1*vnoise(m*.7)),pane,w); }
  return c*(.96+.08*big);
}
float windowOf(int L,vec2 m){ vec2 q=fract(m); return L==18?step(.27,q.x)*step(q.x,.73)*step(.24,q.y)*step(q.y,.8):L==19?step(.34,q.y)*step(q.y,.84):step(.06,q.y); }
`;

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
    .replace("#include <common>", `#include <common>\n${COMMON}\n//more`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      #ifndef PLAIN
      diffuseColor.rgb=brush(diffuseColor.rgb,vWorld,inverseTransformDirection(normal,viewMatrix));
      #endif
      if(uSnow>0.){ float up=inverseTransformDirection(normal,viewMatrix).y+(vnoise(vWorld.xz*.55)-.5)*.5*(1.-uSnow);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.83,.88)*(.95+.08*vnoise(vWorld.xz*.21)),smoothstep(.42,.78,up)*uSnow*snowKeep); }`)
    .replace("#include <lights_fragment_begin>", `float slick=gloss*uWet*(1.-uSnow); if(slick>.01){ slick*=smoothstep(.75,.95,inverseTransformDirection(normal,viewMatrix).y); diffuseColor.rgb*=1.-.54*slick; }\n${LIGHTS}`)
    .replace("#include <fog_fragment>", "")
    .replace("#include <opaque_fragment>", `if(slick>.01) outgoingLight+=shine(vWorld,inverseTransformDirection(normal,viewMatrix))*slick;\n#include <opaque_fragment>\n${FOG}`);
}

/** Leaves: dabs of light and dark, ragged edges, and a glow where the sun stands behind them. Works on any material with coloured vertices. */
export function leafy(s: Shader): void {
  s.fragmentShader = s.fragmentShader
    .replace("#include <color_fragment>", `#include <color_fragment>
      float hi=max(vColor.r,max(vColor.g,vColor.b)),leaf=smoothstep(.45,.6,(hi-min(vColor.r,min(vColor.g,vColor.b)))/max(hi,.001));
      if(leaf>.01){ vec3 p=vWorld,w=abs(inverseTransformDirection(normalize(vNormal),viewMatrix)); vec2 q=w.y>w.x&&w.y>w.z?p.xz:w.x>w.z?p.zy:p.xy; q=mat2(.8,.6,-.6,.8)*q+.35*vec2(sin(q.y*2.3),sin(q.x*2.9));
        float px=max(length(dFdx(p)),length(dFdy(p))),k=clamp(1.6-px*9.,0.,1.); vec2 a=dab(q*2.3),b=k>0.?dab(q*vec2(7.,5.2)+9.):vec2(.5); float cl=mix(.5,a.x,.45)+(b.x-.5)*.75*k; float kk=clamp(1.7-px*150.,0.,1.); if(kk>0.) cl=mix(cl,.35*cl+.65*dab(q*vec2(24.,15.)+b.x*3.).x,kk*.75);
        if(leaf>.5&&abs(dot(normalize(vNormal),normalize(vViewPosition)))<.6*k*smoothstep(.35,.9,b.x)+.12*k*step(.3,b.y)) discard;
        cl=clamp(cl,0.,1.); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*(.52+.96*cl)*mix(vec3(.84,.98,1.06),vec3(1.2,1.1,.72),smoothstep(.3,.8,cl)),leaf); }`)
    .replace("#include <emissivemap_fragment>", `{ float b=max(dot(normalize(vWorld-cameraPosition),uSunDir),0.); totalEmissiveRadiance+=diffuseColor.rgb*uFogSun*leaf*b*b*.55*(1.-uNight); }`);
}

/** The one opaque material used for streets, buildings, terrain and monuments. */
export function surfaceMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = (s) => {
    patchCommon(s);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 tint; attribute float layer; attribute vec2 rise; varying vec2 vRise;
        varying vec4 vTint; varying vec2 vMet; flat varying float vLayer;`)
      .replace("#include <uv_vertex>", `vTint=vec4(tint.rgb*tint.rgb,tint.a*tint.a); vMet=uv; vLayer=layer; vRise=rise*.01;`);
    s.fragmentShader = s.fragmentShader
      .replace("//more", `varying vec4 vTint; varying vec2 vMet,vRise; flat varying float vLayer; float nook=1.;\n${PATTERN}`)
      .replace("#include <map_fragment>", `snowKeep=vLayer>7.5&&vLayer<8.5?.3:1.; gloss=vLayer>5.5&&vLayer<8.5?(vLayer>7.5?1.:.6):0.; diffuseColor.rgb=pattern(int(vLayer+.5),vMet,vTint.rgb);
        // Less light reaches a wall down at the ground and up under the eaves.
        if(vRise.x!=0.||vRise.y!=0.){ nook=(1.-.5*exp(-max(vRise.x,0.)*1.1))*(1.-.42*exp(-max(vRise.y,0.)*1.7)*step(-.2,vRise.y)); diffuseColor.rgb*=mix(1.,nook,.4)*mix(.95,1.05,clamp(vRise.x*.1,0.,1.)); }`)
      .replace("#include <emissivemap_fragment>", `if(vLayer>17.5&&uNight>.01){ int L=int(vLayer+.5); vec2 w=fwidth(vMet); float on=step(.66,hash12(floor(vMet*vec2(L==18?1.:.34,1.))+3.));
        float a=mix(windowOf(L,vMet)*on,.12,clamp(max(w.x,w.y)*2.-.5,0.,1.)); 
        vec2 cell=floor(vMet*vec2(L==18?1.:.34,1.)),q=fract(vMet); float h=hash12(cell+11.),h2=hash12(cell+23.); // every room its own lamp: some warm, some white, some behind a blind
        vec3 lamp=mix(mix(vec3(1.,.56,.24),vec3(1.,.78,.48),h),vec3(.86,.94,1.),L==18?step(.9,h2)*.7:step(.62,h2)*.75);
        float k=mix(1.,(.45+.75*smoothstep(.1,.85,q.y))*mix(1.,.45,step(.55,h2)*step(1.-.7*h,q.y)),clamp(1.3-max(w.x,w.y)*3.,0.,1.));
        totalEmissiveRadiance+=lamp*(.16+.36*h)*k*a*uNight; }`)
      .replace("#include <aomap_fragment>", `
        reflectedLight.indirectDiffuse*=vTint.a*nook;
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*lampLight(vWorld,inverseTransformDirection(normal,viewMatrix))*mix(.5,1.,vTint.a);`);
  };
  m.customProgramCacheKey = () => "surface";
  return m;
}

/**
 * Window glass. Mirrors the sky by day and shows a small room behind the pane by intersecting a box in
 * the shader, so windows have depth without any extra geometry.
 * attribute win: x,y = position on the pane in metres from its lower left, z = pane width, w = pane height
 * attribute room: x = seed, y = kind (0 house, 1 shop, 2 never lit)
 */
export function glassMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0x0b0e10 });
  m.onBeforeCompile = (s) => {
    patchCommon(s);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 win; attribute vec2 room; varying vec4 vWin; flat varying vec2 vRoom; varying vec3 vWN;`)
      .replace("#include <uv_vertex>", `vWin=win; vRoom=room; vWN=mat3(modelMatrix)*normal;`);
    s.fragmentShader = s.fragmentShader
      .replace("//more", `
        varying vec4 vWin; flat varying vec2 vRoom; varying vec3 vWN;
        vec3 glass(){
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
          vec3 wall=mix(vec3(.55,.48,.38),mix(vec3(.42,.5,.48),vec3(.6,.55,.5),s2),s1), c=wall;
          if(t==t3.y) c=d.y>0.?vec3(.75):mix(vec3(.2,.12,.07),vec3(.25,.2,.17),s3);
          else if(t==t3.z&&shop>.5) c=wall*mix(.35,.55+.45*hash12(floor(vec2(h.x*3.,h.y*1.7))+vRoom.x),step(.1,fract(h.y*1.7)));
          c*=1.-.55*h.z/depth;
          // Curtains and blinds sit against the glass.
          float cur=0.; vec3 cc=mix(vec3(.72,.7,.64),vec3(.62,.58,.5),s2);
          if(shop<.5){
            float e=vWin.x/vWin.z; if(s3<.72&&min(e,1.-e)<mix(.14,.3,s1)) cur=.9;
            if(s2>.45&&vWin.y>vWin.w*(1.-.55*s1)) cur=.95;
          }
          vec3 hue=mix(vec3(1.,.66,.36),vec3(1.,.95,.88),hash12(vec2(vRoom.x,7.7))); float on=(.45+.75*s2)*step(mix(.55,.18,shop),hash12(vec2(vRoom.x,3.3)))*step(vRoom.y,1.5);
          vec3 lamp=mix(hue,vec3(1.,.84,.62),shop);
          vec3 inside=mix(mix(c*.1,cc*.24,cur),mix(c*(lamp*on*1.4+.006),cc*(lamp*on*.8+.02),cur),uNight);
          // Reflection: sky above, a soft dark line of rooftops below. Old panes are never quite flat.
          vec3 r=reflect(v,normalize(N+(vec3(vnoise(vWin.xy*2.+vRoom.x*9.),vnoise(vWin.xy*2.+vRoom.x*17.),.5)-.5)*.05));
          vec3 sky=mix(uFogNear,uZenith,pow(max(r.y,0.),.5));
          sky=mix(uFogNear*mix(.22,.5,uNight),sky,smoothstep(.1,.24,r.y+.09*vnoise(r.xz*5.)));
          sky+=uFogSun*pow(max(dot(r,uSunDir),0.),220.)*5.*(1.-uNight);
          float fr=.1+.9*pow(1.-max(-dot(v,N),0.),4.);
          return mix(inside,sky,fr);
        }`)
      .replace("#include <emissivemap_fragment>", `totalEmissiveRadiance+=glass();`);
  };
  m.customProgramCacheKey = () => "glass";
  return m;
}

/** Ground drawn by the same patterns, with its own choice of what lies where. */
export function groundMaterial(key: string, more: { uniforms?: Shader["uniforms"]; vertex: string; begin: string; fragment: string; map: string; glow?: string }, o: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial(o);
  m.onBeforeCompile = (s) => {
    patchCommon(s);
    Object.assign(s.uniforms, more.uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${more.vertex}`).replace("#include <uv_vertex>", more.begin);
    s.fragmentShader = s.fragmentShader
      .replace("//more", `float nook=1.;\n${PATTERN}\n${more.fragment}`)
      .replace("#include <map_fragment>", `${more.map}\n diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),diffuseColor.rgb,.86);`)
      .replace("#include <aomap_fragment>", `reflectedLight.indirectDiffuse*=nook; reflectedLight.indirectDiffuse+=diffuseColor.rgb*lampLight(vWorld,vec3(0.,1.,0.));`)
      .replace("#include <emissivemap_fragment>", more.glow ?? "");
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/** An ordinary material that still gets our fog, lamps and far shade. */
export function dressed<T extends THREE.Material>(m: T, key: string, extra?: (s: Shader) => void): T {
  m.onBeforeCompile = (s) => {
    patchCommon(s);
    s.fragmentShader = s.fragmentShader.replace("#include <aomap_fragment>", `reflectedLight.indirectDiffuse+=diffuseColor.rgb*lampLight(vWorld,vec3(0.,.6,0.))*.7;`);
    extra?.(s);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
