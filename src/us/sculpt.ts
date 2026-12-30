import type { House } from "./place";

/** Landmarks are mapped piece by piece: columns, drums, domes, spires. Each is drawn as the solid it is described as. */
type P2 = [number, number];
type V = [number, number, number];
interface Sink { v(x: number, y: number, z: number, n: readonly [number, number, number], a: number, b: number, c: number, d: number): number; idx: number[] }

const LOOK: [RegExp, string][] = [[/marble|limestone|plaster|stucco/, "e9e4d8"], [/sandstone/, "cbb692"], [/stone|granite/, "d9d2c3"], [/concrete|cement/, "c2bdb1"], [/brick/, "9a5d4a"], [/copper/, "86a594"], [/gold/, "d3ad45"], [/glass/, "8ea7b4"], [/metal|steel|iron|alumin|zinc/, "8f979b"], [/slate|tar|asphalt|bitumen/, "74777a"], [/wood|timber/, "97765a"], [/tile|terracotta/, "b26a4c"]];
const NAMES: Record<string, string> = { white: "f2f0ea", black: "26282b", grey: "8f9193", gray: "8f9193", red: "a33b32", green: "4f7a5c", blue: "4a6f96", brown: "7a5a44", beige: "d9cdb2", yellow: "d8bd6a", silver: "b7bcc0", gold: "d3ad45", tan: "cdb896" };
/** Pure screen colours stand for tiles and paint that never are that bright. */
const PURE: Record<string, string> = { "0000ff": "4a76a8", ff0000: "ab3b2f", "00ff00": "5f9a55", ffff00: "dcbc4c", ffd700: "d9a233", "00ffff": "7fb9bd", ff00ff: "a8679c" };
/** Two-coloured walls that a single mapped colour cannot tell: the Dome of the Rock is marble below its tiles. */
const FOOT: Record<string, { up: number; rgb: string }> = { "43ed5830-761a-4860-b518-99de8d83c613": { up: 0.46, rgb: "d9d3c6" } };
const calm = (h: string): string => { if (PURE[h]) return PURE[h]; const v = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), hi = Math.max(...v), lo = Math.min(...v), k = hi - lo > 200 ? 0.5 : hi - lo > 150 ? 0.25 : 0, l = v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11; return v.map((c) => Math.round(c + (l * 0.6 + 60 - c) * k).toString(16).padStart(2, "0")).join(""); };
export const paintOf = (c: unknown, m: unknown): string => { const s = String(c ?? "").toLowerCase(); if (/^#[0-9a-f]{6}$/.test(s)) return calm(s.slice(1)); if (NAMES[s]) return NAMES[s]; const t = String(m ?? ""); return t ? LOOK.find(([k]) => k.test(t))?.[1] ?? "" : ""; };
const linear = (h: string): V => [0, 2, 4].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2 * 0.92) as V;

/** Triangles of a simple outline, by cutting off ears. */
function ears(p: P2[]): number[] {
  const out: number[] = [], q = p.map((_, i) => i), turn = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let s = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; });
  const sign = Math.sign(s) || 1;
  for (let guard = 0; q.length > 2 && guard < 4000; guard++) {
    let cut = false;
    for (let i = 0; i < q.length; i++) {
      const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length];
      if (turn(p[a], p[b], p[c]) * sign < -1e-9) continue;
      if (q.length > 3 && q.some((k) => k !== a && k !== b && k !== c && turn(p[a], p[b], p[k]) * sign > 1e-9 && turn(p[b], p[c], p[k]) * sign > 1e-9 && turn(p[c], p[a], p[k]) * sign > 1e-9)) continue;
      out.push(a, b, c); q.splice(i, 1); cut = true; break;
    }
    if (!cut) q.splice(0, 1);
  }
  return out;
}

export function sculpt(m: Sink, b: House, ring: P2[], low: number): void {
  const t = b.tags, wall = linear(paintOf(t.facade_color, t.facade_material) || "d6cfc0"), shape = String(t.roof_shape ?? "flat"), round = /dome|onion|round/.test(shape);
  const roof = /dome|onion|cone|pyram|spire/.test(shape) && !t.roof_color ? wall : linear(paintOf(t.roof_color, t.roof_material) || "b9b4a8");
  const n = ring.length, top = low + (b.h || Math.max(3, b.floors * 3.6)), y0 = low + b.min - (b.min ? 0 : 1);
  let cx = 0, cz = 0; for (const [x, z] of ring) { cx += x / n; cz += z / n; }
  let s = 0; ring.forEach((a, i) => { const c = ring[(i + 1) % n]; s += a[0] * c[1] - c[0] * a[1]; });
  const p = s > 0 ? ring : [...ring].reverse(), wide = Math.max(...p.map(([x, z]) => Math.hypot(x - cx, z - cz)));
  const flat = !/dome|onion|cone|pyram|spire|gabl|hip|round|skillion|mansard/.test(shape), rise = flat ? 0 : Math.min(top - y0, Number(t.roof_height) || (/dome|onion/.test(shape) ? wide : wide * 0.6)), eave = top - rise, sleek = n > 10;
  const tri = (a: number, c: number, d: number) => m.idx.push(a, c, d), stone = b.area > 4 && (/stone|marble|granite|masonry/.test(String(t.facade_material ?? "")) || !t.facade_material && !t.facade_color), put = (x: number, y: number, z: number, k: V, c: V) => m.v(x, y, z, k, stone && c === wall ? 3 : 2, c[0], c[1], c[2]);
  const out = (i: number): V => { const a = p[i], c = p[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[1] - a[1]) / l, 0, -(c[0] - a[0]) / l]; };
  const soft = (i: number): V => { const l = Math.hypot(p[i][0] - cx, p[i][1] - cz) || 1; return [(p[i][0] - cx) / l, 0, (p[i][1] - cz) / l]; };
  const foot = b.part ? undefined : FOOT[b.id], seam = foot ? low + (eave - low) * foot.up : y0;
  if (eave > y0 + 0.02) for (let i = 0; i < n; i++) for (const [lo, hi, dye] of (foot ? [[y0, seam, linear(foot.rgb)], [seam, eave, wall]] : [[y0, eave, wall]]) as [number, number, V][]) {
    const a = p[i], c = p[(i + 1) % n], k = out(i), ka = sleek ? soft(i) : k, kc = sleek ? soft((i + 1) % n) : k;
    const v = [put(a[0], lo, a[1], ka, dye), put(c[0], lo, c[1], kc, dye), put(c[0], hi, c[1], kc, dye), put(a[0], hi, a[1], ka, dye)];
    tri(v[0], v[2], v[1]); tri(v[0], v[3], v[2]);
  }
  const lid = (y: number, up: boolean, c: V) => { const base = p.map(([x, z]) => put(x, y, z, [0, up ? 1 : -1, 0], c)), e = ears(p); for (let i = 0; i < e.length; i += 3) if (up) tri(base[e[i]], base[e[i + 2]], base[e[i + 1]]); else tri(base[e[i]], base[e[i + 1]], base[e[i + 2]]); };
  if (b.min) lid(y0, false, wall);
  if (flat) { lid(top, true, roof); return; }
  if (/gabl|hip|mansard|skillion/.test(shape) || shape === "round") {
    // A ridge along the longer side, or across when the map says so.
    let len = 0, ax = 1, az = 0; for (let i = 0; i < n; i++) { const a = p[i], c = p[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > len) { len = l; ax = (c[0] - a[0]) / l; az = (c[1] - a[1]) / l; } }
    if (t.roof_orientation === "across") [ax, az] = [-az, ax];
    const U = p.map(([x, z]) => (x - cx) * ax + (z - cz) * az), W = p.map(([x, z]) => -(x - cx) * az + (z - cz) * ax), u0 = Math.min(...U), u1 = Math.max(...U), w0 = Math.min(...W), w1 = Math.max(...W), in_ = /hip|mansard/.test(shape) ? Math.min((w1 - w0) / 2, (u1 - u0) / 2) : 0;
    const at = (u: number, w: number, y: number): V => [cx + u * ax - w * az, y, cz + u * az + w * ax], wm = (w0 + w1) / 2;
    const face = (q: V[], c: V) => { const e = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], f = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]]; let k: V = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...k) || 1; const mid = [(q[0][0] + q[2][0]) / 2 - cx, 0.3, (q[0][2] + q[2][2]) / 2 - cz], turn = k[0] * mid[0] + k[1] * mid[1] * 9 + k[2] * mid[2] < 0 ? -1 : 1; k = [(k[0] / l) * turn, (k[1] / l) * turn, (k[2] / l) * turn]; const v = q.map((r) => put(r[0], r[1], r[2], k, c)); for (let i = 2; i < v.length; i++) if (turn > 0) tri(v[0], v[i - 1], v[i]); else tri(v[0], v[i], v[i - 1]); };
    if (shape === "skillion") { face([at(u0, w0, eave), at(u1, w0, eave), at(u1, w1, top), at(u0, w1, top)], roof); face([at(u0, w1, eave), at(u1, w1, eave), at(u1, w1, top), at(u0, w1, top)], wall); for (const u of [u0, u1]) face([at(u, w0, eave), at(u, w1, eave), at(u, w1, top)], wall); return; }
    for (const w of [w0, w1]) face([at(u0, w, eave), at(u1, w, eave), at(u1 - in_, wm, top), at(u0 + in_, wm, top)], roof);
    for (const [u, r] of [[u0, u0 + in_], [u1, u1 - in_]]) face([at(u, w0, eave), at(u, w1, eave), at(r, wm, top)], in_ ? roof : wall);
    return;
  }
  // Domes, onions, cones and spires narrow toward the middle.
  const steps = round ? 7 : 1, onion = shape === "onion", size = (f: number) => (onion ? (f < 0.35 ? 1 + 0.22 * Math.sin((f / 0.35) * Math.PI) : Math.cos(((f - 0.35) / 0.65) * Math.PI * 0.5) ** 1.25) : round ? Math.sqrt(Math.max(0, 1 - f * f)) : 1 - f);
  for (let k = 0; k < steps; k++) {
    const f0 = k / steps, f1 = (k + 1) / steps, r0 = size(f0), r1 = Math.max(0, size(f1)), A = eave + rise * f0, B = eave + rise * f1;
    for (let i = 0; i < n; i++) {
      const a = p[i], c = p[(i + 1) % n], bend = (j: number, f: number): V => { const h = sleek ? soft(j) : out(i), g = round ? f : wide / Math.hypot(wide, rise), q = Math.sqrt(1 - g * g); return [h[0] * q, g, h[2] * q]; };
      const v = [put(cx + (a[0] - cx) * r0, A, cz + (a[1] - cz) * r0, bend(i, f0), roof), put(cx + (c[0] - cx) * r0, A, cz + (c[1] - cz) * r0, bend((i + 1) % n, f0), roof), put(cx + (c[0] - cx) * r1, B, cz + (c[1] - cz) * r1, bend((i + 1) % n, f1), roof), put(cx + (a[0] - cx) * r1, B, cz + (a[1] - cz) * r1, bend(i, f1), roof)];
      tri(v[0], v[2], v[1]); if (r1 > 0.001) tri(v[0], v[3], v[2]);
    }
  }
}
