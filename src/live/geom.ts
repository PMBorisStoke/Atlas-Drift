/** Small planar geometry helpers for the in-browser tile builder. */

export type XY = [number, number];

export function hypot(dx: number, dz: number): number {
  return Math.hypot(dx, dz);
}

export function dist(a: XY, b: XY): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function signedArea(ring: XY[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x, z] = ring[i], [x2, z2] = ring[(i + 1) % ring.length];
    a += x * z2 - x2 * z;
  }
  return a / 2;
}

export function orient(ring: XY[], ccw = true): XY[] {
  const a = signedArea(ring);
  if ((ccw && a < 0) || (!ccw && a > 0)) return ring.slice().reverse();
  return ring;
}

export function pointInRing(x: number, z: number, ring: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-12) + xi) inside = !inside;
  }
  return inside;
}

export function pointInPoly(x: number, z: number, rings: XY[][]): boolean {
  if (!rings.length || !pointInRing(x, z, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (pointInRing(x, z, rings[i])) return false;
  return true;
}

export function closestOnSeg(px: number, pz: number, ax: number, az: number, bx: number, bz: number): { x: number; z: number; t: number; d: number } {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-12;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  const x = ax + dx * t, z = az + dz * t;
  return { x, z, t, d: Math.hypot(px - x, pz - z) };
}

export function closestOnLine(px: number, pz: number, line: XY[]): { x: number; z: number; i: number; t: number; d: number; tx: number; tz: number } {
  let x = line[0][0], z = line[0][1], i = 0, t = 0, d2 = Infinity;
  for (let k = 0; k + 1 < line.length; k++) {
    const a = line[k], b = line[k + 1], ax = a[0], az = a[1], dx = b[0] - ax, dz = b[1] - az;
    let u = ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1e-12);
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    const hx = ax + dx * u, hz = az + dz * u, q = (px - hx) * (px - hx) + (pz - hz) * (pz - hz);
    if (q < d2) { d2 = q; x = hx; z = hz; i = k; t = u; }
  }
  if (d2 === Infinity) return { x, z, i, t, d: Infinity, tx: 1, tz: 0 };
  const dx = line[i + 1][0] - line[i][0], dz = line[i + 1][1] - line[i][1], L = Math.hypot(dx, dz) || 1;
  return { x, z, i, t, d: Math.hypot(px - x, pz - z), tx: dx / L, tz: dz / L };
}

export function lineLength(line: XY[]): number {
  let L = 0;
  for (let i = 0; i < line.length - 1; i++) L += dist(line[i], line[i + 1]);
  return L;
}

/** Buffer a polyline into one ring per segment, plus joint discs as octagons. */
export function bufferLine(line: XY[], half: number): XY[][] {
  const out: XY[][] = [];
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    if (L < 0.05) continue;
    const nx = (-dz / L) * half, nz = (dx / L) * half;
    out.push(orient([[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]]));
  }
  for (const [x, z] of line) out.push(disc(x, z, half, 8));
  return out;
}

export function disc(x: number, z: number, r: number, n = 10): XY[] {
  const ring: XY[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ring.push([x + Math.cos(a) * r, z + Math.sin(a) * r]);
  }
  return orient(ring);
}

export function bounds(ring: XY[]): [number, number, number, number] {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of ring) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  return [x0, z0, x1, z1];
}

export function centroid(ring: XY[]): XY {
  let x = 0, z = 0;
  for (const p of ring) { x += p[0]; z += p[1]; }
  return [x / ring.length, z / ring.length];
}

export function primaryAxis(ring: XY[]): number {
  let best = 0, len = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const L = dist(a, b);
    if (L > len) { len = L; best = Math.atan2(b[1] - a[1], b[0] - a[0]); }
  }
  return best;
}

/** Keep vertices about `step` metres apart so offset ribbons stay smooth. */
export function densify(line: XY[], step = 1.5): XY[] {
  if (line.length < 2) return line.slice();
  const out: XY[] = [line[0]];
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const L = dist(a, b);
    const n = Math.max(1, Math.ceil(L / step));
    for (let s = 1; s <= n; s++) {
      const t = s / n;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** Offset a polyline to the left of travel by `dist` metres (negative = right). */
export function offsetPolyline(line: XY[], distOff: number): XY[] {
  if (line.length < 2) return line.slice();
  const out: XY[] = [];
  for (let i = 0; i < line.length; i++) {
    const prev = line[Math.max(0, i - 1)], next = line[Math.min(line.length - 1, i + 1)];
    let dx = next[0] - prev[0], dz = next[1] - prev[1];
    if (i > 0 && i < line.length - 1) {
      const d1x = line[i][0] - line[i - 1][0], d1z = line[i][1] - line[i - 1][1];
      const d2x = line[i + 1][0] - line[i][0], d2z = line[i + 1][1] - line[i][1];
      const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1;
      const n1x = -d1z / l1, n1z = d1x / l1, n2x = -d2z / l2, n2z = d2x / l2;
      let mx = n1x + n2x, mz = n1z + n2z;
      const ml = Math.hypot(mx, mz);
      if (ml < 0.15) { mx = n1x; mz = n1z; }
      else { mx /= ml; mz /= ml; }
      const scale = distOff / Math.max(0.28, mx * n1x + mz * n1z);
      const lim = Math.abs(distOff) * 2.4;
      const s = Math.max(-lim, Math.min(lim, scale));
      out.push([line[i][0] + mx * s, line[i][1] + mz * s]);
      continue;
    }
    const L = Math.hypot(dx, dz) || 1;
    out.push([line[i][0] + (-dz / L) * distOff, line[i][1] + (dx / L) * distOff]);
  }
  return out;
}

export interface Carriageway {
  line: XY[];
  width: number;
}

/** True when a point lies on a drivable carriageway, inset so the curb itself stays clear. */
export function carriagewayHit(x: number, z: number, roads: readonly Carriageway[], inset = 0.05): boolean {
  for (const r of roads) {
    if (r.line.length < 2) continue;
    if (closestOnLine(x, z, r.line).d < r.width / 2 - inset) return true;
  }
  return false;
}

function sectionClear(inner: XY, outer: XY, blocked: (x: number, z: number) => boolean): boolean {
  for (let s = 0; s <= 4; s++) {
    const t = s / 4;
    if (blocked(inner[0] + (outer[0] - inner[0]) * t, inner[1] + (outer[1] - inner[1]) * t)) return false;
  }
  return true;
}

function lerp(a: XY, b: XY, t: number): XY {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/**
 * Clip a sidewalk ribbon to the stations whose full width stays off blocked ground.
 * `d0` and `d1` are offsets from `line`, same convention as a road-side strip.
 */
export function clipOffsetRibbon(
  line: XY[], d0: number, d1: number, blocked: (x: number, z: number) => boolean, step = 0.5,
): { inner: XY[]; outer: XY[] }[] {
  if (line.length < 2) return [];
  const pts = densify(line, step);
  const a = offsetPolyline(pts, d0), b = offsetPolyline(pts, d1);
  const clear = pts.map((_, i) => sectionClear(a[i], b[i], blocked));
  const cut = (i: number, j: number): { inner: XY; outer: XY } => {
    let lo = 0, hi = 1;
    const iClear = clear[i];
    for (let n = 0; n < 12; n++) {
      const m = (lo + hi) / 2;
      const ok = sectionClear(lerp(a[i], a[j], m), lerp(b[i], b[j], m), blocked);
      if (ok === iClear) lo = m; else hi = m;
    }
    const t = iClear ? lo : hi;
    return { inner: lerp(a[i], a[j], t), outer: lerp(b[i], b[j], t) };
  };
  const runs: { inner: XY[]; outer: XY[] }[] = [];
  let inner: XY[] = [], outer: XY[] = [];
  const flush = () => {
    if (inner.length >= 2) runs.push({ inner, outer });
    inner = []; outer = [];
  };
  for (let i = 0; i < pts.length; i++) {
    if (clear[i]) {
      if (!inner.length && i > 0) {
        const c = cut(i - 1, i);
        inner.push(c.inner); outer.push(c.outer);
      }
      inner.push(a[i]); outer.push(b[i]);
    } else if (inner.length) {
      const c = cut(i - 1, i);
      inner.push(c.inner); outer.push(c.outer);
      flush();
    }
  }
  flush();
  return runs;
}

/** Split a polyline into runs that stay off blocked ground, cutting at the curb. */
export function clipPolyline(line: XY[], blocked: (x: number, z: number) => boolean, step = 0.55): XY[][] {
  if (line.length < 2) return [];
  const pts = densify(line, step);
  const runs: XY[][] = [];
  let cur: XY[] = [];
  const flush = () => { if (cur.length >= 2) runs.push(cur); cur = []; };
  const cut = (a: XY, b: XY): XY => {
    let lo = 0, hi = 1;
    const aHit = blocked(a[0], a[1]);
    for (let i = 0; i < 12; i++) {
      const m = (lo + hi) / 2;
      const p: XY = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m];
      if (blocked(p[0], p[1]) === aHit) lo = m; else hi = m;
    }
    const t = aHit ? hi : lo;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const hit = blocked(p[0], p[1]);
    if (!hit) {
      if (!cur.length && i > 0) cur.push(cut(pts[i - 1], p));
      cur.push(p);
    } else if (cur.length) {
      cur.push(cut(cur[cur.length - 1], p));
      flush();
    }
  }
  flush();
  return runs;
}

export function rgb8(hex: string): [number, number, number] {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return lin.map((v) => Math.round(Math.sqrt(v) * 255)) as [number, number, number];
}
