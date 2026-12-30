import type { House } from "./place";
import { SHELLS } from "./made";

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
type Form = (m: Sink, b: House, ring: P2[], low: number) => void;
const FORMS: Record<string, Form> = {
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
