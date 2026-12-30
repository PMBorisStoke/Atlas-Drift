import { ARCHES } from "./arches";
import type { House } from "./place";
import { SHELLS } from "./made";

/** Landmarks are mapped piece by piece: columns, drums, domes, spires. Each is drawn as the solid it is described as. */
type P2 = [number, number];
type V = [number, number, number];
interface Sink { v(x: number, y: number, z: number, n: readonly [number, number, number], a: number, b: number, c: number, d: number): number; idx: number[] }

const LOOK: [RegExp, string][] = [[/marble|limestone|plaster|stucco/, "e9e4d8"], [/sandstone/, "cbb692"], [/stone|granite/, "d9d2c3"], [/concrete|cement/, "c2bdb1"], [/brick/, "9a5d4a"], [/copper/, "86a594"], [/gold/, "d3ad45"], [/glass/, "8ea7b4"], [/metal|steel|iron|alumin|zinc/, "8f979b"], [/slate|tar|asphalt|bitumen/, "74777a"], [/wood|timber/, "97765a"], [/tile|terracotta/, "b26a4c"]];
const NAMES: Record<string, string> = { white: "f2f0ea", black: "26282b", grey: "8f9193", gray: "8f9193", red: "a33b32", green: "4f7a5c", blue: "4a6f96", brown: "7a5a44", beige: "d9cdb2", yellow: "d8bd6a", silver: "b7bcc0", gold: "d3ad45", tan: "cdb896" };
/** Pure screen colours stand for tiles and paint that never are that bright. */
const PURE: Record<string, string> = { "0000ff": "4a76a8", ff0000: "ab3b2f", "00ff00": "5f9a55", "008000": "4f7a5c", ffff00: "dcbc4c", ffd700: "d9a233", "00ffff": "7fb9bd", ff00ff: "a8679c" };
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
  if (b.tags.form) { FORMS[String(b.tags.form)](m, b, ring, low); return; }
  if (SHELLS[b.id] && !b.part) { shells(m, b, ring, low); return; }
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
  if (shape === "skillion") {
    // One slope, falling the way the map says, or across the longer side; the outline may be of any form.
    let ux = 0, uz = 1; const d = Number(t.roof_direction);
    if (t.roof_direction !== undefined && Number.isFinite(d)) { ux = -Math.sin(d * Math.PI / 180); uz = Math.cos(d * Math.PI / 180); }
    else { let len = 0; for (let i = 0; i < n; i++) { const a = p[i], c = p[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > len) { len = l; ux = -(c[1] - a[1]) / l; uz = (c[0] - a[0]) / l; } } }
    const W = p.map(([x, z]) => x * ux + z * uz), w0 = Math.min(...W), w1 = Math.max(...W), Y = W.map((w) => eave + (rise * (w - w0)) / (w1 - w0 || 1)), l = Math.hypot(w1 - w0, rise) || 1, k: V = [-ux * rise / l, (w1 - w0) / l, -uz * rise / l];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = p[i], c = p[j], o = out(i); if (Y[i] < eave + 0.01 && Y[j] < eave + 0.01) continue; const v = [put(a[0], eave, a[1], o, wall), put(c[0], eave, c[1], o, wall), put(c[0], Y[j], c[1], o, wall), put(a[0], Y[i], a[1], o, wall)]; tri(v[0], v[2], v[1]); tri(v[0], v[3], v[2]); }
    const base = p.map(([x, z], i) => put(x, Y[i], z, k, roof)), e = ears(p); for (let i = 0; i < e.length; i += 3) tri(base[e[i]], base[e[i + 2]], base[e[i + 1]]);
    return;
  }
  if (/gabl|hip|mansard/.test(shape) || shape === "round") {
    // A ridge along the longer side, or across when the map says so.
    let len = 0, ax = 1, az = 0; for (let i = 0; i < n; i++) { const a = p[i], c = p[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > len) { len = l; ax = (c[0] - a[0]) / l; az = (c[1] - a[1]) / l; } }
    if (t.roof_orientation === "across") [ax, az] = [-az, ax];
    const U = p.map(([x, z]) => (x - cx) * ax + (z - cz) * az), W = p.map(([x, z]) => -(x - cx) * az + (z - cz) * ax), u0 = Math.min(...U), u1 = Math.max(...U), w0 = Math.min(...W), w1 = Math.max(...W), in_ = /hip|mansard/.test(shape) ? Math.min((w1 - w0) / 2, (u1 - u0) / 2) : 0;
    const at = (u: number, w: number, y: number): V => [cx + u * ax - w * az, y, cz + u * az + w * ax], wm = (w0 + w1) / 2;
    const face = (q: V[], c: V) => { const e = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], f = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]]; let k: V = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...k) || 1; const mid = [(q[0][0] + q[2][0]) / 2 - cx, 0.3, (q[0][2] + q[2][2]) / 2 - cz], turn = k[0] * mid[0] + k[1] * mid[1] * 9 + k[2] * mid[2] < 0 ? -1 : 1; k = [(k[0] / l) * turn, (k[1] / l) * turn, (k[2] / l) * turn]; const v = q.map((r) => put(r[0], r[1], r[2], k, c)); for (let i = 2; i < v.length; i++) if (turn > 0) tri(v[0], v[i - 1], v[i]); else tri(v[0], v[i], v[i - 1]); };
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

/** Vaults like the sails of the Sydney Opera House: two curved halves rise from a foot on either side to a common ridge that leans out over the glass front. */
function shells(m: Sink, b: House, ring: P2[], low: number): void {
  const [ox, oz] = ring[0], from = [-53.3, 16.3], white = linear("efece2"), glass = linear("4f5f68"), base = 9;
  const face = (q: V[], c: V, k?: V[]) => { const e = [0, 1, 2].map((i) => q[1][i] - q[0][i]), f = [0, 1, 2].map((i) => q[2][i] - q[0][i]), n: V = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1, o: V = [n[0] / l, n[1] / l, n[2] / l];
    for (const s of [1, -1]) { const v = q.map((p, i) => m.v(p[0], p[1], p[2], (k ? k[i] : o).map((a) => a * s) as V, 2, c[0], c[1], c[2])); for (let i = 1; i + 1 < v.length; i++) if (s > 0) m.idx.push(v[0], v[i], v[i + 1]); else m.idx.push(v[0], v[i + 1], v[i]); } };
  // The broad stepped podium.
  sculptBase(m, b, ring, low, base);
  for (const h of SHELLS[b.id].halls) {
    const a = (h.dir * Math.PI) / 180, ux = Math.sin(a), uz = -Math.cos(a), at = (u: number, w: number, y: number): V => [ox - from[0] + h.x + ux * u - uz * w, low + y, oz - from[1] + h.z + uz * u + ux * w];
    for (const [rear, feet, tip, half, H] of h.list) {
      const ridge = (t: number): [number, number] => { const s = Math.sin(t * Math.PI / 2); return [rear + (tip - rear) * t, base + (H - base) * (0.3 + 0.7 * s)]; }, N = 8, M = 7;
      for (const side of [-1, 1]) {
        const P = (i: number, j: number): V => { const [u, y] = ridge(i / N), q = j / M, up = 1 - q, bulge = Math.sin(q * Math.PI) * 0.17; const w = side * (half * up + bulge * half), yy = base + (y - base) * q + bulge * (y - base) * 0.75; return at(feet + (u - feet) * q, w, yy); };
        for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) face(j ? [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)] : [P(i, 0), P(i + 1, 1), P(i, 1)], white);
        // Glass a little inside the mouth.
        for (let j = 0; j < M; j++) { const o = P(N, j), p = P(N, j + 1), back = Math.sign(rear - tip) * 3, mid = (v: V): V => { const w = (v[0] - (ox - from[0] + h.x)) * -uz + (v[2] - (oz - from[1] + h.z)) * ux, u = (v[0] - (ox - from[0] + h.x)) * ux + (v[2] - (oz - from[1] + h.z)) * uz; return at(u + back, w * 0.96, v[1] - low); }, A = mid(o), B = mid(p), axis = (v: V): V => { const u = (v[0] - (ox - from[0] + h.x)) * ux + (v[2] - (oz - from[1] + h.z)) * uz; return at(u, 0, v[1] - low); }; face([A, B, axis(B), axis(A)], glass); }
      }
    }
  }
}
function sculptBase(m: Sink, b: House, ring: P2[], low: number, h: number): void {
  sculpt(m, { ...b, id: "", h, min: 0, tags: { facade_color: "#b39c86", roof_color: "#b8a18b" } }, ring, low);
}

/** A beam between two points. */
function beam(m: Sink, a: V, b: V, w: number, c: V, w1 = w): void {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, u = d.map((v) => v / l), side: V = Math.abs(u[1]) > 0.95 ? [1, 0, 0] : [u[2] / Math.hypot(u[0], u[2]), 0, -u[0] / Math.hypot(u[0], u[2])], up: V = [u[1] * side[2] - u[2] * side[1], u[2] * side[0] - u[0] * side[2], u[0] * side[1] - u[1] * side[0]];
  for (const [p, q, s] of [[side, up, 1], [side, up, -1], [up, side, 1], [up, side, -1]] as [V, V, number][]) {
    const at = (o: V, k: number, h: number): V => [0, 1, 2].map((i) => o[i] + (p[i] * s * h + q[i] * k * h) / 2) as V, n = p.map((v) => v * s) as V, v = [at(a, -1, w), at(a, 1, w), at(b, 1, w1), at(b, -1, w1)].map((o) => m.v(o[0], o[1], o[2], n, 2, c[0], c[1], c[2]));
    const e = [q[1] * u[2] - q[2] * u[1], q[2] * u[0] - q[0] * u[2], q[0] * u[1] - q[1] * u[0]], f = (e[0] * n[0] + e[1] * n[1] + e[2] * n[2]) > 0;
    if (f) m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]);
  }
}
/** A round body turned from a profile of radius and height. */
function turned(m: Sink, x: number, y: number, z: number, list: [number, number][], c: V, n = 24): void {
  for (let k = 0; k + 1 < list.length; k++) {
    const [r0, y0] = list[k], [r1, y1] = list[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / l, nr = (y1 - y0) / l;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, p = (t: number, r: number, h: number) => m.v(x + Math.cos(t) * r, y + h, z + Math.sin(t) * r, [Math.cos(t) * nr, ny, Math.sin(t) * nr], 2, c[0], c[1], c[2]), v = [p(a, r0, y0), p(b, r0, y0), p(b, r1, y1), p(a, r1, y1)]; m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); }
  }
}
/** A flat shape with a pointed or level head on an upright wall. `at` gives the place of a point so far along and so high. */
function pane(m: Sink, at: (u: number, y: number) => V, n: V, u0: number, u1: number, y0: number, y1: number, c: V, arch = 0): void {
  const mid = (u0 + u1) / 2, q: [number, number][] = [[u0, y0], [u1, y0], [u1, y1]];
  if (arch) for (let i = 1; i < 6; i++) { const t = (i / 6) * Math.PI; q.push([mid + Math.cos(t) * (u1 - u0) / 2, y1 + Math.sin(t) * arch]); }
  q.push([u0, y1]);
  const v = q.map(([u, y]) => { const p = at(u, y); return m.v(p[0], p[1], p[2], n, 2, c[0], c[1], c[2]); }), a = at(u0, y0), b = at(u1, y0), d = at(u1, y1), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], k = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
  for (let i = 1; i + 1 < v.length; i++) if (k > 0) m.idx.push(v[0], v[i], v[i + 1]); else m.idx.push(v[0], v[i + 1], v[i]);
}
/** One upright side of a round or many-sided body, seen from its middle: `out` from the middle, facing `a` (radians from east toward south). */
const side = (x: number, y: number, z: number, a: number, out: number) => ({ n: [Math.cos(a), 0, Math.sin(a)] as V, at: (u: number, h: number): V => [x + Math.cos(a) * out - Math.sin(a) * u, y + h, z + Math.sin(a) * out + Math.cos(a) * u] });
/** Swelling dome from radius r at the foot, for `turned`. */
const swell = (r: number, y: number, h: number, bulge = 0.04): [number, number][] => Array.from({ length: 11 }, (_, i) => { const t = (i / 10) * Math.PI / 2; return [r * Math.cos(t) ** 0.9 * (1 + bulge * Math.sin(t * 2)), y + h * Math.sin(t)] as [number, number]; });
const onion = (r: number, y: number, h: number): [number, number][] => ([[0.8, 0], [1, 0.09], [1.06, 0.2], [0.98, 0.33], [0.76, 0.47], [0.46, 0.6], [0.22, 0.71], [0.08, 0.82], [0.03, 1]] as [number, number][]).map(([a, b]) => [r * a, y + h * b]);
const GOLD = "d8a83a";
type Form = (m: Sink, b: House, ring: P2[], low: number) => void;
const FORMS: Record<string, Form> = {
  /** A natural arch, or a boulder on its pillar, in beds of sandstone. */
  stone(m, b) {
    const A = ARCHES.find((q) => q.id === b.id)!, a = (A.turn * Math.PI) / 180, ux = Math.sin(a), uz = -Math.cos(a), vx = Math.sin(a - Math.PI / 2), vz = -Math.cos(a - Math.PI / 2), base = linear(A.rgb).map((k) => k * 1.25) as V;
    const wave = (x: number, y: number, z: number) => Math.sin(x * 0.9 + y * 0.6 + 1) * Math.sin(z * 0.8 - y * 0.5) * 0.6 + Math.sin(x * 2.3 - z * 1.9 + y * 1.4) * 0.3 + Math.sin(y * 3.1 + x * 0.7) * 0.2;
    const paint = (y: number, k: number): V => { const t = 0.86 + 0.14 * Math.sin(y * 0.75 + Math.sin(y * 0.21) * 3) + 0.1 * Math.sin(y * 2.9) + 0.08 * k; return [base[0] * t, base[1] * t * (0.97 + 0.04 * Math.sin(y * 0.5)), base[2] * t]; };
    // Rings of points around the rock, joined one to the next.
    const rings: V[][] = [], R = 14;
    if (A.post) for (let i = 0; i < (A.post.length - 1) * 3 + 1; i++) { const k = Math.min(A.post.length - 2, Math.floor(i / 3)), f = i / 3 - k, [r0, y0] = A.post[k], [r1, y1] = A.post[k + 1], r = r0 + (r1 - r0) * f, y = y0 + (y1 - y0) * f; rings.push(Array.from({ length: R }, (_, q) => { const t = (-q / R) * Math.PI * 2, e = r * (1 + 0.1 * wave(Math.cos(t) * 3, y * 0.6, Math.sin(t) * 3)); return [Math.cos(t) * e * 1.05, y, Math.sin(t) * e * 0.85]; })); }
    else {
      const L = A.line!, at = (i: number) => L[Math.max(0, Math.min(L.length - 1, i))], S = 4;
      for (let i = 0; i < (L.length - 1) * S + 1; i++) {
        const k = Math.min(L.length - 2, Math.floor(i / S)), t = i / S - k, p = [at(k - 1), at(k), at(k + 1), at(k + 2)], c = [0, 1, 2, 3, 4].map((q) => 0.5 * (2 * p[1][q] + (p[2][q] - p[0][q]) * t + (2 * p[0][q] - 5 * p[1][q] + 4 * p[2][q] - p[3][q]) * t * t + (3 * p[1][q] - p[0][q] - 3 * p[2][q] + p[3][q]) * t ** 3)); c[3] = Math.min(c[3], Math.max(p[1][3], p[2][3]) + 0.4);
        const mu = (c[0] + c[2]) / 2, my = (c[1] + c[3]) / 2, hu = (c[2] - c[0]) / 2, hy = (c[3] - c[1]) / 2, half = Math.hypot(hu, hy), soft = Math.min(0.55, 0.035 * half + 0.12);
        rings.push(Array.from({ length: R }, (_, q) => { const w = (q / R) * Math.PI * 2, s = (v: number) => Math.sign(v) * Math.abs(v) ** 0.68, o = s(Math.cos(w)), d = s(Math.sin(w)) * c[4] / 2, g = 1 + (soft * wave(mu, my, d)) / Math.max(1, half); return [mu + hu * o * g, my + hy * o * g, d + soft * 0.8 * wave(my, mu, d)]; }));
      }
    }
    const put = (p: V): V => [b.cx + ux * p[0] + vx * p[2], A.low + p[1], b.cz + uz * p[0] + vz * p[2]];
    for (let i = 0; i + 1 < rings.length; i++) for (let q = 0; q < R; q++) {
      const j = (q + 1) % R, p = [rings[i][q], rings[i][j], rings[i + 1][j], rings[i + 1][q]].map(put), e = [0, 1, 2].map((k) => p[2][k] - p[0][k]), f = [0, 1, 2].map((k) => p[3][k] - p[1][k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1;
      const mid = [0, 1, 2].map((k) => (rings[i][q][k] + rings[i + 1][j][k]) / 2), heart = [0, 1, 2].map((k) => rings[i].reduce((t, r) => t + r[k], 0) / R), o = [mid[0] - heart[0], mid[1] - heart[1], mid[2] - heart[2]], w = [ux * o[0] + vx * o[2], o[1], uz * o[0] + vz * o[2]], out = n[0] * w[0] + n[1] * w[1] + n[2] * w[2] > 0 ? 1 : -1;
      const v = p.map((r) => { const c = paint(r[1] - A.low, wave(r[0] * 0.2, r[1] * 0.2, r[2] * 0.2)); return m.v(r[0], r[1], r[2], n.map((k) => (k / l) * out) as V, 2, c[0], c[1], c[2]); });
      if (out > 0) m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]);
    }
  },
  /** The mouth of a cave: a low arch in a limestone ledge, black within. */
  cavemouth(m, b, _ring, low) {
    const a = (Number(b.tags.turn) * Math.PI) / 180, fx = Math.sin(a), fz = -Math.cos(a), W = 9.5, H = b.h, N = 22, rough = (i: number, k: number) => Math.sin(i * 1.7 + k * 2.3) * 0.5 + Math.sin(i * 3.9 + k * 5.1) * 0.35;
    // across, up, out toward the visitor, shade
    const rows: [number, number, number, number][] = [[0.93, 0.72, -9, 0.02], [0.98, 0.78, -3, 0.1], [1, 0.8, 0.2, 0.42], [1.13, 0.93, 1, 1], [1.38, 1, -1.5, 1.06], [1.72, 0.86, -7, 0.98], [2.05, 0.45, -14, 0.92], [2.3, -0.12, -21, 0.9]], stone = linear("a99f8b");
    const at = (k: number, i: number): V => { const [w, h, d] = rows[k], t = (i / N) * Math.PI, r = k > 1 ? rough(i, k) * (0.35 + k * 0.12) : 0, u = -Math.cos(t) * (W * w + r), y = Math.sin(t) ** 0.8 * (H * h + r) - (i % N ? 0 : 1.5), o = d + r * 0.6; return [b.cx + fz * u + fx * o, low + y, b.cz - fx * u + fz * o]; };
    for (let k = 0; k + 1 < rows.length; k++) for (let i = 0; i < N; i++) {
      const p = [at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i)], e = [0, 1, 2].map((q) => p[2][q] - p[0][q]), f = [0, 1, 2].map((q) => p[3][q] - p[1][q]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1, s = -1, q = p.map((v, j) => { const c = rows[j < 2 ? k : k + 1][3] * (0.86 + 0.14 * Math.sin(i * 2.1 + k)); return m.v(v[0], v[1], v[2], n.map((o) => (o * s) / l) as V, 2, stone[0] * c, stone[1] * c, stone[2] * c); });
      m.idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
    pane(m, (u, y) => [b.cx + fz * u - fx * 8.6, low + y, b.cz - fx * u - fz * 8.6], [fx, 0, fz], -W * 1.05, W * 1.05, -2, H * 0.2, [0.002, 0.002, 0.003], H * 0.62);
  },
  /** Open ironwork on four legs, to the proportions of the tower in Paris: decks at 57.6, 115.7 and 276 m of 330. */
  eiffel(m, b, _ring, low) {
    const k = b.h / 330, c = linear(String(b.tags.facade_color).slice(1)), a = (Number(b.tags.turn) * Math.PI) / 180, P = (u: number, y: number, w: number): V => [b.cx + (u * Math.cos(a) - w * Math.sin(a)) * k, low + y * k, b.cz + (u * Math.sin(a) + w * Math.cos(a)) * k];
    const mix = (t: [number, number][], y: number) => { for (let i = 1; i < t.length; i++) if (y <= t[i][0]) { const [y0, v0] = t[i - 1], [y1, v1] = t[i]; return v0 + ((v1 - v0) * (y - y0)) / (y1 - y0); } return t[t.length - 1][1]; };
    const half = (y: number) => mix([[0, 62.4], [20, 51], [40, 41.5], [57.6, 34], [80, 26.5], [115.7, 18.6], [150, 12.8], [196, 8.6], [240, 6.4], [276, 5], [300, 4]], y), leg = (y: number) => mix([[0, 25], [57.6, 15.5], [115.7, 10.6], [170, 9.6], [196, 8.6]], y);
    const cage = (y0: number, y1: number, at: (y: number) => [number, number][], w: number) => { const A = at(y0), B = at(y1); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, a0 = P(A[i][0], y0, A[i][1]), a1 = P(A[j][0], y0, A[j][1]), b0 = P(B[i][0], y1, B[i][1]), b1 = P(B[j][0], y1, B[j][1]); beam(m, a0, b0, w * k * 1.7, c); beam(m, a0, b1, w * k * 0.8, c); beam(m, a1, b0, w * k * 0.8, c); beam(m, b0, b1, w * k, c); } };
    const levels = [2, 11, 20, 29, 38.5, 48, 57.6, 69, 80, 91, 103, 115.7, 129, 142, 155, 168, 182, 196];
    for (let i = 0; i + 1 < levels.length; i++) for (const [su, sw] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) cage(levels[i], levels[i + 1], (y) => { const o = half(y), n = Math.max(0, o - leg(y)); return [[su * o, sw * o], [su * n, sw * o], [su * n, sw * n], [su * o, sw * n]]; }, 1.15);
    for (let y = 196; y < 275; y += 13.3) cage(y, y + 13.4, (h) => { const o = half(h); return [[o, o], [-o, o], [-o, -o], [o, -o]]; }, 1);
    const slab = (y0: number, y1: number, o: number) => { const q = [[o, o], [-o, o], [-o, -o], [o, -o]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, mid = (y0 + y1) / 2; beam(m, P(q[i][0], mid, q[i][1]), P(q[j][0], mid, q[j][1]), (y1 - y0) * k, c); } for (const y of [y0 + 1, y1 - 1]) for (let t = -o + 2; t < o; t += 3.6) beam(m, P(t, y, -o), P(t, y, o), 3.7 * k, c, 3.7 * k); };
    slab(57, 62.5, 35.4); slab(115, 119.5, 20.4); slab(273, 279, 8.6);
    turned(m, b.cx, low, b.cz, [[5 * k, 279 * k], [5 * k, 288 * k], [3 * k, 295 * k], [1.6 * k, 301 * k], [0.9 * k, 330 * k], [0, 330 * k]], c, 10);
    // The arches between the feet, and the stone footings.
    for (let s = 0; s < 4; s++) for (const drop of [0, 4.4]) for (let i = 0; i < 14; i++) { const f = (q: number): V => { const t = (q / 14) * Math.PI, u = -Math.cos(t) * (38 - drop), y = 12 + Math.sin(t) * (40 - drop), o = half(y) - 0.6; return s === 0 ? P(u, y, o) : s === 1 ? P(u, y, -o) : s === 2 ? P(o, y, u) : P(-o, y, u); }; beam(m, f(i), f(i + 1), 1.5 * k, c); if (drop) beam(m, f(i), (() => { const t = (i / 14) * Math.PI, u = -Math.cos(t) * 38, y = 12 + Math.sin(t) * 40, o = half(y) - 0.6; return s === 0 ? P(u, y, o) : s === 1 ? P(u, y, -o) : s === 2 ? P(o, y, u) : P(-o, y, u); })(), 0.8 * k, c); }
    const stone = linear("b9ab93"); for (const [u, w] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) for (const [p, q] of [[62, 62], [38, 62], [38, 38], [62, 38]]) beam(m, P(u * p, -2, w * q), P(u * p, 4, w * q), 6 * k, stone);
  },
  /** Dome of the Rock: eight sides of about 20.6 m, white marble below and blue tiles above, a low lead roof, a tiled drum and the gilded dome. */
  rock(m, b, _ring, low) {
    const X = b.cx, Z = b.cz, R = 26.8, in_ = R * Math.cos(Math.PI / 8), a0 = (Number(b.tags.turn) * Math.PI) / 180, marble = linear("ddd8cb"), vein = linear("b9b4a8"), blue = linear("6793b3"), deep = linear("2f5688"), pale = linear("b5cdca"), dark = linear("3d6a78"), tile = linear("8ea5a6"), lead = linear("8b8f90"), gold = linear(GOLD), half = R * Math.sin(Math.PI / 8);
    for (let k = 0; k < 8; k++) {
      const s = side(X, low, Z, a0 + k * Math.PI / 4, in_), o = side(X, low, Z, a0 + k * Math.PI / 4, in_ + 0.06), q = side(X, low, Z, a0 + k * Math.PI / 4, in_ + 0.12);
      pane(m, s.at, s.n, -half, half, -1, 5.6, marble); pane(m, s.at, s.n, -half, half, 5.6, 12.2, blue);
      pane(m, o.at, o.n, -half, half, 5.5, 5.9, deep); pane(m, o.at, o.n, -half, half, 9.6, 9.9, pale); pane(m, o.at, o.n, -half, half, 10.9, 12.2, deep); pane(m, q.at, q.n, -half, half, 11.2, 11.75, linear("e9ecea"));
      const door = k % 2 === 0;
      for (let i = -3; i <= 3; i++) {
        const u = i * 2.72; if (door && !i) continue;
        pane(m, o.at, o.n, u - 1.02, u + 1.02, 0.7, 5.1, i % 2 ? vein : linear("cfc9bb"));
        pane(m, o.at, o.n, u - 1.05, u + 1.05, 6.1, 8.2, pale, 1.05); if (Math.abs(i) < 3) pane(m, q.at, q.n, u - 0.78, u + 0.78, 6.3, 8.1, dark, 0.8); else pane(m, q.at, q.n, u - 0.78, u + 0.78, 6.3, 8.1, deep, 0.8);
      }
      if (door) { // a porch before each of the four doors
        const f = side(X, low, Z, a0 + k * Math.PI / 4, in_ + 2.6), g = side(X, low, Z, a0 + k * Math.PI / 4, in_ + 2.68);
        pane(m, q.at, q.n, -1.35, 1.35, 0, 4.1, linear("4d5f57")); pane(m, q.at, q.n, -1.35, 1.35, 6.1, 8.2, pale, 1.05);
        if (k !== 2) { for (const u of [-3.9, -2.1, 2.1, 3.9]) { const p = f.at(u, 0); turned(m, p[0], p[1], p[2], [[0.36, 0], [0.36, 0.4], [0.24, 0.5], [0.24, 3.3], [0.36, 3.8]], marble, 8); } pane(m, f.at, f.n, -4.4, 4.4, 3.8, 5, marble); pane(m, g.at, g.n, -1.6, 1.6, 3.8, 5, linear("a9a392")); for (let i = 0; i < 7; i++) { const t0 = (i / 7) * Math.PI, t1 = ((i + 1) / 7) * Math.PI, c = (t: number, d: number) => side(X, low, Z, a0 + k * Math.PI / 4, in_ + d).at(-Math.cos(t) * 2.2, 5 + Math.sin(t) * 1.9); const n: V = [-Math.sin(a0 + k * Math.PI / 4) * -Math.cos((t0 + t1) / 2), Math.sin((t0 + t1) / 2), Math.cos(a0 + k * Math.PI / 4) * -Math.cos((t0 + t1) / 2)], v = [c(t0, 0), c(t1, 0), c(t1, 2.7), c(t0, 2.7)].map((p) => m.v(p[0], p[1], p[2], n, 2, lead[0], lead[1], lead[2])); m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3], v[0], v[2], v[1], v[0], v[3], v[2]); } beam(m, side(X, low, Z, a0 + k * Math.PI / 4, in_).at(0, 4.9), f.at(0, 4.9), 0.3, marble); for (const u of [-3.2, 3.2]) beam(m, side(X, low, Z, a0 + k * Math.PI / 4, in_).at(u, 4.7), side(X, low, Z, a0 + k * Math.PI / 4, in_ + 2.5).at(u, 4.7), 2.3, marble); }
        else { for (let u = -8; u <= 8; u += 2) { const p = f.at(u, 0); turned(m, p[0], p[1], p[2], [[0.3, 0], [0.22, 0.4], [0.22, 3.1], [0.34, 3.6]], marble, 8); } pane(m, f.at, f.n, -8.6, 8.6, 3.6, 4.6, marble); for (const u of [-6.9, -4.6, -2.3, 0, 2.3, 4.6, 6.9]) beam(m, side(X, low, Z, a0 + k * Math.PI / 4, in_).at(u, 4.4), side(X, low, Z, a0 + k * Math.PI / 4, in_ + 2.5).at(u, 4.4), 2.3, marble); }
      }
    }
    const V8 = (r: number, h: number, k: number): V => { const a = a0 + (k + 0.5) * Math.PI / 4; return [X + Math.cos(a) * r, low + h, Z + Math.sin(a) * r]; };
    for (let k = 0; k < 8; k++) { const n: V = [Math.cos(a0 + (k + 1) * Math.PI / 4) * 0.22, 0.975, Math.sin(a0 + (k + 1) * Math.PI / 4) * 0.22], v = [V8(R - 0.4, 11.2, k), V8(R - 0.4, 11.2, k + 1), V8(10.4, 14.4, k + 1), V8(10.4, 14.4, k)].map((p) => m.v(p[0], p[1], p[2], n, 2, lead[0], lead[1], lead[2])); m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); }
    turned(m, X, low, Z, [[11.3, 13], [11.3, 19.6]], tile, 32); turned(m, X, low, Z, [[11.36, 14.2], [11.36, 14.9]], deep, 32); turned(m, X, low, Z, [[11.4, 19], [11.4, 19.7]], linear("4a4a44"), 32); turned(m, X, low, Z, [[11.4, 19.7], [11.8, 20], [11.8, 20.5], [10.9, 20.7]], gold, 32);
    for (let k = 0; k < 16; k++) { const s = side(X, low, Z, a0 + (k + 0.5) * Math.PI / 8, 11.45), o = side(X, low, Z, a0 + (k + 0.5) * Math.PI / 8, 11.52); pane(m, s.at, s.n, -0.95, 0.95, 15.2, 17.3, pale, 0.95); if (k % 4) pane(m, o.at, o.n, -0.68, 0.68, 15.4, 17.2, dark, 0.7); }
    turned(m, X, low, Z, swell(10.9, 20.7, 11.8), gold, 40); turned(m, X, low, Z, [[0.35, 32.2], [0.5, 32.7], [0.12, 33.2], [0.4, 33.6], [0.1, 34], [0.06, 36], [0, 36]], gold, 8);
    for (let i = 0; i < 12; i++) { const p = (t: number): V => [X + Math.cos(t) * 0.55, low + 34.9 + Math.sin(t) * 0.55, Z]; beam(m, p((i / 6) * Math.PI), p(((i + 1) / 6) * Math.PI), 0.14, gold); }
  },
  /** Dome of the Chain: two open rings of columns under a small lead dome. */
  chain(m, b, _ring, low) {
    const X = b.cx, Z = b.cz, stone = linear("d9d3c4"), blue = linear("7d9fae"), lead = linear("9a9c9c");
    for (const [n, r] of [[11, 6.7], [6, 3.2]]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.3; turned(m, X + Math.cos(a) * r, low, Z + Math.sin(a) * r, [[0.32, 0], [0.2, 0.35], [0.2, 2.5], [0.34, 3]], stone, 8); }
    turned(m, X, low, Z, [[6.6, 3.9], [6.6, 3.1], [7.1, 3.1], [7.1, 4.4]], blue, 11); turned(m, X, low, Z, [[7.1, 4.4], [3.7, 5.3]], lead, 11); turned(m, X, low, Z, [[3.6, 3.2], [3.6, 6.9]], blue, 6); turned(m, X, low, Z, swell(3.5, 6.9, 3.4), lead, 16); turned(m, X, low, Z, [[0.1, 10.2], [0.05, 11.2], [0, 11.2]], linear(GOLD), 6);
  },
  /** Church of the Holy Sepulchre: the great dome over the tomb, the smaller one over the choir, the crusader front with its walled-up right door, and the shortened bell tower. */
  sepulchre(m, b, _ring, low) {
    const X = b.cx, Z = b.cz, stone = linear("d2c3a2"), shade = linear("a8987a"), dark = linear("3b3a38"), wood = linear("54402e"), lead = linear("8d9698"), white = linear("dcd6c8"), at = (x: number, y: number, z: number): V => [X + x, low + y, Z + z];
    turned(m, X, low, Z, [[11.6, 8], [11.6, 22.5], [12, 22.7], [12, 23.3], [11.2, 23.5]], stone, 32); for (let k = 0; k < 16; k++) { const s = side(X, low, Z, (k / 16) * Math.PI * 2, 11.68); pane(m, s.at, s.n, -0.75, 0.75, 18.4, 20.7, dark, 0.75); }
    turned(m, X, low, Z, swell(11.1, 23.5, 10.2, 0), lead, 36); for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; for (let i = 0; i < 6; i++) { const p = (j: number): V => { const t = (j / 7) * Math.PI / 2; return at(Math.cos(a) * 11.15 * Math.cos(t) ** 0.9, 23.5 + 10.25 * Math.sin(t), Math.sin(a) * 11.15 * Math.cos(t) ** 0.9); }; beam(m, p(i), p(i + 1), 0.28, white); } }
    const cross = (x: number, y: number, z: number, h: number) => { const g = linear(GOLD); beam(m, at(x, y, z), at(x, y + h, z), 0.24, g); beam(m, at(x - h * 0.3, y + h * 0.66, z), at(x + h * 0.3, y + h * 0.66, z), 0.24, g); };
    turned(m, X, low, Z, [[2, 33], [2, 34.2], [0, 35]], white, 12); cross(0, 34.6, 0, 3);
    turned(m, X + 25, low, Z - 2, [[6.4, 8], [6.4, 23.6], [6.8, 23.8], [6.8, 24.3], [6, 24.5]], stone, 16); for (let k = 0; k < 8; k++) { const s = side(X + 25, low, Z - 2, ((k + 0.5) / 8) * Math.PI * 2, 6.45); pane(m, s.at, s.n, -0.5, 0.5, 20.6, 22.2, dark, 0.5); }
    turned(m, X + 25, low, Z - 2, swell(5.9, 24.5, 5.8, 0), white, 24); cross(25, 30.2, -2, 2.4);
  },
  /** The front of that church on its courtyard. */
  parvis(m, b, _ring, low) {
    const X = b.cx, Z = b.cz, stone = linear("d2c3a2"), shade = linear("a8987a"), dark = linear("3b3a38"), wood = linear("54402e"), at = (x: number, y: number, z: number): V => [X + x, low + y, Z + z];
    // The front on the courtyard, which looks south.
    const z = -0.75, tilt = -0.075, f = (d: number) => ({ at: (u: number, y: number): V => at(u - 8.7, y, z + d + u * tilt), n: [0.075, 0, 0.997] as V });
    const g = f(0), h = f(0.1), i2 = f(0.18), k2 = f(0.26);
    pane(m, g.at, g.n, 1.2, 16.2, 0, 13.6, stone); for (const y of [7.6, 13.6]) beam(m, g.at(1, y), g.at(16.4, y), 0.7, shade);
    for (const [c, open] of [[5.6, true], [11.4, false]] as [number, boolean][]) {
      pane(m, h.at, h.n, c - 2.5, c + 2.5, 0, 4.3, shade, 2.6); pane(m, i2.at, i2.n, c - 2, c + 2, 0, 4.2, linear("c2b28f"), 2.2); pane(m, k2.at, k2.n, c - 1.55, c + 1.55, 0, 4, open ? wood : linear("b9a987"), open ? 0 : 1.6);
      pane(m, h.at, h.n, c - 2.2, c + 2.2, 8.2, 10.6, shade, 2.1); pane(m, i2.at, i2.n, c - 1.7, c + 1.7, 8.4, 10.5, linear("c2b28f"), 1.7); pane(m, k2.at, k2.n, c - 1.05, c + 1.05, 8.5, 10.3, dark, 1.1);
      for (const s of [-2.6, 2.6]) turned(m, X - 8.7 + c + s, low, Z + z + 0.45 + (c + s) * tilt, [[0.24, 0], [0.16, 0.3], [0.16, 3.7], [0.3, 4.2]], linear("cfc8ba"), 8);
    }
    for (const u of [10.6, 11]) beam(m, f(0.7).at(u, 8), f(0.35).at(u, 10.2), 0.08, wood); for (let y = 8.3; y < 10.1; y += 0.42) beam(m, f(0.6).at(10.6, y), f(0.6).at(11, y), 0.06, wood); // the ladder nobody may move
    const T = (y0: number, y1: number, w: number) => sculpt(m, { ...b, id: "", h: y1, min: y0, tags: { facade_color: "#cbbb98", roof_color: "#b7a888" } }, [[X - 13.3 - w, Z + 4.4 - w], [X - 13.3 + w, Z + 4.4 - w], [X - 13.3 + w, Z + 4.4 + w], [X - 13.3 - w, Z + 4.4 + w]], low);
    T(0, 23.5, 4.3); T(23.5, 24.1, 4.5); for (const a of [0, 1, 2, 3]) { const s = side(X - 13.3, low, Z + 4.4, a * Math.PI / 2, 4.36), o = side(X - 13.3, low, Z + 4.4, a * Math.PI / 2, 4.42); for (const y of [9, 16.4]) { pane(m, s.at, s.n, -2.5, 2.5, y, y + 3.2, shade, 2.4); for (const u of [-1.1, 1.1]) pane(m, o.at, o.n, u - 0.8, u + 0.8, y + 0.2, y + 3, dark, 0.8); } }
    turned(m, X - 13.3, low, Z + 4.4, [[2.2, 24], [2.2, 25.4]], stone, 12); turned(m, X - 13.3, low, Z + 4.4, swell(2.1, 25.4, 2, 0), linear("a4553f"), 12);
  },
  /** The porch along the north side of Al-Aqsa: seven arches, the middle one tallest, under battlements. */
  porch(m, b, _ring, low) {
    const a = -99.5 * Math.PI / 180, stone = linear("cfc3a8"), shade = linear("a39878"), dark = linear("45423c"), s = side(b.cx, low, b.cz, a, 0.3), q = side(b.cx, low, b.cz, a, 0.42), w = side(b.cx, low, b.cz, a, 0.54);
    pane(m, s.at, s.n, -27.5, 27.5, -1, 10.5, stone); pane(m, s.at, s.n, -4.6, 4.6, 10.5, 13.4, stone); beam(m, s.at(-27.5, 10.5), s.at(27.5, 10.5), 0.7, stone); beam(m, s.at(-4.8, 13.4), s.at(4.8, 13.4), 0.7, stone);
    for (let i = -3; i <= 3; i++) { const u = i * 7.7, r = i ? 2.6 : 3, y = i ? 4.4 : 5.6; pane(m, q.at, q.n, u - r - 0.5, u + r + 0.5, 0, y, shade, r + 0.9); pane(m, w.at, w.n, u - r, u + r, 0, y, dark, r + 0.4); }
    for (let u = -27; u <= 27.1; u += 1.8) beam(m, s.at(u, 10.7), s.at(u, 11.7), 0.8, stone); for (let u = -4.4; u <= 4.5; u += 1.75) beam(m, s.at(u, 13.6), s.at(u, 14.6), 0.8, stone);
  },
  /** A row of pointed arches on slim piers, open to walk through. */
  arcade(m, b, ring, low) {
    let L = 0, ux = 1, uz = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > L) { L = l; ux = (q[0] - p[0]) / l; uz = (q[1] - p[1]) / l; } });
    const U = ring.map((p) => (p[0] - b.cx) * ux + (p[1] - b.cz) * uz), u0 = Math.min(...U), u1 = Math.max(...U), n = Math.max(2, Math.round((u1 - u0) / 3.7)), w = (u1 - u0) / n, stone = linear("d3c6aa"), P = (u: number, y: number): V => [b.cx + ux * u, low + y, b.cz + uz * u];
    for (let i = 0; i <= n; i++) { const u = u0 + i * w, end = i === 0 || i === n; if (end) beam(m, P(u, -3), P(u, b.h), 1.5, stone); else { const p = P(u, 0); turned(m, p[0], p[1], p[2], [[0.5, -3], [0.5, 0.4], [0.32, 0.6], [0.3, 3.2], [0.55, 3.7]], stone, 8); } }
    for (let i = 0; i < n; i++) { const c = u0 + (i + 0.5) * w, r = w / 2 - 0.3; for (let k = 0; k < 6; k++) { const a = (t: number): [number, number] => [c - Math.cos(t) * r, 3.6 + Math.sin(t) * r * 1.15], p = a((k / 6) * Math.PI), q = a(((k + 1) / 6) * Math.PI), y = (p[1] + q[1]) / 2 + 0.2; for (const s of [-1, 1]) { const nn: V = [-uz * s, 0, ux * s], v = [[p[0], p[1]], [q[0], q[1]], [q[0], b.h - 0.4], [p[0], b.h - 0.4]].map(([u, h]) => m.v(b.cx + ux * u - uz * s * 0.5, low + h, b.cz + uz * u + ux * s * 0.5, nn, 2, stone[0], stone[1], stone[2])); if (s < 0) m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); } beam(m, P(p[0], y), P(q[0], y), 0.4, stone); } }
    beam(m, P(u0 - 0.6, b.h - 0.3), P(u1 + 0.6, b.h - 0.3), 1.3, stone);
  },
  /** A small domed shrine. */
  shrine(m, b, ring, low) {
    const r = Math.sqrt(b.area / Math.PI), wall = b.h - r * 0.95; sculpt(m, { ...b, id: "", h: wall, min: 0, tags: { facade_color: "#d3c6aa", roof_color: "#c9bda2" } }, ring, low);
    turned(m, b.cx, low, b.cz, [[r * 0.8, wall], [r * 0.8, wall + r * 0.2]], linear("cbbd9f"), 16); turned(m, b.cx, low, b.cz, swell(r * 0.8, wall + r * 0.2, r * 0.75), linear("8b8f90"), 16);
    for (let i = 0; i < 4; i++) { const q = side(b.cx, low, b.cz, i * Math.PI / 2 + 0.14, r * 0.95); pane(m, q.at, q.n, -r * 0.3, r * 0.3, 0, wall * 0.55, linear("4a463f"), r * 0.3); }
  },
  /** Church of All Nations in Gethsemane: columned porch to the west under a gilded mosaic gable, and twelve low domes. */
  nations(m, b, _ring, low) {
    const a = -8.5 * Math.PI / 180, X = b.cx, Z = b.cz, c = Math.cos(a), s = Math.sin(a), stone = linear("d6c8ab"), pink = linear("c9b296"), dark = linear("3f3a35"), at = (u: number, y: number, w: number): V => [X + u * c - w * s, low + y, Z + u * s + w * c];
    // u runs east from the front, w along the front.
    for (const [w0, w1, y1] of [[-10.2, 10.2, 11.4]]) { const f = (d: number) => ({ at: (w: number, y: number): V => at(-18 - d, y, w), n: [-c, 0, -s] as V }), g = f(0.02), h = f(-3.4); pane(m, h.at, h.n, w0, w1, 0, 9, dark);
      for (const w of [-9.4, -3.3, 3.3, 9.4]) for (const [p, q] of [[-18, -0.55], [-18, 0.55], [-17, -0.55], [-17, 0.55]]) { const v = at(p, 0, w + q); turned(m, v[0], v[1], v[2], [[0.5, 0], [0.36, 0.5], [0.34, 5.4], [0.55, 6.2]], pink, 8); }
      for (const w of [-9.4, -3.3, 3.3, 9.4]) beam(m, at(-17.5, 6.2, w), at(-17.5, 9.5, w), 2.1, stone);
      for (const w of [-6.35, 0, 6.35]) for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI, u = ((i + 1) / 8) * Math.PI, p = (t2: number) => at(-17.5, 6.5 + Math.sin(t2) * 2.3, w - Math.cos(t2) * 2.2); beam(m, p(t), p(u), 1.1, stone); }
      pane(m, g.at, g.n, w0, w1, 9.1, y1, stone); beam(m, at(-17.6, 11.4, w0 - 0.3), at(-17.6, 11.4, w1 + 0.3), 0.7, stone);
      const e = f(0.05), k = f(0.12), v = (q: [number, number][], F: typeof e, col: V) => { const V3 = q.map(([w, y]) => { const p = F.at(w, y); return m.v(p[0], p[1], p[2], F.n, 2, col[0], col[1], col[2]); }); m.idx.push(V3[0], V3[1], V3[2], V3[0], V3[2], V3[1]); };
      v([[-8.6, 11.8], [8.6, 11.8], [0, 16.9]], e, stone); v([[-7.2, 12.2], [7.2, 12.2], [0, 16.3]], k, linear("c4a25c")); for (const [w, col] of [[-3, "7c5a4a"], [0, "8a6248"], [3, "5b6a7c"]] as [number, string][]) v([[w - 0.8, 12.3], [w + 0.8, 12.3], [w, w ? 14.6 : 16]], f(0.18), linear(col));
      beam(m, at(-17.6, 11.8, -8.8), at(-17.6, 17.1, 0), 0.6, stone); beam(m, at(-17.6, 11.8, 8.8), at(-17.6, 17.1, 0), 0.6, stone); const g2 = linear(GOLD); beam(m, at(-17.6, 17, 0), at(-17.6, 19.4, 0), 0.2, g2); beam(m, at(-17.6, 18.7, -0.6), at(-17.6, 18.7, 0.6), 0.2, g2); }
    for (let i = 0; i < 4; i++) for (let j = -1; j <= 1; j++) { const p = at(-11 + i * 7.6, 0, j * 6.2); turned(m, p[0], p[1], p[2], [[3, 11], [3, 12.2]], stone, 16); turned(m, p[0], p[1], p[2], swell(2.95, 12.2, 1.9, 0), linear("8e9496"), 16); }
  },
  /** Church of Mary Magdalene: white stone and seven gilded onion domes. */
  magdalene(m, b, _ring, low) {
    const X = b.cx, Z = b.cz, stone = linear("e6dfd0"), gold = linear(GOLD), dark = linear("4a4d50"), dome = (x: number, z: number, y0: number, y1: number, r: number, h: number) => { turned(m, X + x, low, Z + z, [[r * 0.86, y0], [r * 0.86, y1], [r, y1 + 0.2]], stone, 12); for (let k = 0; k < 8; k++) { const s = side(X + x, low, Z + z, (k / 8) * Math.PI * 2, r * 0.88); pane(m, s.at, s.n, -r * 0.14, r * 0.14, y0 + (y1 - y0) * 0.4, y1 - r * 0.35, dark, r * 0.14); } turned(m, X + x, low, Z + z, onion(r, y1 + 0.2, h), gold, 16); beam(m, [X + x, low + y1 + h, Z + z], [X + x, low + y1 + h + 1.4, Z + z], 0.12, gold); beam(m, [X + x - 0.45, low + y1 + h + 1, Z + z], [X + x + 0.45, low + y1 + h + 1, Z + z], 0.12, gold); };
    sculpt(m, { ...b, id: "", h: 15, min: 0, tags: { facade_color: "#e6dfd0", roof_color: "#c9c3b4" } }, [[X - 7, Z - 6.5], [X + 7.5, Z - 6.5], [X + 7.5, Z + 6.5], [X - 7, Z + 6.5]], low);
    for (const a of [0, 1, 2, 3]) { const d = a % 2 ? 6.55 : a ? 7.05 : 7.55, s = side(X, low, Z, a * Math.PI / 2, d); for (const u of [-3.6, 0, 3.6]) pane(m, s.at, s.n, u - 0.65, u + 0.65, 6, 9.6, dark, 0.7); }
    dome(0, 0, 14.5, 21, 3, 6.2); for (const [x, z] of [[-4.9, -4.4], [4.9, -4.4], [-4.9, 4.4], [4.9, 4.4]]) dome(x, z, 14.5, 18.2, 1.6, 3.6); dome(-8, 0, 12, 17.4, 1.7, 3.8); dome(8.4, 0, 9, 13, 1.5, 3.2);
  },
  /** Basilica of the Annunciation: an eight-sided drum, a tall fluted concrete cone like an upturned lily, and a lantern. */
  annunciation(m, b, _ring, low) {
    const X = b.cx, Z = b.cz, pale = linear("dfd8c8"), grey = linear("aeaaa0"), dark = linear("4b4f52"), rose = linear("c9a68e"), a0 = Math.PI / 8;
    const ring8 = (list: [number, number][], c: V) => { for (let k = 0; k + 1 < list.length; k++) for (let i = 0; i < 8; i++) { const [r0, y0] = list[k], [r1, y1] = list[k + 1], a = a0 + (i / 8) * Math.PI * 2, e = a + Math.PI / 4, mid = a + Math.PI / 8, l = Math.hypot(r1 - r0, y1 - y0) || 1, n: V = [Math.cos(mid) * (y1 - y0) / l, (r0 - r1) / l, Math.sin(mid) * (y1 - y0) / l], p = (t: number, r: number, y: number) => m.v(X + Math.cos(t) * r, low + y, Z + Math.sin(t) * r, n, 2, c[0], c[1], c[2]), v = [p(a, r0, y0), p(e, r0, y0), p(e, r1, y1), p(a, r1, y1)]; m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); } };
    ring8([[11.4, 10], [11.4, 20], [10.6, 20.4]], pale); ring8([[10.4, 20.2], [10.4, 26.2]], rose); ring8([[11.2, 26.2], [11.2, 27.2], [10.2, 27.4]], pale); ring8([[10.2, 27.2], [7.6, 33.5], [5.3, 40], [3.5, 47]], grey); ring8([[4, 46.8], [4, 47.6], [2.5, 47.8]], pale); ring8([[2.3, 47.6], [2.3, 51.2]], dark); ring8([[3, 51.2], [3, 51.7], [0, 55]], grey);
    for (let i = 0; i < 8; i++) { const s = side(X, low, Z, a0 + (i + 0.5) * Math.PI / 4, 10.4 * Math.cos(Math.PI / 8) + 0.06); for (const u of [-2.4, -0.8, 0.8, 2.4]) pane(m, s.at, s.n, u - 0.5, u + 0.5, 21.2, 25.2, dark); }
    for (let i = 0; i < 16; i++) { const a = a0 + (i / 16) * Math.PI * 2, k = i % 2 ? Math.cos(Math.PI / 8) : 1, p = (r: number, y: number): V => [X + Math.cos(a) * r * k, low + y, Z + Math.sin(a) * r * k], l: [number, number][] = [[10.3, 27.3], [7.7, 33.5], [5.4, 40], [3.6, 47]]; for (let j = 0; j < 3; j++) beam(m, p(...l[j]), p(...l[j + 1]), i % 2 ? 0.3 : 0.5, pale); }
    for (let i = 0; i < 8; i++) { const a = a0 + (i / 8) * Math.PI * 2; beam(m, [X + Math.cos(a) * 2.5, low + 47.5, Z + Math.sin(a) * 2.5], [X + Math.cos(a) * 2.5, low + 51.4, Z + Math.sin(a) * 2.5], 0.35, pale); }
    const g = linear("8f8a7c"); beam(m, [X, low + 54.6, Z], [X, low + 58, Z], 0.22, g); beam(m, [X - 0.9, low + 56.8, Z], [X + 0.9, low + 56.8, Z], 0.22, g);
  },
  /** An observation wheel: a tube rim on thin cables, round cabins outside it, and legs to the hub. */
  wheel(m, b, _ring, low) {
    const c = linear(String(b.tags.facade_color).slice(1)), D = Number(b.tags.wide), R = D / 2, hub = b.h - R, a = (Number(b.tags.turn) * Math.PI) / 180, ux = Math.sin(a), uz = -Math.cos(a), at = (r: number, t: number, o: number): V => [b.cx + ux * Math.cos(t) * r - uz * o, low + hub + Math.sin(t) * r, b.cz + uz * Math.cos(t) * r + ux * o];
    const eye = b.id === "londoneye", n = eye ? 32 : 28, dark = linear("5d6a74"), rim = R - 4.5;
    for (let i = 0; i < n * 2; i++) { const t = (i / n) * Math.PI, u = ((i + 1) / n) * Math.PI; if (eye) { for (const o of [-3, 3]) beam(m, at(rim, t, o), at(rim, u, o), 0.8, c); beam(m, at(rim - 4, t, 0), at(rim - 4, u, 0), 0.8, c); beam(m, at(rim, t, i % 2 ? 3 : -3), at(rim - 4, u, 0), 0.4, c); } else beam(m, at(rim, t, 0), at(rim, u, 0), 2.1, c); }
    for (let i = 0; i < n * 2; i++) { const t = (i / n) * Math.PI; beam(m, at(rim, t, 0), at(2, t, i % 2 ? 5 : -5), 0.16, c); }
    for (let i = 0; i < n; i++) { const p = at(R - 1.6, ((i + 0.5) / n) * Math.PI * 2, 0); turned(m, p[0], p[1], p[2], [[0, -3.2], [2.2, -2.4], [3.1, 0], [2.2, 2.4], [0, 3.2]], dark, 8); }
    beam(m, at(0, 0, -9), at(0, 0, 9), 4.4, c);
    const foot = (u: number, o: number): V => [b.cx + ux * u - uz * o, low - 1, b.cz + uz * u + ux * o];
    if (eye) for (const u of [-20, 20]) beam(m, foot(u, 38), at(0, 0, 8), 3.4, c, 2.2);
    else for (const o of [-1, 1]) for (const u of [-26, 26]) beam(m, foot(u, o * 17), at(0, 0, o * 8), 2.9, c, 2.4);
  },
  /** The Strat: three legs meet at 80 m, a round shaft carries the twelve storeys of the pod from 236 m, and a mast tops out at 350 m. */
  strat(m, b, _ring, low) {
    const c = linear(String(b.tags.facade_color).slice(1)), glass = linear("55646e"), t = (list: [number, number][], q = c, n = 24) => turned(m, b.cx, low, b.cz, list, q, n);
    t([[25, -1], [25, 11], [0, 11]], linear("cfc4ae"));
    t([[6.4, 0], [6.4, 80], [5.8, 236]]);
    for (const k of [0, 1, 2]) { const a = (k / 3) * Math.PI * 2 + 0.5; for (let i = 0; i < 6; i++) { const f = (v: number): V => { const y = v * 80 / 6, r = 5 + 17 * (1 - v / 6) ** 1.7; return [b.cx + Math.cos(a) * r, low + y, b.cz + Math.sin(a) * r]; }; beam(m, f(i), f(i + 1), 7 - i * 0.4, c, 6.6 - i * 0.4); } }
    t([[5.8, 234], [8, 238], [13, 247], [14, 250]]); t([[14, 250], [19, 259]], glass); t([[19, 259], [20.5, 261]]); t([[20.5, 261], [20.5, 266]], glass); t([[21, 266], [21, 268.5], [13, 271], [13, 279], [9, 281], [9, 290], [3, 294], [2.4, 316], [1.1, 318], [0.6, 350.2], [0, 350.2]]);
  },
};
