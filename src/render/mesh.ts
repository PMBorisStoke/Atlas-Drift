import * as THREE from "three";

/** Texture-array layers, in the order written by tools/textures.py. */
export enum Mat {
  Brick, PaintedBrick, Clapboard, Plaster, Ashlar, Fieldstone, Concrete, Pavers, Asphalt,
  Slate, Seam, Grass, Leaves, Wood, Gravel, Rock, Plain, Bark,
  /** Walls of windows, for tall buildings: single windows, ribbons, all glass. Counted in bays and storeys, not metres. */ Punched, Ribbon, Curtain,
}

export type V3 = [number, number, number];
export type V2 = [number, number];

/** A surface finish: which texture layer and its true average colour. */
export interface Finish {
  mat: Mat;
  color: V3; // linear rgb
}

const cache = new Map<string, V3>();
export function rgb(hex: string): V3 {
  let c = cache.get(hex);
  if (!c) {
    const k = new THREE.Color(hex);
    c = [k.r, k.g, k.b];
    cache.set(hex, c);
  }
  return c;
}
export const finish = (mat: Mat, hex: string): Finish => ({ mat, color: rgb(hex) });

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function norm(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/**
 * Collects triangles for one draw call. UVs are always in metres, so brick courses, clapboards and
 * paving come out at their real size on every surface.
 */
export class MeshBuilder {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  lay: number[] = [];
  idx: number[] = [];
  /** While a wall is being drawn: the height of the ground at its foot, and of the eaves. */
  span: V2 | null = null;
  private rise: number[] = []; private drop: number[] = [];

  get empty(): boolean {
    return this.idx.length === 0;
  }

  vert(p: V3, n: V3, u: number, v: number, f: Finish, ao = 1): number {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    this.uv.push(u, v);
    this.col.push(f.color[0], f.color[1], f.color[2], ao);
    this.lay.push(f.mat);
    if (this.span) this.rise[this.pos.length / 3 - 1] = Math.max(-30, Math.min(300, p[1] - this.span[0])) || 0.01;
    if (this.span) this.drop[this.pos.length / 3 - 1] = Math.max(-30, Math.min(300, this.span[1] - p[1])) || 0.01;
    return this.pos.length / 3 - 1;
  }

  /** Corners counter-clockwise seen from the front. UVs default to metres along the quad's edges. */
  quad(a: V3, b: V3, c: V3, d: V3, f: Finish, uv0: V2 = [0, 0], ao: [number, number, number, number] = [1, 1, 1, 1]): void {
    const ab = sub(b, a);
    const ad = sub(d, a);
    let n = cross(ab, ad);
    if (n[0] === 0 && n[1] === 0 && n[2] === 0) n = cross(sub(c, b), sub(d, b));
    n = norm(n);
    const w = Math.hypot(...ab);
    const u = w > 1e-6 ? ([ab[0] / w, ab[1] / w, ab[2] / w] as V3) : norm(sub(c, d));
    const v = cross(n, u);
    const uvOf = (p: V3): V2 => {
      const q = sub(p, a);
      return [uv0[0] + q[0] * u[0] + q[1] * u[1] + q[2] * u[2], uv0[1] + q[0] * v[0] + q[1] * v[1] + q[2] * v[2]];
    };
    const pts = [a, b, c, d];
    const base = this.pos.length / 3;
    pts.forEach((p, i) => {
      const t = uvOf(p);
      this.vert(p, n, t[0], t[1], f, ao[i]);
    });
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  tri(a: V3, b: V3, c: V3, f: Finish, uv0: V2 = [0, 0]): void {
    const n = norm(cross(sub(b, a), sub(c, a)));
    // Keep texture rows level on gables and roof planes.
    let u: V3 = Math.abs(n[1]) > 0.99 ? [1, 0, 0] : norm([n[2], 0, -n[0]]);
    const v = cross(n, u);
    const base = this.pos.length / 3;
    for (const p of [a, b, c]) {
      const q = sub(p, a);
      this.vert(p, n, uv0[0] + q[0] * u[0] + q[2] * u[2], uv0[1] + q[0] * v[0] + q[1] * v[1] + q[2] * v[2], f);
    }
    this.idx.push(base, base + 1, base + 2);
  }

  /** Box in a frame: centre-bottom o, unit axes r (right) and d (out), width/height/depth. */
  box(o: V3, r: V3, d: V3, w: number, h: number, dep: number, f: Finish, skip = ""): void {
    const p = (x: number, y: number, z: number): V3 => [
      o[0] + r[0] * x + d[0] * z,
      o[1] + y,
      o[2] + r[2] * x + d[2] * z,
    ];
    const x = w / 2;
    const z = dep / 2;
    if (!skip.includes("f")) this.quad(p(-x, 0, z), p(x, 0, z), p(x, h, z), p(-x, h, z), f);
    if (!skip.includes("b")) this.quad(p(x, 0, -z), p(-x, 0, -z), p(-x, h, -z), p(x, h, -z), f);
    if (!skip.includes("r")) this.quad(p(x, 0, z), p(x, 0, -z), p(x, h, -z), p(x, h, z), f);
    if (!skip.includes("l")) this.quad(p(-x, 0, -z), p(-x, 0, z), p(-x, h, z), p(-x, h, -z), f);
    if (!skip.includes("t")) this.quad(p(-x, h, z), p(x, h, z), p(x, h, -z), p(-x, h, -z), f);
    if (!skip.includes("u")) this.quad(p(-x, 0, -z), p(x, 0, -z), p(x, 0, z), p(-x, 0, z), f);
  }

  /** Surface of revolution. Profile is [radius, y] from bottom to top; hard corners are kept by repeating a point. */
  lathe(o: V3, profile: V2[], f: Finish, seg = 24, a0 = 0, a1 = Math.PI * 2, rot = 0): void {
    const base = this.pos.length / 3;
    const rows = profile.length;
    let run = 0;
    for (let j = 0; j < rows; j++) {
      const [r, y] = profile[j];
      const p0 = profile[Math.max(0, j - 1)];
      const p1 = profile[Math.min(rows - 1, j + 1)];
      const same0 = j > 0 && p0[0] === r && p0[1] === y;
      const same1 = j < rows - 1 && p1[0] === r && p1[1] === y;
      const s = same0 ? profile[j] : p0;
      const e = same1 ? profile[j] : p1;
      const dr = e[0] - s[0];
      const dy = e[1] - s[1];
      const l = Math.hypot(dr, dy) || 1;
      if (j) run += Math.hypot(r - p0[0], y - p0[1]);
      for (let i = 0; i <= seg; i++) {
        const a = a0 + ((a1 - a0) * i) / seg + rot;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        this.vert([o[0] + cs * r, o[1] + y, o[2] - sn * r], [(cs * dy) / l, -dr / l, (-sn * dy) / l], (a - a0) * Math.max(r, 0.2), run, f);
      }
    }
    for (let j = 0; j < rows - 1; j++) {
      if (profile[j][0] === profile[j + 1][0] && profile[j][1] === profile[j + 1][1]) continue;
      for (let i = 0; i < seg; i++) {
        const a = base + j * (seg + 1) + i;
        const b = a + seg + 1;
        this.idx.push(a, a + 1, b + 1, a, b + 1, b);
      }
    }
  }

  /** Flat polygon (with holes) at a height given per point. Rings are [x, z]. */
  poly(ring: V2[], holes: V2[][], y: (x: number, z: number) => number, f: Finish, up = true): void {
    const c = ring.map((p) => new THREE.Vector2(p[0], p[1]));
    const hs = holes.map((h) => h.map((p) => new THREE.Vector2(p[0], p[1])));
    const tris = THREE.ShapeUtils.triangulateShape(c, hs);
    const all = [ring, ...holes].flat();
    const base = this.pos.length / 3;
    const n: V3 = up ? [0, 1, 0] : [0, -1, 0];
    for (const [x, z] of all) this.vert([x, y(x, z), z], n, x, z, f);
    for (const t of tris) {
      const [a, b, d] = t.map((i) => all[i]);
      const area = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
      const flip = area > 0 === up;
      this.idx.push(base + t[0], base + t[flip ? 2 : 1], base + t[flip ? 1 : 2]);
    }
  }

  /** Copies another builder in, moved, turned about y, and scaled. */
  add(o: MeshBuilder, at: V3, rotY = 0, s = 1): void {
    const base = this.pos.length / 3;
    const c = Math.cos(rotY);
    const n = Math.sin(rotY);
    for (let i = 0; i < o.pos.length; i += 3) {
      const [x, y, z] = [o.pos[i] * s, o.pos[i + 1] * s, o.pos[i + 2] * s];
      this.pos.push(at[0] + x * c + z * n, at[1] + y, at[2] - x * n + z * c);
      const [a, b, d] = [o.nor[i], o.nor[i + 1], o.nor[i + 2]];
      this.nor.push(a * c + d * n, b, -a * n + d * c);
    }
    for (const v of o.uv) this.uv.push(v * s);
    for (const v of o.col) this.col.push(v);
    for (const v of o.lay) this.lay.push(v);
    for (const v of o.idx) this.idx.push(base + v);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(packNormals(this.nor), 3, true));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    const col = new Uint8Array(this.col.length);
    // sqrt keeps dark colours precise in 8 bits; the shader squares it back.
    for (let i = 0; i < col.length; i++) col[i] = Math.round(Math.sqrt(Math.min(1, Math.max(0, this.col[i]))) * 255);
    g.setAttribute("tint", new THREE.BufferAttribute(col, 4, true));
    g.setAttribute("layer", new THREE.BufferAttribute(new Uint8Array(this.lay), 1));
    const n = this.pos.length / 3;
    if (this.rise.length) { const a = new Int16Array(n * 2); for (let i = 0; i < n; i++) if (this.rise[i] !== undefined) { a[i * 2] = this.rise[i] * 100 || 1; a[i * 2 + 1] = this.drop[i] * 100 || 1; } g.setAttribute("rise", new THREE.BufferAttribute(a, 2)); }
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

function packNormals(n: number[]): Int8Array {
  const o = new Int8Array(n.length);
  for (let i = 0; i < n.length; i++) o[i] = Math.round(n[i] * 127);
  return o;
}
