import * as THREE from "three";
import type { Near } from "../world/lanes";
import type { Place } from "../ui/menu";
import type { SkyState } from "../render/sun";

export type V = [number, number, number];
/** Surfaces: plaster, veined marble, a floor with its own pattern, gilding, cut stone, bronze, something that shines, the open sky, mosaic. */
export const enum Look { Plain, Marble, Floor, Gold, Stone, Bronze, Glow, Sky, Mosaic, Brick, Coffer, Flute, Script, /** stained glass, lit from outside */ Glass, /** lettering of `plates` */ Plate, /** the world seen through a doorway, as bright as the day */ Out, /** a drawing laid on the wall, fetched when a visitor comes near */ Pic, /** yellow stars on a painted ceiling */ Stars, /** a picture in its own colours */ Paint }
export interface Stop { name: string; note: string; at: [number, number]; to: [number, number]; pitch: number; y?: number }
export interface Plan {
  id: string; name: string; about: string; lat: number; lon: number; /** degrees clockwise that the building's own north is turned from true north */ turn: number;
  /** where a visitor comes out again, looking back */ out: { lat: number; lon: number; heading: number };
  /** just inside the door, in the building's own metres: east, south */ start: { x: number; z: number; to: [number, number]; /** which floor, where one lies over another */ y?: number }; exit: { x: number; z: number; r: number };
  /** round openings to the sky: middle, radius, the way they face */ open: { at: V; r: number; face: V; /** glazed so that no sunbeam falls through */ soft?: boolean }[];
  lamps: [number, number, number, number][]; /** light that has bounced about, by day and by night */ glow: [number, number]; floor: string; /** lettering around the walls, up to three lines */ words?: string[];
  /** raised or sunken floors and the stairs between them, sloping from x0 to x1 */ floors?: { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }[];
  /** the floor at a spot, where one lies over another: the highest within reach from `from` */ level?: (x: number, z: number, from: number) => number;
  /** what the floor sounds like, where it is not stone */ tread?: "wood";
  /** how far beyond the body walls keep a visitor away; less where doors are narrow */ gap?: number;
  /** Inscriptions: text laid out in columns on a panel so many metres wide and high. */ plates?: { text: string; w: number; h: number; cols?: number; /** height of a capital in metres */ size: number; /** and in pixels, for letters seen from near or very large */ px?: number; middle?: boolean }[];
  /** folder of the drawings that `pic` lays on walls */ art?: string;
  /** from how far away pictures are fetched, 21 m if not said */ view?: number;
  /** how high the eyes are where the ceiling is low */ eye?: (x: number, z: number, y: number) => number;
  stops: Stop[]; build(b: Build): void;
}

const VERT = /* glsl */ `
attribute vec3 tint; attribute vec2 look; attribute vec2 at; varying vec3 vP,vN,vT; varying vec2 vL,vA;
void main(){ vP=position; vN=normal; vT=tint; vL=look; vA=at; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const FRAG = (floor: string) => /* glsl */ `
precision highp float;
uniform vec4 uOpen[8]; uniform vec3 uFace[8]; uniform int uOpens,uLamps; uniform vec4 uLamp[16]; uniform vec3 uSky,uSun,uSunC,uWarm,uTop; uniform float uGlow; uniform sampler2D uText;
varying vec3 vP,vN,vT; varying vec2 vL,vA;
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 vein(vec3 c,vec3 p){ float far=smoothstep(40.,9.,distance(p,cameraPosition)); float a=vn(p*1.1+2.*vn(p*.7)),b=abs(vn(p*2.3+3.*vn(p*1.3))-.5); return c*(.86+.28*a)*(1.-.13*far*smoothstep(.05,.0,b)); }
float edge(float d,float px){ return smoothstep(-px,px,d); }
vec3 floorOf(vec2 m,float px,vec3 c){ ${floor} }
void main(){
  vec3 n=normalize(vN), v=cameraPosition-vP; float far=length(v); v/=max(far,.01); if(dot(n,v)<0.) n=-n;
  int L=int(vL.x+.5); vec3 c=vT; float shine=.0;
  if(L==15){ gl_FragColor=vec4(vT*(dot(uTop,vec3(.3,.59,.11))*1.5+.01),1.);
    #include <colorspace_fragment>
    return; }
  if(L==7){ gl_FragColor=vec4(vT.r<.5?uTop:mix(uTop,vec3(dot(uTop,vec3(.3,.59,.11))*1.25),.8)*1.15,1.); 
    #include <colorspace_fragment>
    return; }
  float px=max(length(dFdx(vA)),length(dFdy(vA)))*.7+.001;
  if(L==0) c*=.93+.12*vn(vP*.8);
  else if(L==1){ c=vein(c,vP); shine=.22; }
  else if(L==2){ c=floorOf(vA,px,c); shine=.3; }
  else if(L==3){ c*=.8+.4*vn(vP*3.); shine=.9; }
  else if(L==4){ vec2 q=vA/vec2(1.3,.62); q.x+=.5*mod(floor(q.y),2.); vec2 e=.5-abs(fract(q)-.5); float k=min(e.x*1.3,e.y*.62); c*=(.86+.2*h2(floor(q))+.1*vn(vP*2.))*(1.-.4*(1.-smoothstep(.008,.02+px,k))*smoothstep(.12,.02,px)); }
  else if(L==5){ c*=.8+.35*vn(vP*4.); shine=.7; }
  else if(L==8){ vec2 q=floor(vA*18.); c*=mix(.9+.35*h2(q),1.,smoothstep(.02,.08,px)); shine=.7*step(.5,h2(q+3.))+.2; }
  else if(L==9){ vec2 q=vA/vec2(.45,.06); q.x+=.5*mod(floor(q.y),2.); c*=.8+.35*mix(h2(floor(q)),.5,smoothstep(.01,.06,px)); }
  else if(L==10){ float o=smoothstep(.12,.9,px); vec2 q=abs(fract(vA/2.3)-.5)*2.; float s=max(q.x,q.y),z=length(q); vec3 g=vec3(.62,.42,.15); float w=max(px*1.4,.03); vec3 k=mix(g,c*.72,smoothstep(.3-w,.3+w,z)); k=mix(k,g*1.1,smoothstep(.6-w,.6+w,s)); k=mix(k,c*.98,smoothstep(.76-w,.76+w,s)); c=mix(k,mix(c,g,.3)*.9,o); shine=.25; }
  else if(L==11){ float q=abs(fract(vA.x/.42)-.5)*2.; c*=mix(1.02-.3*smoothstep(.75,.35,q),.88,smoothstep(.06,.25,px)); }
  else if(L==12){ c*=.85+.3*vn(vP*2.); vec2 q; float row=-1.; if(vP.y>40.){ row=0.; q=vec2(vA.x/130.,(vP.y-48.4)/2.6); } else if(vP.x>24.&&abs(vP.z)>11.){ q.y=(vP.y-27.7)/2.2; if(vP.z<0.){ row=1.; q.x=(vP.x-24.)/91.3; } else { row=2.; q.x=(115.3-vP.x)/91.3; } }
    float t=row<0.?0.:texture2D(uText,vec2(q.x,1.-(row+1.-clamp(q.y,.02,.98))/3.)).r; c=mix(c,vec3(.03,.03,.035),t); shine=.4*(1.-t); }
  else if(L==14){ bool gilt=c.g>c.r*1.3; c*=.93+.1*vn(vP*1.5); c=mix(c,gilt?vec3(.8,.58,.16):c*.3,texture2D(uText,vA).r); }
  else if(L==16){ float k=texture2D(uText,vA).r; vec3 i=c.b>c.r*1.3?vec3(.78,.55,.12):vec3(.03,.026,.026); c=mix(c*(.9+.14*vn(vP*1.3))*(.97+.05*vn(vP*9.)),i,k*.94); }
  else if(L==18) c*=texture2D(uText,vA).rgb*(.9+.14*vn(vP*1.3));
  else if(L==17){ vec2 q=vA/.19,i=floor(q),f=fract(q)-.5; float a=atan(f.x,f.y),R=length(f),w=.15+.2*pow(abs(cos(a*2.5)),5.); c=mix(c*(.85+.25*vn(vP*1.6)),vec3(.78,.55,.12),smoothstep(w+px*4.,w-px*4.,R)*.95); }
  float pane=0.; if(L==13){ pane=1.; float far2=smoothstep(.05,.3,px); vec2 q=vA/vec2(.62,.8),i=floor(q),f=fract(q)-.5; float R=length(f*vec2(1.,1.15)); vec2 s=floor(vA*7.); float a=h2(s+i*3.),k=h2(i+7.);
    vec3 blue=vec3(.05,.12,.62),red=vec3(.62,.04,.05),gold=vec3(.85,.6,.14),grn=vec3(.06,.4,.2),pale=vec3(.75,.8,.82);
    vec3 g=R<.4?(a<.4?red:a<.62?gold:a<.8?pale:grn):(a<.72?blue:a<.9?red:gold); if(k>.5) g=R<.4?(a<.5?blue:a<.7?red:a<.88?pale:gold):(a<.6?red:a<.85?blue:gold);
    vec2 e=abs(fract(vA*7.)-.5); float lead=max(smoothstep(.43-px*4.,.49,max(e.x,e.y)),smoothstep(.03+px,.0,abs(R-.4))); g*=1.-.85*lead*(1.-far2); g=mix(g,vec3(.22,.13,.36),far2*.75); c=mix(g,g*vT*1.6,.5); }
  vec3 light=vec3(0.), r=reflect(-v,n);
  for(int i=0;i<uOpens;i++){ vec3 d=uOpen[i].xyz-vP; float R=abs(uOpen[i].w),q=dot(d,d); vec3 l=d/sqrt(q); float f=max(dot(uFace[i],-l),0.)*max(dot(n,l)*.9+.1,0.)*R*R/(q+R*R);
    light+=uSky*f*2.6; light+=uSky*shine*f*.0; float hit=pow(max(dot(r,l),0.),60.); light+=uSky*shine*hit*max(dot(uFace[i],-l),0.)*R*.12;
    // The sun itself, where it falls straight through.
    float k=dot(uSun,uFace[i]); if(k<-.02&&uOpen[i].w>0.){ float t=dot(uOpen[i].xyz-vP,uFace[i])/k; vec3 e=vP+uSun*t-uOpen[i].xyz; if(t>0.) light+=uSunC*max(dot(n,uSun),0.)*(1.-smoothstep(R*.985-.02,R*1.01+.03,length(e))); } }
  for(int i=0;i<uLamps;i++){ vec3 d=uLamp[i].xyz-vP; float q=dot(d,d); vec3 l=d/sqrt(q); light+=uWarm*uLamp[i].w*(max(dot(n,l)*.75+.25,0.)/(1.+q*.035)+shine*.5*pow(max(dot(r,l),0.),40.)/(1.+q*.01)); }
  light+=(uSky*.55+uWarm*.45)*uGlow*(.8+.2*n.y+.12*n.x);
  light*=vL.y;
  if(L==6) light=vec3(1.1)+light*.3;
  if(pane>.5) light=vec3(dot(uTop,vec3(.3,.59,.11))*1.9+.012);
  vec3 col=c*light;
  col=1.-exp(-col*1.95);
  gl_FragColor=vec4(col+(h2(gl_FragCoord.xy)-.5)/200.,1.);
  #include <colorspace_fragment>
}`;

const lin = (h: string): V => { const c = new THREE.Color(`#${h}`); return [c.r, c.g, c.b]; };
const inks = new Map<string, V>();
export const ink = (h: string): V => { let c = inks.get(h); if (!c) inks.set(h, (c = lin(h))); return c; };

/** The way four corners face, also where two of them fall together. */
const facing = (a: V, b: V, c: V, d: V): V => { const p = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], q = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]; return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; };

/** Puts surfaces together in the building's own metres: x east, y up, z south, as if its front looked exactly north or east. */
export class Build {
  p: number[] = []; n: number[] = []; t: number[] = []; l: number[] = []; a: number[] = []; i: number[] = []; walls: number[] = []; posts: number[] = []; spans: number[] = []; reach: number[] = [];
  /** heights of the feet at which walls and posts now being added stop a visitor */ band: [number, number] = [-1e9, 1e9];
  /** darker in corners and deep places */ dim = 1;
  private c: number; private s: number;
  constructor(turn: number) { const a = (turn * Math.PI) / 180; this.c = Math.cos(a); this.s = Math.sin(a); }
  spin(x: number, z: number): [number, number] { return [x * this.c - z * this.s, x * this.s + z * this.c]; }
  v(p: V, n: V, c: V, look: Look, a: [number, number]): number { const [x, z] = this.spin(p[0], p[2]), [u, w] = this.spin(n[0], n[2]); this.p.push(x, p[1], z); this.n.push(u, n[1], w); this.t.push(...c); this.l.push(look, this.dim); this.a.push(...a); return this.p.length / 3 - 1; }
  /** Four corners in order; the pattern is laid by true lengths along its first two sides. */
  quad(a: V, b: V, c: V, d: V, col: string, look: Look = Look.Plain, n?: V): void {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], m: V = n ?? facing(a, b, c, d), k = Math.hypot(...m) || 1, N: V = [m[0] / k, m[1] / k, m[2] / k], I = ink(col), lu = Math.hypot(...u), lw = Math.hypot(...w);
    const flat = Math.abs(N[1]) > 0.8, q = (p: V, s: number, t: number): [number, number] => (flat ? [p[0], p[2]] : [s * lu + (Math.abs(N[0]) > 0.7 ? a[2] : a[0]), t * lw + a[1]]);
    const e = [this.v(a, N, I, look, q(a, 0, 0)), this.v(b, N, I, look, q(b, 1, 0)), this.v(c, N, I, look, q(c, 1, 1)), this.v(d, N, I, look, q(d, 0, 1))]; this.i.push(e[0], e[1], e[2], e[0], e[2], e[3]);
  }
  /** A sheet from a formula, smooth all over. */
  sheet(nu: number, nv: number, f: (u: number, v: number) => V, col: string | ((u: number, v: number) => string), look: Look = Look.Plain, scale: [number, number] = [1, 1]): void {
    const at: number[] = [], h = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v), a = f(Math.min(1, u + h), v), b = f(Math.max(0, u - h), v), c = f(u, Math.min(1, v + h)), d = f(u, Math.max(0, v - h)), X = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], Y = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], m: V = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]], k = Math.hypot(...m) || 1; at.push(this.v(p, k < 1e-9 ? [0, 1, 0] : [m[0] / k, m[1] / k, m[2] / k], ink(typeof col === "string" ? col : col(u, v)), look, [u * scale[0], v * scale[1]])); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = at[j * (nu + 1) + i], b = at[j * (nu + 1) + i + 1], c = at[(j + 1) * (nu + 1) + i + 1], d = at[(j + 1) * (nu + 1) + i]; this.i.push(a, b, c, a, c, d); }
  }
  /** A box between two corners, without a bottom. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: string, look: Look = Look.Plain, solid = false): void {
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], col, look, [0, 0, -1]); this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, look, [0, 0, 1]); this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col, look, [-1, 0, 0]); this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], col, look, [1, 0, 0]);
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], col, look, [0, 1, 0]); if (y0 > 0.05) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col, look, [0, -1, 0]);
    if (solid) { this.wall(x0, z0, x1, z0); this.wall(x1, z0, x1, z1); this.wall(x1, z1, x0, z1); this.wall(x0, z1, x0, z0); }
  }
  /** A box set along a direction: middle, half its width across, depth both ways along `n`. */
  slab(x: number, z: number, n: [number, number], half: number, y0: number, y1: number, back: number, front: number, col: string, look: Look = Look.Plain): void {
    const [nx, nz] = n, P = (s: number, d: number, y: number): V => [x - nz * s + nx * d, y, z + nx * s + nz * d];
    this.quad(P(-half, front, y0), P(half, front, y0), P(half, front, y1), P(-half, front, y1), col, look, [nx, 0, nz]);
    for (const s of [-1, 1]) this.quad(P(half * s, back, y0), P(half * s, front, y0), P(half * s, front, y1), P(half * s, back, y1), col, look, [-nz * s, 0, nx * s]);
    this.quad(P(-half, back, y1), P(half, back, y1), P(half, front, y1), P(-half, front, y1), col, look, [0, 1, 0]); if (y0 > 0.05) this.quad(P(-half, back, y0), P(half, back, y0), P(half, front, y0), P(-half, front, y0), col, look, [0, -1, 0]);
  }
  turned(x: number, z: number, rows: [number, number][], col: string, look: Look = Look.Plain, sides = 16): void {
    for (let r = 1; r < rows.length; r++) { const [r0, y0] = rows[r - 1], [r1, y1] = rows[r]; if (Math.abs(r0 - r1) + Math.abs(y0 - y1) < 1e-6) continue; this.sheet(sides, 1, (u, v) => { const a = u * Math.PI * 2, R = r0 + (r1 - r0) * v; return [x + Math.cos(a) * R, y0 + (y1 - y0) * v, z + Math.sin(a) * R]; }, col, look, [r0 * 6.28, 1]); }
  }
  /** A classical column on its base, with a leafy capital. */
  column(x: number, z: number, y0: number, y1: number, r: number, col: string, cap = "e6dcc8", solid = true, sides = 18): void {
    const h = y1 - y0, b = r * 0.95, k = Math.min(r * 2.3, h * 0.16); this.turned(x, z, [[r * 1.42, y0], [r * 1.42, y0 + b * 0.3], [r * 1.3, y0 + b * 0.55], [r * 1.12, y0 + b * 0.7], [r * 1.2, y0 + b]], cap, Look.Marble, sides);
    this.turned(x, z, [[r, y0 + b], [r, y0 + h * 0.35], [r * 0.86, y1 - k]], col, Look.Marble, sides);
    this.turned(x, z, [[r * 0.86, y1 - k], [r * 1.02, y1 - k * 0.92], [r * 0.95, y1 - k * 0.6], [r * 1.14, y1 - k * 0.55], [r * 1.02, y1 - k * 0.28], [r * 1.42, y1 - k * 0.12]], cap, Look.Plain, 12); this.box(x - r * 1.2, y1 - k * 0.12, z - r * 1.2, x + r * 1.2, y1, z + r * 1.2, cap);
    if (solid) this.post(x, z, r * 1.3);
  }
  /** Something round and lumpy: middle, half sizes, tilt in the plane across `f`. */
  lump(c: V, a: number, h: number, w: number, f: [number, number], col: string, look: Look = Look.Marble, tilt = 0, nod = 0): void {
    const ct = Math.cos(tilt), st = Math.sin(tilt), cn = Math.cos(nod), sn = Math.sin(nod);
    this.sheet(10, 6, (i, j) => { const t = i * 6.2832, e = (j - 0.5) * Math.PI, X0 = Math.cos(e) * Math.cos(t) * a, Y0 = Math.sin(e) * h, Z0 = Math.cos(e) * Math.sin(t) * w, X = X0 * ct - Y0 * st, Y1 = X0 * st + Y0 * ct, Y = Y1 * cn - Z0 * sn, Z = Y1 * sn + Z0 * cn; return [c[0] - f[1] * X + f[0] * Z, c[1] + Y, c[2] + f[0] * X + f[1] * Z]; }, col, look);
  }
  /** A standing figure in long robes, facing `f` (the middle of the building if not said). */
  statue(x: number, z: number, y: number, h: number, col = "e9e2d4", look: Look = Look.Marble, f?: [number, number]): void {
    const k = Math.hypot(x, z) || 1, d = f ?? [-x / k, -z / k], odd = Math.sin(x * 3.1 + z * 1.7) > 0 ? 1 : -1, rows: [number, number, number][] = [[0, 0.17, 0.13], [0.06, 0.16, 0.125], [0.3, 0.13, 0.1], [0.48, 0.135, 0.1], [0.58, 0.12, 0.09], [0.72, 0.155, 0.095], [0.8, 0.13, 0.08], [0.835, 0.05, 0.05], [0.87, 0.04, 0.045]];
    this.sheet(20, rows.length - 1, (u, v) => { const g = v * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(g)), t = g - i, A = rows[i], B = rows[i + 1], a = u * 6.2832, fold = 1 + (0.09 * Math.sin(a * 7 + v * 4) + 0.05 * Math.sin(a * 4 - v * 7)) * Math.max(0, 1 - v * 1.15), X = Math.cos(a) * (A[1] + (B[1] - A[1]) * t) * h * fold + odd * 0.02 * h * Math.sin(v * 3), Z = Math.sin(a) * (A[2] + (B[2] - A[2]) * t) * h * fold; return [x - d[1] * X + d[0] * Z, y + (A[0] + (B[0] - A[0]) * t) * h, z + d[0] * X + d[1] * Z]; }, col, look, [h, h]);
    const P = (a: number, b: number, c: number): V => [x - d[1] * a * h + d[0] * c * h, y + b * h, z + d[0] * a * h + d[1] * c * h]; this.lump(P(0, 0.925, 0.012), 0.052 * h, 0.075 * h, 0.062 * h, d, col, look);
    this.lump(P(odd * 0.165, 0.66, 0.02), 0.042 * h, 0.13 * h, 0.05 * h, d, col, look, odd * 0.12); this.lump(P(odd * 0.13, 0.57, 0.12), 0.036 * h, 0.04 * h, 0.11 * h, d, col, look); // one arm bent before the chest, the other lifted
    this.lump(P(-odd * 0.185, 0.72, 0.03), 0.04 * h, 0.1 * h, 0.045 * h, d, col, look, -odd * 0.7); this.lump(P(-odd * 0.255, 0.78, 0.08), 0.03 * h, 0.1 * h, 0.035 * h, d, col, look, -odd * 0.15);
    this.sheet(8, 1, (u, v) => { const a = -0.17 + 0.3 * u, b = 0.74 - 0.42 * u; return P(odd * a, b + (v - 0.5) * (0.07 + 0.1 * u), 0.1 + 0.02 * Math.sin(v * 9 + u * 5)); }, col, look); // a fold of cloak across
  }
  /** where each inscription lies on the sheet of letters: left, foot, right, top */ rects: [number, number, number, number][] = [];
  /** An inscription on a panel: lower left, lower right, upper right, upper left as read. */
  plate(k: number, a: V, b: V, c: V, d: V, col: string): void {
    const [u0, v0, u1, v1] = this.rects[k], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n: V = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n), N: V = [n[0] / l, n[1] / l, n[2] / l], I = ink(col);
    const e = [this.v(a, N, I, Look.Plate, [u0, v0]), this.v(b, N, I, Look.Plate, [u1, v0]), this.v(c, N, I, Look.Plate, [u1, v1]), this.v(d, N, I, Look.Plate, [u0, v1])]; this.i.push(e[0], e[1], e[2], e[0], e[2], e[3]);
  }
  /** drawings by file, each with its own corners */ pics = new Map<string, { p: number[]; n: number[]; t: number[]; l: number[]; a: number[]; i: number[] }>();
  /** Part of a drawing on a wall (or of a picture in its own colours, if the name ends in c): lower left, lower right, upper right, upper left as seen, and the piece of the drawing that fills it: left, foot, right, top from 0 to 1. */
  pic(file: string, a: V, b: V, c: V, d: V, col: string, [u0, v0, u1, v1]: [number, number, number, number] = [0, 0, 1, 1], uv?: [number, number][]): void {
    let g = this.pics.get(file); if (!g) this.pics.set(file, (g = { p: [], n: [], t: [], l: [], a: [], i: [] })); const k = this.p.length, n = facing(a, b, c, d), m = Math.hypot(...n) || 1, N: V = [n[0] / m, n[1] / m, n[2] / m], I = ink(col), at = g.p.length / 3, e = uv ?? [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    [a, b, c, d].forEach((q, j) => this.v(q, N, I, file.endsWith("c") ? Look.Paint : Look.Pic, e[j] as [number, number])); g.p.push(...this.p.splice(k)); g.n.push(...this.n.splice(k)); g.t.push(...this.t.splice(k)); g.l.push(...this.l.splice((k / 3) * 2)); g.a.push(...this.a.splice((k / 3) * 2)); g.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  wall(x0: number, z0: number, x1: number, z1: number): void { this.walls.push(...this.spin(x0, z0), ...this.spin(x1, z1)); this.spans.push(...this.band); }
  post(x: number, z: number, r: number): void { this.posts.push(...this.spin(x, z), r); this.reach.push(...this.band); }
}

/** Three lines of capitals, each spread over the full width. */
function letters(lines: string[]): THREE.Texture {
  const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = 4096; c.height = 288; g.fillStyle = "#000"; g.fillRect(0, 0, 4096, 288); g.fillStyle = "#fff"; g.font = "600 78px Georgia, 'Times New Roman', serif"; g.textBaseline = "alphabetic";
  lines.forEach((l, i) => { const w = [...l].reduce((s, ch) => s + g.measureText(ch).width, 0), gap = (4096 - w) / l.length; let x = gap / 2; for (const ch of l) { g.fillText(ch, x, i * 96 + 76); x += g.measureText(ch).width + gap; } });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

/** All inscriptions of a building on one sheet, each as sharp as its letters need. */
function sheet(plates: NonNullable<Plan["plates"]>): [THREE.Texture, [number, number, number, number][]] {
  const W = 2048, at: [number, number, number][] = []; let y = 0;
  for (const p of plates) { const k = Math.min(W / p.w, (p.px ?? 26) / p.size); at.push([k, y, Math.ceil(p.h * k)]); y += Math.ceil(p.h * k) + 8; }
  const H = Math.min(4096, 2 ** Math.ceil(Math.log2(Math.max(64, y)))), c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = W; c.height = H; g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.fillStyle = "#fff"; g.textBaseline = "alphabetic";
  const rects = plates.map((p, i): [number, number, number, number] => {
    const [k, top, h] = at[i], cols = p.cols ?? 1, gap = p.size * 3 * k, w = (p.w * k - gap * (cols + 1)) / cols, line = p.size * 1.62 * k; g.font = `600 ${p.size * k * 1.42}px Georgia, 'Times New Roman', serif`;
    const rows: string[] = []; for (const para of p.text.split("\n")) { let l = ""; for (const word of para.split(" ")) { const t = l ? `${l} ${word}` : word; if (g.measureText(t).width > w && l) { rows.push(l); l = word; } else l = t; } rows.push(l); }
    const per = Math.ceil(rows.length / cols), y0 = top + (h - per * line) / 2 + line * 0.82;
    rows.forEach((l, n) => { const q = Math.floor(n / per), x = gap + q * (w + gap); g.fillText(l, p.middle ? x + (w - g.measureText(l).width) / 2 : x, y0 + (n % per) * line); });
    return [0, 1 - (top + h) / H, (p.w * k) / W, 1 - top / H];
  });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return [t, rects];
}

/** The inside of one building. It keeps a visitor within its walls and is lit by the real sky through its openings. */
export class Hall {
  readonly scene = new THREE.Scene(); readonly lat: number; readonly lon: number; private b: Build; private mesh!: THREE.Mesh; private mat: THREE.ShaderMaterial;
  constructor(readonly plan: Plan) {
    this.lat = plan.lat; this.lon = plan.lon; this.b = new Build(plan.turn);
    let words: THREE.Texture | null = plan.words ? letters(plan.words) : null; if (plan.plates) [words, this.b.rects] = sheet(plan.plates);
    const pad = <T,>(l: T[], n: number, z: T) => [...l, ...Array.from({ length: n - l.length }, () => z)], b = this.b;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG(plan.floor), side: THREE.DoubleSide, uniforms: {
      uOpen: { value: pad(plan.open.map((o) => { const [x, z] = b.spin(o.at[0], o.at[2]); return new THREE.Vector4(x, o.at[1], z, o.soft ? -o.r : o.r); }), 8, new THREE.Vector4()) }, uFace: { value: pad(plan.open.map((o) => { const [x, z] = b.spin(o.face[0], o.face[2]); return new THREE.Vector3(x, o.face[1], z).normalize(); }), 8, new THREE.Vector3(0, -1, 0)) },
      uLamp: { value: pad(plan.lamps.map((l) => { const [x, z] = b.spin(l[0], l[2]); return new THREE.Vector4(x, l[1], z, l[3]); }), 16, new THREE.Vector4()) }, uOpens: { value: plan.open.length }, uLamps: { value: plan.lamps.length },
      uSky: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uWarm: { value: new THREE.Color() }, uTop: { value: new THREE.Color() }, uGlow: { value: 0.3 }, uText: { value: words } } });
  }
  async build(progress: (f: number) => void): Promise<void> {
    progress(0.2); await new Promise((r) => setTimeout(r, 0));
    const b = this.b, g = new THREE.BufferGeometry(); this.plan.build(b); progress(0.8);
    const fill = (g: THREE.BufferGeometry, b: { p: number[]; n: number[]; t: number[]; l: number[]; a: number[]; i: number[] }) => { g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(Int8Array.from(b.n, (v) => v * 127), 3, true)); g.setAttribute("tint", new THREE.Float32BufferAttribute(b.t, 3)); g.setAttribute("look", new THREE.Float32BufferAttribute(b.l, 2)); g.setAttribute("at", new THREE.Float32BufferAttribute(b.a, 2)); g.setIndex(b.i); return g; };
    this.mesh = new THREE.Mesh(fill(g, b), this.mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    for (const [file, q] of b.pics) { const mat = this.mat.clone(); mat.uniforms = { ...this.mat.uniforms, uText: { value: this.blank } }; const mesh = new THREE.Mesh(fill(new THREE.BufferGeometry(), q), mat); mesh.geometry.computeBoundingBox(); this.scene.add(mesh); this.art.push({ file, mesh, box: mesh.geometry.boundingBox!, tex: null, busy: false }); }
    b.pics.clear();
    b.p = b.n = b.t = b.l = b.a = b.i = [];
  }
  private art: { file: string; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; box: THREE.Box3; tex: THREE.Texture | null; busy: boolean }[] = []; private blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); private gone = false;
  /** Fetches the drawings around a visitor, nearest first, and lets go of those left far behind. */
  update(x: number, z: number, y = this.heightAt(x, z)): void {
    if (!this.art.length) return; const at = new THREE.Vector3(x, y + 1.5, z), far = this.art.map((a) => ({ a, d: a.file.startsWith("far-") ? 1 : a.box.distanceToPoint(at) })).sort((p, q) => p.d - q.d); let busy = this.art.filter((a) => a.busy).length;
    for (const { a, d } of far) {
      const near = this.plan.view ?? 21; if (d > near + 13 && a.tex) { a.mesh.material.uniforms.uText.value = this.blank; a.tex.dispose(); a.tex = null; }
      if (d > near || a.tex || a.busy || busy > 5) continue; a.busy = true; busy++;
      new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}data/relief/${this.plan.art}/${a.file}.webp`).then((t) => { if (this.gone) return t.dispose(); if (a.file.endsWith("c")) t.colorSpace = THREE.SRGBColorSpace; else t.format = THREE.RedFormat; t.anisotropy = 8; a.tex = t; a.mesh.material.uniforms.uText.value = t; }, () => { /* the wall stays bare until the next try */ }).finally(() => { a.busy = false; });
    }
  }
  setSky(elevation: number, zenith: THREE.Color, horizon: THREE.Color, state: SkyState, sun: THREE.Color, power: number): void {
    const u = this.mat.uniforms, day = Math.max(0, Math.min(1, (elevation + 5) / 17)), sky = zenith.clone().lerp(horizon, 0.45), l = sky.r * 0.3 + sky.g * 0.59 + sky.b * 0.11;
    this.scene.background = new THREE.Color("#8d8271").multiplyScalar(0.12 + 0.5 * day); // what shows through hairline seams
    u.uTop.value.copy(sky).multiplyScalar(0.95);
    u.uSky.value.copy(sky).lerp(new THREE.Color(l, l, l), 0.6).multiplyScalar((1.25 * day) / Math.max(0.2, l) * (0.72 + 0.28 * Math.min(1, power / 3)) + 0.02);
    u.uSun.value.copy(state.sun); u.uSunC.value.copy(sun).multiplyScalar(elevation > 0 ? power * 0.85 : 0);
    u.uWarm.value.set("#ffd2a0").multiplyScalar(0.55 + 0.45 * (1 - day)); u.uGlow.value = this.plan.glow[1] + (this.plan.glow[0] - this.plan.glow[1]) * day;
  }
  heightAt(x: number, z: number, from = 1e6): number {
    if (!this.plan.floors && !this.plan.level) return 0; const a = (-this.plan.turn * Math.PI) / 180, X = x * Math.cos(a) - z * Math.sin(a), Z = x * Math.sin(a) + z * Math.cos(a);
    if (this.plan.level) return this.plan.level(X, Z, from);
    for (const f of this.plan.floors!) if (X >= f.x0 && X <= f.x1 && Z >= f.z0 && Z <= f.z1) return f.y0 + ((f.y1 - f.y0) * (X - f.x0)) / (f.x1 - f.x0);
    return 0;
  }
  /** How high the eyes are, less where a visitor has to stoop. */
  eyeAt(x: number, z: number, y: number): number { if (!this.plan.eye) return 1e3; const a = (-this.plan.turn * Math.PI) / 180; return this.plan.eye(x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a), y); }
  resolve(p: { x: number; z: number }, radius: number, y = 0): void {
    const w = this.b.walls, o = this.b.posts, sp = this.b.spans, re = this.b.reach;
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < w.length; i += 4) { if (y < sp[i / 2] || y > sp[i / 2 + 1]) continue; const dx = w[i + 2] - w[i], dz = w[i + 3] - w[i + 1], t = Math.max(0, Math.min(1, ((p.x - w[i]) * dx + (p.z - w[i + 1]) * dz) / (dx * dx + dz * dz || 1))), ex = p.x - w[i] - dx * t, ez = p.z - w[i + 1] - dz * t, d = Math.hypot(ex, ez), r = radius + (this.plan.gap ?? 0.12); if (d < r && d > 1e-6) { p.x += (ex / d) * (r - d); p.z += (ez / d) * (r - d); } }
      for (let i = 0; i < o.length; i += 3) { if (y < re[(i / 3) * 2] || y > re[(i / 3) * 2 + 1]) continue; const ex = p.x - o[i], ez = p.z - o[i + 1], d = Math.hypot(ex, ez), r = radius + o[i + 2]; if (d < r && d > 1e-6) { p.x += (ex / d) * (r - d); p.z += (ez / d) * (r - d); } }
    }
  }
  spot(x: number, z: number): { x: number; z: number } { const [a, b] = this.b.spin(x, z); return { x: a, z: b }; }
  latLon(x: number, z: number): [number, number] { return [this.lat - z / 111132, this.lon + x / (111320 * Math.cos((this.lat * Math.PI) / 180))]; }
  local(lat: number, lon: number): { x: number; z: number } { return { x: (lon - this.lon) * 111320 * Math.cos((this.lat * Math.PI) / 180), z: (this.lat - lat) * 111132 }; }
  places(): (Place & { y: number })[] { return this.plan.stops.map((s, i) => { const a = this.spot(...s.at), b = this.spot(...s.to); return { id: `hall-${this.plan.id}-${i}`, name: s.name, note: s.note, x: a.x, z: a.z, y: this.heightAt(a.x, a.z, s.y === undefined ? 1e6 : s.y + 0.2), heading: (Math.atan2(b.x - a.x, -(b.z - a.z)) * 180) / Math.PI, pitch: s.pitch }; }); }
  street(): Near | null { return null; }
  lane(): null { return null; }
  settle(): void { /* all of it is there at once */ }
  setDate(): void { /* the sky tells the hour */ }
  forget(): void { /* nothing to forget */ }
  dispose(): void { this.gone = true; for (const a of this.art) { a.mesh.geometry.dispose(); a.tex?.dispose(); a.mesh.material.dispose(); } this.blank.dispose(); this.mesh?.geometry.dispose(); (this.mat.uniforms.uText.value as THREE.Texture | null)?.dispose(); this.mat.dispose(); }
}
