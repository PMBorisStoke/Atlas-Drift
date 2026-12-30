import * as THREE from "three";
import type { Near } from "../world/lanes";
import type { Place } from "../ui/menu";
import { HEIGHTS, MOUTH, NAMED, PITS, place, POOLS, STOPS } from "./plan";
import { noise, Shape, type On } from "./shape";

type V = [number, number, number];
/** What a surface is made of: bare rock, dripstone, paving, steel, water, painted wall. */
const enum Kind { Rock, Drip, Path, Steel, Water, Paint, Lit }
interface Lamp { x: number; y: number; z: number; power: number; reach: number; rgb: V }
interface Built { p: number[]; n: number[]; l: number[]; k: number[]; i: number[] }

const HALF = 1.05, CHUNK = 34, BIN = 20;
const WARM: V = [1, 0.72, 0.4], WHITE: V = [1, 0.88, 0.68], COOL: V = [0.72, 0.9, 1];

/** Where the cave is richly decorated: map x, map y, radius in metres, how much. */
const RICH: [number, number, number, number][] = [[1460, 1300, 30, 0.55], [1466, 1490, 16, 1], [1355, 1545, 16, 0.9], [1890, 1440, 24, 1], [1740, 1190, 34, 0.85], [1480, 1800, 30, 0.6], [1760, 1590, 34, 0.55], [1150, 1720, 24, 0.7], [900, 1760, 34, 0.45], [600, 1500, 26, 0.6], [1300, 1920, 20, 0.6], [1580, 1190, 18, 0.7], [1150, 1840, 22, 0.5], [2250, 470, 45, 0.3], [1850, 330, 26, 0.4], [1640, 620, 24, 0.12], [450, 2150, 20, 0.3], [960, 1960, 22, 0.5]];

let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

const VERT = /* glsl */ `
attribute vec4 lit; attribute float kind;
varying vec4 vLit; varying float vKind; varying vec3 vP; varying vec3 vN;
void main(){ vLit=lit*lit*2.6; vKind=kind; vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uDay; uniform vec2 uIron; uniform float uTime;
varying vec4 vLit; varying float vKind; varying vec3 vP; varying vec3 vN;
float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){
  vec3 n=normalize(vN), eye=cameraPosition-vP; float far=length(eye); eye/=max(far,.01);
  float steep=1.-abs(n.y), big=vn(vP*.13), mid=vn(vP*.9), fine=mix(vn(vP*7.),.5,smoothstep(10.,30.,far));
  float shine=0.; vec3 c;
  if(vKind<1.5){
// Limestone, with flowstone running down it in tiers of fringed curtains.
    float drip=step(.5,vKind), side=smoothstep(.25,.7,steep);
    float run=vn(vec3(vP.x*4.6,vP.y*.5,vP.z*4.6)), t=vP.y*(.42+drip*.5)+1.7*vn(vP*vec3(.45,.12,.45))+(.5+drip*.9)*vn(vP*vec3(1.7,.2,1.7)), tier=t-floor(t);
    float coat=max(drip,smoothstep(.40,.62,big+.2*(mid-.5)+steep*.10));
    c=mix(vec3(.42,.36,.29),vec3(.74,.62,.47),coat);
    c=mix(c,vec3(.86,.78,.66),drip*.5*smoothstep(.35,.7,mid));
    c=mix(c,vec3(.60,.38,.20),.55*smoothstep(.58,.85,vn(vP*.31+7.)));
    // tier runs from the foot of a curtain up to its lip
    float fringe=mix(.62,1.12,smoothstep(0.,.9,tier))*mix(1.,smoothstep(.12,.55,run)*.75+.42,1.-.55*tier);
    c*=mix(1.,fringe,side*coat*(1.-.45*drip));
    c=mix(c,vec3(.78,.44,.20),.55*smoothstep(15.,5.,distance(vP.xz,uIron)));
    // knobs and creases, the crust the guides call popcorn
    float knob=mix(vn(vP*11.),.5,smoothstep(7.,22.,far)), crust=.5*vn(vP*2.3+3.*mid)+.3*vn(vP*5.3)+.2*knob;
    c*=mix(mix(.58,1.08,smoothstep(.26,.60,crust)),1.,.45*side*coat);
    c*=.74+.34*mid+.30*(knob-.2)*(1.-.6*drip);
  } else if(vKind<2.5) c=vec3(.30,.285,.265)*(.86+.2*mid+.14*fine);
  else if(vKind<3.5){ c=vec3(.55,.56,.56); shine=.25; }
  else if(vKind<4.5){ float r=pow(1.-max(dot(eye,vec3(0,1,0)),0.),3.); c=mix(vec3(.05,.12,.11),vec3(.62,.56,.45),.12+.6*r)*(.85+.3*vn(vec3(vP.xz*1.4,uTime*.3))); }
  else if(vKind>5.5){ gl_FragColor=vec4(.78,.86,.88,1.); 
#include <colorspace_fragment>
 return; }
  else c=vec3(.66,.60,.50)*(.95+.08*fine);
  // Small hollows are darker on the side away from the light.
  float bump=vKind<1.5?(vn(vP*2.1+n*.22)-vn(vP*2.1-n*.22)+.6*(vn(vP*5.+n*.12)-vn(vP*5.-n*.12)))*(1.-smoothstep(25.,70.,far)):0.;
  vec3 light=vLit.rgb+uDay*vLit.a;
  light*=max(.25,1.+bump*1.7);
  float lamp=max(dot(n,eye),0.)*.085/(1.+far*far*.012);
  vec3 col=c*(light+vec3(.95,.97,1.)*lamp+vec3(.012,.011,.010))+light*shine*pow(max(dot(reflect(-eye,n),vec3(0,1,0)),0.),8.);
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Carlsbad Cavern from the natural entrance to the far end of the Big Room. Visitors keep to the paved trails, as in the real cave. */
export class Cave {
  readonly scene = new THREE.Scene();
  readonly shape: Shape;
  private lamps: Lamp[] = [];
  private bins = new Map<number, Lamp[]>();
  private parts = new Map<string, Built>();
  private meshes: THREE.Mesh[] = [];
  private day = { value: new THREE.Color(0, 0, 0) };
  private clock = { value: 0 };
  private sky: THREE.Mesh;
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uDay: this.day, uTime: this.clock, uIron: { value: new THREE.Vector2(...place(1890, 1435)) } } });
  /** The ways out: the top of the switchbacks and the elevator doors. */
  readonly top: V; readonly lift: V;
  lat = MOUTH[0]; lon = MOUTH[1];

  constructor() {
    this.scene.background = new THREE.Color(0x000000);
    this.shape = new Shape();
    const [a, b] = this.shape.trails, e = b.n - 1;
    this.top = [a.x[0], a.y[0], a.z[0]]; this.lift = [b.x[e], b.y[e], b.z[e]];
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(60, 16, 8), new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: false, depthTest: false, depthWrite: false }));
    this.sky.renderOrder = -1; this.sky.position.set(this.top[0], this.top[1] + 40, this.top[2]);
  }

  /** Builds everything, letting the page breathe between the pieces. */
  async build(progress: (f: number) => void): Promise<void> {
    const rest = () => new Promise((r) => setTimeout(r, 0));
    seed = 7;
    this.hang();
    const s = this.shape, step = CHUNK, nx = Math.ceil(s.w / step), nz = Math.ceil(s.h / step);
    for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) this.rock(i * step, j * step, step); progress(0.1 + (0.5 * (j + 1)) / nz); await rest(); }
    this.grow(); progress(0.72); await rest();
    for (const f of NAMED) { const [x, z] = place(f[1], f[2]); this.stalagmite(x, s.low(x, z) - 0.2 - f[4] * 0.25, z, f[3] + f[4] * 0.25, f[4], f[5]); }
    this.trail(); progress(0.86); await rest();
    this.water(); this.lobby();
    for (const g of this.parts.values()) {
      const b = new THREE.BufferGeometry();
      b.setAttribute("position", new THREE.Float32BufferAttribute(g.p, 3)); b.setAttribute("normal", new THREE.BufferAttribute(Int8Array.from(g.n, (v) => v * 127), 3, true));
      b.setAttribute("lit", new THREE.BufferAttribute(Uint8Array.from(g.l, (v) => Math.min(255, Math.sqrt(v / 2.6) * 255)), 4, true)); b.setAttribute("kind", new THREE.BufferAttribute(Uint8Array.from(g.k), 1)); b.setIndex(g.i);
      b.computeBoundingSphere();
      const m = new THREE.Mesh(b, this.material); m.matrixAutoUpdate = false; m.updateMatrixWorld = () => {};
      this.meshes.push(m); this.scene.add(m);
    }
    this.parts.clear(); this.scene.add(this.sky);
  }

  // --- Light --------------------------------------------------------------------------------------------------------
  private hang(): void {
    const s = this.shape, add = (x: number, z: number, up: number, power: number, reach: number, rgb: V) => { if (s.wall(x, z) < 0.6) return; this.lamps.push({ x, z, y: s.low(x, z) + up, power, reach, rgb }); };
    s.trails.forEach((t, k) => {
      for (let i = 5, q = 0; i < t.n - 1; i += 11, q++) {
        const dx = t.x[i + 1] - t.x[i], dz = t.z[i + 1] - t.z[i], l = Math.hypot(dx, dz) || 1, side = q % 2 ? 1 : -1, room = s.high(t.x[i], t.z[i]) - t.y[i];
        const dim = !k && t.s[i] < 330 ? 0.45 : 1; // the twilight zone is kept dim
        if (!k && t.s[i] < 120) continue;
        for (const o of [6, 4, 2.4, -4, -2.4]) { const x = t.x[i] - (dz / l) * o * side, z = t.z[i] + (dx / l) * o * side; if (s.wall(x, z) < 1 || s.path(x, z) < 1.6) continue; add(x, z, 0.7, (room > 14 ? 1.25 : 0.85) * dim, room > 14 ? 26 : 15, q % 5 === 2 ? WHITE : WARM); break; }
      }
    });
    for (const [px, py, h] of HEIGHTS) if (h >= 24) { const [x, z] = place(px, py); add(x, z, 2.5, 1.5, 48, WHITE); }
    for (const [px, py, a, b] of [[1380, 1680, 1.6, 46], [1040, 1850, 1.2, 40], [560, 1880, 1.5, 48], [640, 2180, 1.4, 46], [480, 2300, 1.2, 40], [600, 2380, 1.2, 40], [820, 1880, 1.2, 42], [1240, 1660, 1.2, 36], [1700, 1660, 1.3, 40], [1900, 200, 1.1, 40], [2380, 540, 1.3, 40], [2150, 400, 1.2, 40], [2900, 720, 0.9, 40], [3060, 800, 0.7, 34], [2050, 760, 0.8, 26], [2250, 850, 0.9, 24], [1800, 940, 0.8, 22], [1880, 1430, 1.5, 18], [2090, 800, 1.1, 24], [2180, 850, 1.1, 24], [1300, 1910, 0.8, 18]]) { const [x, z] = place(px, py); add(x, z, 2, a, b, px % 100 === 40 || px === 480 ? COOL : WHITE); }
    for (const q of PITS) { const [x, z] = place(q[0], q[1]); for (const e of [0.25, 0.75]) this.lamps.push({ x: x + 2, z: z + 1, y: s.low(x, z) + q[3] * e, power: 1.1, reach: 26, rgb: e > 0.5 ? WHITE : COOL }); }
    for (const f of NAMED) if (f[0]) { const [x, z] = place(f[1], f[2]), o = s.nearest(x, z), l = Math.max(1, o.d), r = f[4] + 2.4, k = Math.min(l - 1.7, r); if (k > f[4]) add(x + ((o.x - x) / l) * k + 1, z + ((o.z - z) / l) * k, 0.5, 1.3, 20, WHITE); }
    for (const l of this.lamps) for (let j = Math.floor((l.z - l.reach) / BIN); j <= Math.floor((l.z + l.reach) / BIN); j++) for (let i = Math.floor((l.x - l.reach) / BIN); i <= Math.floor((l.x + l.reach) / BIN); i++) { const k = i * 4096 + j, a = this.bins.get(k); if (a) a.push(l); else this.bins.set(k, [l]); }
  }
  /** Whether rock stands between two points. */
  private clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    const s = this.shape, l = Math.hypot(bx - ax, bz - az), n = Math.min(14, Math.floor(l / 2.2));
    for (let i = 1; i <= n; i++) { const t = i / (n + 1), x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t; if (s.wall(x, z) < 0 || y < s.low(x, z) - 0.2 || y > s.high(x, z) + 0.2) return false; }
    return true;
  }
  private light(x: number, y: number, z: number, nx: number, ny: number, nz: number, out: number[]): void {
    let r = 0, g = 0, b = 0;
    const ox = x + nx * 0.5, oy = y + ny * 0.5, oz = z + nz * 0.5;
    for (const l of this.bins.get(Math.floor(x / BIN) * 4096 + Math.floor(z / BIN)) ?? []) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.hypot(dx, dy, dz);
      if (d > l.reach) continue;
      const q = l.reach * 0.27, f = (l.power * (1 - d / l.reach) ** 1.5 * Math.max(0, 0.22 + (0.78 * (dx * nx + dy * ny + dz * nz)) / (d + 0.3))) / (1 + (d / q) ** 2);
      if (f < 0.004) continue;
      const k = this.clear(l.x, l.y, l.z, ox, oy, oz) ? f : f * 0.12;
      r += l.rgb[0] * k; g += l.rgb[1] * k; b += l.rgb[2] * k;
    }
    const top = Math.max(r, g, b), k = 1 / (1 + 0.42 * top); r *= k; g *= k; b *= k;
    // Daylight falling in at the mouth, for as far as it can be seen.
    let day = 0;
    const [mx, my, mz] = this.top, dx = mx - x, dy = my + 9 - y, dz = mz - z, d = Math.hypot(dx, dy, dz);
    if (d < 115) { const f = (1.5 * Math.max(0, 0.3 + (0.7 * (dx * nx + dy * ny + dz * nz)) / (d + 0.3)) * (1 - d / 115)) / (1 + (d / 24) ** 2); day = this.clear(mx, my + 9, mz, ox, oy, oz) ? f : f * 0.2; }
    out.push(r, g, b, day);
  }

  // --- Surfaces -----------------------------------------------------------------------------------------------------
  private part(x: number, z: number): Built { const k = `${Math.floor((x - this.shape.x0) / CHUNK)},${Math.floor((z - this.shape.z0) / CHUNK)}`; let g = this.parts.get(k); if (!g) this.parts.set(k, (g = { p: [], n: [], l: [], k: [], i: [] })); return g; }
  private point(g: Built, x: number, y: number, z: number, nx: number, ny: number, nz: number, kind: Kind): number { const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; g.p.push(x, y, z); g.n.push(nx, ny, nz); g.k.push(kind); this.light(x, y, z, nx, ny, nz, g.l); return g.k.length - 1; }

  private rock(i0: number, j0: number, size: number): void {
    const s = this.shape, { w, h, d } = s, W = size + 1;
    let any = false;
    for (let j = j0; j < Math.min(h - 1, j0 + size) && !any; j++) for (let i = i0; i < Math.min(w - 1, i0 + size); i++) if (d[j * w + i] > 0) { any = true; break; }
    if (!any) return;
    const g = this.part(i0 + s.x0 + 1, j0 + s.z0 + 1), at = new Int32Array(W * W * 2).fill(-1), top = this.top;
    const vert = (i: number, j: number, up: number): number => {
      const q = ((j - j0) * W + (i - i0)) * 2 + up;
      if (at[q] >= 0) return at[q];
      const a = up ? s.roof : s.floor, c = j * w + i, l = i ? a[c - 1] : a[c], r = i < w - 1 ? a[c + 1] : a[c], b = j ? a[c - w] : a[c], f = j < h - 1 ? a[c + w] : a[c], k = up ? -1 : 1;
      // Break up the grid a little, so that walls are not ruled.
      const jx = noise(i * 0.9, up * 9, j * 0.9) * 0.28, jz = noise(i * 0.9, up * 9 + 4, j * 0.9) * 0.28, calm = s.t[c] < 2 && !up ? 0 : 1;
      return (at[q] = this.point(g, i + s.x0 + jx * calm, a[c], j + s.z0 + jz * calm, ((l - r) / 2) * k, k, ((b - f) / 2) * k, Kind.Rock));
    };
    for (let j = j0; j < Math.min(h - 1, j0 + size); j++) for (let i = i0; i < Math.min(w - 1, i0 + size); i++) {
      const c = j * w + i;
      if (d[c] <= 0 && d[c + 1] <= 0 && d[c + w] <= 0 && d[c + w + 1] <= 0) continue;
      for (let up = 0; up < 2; up++) {
        if (up && Math.hypot(i + s.x0 - top[0], (j + s.z0 - top[2]) * 1.2 + 2) < 7.5 && s.d[c] > 2.2) continue; // the mouth, open to the sky
        const a = vert(i, j, up), b = vert(i + 1, j, up), e = vert(i, j + 1, up), f = vert(i + 1, j + 1, up), y = up ? s.roof : s.floor;
        const flat = Math.abs(y[c] - y[c + w + 1]) < Math.abs(y[c + 1] - y[c + w]);
        if (up) flat ? g.i.push(a, b, f, a, f, e) : g.i.push(a, b, e, b, f, e); else flat ? g.i.push(a, f, b, a, e, f) : g.i.push(a, e, b, b, e, f);
      }
    }
  }

  /** A turned shape standing on the floor or hanging from the ceiling. `r` gives the radius at each step up. */
  private turn(x: number, y: number, z: number, h: number, rings: number, sides: number, r: (t: number, a: number) => number, kind: Kind): void {
    const g = this.part(x, z), base = g.k.length, spin = rnd() * 6.28;
    for (let k = 0; k <= rings; k++) { const t = k / rings, e = 0.5 / rings; for (let q = 0; q < sides; q++) { const a = spin + (q / sides) * Math.PI * 2, R = r(t, a), slope = (r(Math.max(0, t - e), a) - r(Math.min(1, t + e), a)) / (Math.abs(h) * (Math.min(1, t + e) - Math.max(0, t - e))), c = Math.cos(a), s = Math.sin(a); this.point(g, x + c * R, y + h * t, z + s * R, c, slope * Math.sign(h), s, kind); } }
    for (let k = 0; k < rings; k++) for (let q = 0; q < sides; q++) { const a = base + k * sides + q, b = base + k * sides + ((q + 1) % sides), c = a + sides, d = b + sides; if (h > 0) g.i.push(a, c, b, b, c, d); else g.i.push(a, b, c, b, d, c); }
  }
  private stalagmite(x: number, y: number, z: number, h: number, r: number, look: string): void {
    const n = rnd() * 50, small = h < 2, rings = small ? 3 : Math.min(26, 8 + Math.round(h * 1.4)), sides = small ? 5 : 15;
    if (look === "pole") this.turn(x, y, z, h, rings * 2, 11, (t, a) => r * (t > 0.985 ? 0.25 : (1.75 - t * 1.1) * (1 + 0.16 * noise(t * h * 1.7, n, 0) + 0.07 * noise(Math.cos(a) * 2, t * h * 3, Math.sin(a) * 2 + n)) * Math.min(1, (1 - t) * 14 + 0.3) + (t < 0.04 ? r * (0.04 - t) * 30 : 0)), Kind.Drip);
    else if (look === "wet") this.turn(x, y, z, h, 18, 20, (t, a) => r * Math.sqrt(Math.max(0.002, 1 - t ** 2.2)) * (1 + 0.05 * noise(Math.cos(a) * 3, t * 5, Math.sin(a) * 3 + n) + 0.05 * Math.sin(t * 26)), Kind.Drip);
    else if (small) this.turn(x, y, z, h, rings, sides, (t, a) => r * (1 - t ** 1.5 * 0.72) * (t > 0.99 ? 0.35 : 1) * (1 + 0.35 * noise(t * h * 2.4 + n, Math.cos(a) * 1.2, Math.sin(a) * 1.2)), Kind.Drip);
    else this.turn(x, y, z, h, rings, sides, (t, a) => {
      // A beehive of flowstone: broad and lumpy at the foot, drawing in to a rounded head.
      const cx = Math.cos(a), cz = Math.sin(a), body = 0.36 + 0.64 * (1 - t ** 1.35), head = Math.min(1, Math.sqrt(Math.max(0.002, ((1 - t) * h) / (r * 0.7))));
      const lump = 1 + 0.2 * noise(cx * 1.3 + n, t * h * 0.42, cz * 1.3) + 0.1 * noise(cx * 3.2 + n, t * h * 0.95, cz * 3.2) + 0.045 * noise(cx * 7 + n, t * h * 0.5, cz * 7);
      return r * body * head * lump * (t < 0.08 ? 1 + (0.08 - t) * 6 : 1);
    }, Kind.Drip);
  }

  /** Stalagmites, stalactites, soda straws and columns, thick where the real cave is thick with them. */
  private grow(): void {
    const s = this.shape, rich = RICH.map(([a, b, r, k]) => [...place(a, b), r, k]);
    for (let z = s.z0 + 2; z < s.z0 + s.h - 2; z += 1.7) for (let x = s.x0 + 2; x < s.x0 + s.w - 2; x += 1.7) {
      const px = x + (rnd() - 0.5) * 1.5, pz = z + (rnd() - 0.5) * 1.5, a = rnd(), b = rnd(), c = rnd(), wall = s.wall(px, pz);
      if (wall < 0.5) continue;
      const lo = s.low(px, pz), hi = s.high(px, pz), gap = hi - lo, path = s.path(px, pz);
      if (lo > -190 && lo < -5 && px > -200) { if (lo > -120) continue; }
      let k = 0.07;
      for (const q of rich) { const d = Math.hypot(px - q[0], pz - q[1]) / q[2]; if (d < 1) k = Math.max(k, q[3] * (1 - d * d * 0.7)); }
      if (PITS.some((q) => { const [u, v] = place(q[0], q[1]); return Math.hypot(px - u, pz - v) < q[2] * 1.3; })) continue;
      const patch = 0.35 + 1.3 * Math.max(0, noise(px * 0.12, 30, pz * 0.12) + 0.35);
      k *= patch;
      const floorOk = path > 1.75 && NAMED.every((f) => { const [u, v] = place(f[1], f[2]); return Math.hypot(px - u, pz - v) > f[4] + 0.4; });
      if (floorOk && gap > 2 && a < k * 0.62) {
        if (gap < 9 && c < 0.2 && path > 2.4) { const r = 0.16 + b * 0.4, n = rnd() * 40; this.turn(px, lo - 0.2, pz, gap + 0.4, 9, 8, (t) => r * (1 + 1.5 * (t - 0.5) ** 2 * 3) * (1 + 0.2 * noise(t * 5, n, 0)), Kind.Drip); continue; }
        let h = Math.min(gap * 0.7, 0.25 + b * 0.9 + (c > 0.86 ? b * b * 3.6 : 0)); if (path < 3) h = Math.min(h, 1); this.stalagmite(px, lo - 0.12, pz, h, 0.1 + h * (0.1 + rnd() * 0.12) + b * 0.08, "dome");
        // They seldom stand alone.
        for (let q = Math.floor(rnd() * 3.4 * Math.min(1, k * 2)); q > 0; q--) { const an = rnd() * 6.3, e = 0.35 + rnd() * 0.7, ux = px + Math.cos(an) * e, uz = pz + Math.sin(an) * e, u = h * (0.25 + rnd() * 0.55); if (s.path(ux, uz) > 1.75 && s.wall(ux, uz) > 0.4) this.stalagmite(ux, s.low(ux, uz) - 0.12, uz, u, 0.08 + u * 0.16, "dome"); }
      }
      const hang = (qx: number, qz: number, l: number, r: number) => { const y = s.high(qx, qz); if (s.wall(qx, qz) < 0.4 || (s.path(qx, qz) < 1.6 && y - l < s.nearest(qx, qz).y + 2.3)) return; this.turn(qx, y + 0.15, qz, -l - 0.15, l > 1.6 ? 4 : 1, l > 1.6 ? 6 : l > 0.8 ? 4 : 3, (t) => r * (1 - t) ** 0.8 + 0.006, Kind.Drip); };
      if (rnd() < k * 1.1) { const n = 1 + Math.floor(rnd() * (2 + k * 8)); for (let q = 0; q < n; q++) { const l = Math.min(gap * 0.4, 0.2 + rnd() ** 3 * Math.min(5, 1 + gap * 0.16)); hang(px + (rnd() - 0.5) * 1.6, pz + (rnd() - 0.5) * 1.6, l, gap < 7 && rnd() < 0.7 ? 0.018 + rnd() * 0.012 : 0.05 + l * 0.055); } }
    }
  }

  private trail(): void {
    const s = this.shape;
    s.trails.forEach((t, k) => {
      let last: number[] | null = null, home: Built | null = null;
      const side = (i: number): [number, number] => { const a = Math.max(0, i - 1), b = Math.min(t.n - 1, i + 1), dx = t.x[b] - t.x[a], dz = t.z[b] - t.z[a], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
      for (let i = 0; i < t.n; i++) {
        const [sx, sz] = side(i), g = this.part(t.x[i], t.z[i]);
        const row = (to: Built) => [[-HALF - 0.32, -0.25], [-HALF - 0.1, 0.12], [-HALF, 0.1], [-HALF, 0], [HALF, 0], [HALF, 0.1], [HALF + 0.1, 0.12], [HALF + 0.32, -0.25]].map(([o, up], q) => this.point(to, t.x[i] + sx * o, t.y[i] + up + (q > 2 && q < 5 ? k * 0.004 : 0), t.z[i] + sz * o, q < 2 ? -sx : q > 5 ? sx : 0, 1, q < 2 ? -sz : q > 5 ? sz : 0, q === 3 || q === 4 ? Kind.Path : Kind.Rock));
        if (last && home) { const now = home === g ? row(g) : row(home); for (let q = 0; q < 7; q++) { if ((q < 3 && this.busy(k, i, sx, sz, -HALF)) || (q > 3 && this.busy(k, i, sx, sz, HALF))) continue; home.i.push(last[q], last[q + 1], now[q], last[q + 1], now[q + 1], now[q]); } last = home === g ? now : row(g); } else last = row(g);
        home = g;
      }
      // Handrails: both sides down the Natural Entrance trail, and at the edges of pits and overlooks.
      for (const o of [-1, 1]) {
        let from: V | null = null;
        for (let i = 0; i < t.n; i += 2) {
          const [sx, sz] = side(i), x = t.x[i] + sx * o * (HALF + 0.12), z = t.z[i] + sz * o * (HALF + 0.12), y = t.y[i];
          const want = k === 0 || s.low(t.x[i] + sx * o * 3, t.z[i] + sz * o * 3) < y - 1 || PITS.some((q) => { const [u, v] = place(q[0], q[1]); return Math.hypot(x - u, z - v) < q[2] + 16; });
          if (!want || this.busy(k, i, sx, sz, o * (HALF + 0.12))) { from = null; continue; }
          this.bar([x, y - 0.1, z], [x, y + 1.02, z], 0.024);
          if (from) { this.bar([from[0], from[1] + 1.02, from[2]], [x, y + 1.02, z], 0.028); this.bar([from[0], from[1] + 0.55, from[2]], [x, y + 0.55, z], 0.016); }
          from = [x, y, z];
        }
      }
    });
  }
  /** Whether the edge of a trail runs over another stretch of trail. */
  private busy(k: number, i: number, sx: number, sz: number, o: number): boolean {
    const t = this.shape.trails[k], x = t.x[i] + sx * o, z = t.z[i] + sz * o;
    return this.shape.nearest(x, z, t.y[i]).d < Math.abs(o) - 0.07;
  }
  private bar(a: V, b: V, r: number, kind = Kind.Steel): void {
    const g = this.part(a[0], a[2]), d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(Math.abs(d.y) > 0.8 ? 1 : 0, Math.abs(d.y) > 0.8 ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u), q: number[] = [];
    for (const e of [a, b]) for (let i = 0; i < 4; i++) { const c = Math.cos(i * 1.5708), s = Math.sin(i * 1.5708), n: V = [u.x * c + v.x * s, u.y * c + v.y * s, u.z * c + v.z * s]; q.push(this.point(g, e[0] + n[0] * r, e[1] + n[1] * r, e[2] + n[2] * r, ...n, kind)); }
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g.i.push(q[i], q[j], q[i + 4], q[j], q[j + 4], q[i + 4]); }
  }
  private water(): void {
    const s = this.shape;
    for (const [px, py, a, b, turn] of POOLS) {
      const [x, z] = place(px, py), c = Math.cos((turn * Math.PI) / 180), k = Math.sin((turn * Math.PI) / 180), g = this.part(x, z), n = 28, ring: [number, number][] = [];
      for (let i = 0; i < n; i++) { const q = (i / n) * Math.PI * 2, r = 1 + 0.16 * noise(Math.cos(q) * 1.6, px, Math.sin(q) * 1.6), u = Math.cos(q) * a * r, v = Math.sin(q) * b * r; ring.push([x + u * c - v * k, z + u * k + v * c]); }
      const y = Math.min(s.nearest(x, z).y - 0.05, Math.max(...ring.map((p) => s.low(p[0], p[1])), s.low(x, z)) + 0.05), mid = this.point(g, x, y, z, 0, 1, 0, Kind.Water), rim = ring.map((p) => this.point(g, p[0], y, p[1], 0, 1, 0, Kind.Water));
      rim.forEach((q, i) => g.i.push(mid, rim[(i + 1) % n], q));
      // A lip of rock around the edge.
      const lip = ring.map((p) => { const e = Math.hypot(p[0] - x, p[1] - z), ux = (p[0] - x) / e, uz = (p[1] - z) / e; return [this.point(g, p[0] - ux * 0.05, y - 0.1, p[1] - uz * 0.05, -ux, 1, -uz, Kind.Drip), this.point(g, p[0] + ux * 0.25, y + 0.14, p[1] + uz * 0.25, 0, 1, 0, Kind.Drip), this.point(g, p[0] + ux * 0.9, Math.min(y, s.low(p[0] + ux * 0.9, p[1] + uz * 0.9)) - 0.25, p[1] + uz * 0.9, ux, 1, uz, Kind.Drip)]; });
      lip.forEach((q, i) => { const o = lip[(i + 1) % n]; for (let e = 0; e < 2; e++) g.i.push(q[e], o[e], q[e + 1], o[e], o[e + 1], q[e + 1]); });
    }
  }
  /** The elevator doors, in their plain wall at the end of the rest area. */
  private lobby(): void {
    const t = this.shape.trails[1], n = t.n - 1, dx = t.x[n] - t.x[n - 4], dz = t.z[n] - t.z[n - 4], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, [x, y, z] = this.lift;
    this.lamps.push(); // the lobby is lit by the trail lamps nearby
    const slab = (o: number, w: number, y0: number, y1: number, out: number, kind: Kind) => {
      const g = this.part(x, z), p = (s: number, h: number, back: number) => { const q = 1.5 - out + back; return [x + ux * q - uz * s, y + h, z + uz * q + ux * s] as V; };
      const face = (a: V, b: V, c: V, d: V, nn: V) => { const q = [a, b, c, d].map((v) => { const i = this.point(g, ...v, ...nn, kind); g.l[i * 4] += 0.55; g.l[i * 4 + 1] += 0.5; g.l[i * 4 + 2] += 0.42; return i; }); g.i.push(q[0], q[1], q[2], q[0], q[2], q[3]); };
      face(p(o - w, y0, 0), p(o + w, y0, 0), p(o + w, y1, 0), p(o - w, y1, 0), [-ux, 0, -uz]);
      face(p(o + w, y0, 0), p(o + w, y0, 1.5), p(o + w, y1, 1.5), p(o + w, y1, 0), [-uz, 0, ux]);
      face(p(o - w, y0, 1.5), p(o - w, y0, 0), p(o - w, y1, 0), p(o - w, y1, 1.5), [uz, 0, -ux]);
      face(p(o - w, y1, 0), p(o + w, y1, 0), p(o + w, y1, 1.5), p(o - w, y1, 1.5), [0, 1, 0]);
    };
    slab(0, 4.6, -0.5, 3.3, 0, Kind.Paint);
    for (const o of [-1.7, 1.7]) { slab(o, 0.95, 0, 2.35, 0.06, Kind.Steel); slab(o, 0.78, 0, 2.2, 0.1, Kind.Lit); slab(o, 0.012, 0, 2.2, 0.115, Kind.Path); }
  }

  // --- Moving about -------------------------------------------------------------------------------------------------
  private last: On | null = null;
  private find(x: number, z: number, y: number): On { const l = this.last, here = l && y < 1e5 && Math.hypot(l.x - x, l.z - z) < 4 && Math.abs(l.y - y) < 3 ? l : null; return this.shape.nearest(x, z, here || y > 1e5 ? NaN : y, here); }
  /** The trail never has a step too high to take, however sharply it turns. */
  heightAt(x: number, z: number, from: number): number { const y = this.find(x, z, from).y; return y - from < 0.8 ? Math.min(y, from - 0.03) : y; }
  resolve(p: { x: number; z: number }, radius: number, y: number): void {
    const o = this.find(p.x, p.z, y), most = HALF - radius * 0.6;
    this.last = o;
    if (o.d > most) { p.x = o.x + ((p.x - o.x) * most) / o.d; p.z = o.z + ((p.z - o.z) * most) / o.d; }
  }
  update(x: number, z: number): void { for (const m of this.meshes) { const s = m.geometry.boundingSphere!; m.visible = Math.hypot(s.center.x - x, s.center.z - z) < 230 + s.radius; } this.sky.visible = Math.hypot(this.top[0] - x, this.top[2] - z) < 55 && this.shape.nearest(x, z).y > -70; this.clock.value = performance.now() / 1000; }
  latLon(x: number, z: number): [number, number] { return [MOUTH[0] - z / 110900, MOUTH[1] + x / (111320 * Math.cos((MOUTH[0] * Math.PI) / 180))]; }
  local(lat: number, lon: number): { x: number; z: number } { return { x: (lon - MOUTH[1]) * 111320 * Math.cos((MOUTH[0] * Math.PI) / 180), z: (MOUTH[0] - lat) * 110900 }; }
  street(): Near | null { return null; }
  lane(): null { return null; }
  settle(): void { /* all of it is there at once */ }
  setDate(): void { /* no hours down here */ }
  /** Only the first stretch knows whether it is day. */
  setSky(elevation: number, zenith: THREE.Color, horizon: THREE.Color): void {
    const k = Math.max(0.012, Math.min(1, (elevation + 6) / 16));
    this.day.value.setRGB(1.25 * k, 1.32 * k, 1.42 * k);
    (this.sky.material as THREE.MeshBasicMaterial).color.copy(zenith).lerp(horizon, 0.45).multiplyScalar(0.9);
  }
  /** The places to jump to, each looking the way the audio tour looks. */
  places(): (Place & { y: number })[] {
    return STOPS.map(([name, note, trail, px, py, tx, ty, pitch], i) => {
      const [a, b] = place(px, py), [c, d] = place(tx, ty), t = this.shape.trails[trail];
      let at = 0; for (let q = 1; q < t.n; q++) if (Math.hypot(t.x[q] - a, t.z[q] - b) < Math.hypot(t.x[at] - a, t.z[at] - b)) at = q;
      return { id: `cave-${i}`, name, note, x: t.x[at], z: t.z[at], y: t.y[at], heading: (Math.atan2(c - t.x[at], -(d - t.z[at])) * 180) / Math.PI, pitch };
    });
  }
  depth(y: number): number { return Math.round(-y * 3.281); }
  /** After a jump, where we were no longer matters. */
  forget(): void { this.last = null; }
  get where(): On | null { return this.last; }
  dispose(): void { for (const m of this.meshes) m.geometry.dispose(); this.sky.geometry.dispose(); this.material.dispose(); }
}
