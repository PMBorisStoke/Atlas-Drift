import * as THREE from "three";
import { groundMaterial } from "../render/materials";

const tex = (d: Uint8Array, n: number, mips: boolean) => {
  const t = new THREE.DataTexture(d as unknown as Uint8Array<ArrayBuffer>, n, n, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = mips;
  t.anisotropy = mips ? 4 : 1;
  t.needsUpdate = true;
  return t;
};

/** How closed in the ground is by walls and trees. */
const shadeMap = (d: Uint8Array) => { const n = Math.sqrt(d.length), t = new THREE.DataTexture(d as unknown as Uint8Array<ArrayBuffer>, n, n, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };

/** Everything that is not street: kerb, sidewalk, footpath, lawn, paving, bare soil or water, sorted per pixel. */
export function soil(cover: Uint8Array, tint: Uint8Array, size: number, beds = false, near?: Uint8Array, from = 0): { mat: THREE.Material; free: () => void } {
  const c = tex(cover, Math.sqrt(cover.length / 4), true), t = tex(tint, Math.sqrt(tint.length / 4), false), o = shadeMap(near ?? new Uint8Array(1));
  const mat = groundMaterial("us-soil", {
    uniforms: { uCover: { value: c }, uTint: { value: t }, uNear: { value: o }, uSize: { value: size }, uBeds: { value: beds ? 1 : 0 }, uRip: { value: new THREE.Vector2(-Math.sin((from * Math.PI) / 180), Math.cos((from * Math.PI) / 180)) } },
    vertex: "attribute vec4 a; varying vec4 vA; varying vec2 vP;",
    begin: "vA=a; vP=position.xz;",
    fragment: /* glsl */ `
varying vec4 vA; varying vec2 vP; uniform sampler2D uCover,uTint,uNear; uniform float uSize,uBeds; uniform vec2 uWind,uRip; float wet,fall;
// Open sand: ripples across the wind that built the dune, and on a windy day streamers of grains running low over it.
vec3 dune(vec2 m,vec3 land,vec3 N,float px){
  float q=dot(m,uRip)+.5*vnoise(m*.8)+1.6*vnoise(m*.17),a=q/.12,b=q/.9+.7*vnoise(m*.5),even=smoothstep(.86,.93,N.y),lit=dot(uSunDir.xz,uRip);
  float r=cos(6.283*a+.7*sin(6.283*a))*near(px/.12)*.62*(.25+.9*smoothstep(.25,.7,vnoise(m*.31+5.)))+cos(6.283*b+.6*sin(6.283*b))*near(px/.9)*.16*(.4+vnoise(m*.06));
  vec3 c=land*(.93+.13*vnoise(m*.035)+.05*vnoise(m*.6))*(1.-r*even*(.03*sign(lit)+.2*lit));
  float w=length(uWind),k=clamp((w-4.5)/6.,0.,1.)*(1.-uWet);
  if(k>0.){ vec2 d=uWind/w,e=vec2(dot(m,d)-uTime*w*.7,dot(m,vec2(-d.y,d.x))); e.y+=1.4*vnoise(vec2(e.x*.07,e.y*.25)); float s=smoothstep(.46,.78,vnoise(e*vec2(.13,1.7))*.62+vnoise(e*vec2(.35,4.)+9.)*.38)*smoothstep(.25,.65,vnoise(e*vec2(.03,.05)+3.)); c=mix(c,land*1.38+.05,s*k*.8*near(px*.4)); }
  return c; }
vec3 crag1(vec3 p,float s,vec3 land,float px){
  float lump=vnoise(vec2(s*.05,p.y*.05)),k,b;
  s+=9.*vnoise(vec2(p.y*.045,s*.03)); if(uBeds>.5){ b=p.y+5.*vnoise(p.xz*.012)+1.6*vnoise(vec2(s*.07,p.y*.05)); k=.74+.34*vnoise(vec2(b*.11,3.))+.22*vnoise(vec2(b*.62,s*.006))+(vnoise(vec2(b*2.7,s*.05))-.5)*.3*near(px*2.7); k*=1.-.16*smoothstep(.62,.9,vnoise(vec2(s*.11,p.y*.012+9.)));
    return land*k*mix(vec3(1.05,.98,.93),vec3(.97,1.,1.04),vnoise(vec2(b*.07,17.))); }
  b=s+4.*vnoise(p.xy*.03); k=.76+.28*lump+.24*vnoise(vec2(b*.12,p.y*.02))+(vnoise(vec2(b*.7,p.y*.11))-.5)*.34*near(px*.7)+(vnoise(vec2(s*2.3,p.y*1.7))-.5)*.2*near(px*2.3);
  return land*k; }
vec3 crag(vec3 p,vec3 n,vec3 land,float px){ float t=smoothstep(.35,.65,abs(n.x)/(abs(n.x)+abs(n.z)+1e-4)); return mix(crag1(p,p.x,land,px),crag1(p,p.z+31.,land,px),t); }
vec3 lay(int k,vec2 m,vec3 land){
  if(k==0) return pattern(11,m,land*vec3(1.2,1.34,.84));
  if(k==1) return pattern(8,m,vec3(.155,.153,.150));
  if(k==2) return pattern(8,m,vec3(.35,.335,.30))*(1.-.16*line(m.x/3.05,.006,PF.x/3.05))*(1.-.16*line(m.y/3.05,.006,PF.y/3.05));
  if(k==3) return pattern(14,m,land*1.08+vec3(.02,.012,.0))*(.84+.2*vnoise(m*.07)+.1*vnoise(m*.45));
  return vec3(.028,.052,.056);
}`,
    map: /* glsl */ `{
      vec2 m=vP; PF=fwidth(m)+1e-5; gloss=0.; vec3 N=normalize((vec4(vNormal,0.)*viewMatrix).xyz); if(N.y<0.) N=-N; float cliff=smoothstep(.8,.62,N.y); fall=0.; float px=max(length(dFdx(m)),length(dFdy(m)));
      vec2 uv=vP/uSize; vec4 c=texture2D(uCover,uv); if(vA.y<0.) c=vec4(0.,0.,0.,1.); else if(c.r>.5&&c.a>.5) discard; float n=32.; vec3 land=texture2D(uTint,(uv*n+1.)/(n+2.)).rgb; land=pow(land,vec3(2.2))*1.12; float sand=texture2D(uTint,(uv*n+1.)/(n+2.)).a; cliff*=1.-sand; if(uBeds>.5) land=max(vec3(0.),mix(vec3(dot(land,vec3(.3,.59,.11))),land,1.4)*vec3(1.05,.98,.93));
      float w[5]; w[1]=c.r; w[2]=c.g; w[3]=c.b; w[4]=c.a; w[0]=max(0.,1.-c.r-c.g-c.b-c.a);
      float top=0.; for(int k=0;k<5;k++) top=max(top,w[k]);
      float soft=clamp(px*1.1,.05,1.),sum=0.; vec3 col=vec3(0.); wet=0.;
      for(int k=0;k<5;k++){ float s=clamp((w[k]-top)/soft+1.,0.,1.)*min(1.,w[k]*9.); if(s>.01){ vec3 l=k==3&&sand>.01?mix(sand<.99?lay(3,m,land):land,dune(vWorld.xz,land,N,px),sand):lay(k,m,land); col+=l*s; sum+=s; if(k==4) wet=s; } }
      col/=sum; wet/=sum;
      if(vA.y<-1.5) col=vec3(.045,.30,.36)*(.86+.28*vnoise(vP*1.3+vec2(uTime*.25,-uTime*.2)));
      if(cliff>0.) col=mix(col,crag(vWorld,N,land,px),cliff*(1.-wet));
      // Water on a steep face is a fall: white, and streaming down.
      fall=wet*smoothstep(.93,.74,N.y);
      if(fall>0.){ float s=mix(vWorld.x,vWorld.z,step(abs(N.z),abs(N.x))); col=mix(col,vec3(.78,.83,.86)*(.74+.34*vnoise(vec2(s*2.1,vWorld.y*.22+uTime*2.4))),fall); }
      float e=vA.x,aa=px*.7+.004;
      if(vA.z>.5){
        if(vA.w>-.6){ float g=vA.w>8.?0.:max(vA.w,0.),a0=.17+g,a1=a0+(vA.w>8.?5.:1.55); float s=smoothstep(a0-aa,a0+aa,e)*(1.-smoothstep(a1-aa,a1+aa,e));
          col=mix(col,lay(2,m,land)*(1.-.22*line((e-a0)/1.55,.008,px/1.55)),s*step(-.5,vA.w)); gloss=s; }
        float s=1.-smoothstep(.16-aa,.16+aa,e); gloss=max(gloss,s); col=mix(col,pattern(16,m,vec3(.38,.365,.335)),s);
      } else if(vA.z<.5){ float s=1.-smoothstep(.3,1.3,e+(vnoise(m*1.7)-.5)*.8); col=mix(col,pattern(14,m,land*.55+vec3(.12,.11,.095)),s*.85); }
      gloss=min(1.,.6*gloss+w[1]+.6*w[2])*(1.-wet); snowKeep=1.-wet; float close=texture2D(uNear,uv).r*(1.-wet); nook=1.-.5*close; diffuseColor.rgb=col*(1.-.12*close); }`,
    glow: /* glsl */ `wet*=1.-fall; if(wet>.01){ vec3 v=normalize(vWorld-cameraPosition); vec2 q=vWorld.xz; float k=exp(-distance(vWorld,cameraPosition)*.01);
      float blow=length(uWind); vec2 d=uWind/max(blow,.1),a=q-uWind*uTime*.12,b=q*.55+d.yx*vec2(1.,-1.)*uTime*.16-uWind*uTime*.05; float high=(.05+.014*blow)*k,fine=(.03+.012*blow)*exp(-distance(vWorld,cameraPosition)*.05);
      vec3 nn=normalize(vec3((vnoise(a*.9)+vnoise(b)-1.)*high+(vnoise(a*3.7)-.5)*fine,1.,(vnoise(a*.9+31.)+vnoise(b+17.)-1.)*high+(vnoise(a*3.7+9.)-.5)*fine)); vec3 r=reflect(v,nn); r.y=abs(r.y);
      vec3 sky=mix(uFogNear,uZenith,pow(r.y,.5))+uFogSun*pow(max(dot(r,uSunDir),0.),180.)*3.*(1.-uNight);
      totalEmissiveRadiance+=sky*wet*(.06+.94*pow(1.-max(-v.y,0.),4.)); }`,
  });
  return { mat, free: () => { c.dispose(); t.dispose(); o.dispose(); mat.dispose(); } };
}

/** Asphalt, a little darker where wheels run, with a concrete gutter on kerbed streets; gravel where unpaved. */
export const road = groundMaterial("us-road", {
  vertex: "attribute vec4 a; varying vec4 vA; varying vec2 vP;", begin: "vA=a; vP=(modelMatrix*vec4(position,1.)).xz;",
  fragment: "varying vec4 vA; varying vec2 vP;",
  map: /* glsl */ `{ gloss=vA.y>.5?.25:1.; snowKeep=vA.y>.5?.8:.3; vec2 m=vP; float px=max(length(dFdx(m)),length(dFdy(m))); float big=vnoise(m*.045);
    vec3 col=pattern(8,m,mix(vec3(.128,.128,.130),vec3(.195,.190,.182),big));
col*=.96+.07*vnoise(m*.35);
    if(vA.w>.5) col=mix(col,pattern(8,m,vec3(.31,.30,.275)),smoothstep(-.5-px,-.46+px,vA.x));
    if(vA.y>.5) col=pattern(14,m,vec3(.36,.30,.225));
    diffuseColor.rgb=col; }`,
});

export const paint = groundMaterial("us-paint", {
  vertex: "attribute vec4 a; varying vec4 vA;", begin: "vA=a;", fragment: "varying vec4 vA;",
  map: `gloss=.8; snowKeep=.4; diffuseColor.rgb=vA.x>3.5?pattern(14,vWorld.xz,vA.yzw):vA.x>2.5?pattern(14,vWorld.xz,vec3(.30,.255,.19)):vA.x>1.5?pattern(16,vWorld.xz,vec3(.33,.315,.28)):mix(vec3(.62,.62,.60),vec3(.62,.42,.055),vA.x)*(.78+.3*vnoise(vWorld.xz*6.));`,
}, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });

export const deck = groundMaterial("us-deck", {
  vertex: "attribute vec4 a; varying vec4 vA; varying vec2 vP;", begin: "vA=a; vP=(modelMatrix*vec4(position,1.)).xz;", fragment: `varying vec4 vA; varying vec2 vP;
  // Glass walls: a storey every 4 m with a darker band at each floor, a slim post every 1.5 m, panes that differ a little, and sky in them at a slant.
  // A tiled roof: round cover tiles in rows down the slope, every row in lengths, with shade between.
  float tiles(vec3 p,vec3 n,vec2 t){ float u=dot(p.xz,t)/.34,v=p.y/max(.25,sqrt(1.-n.y*n.y))/.42,a=fwidth(u),b=fwidth(v); float near=1.-smoothstep(.35,1.1,a); float r=abs(fract(u)-.5)*2.; float k=mix(.82,.58+.62*(1.-r*r),near); return k*(1.-.16*near*(1.-smoothstep(.3,.9,b))*smoothstep(.82,.98,fract(v)))*(.93+.14*vnoise(vec2(floor(u)*1.7,v*.3))); }
  vec3 curtainWall(vec2 m,vec3 c,vec3 eye,vec3 n){ vec2 w=fwidth(m)+1e-5, q=m/vec2(1.5,4.), id=floor(q); float r=fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5453);
    float near=1.-smoothstep(.25,.9,w.x/1.5); float f=fract(q.y), a=w.y/4.; float band=smoothstep(-a,a,f)*(1.-smoothstep(.22-a,.22+a,f)); band=mix(.22,band,1.-smoothstep(.3,.9,a));
    float slant=pow(1.-min(1.,abs(dot(eye,n))),2.); vec3 pane=mix(c*(.62+.22*mix(.5,r,near)),vec3(.52,.66,.82)*.8,.12+.5*slant);
    pane=mix(pane,c*.95+.04,band*.75); return mix(pane,c*1.15+.08,near*.7*line(q.x,.045,w.x/1.5)); }`,
  map: `gloss=.9; vec3 fn=normalize(cross(dFdx(vWorld),dFdy(vWorld))+1e-9); vec2 ft=normalize(vec2(-fn.z,fn.x)+1e-5);
    diffuseColor.rgb=vA.x>6.5?vA.yzw*tiles(vWorld,fn,ft):vA.x>5.5?(abs(fn.y)<.8?curtainWall(vec2(dot(vWorld.xz,ft),vWorld.y),vA.yzw,normalize(vWorld-cameraPosition),fn):vA.yzw):vA.x>4.5?pattern(0,vec2(dot(vWorld.xz,ft),vWorld.y),vA.yzw):vA.x>3.5?pattern(6,vP,vA.yzw)*(1.-.45*line((abs(ft.x)>abs(ft.y)?vWorld.x:vWorld.z)/.145,.05,fwidth(abs(ft.x)>abs(ft.y)?vWorld.x:vWorld.z)/.145)):vA.x>2.5&&abs(fn.y)<.8?pattern(4,vec2(dot(vWorld.xz,ft),vWorld.y),vA.yzw):vA.x>1.5?vA.yzw*(.9+.1*pattern(16,vP+vWorld.y*vec2(.62,-.86),vec3(1.)).r):vA.x<.5?pattern(8,vP,vec3(.19,.187,.18)):pattern(16,vP,vec3(.44,.425,.39));`,
}, { side: THREE.DoubleSide });

const reliefs = new Map<string, THREE.Material>();
/** A drawing cut into stone: old line drawings of the real carvings, kept as how deep each point is cut. Laid thinly over the wall or column that bears it. */
export function relief(name: string): THREE.Material {
  const had = reliefs.get(name); if (had) return had;
  const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}data/relief/${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace;
  const m = groundMaterial("us-relief", {
    uniforms: { uCut: { value: t } }, vertex: "attribute vec4 a; varying vec4 vA;", begin: "vA=a;", fragment: "varying vec4 vA; uniform sampler2D uCut;",
    map: `vec2 px=1./vec2(textureSize(uCut,0)); float far=length(fwidth(vA.xy)/px)*.7,near=mix(1.,.62,clamp(far*.12-.1,0.,1.)); float c=min(1.,texture2D(uCut,vA.xy).r*clamp(far*.62,1.,2.6)),lip=clamp(texture2D(uCut,vA.xy+px*vec2(-1.3,-1.6)).r-c,0.,1.); diffuseColor.rgb=c>lip*.5?vec3(.09,.066,.045):vec3(.86,.78,.64); diffuseColor.a=max(c*.8,lip*.34)*near*vA.z;`,
  }, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => `us-relief-${name}`; reliefs.set(name, m); return m;
}
