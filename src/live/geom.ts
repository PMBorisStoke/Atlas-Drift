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
  let best = { x: line[0][0], z: line[0][1], i: 0, t: 0, d: Infinity, tx: 1, tz: 0 };
  for (let i = 0; i < line.length - 1; i++) {
    const hit = closestOnSeg(px, pz, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]);
    if (hit.d < best.d) {
      const dx = line[i + 1][0] - line[i][0], dz = line[i + 1][1] - line[i][1], L = Math.hypot(dx, dz) || 1;
      best = { x: hit.x, z: hit.z, i, t: hit.t, d: hit.d, tx: dx / L, tz: dz / L };
    }
  }
  return best;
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

export function rgb8(hex: string): [number, number, number] {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return lin.map((v) => Math.round(Math.sqrt(v) * 255)) as [number, number, number];
}
