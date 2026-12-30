/** Split a concave footprint into wings so each roof follows its own mass. */

import { orient, pointInRing, signedArea, type XY } from "./geom";

function cross(a: XY, b: XY, c: XY): number {
  return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
}

function concaveAt(ring: XY[]): number {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[i], c = ring[(i + 1) % ring.length];
    if (cross(a, b, c) < -0.35) return i;
  }
  return -1;
}

function chordInside(ring: XY[], i: number, j: number): boolean {
  const a = ring[i], b = ring[j];
  const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
  if (!pointInRing(mx, mz, ring)) return false;
  for (let k = 0; k < ring.length; k++) {
    const p = ring[k], q = ring[(k + 1) % ring.length];
    if (k === i || k === j || (k + 1) % ring.length === i || (k + 1) % ring.length === j) continue;
    if (segmentsCross(a, b, p, q)) return false;
  }
  return true;
}

function segmentsCross(a: XY, b: XY, c: XY, d: XY): boolean {
  const ab = cross(a, b, c) * cross(a, b, d);
  const cd = cross(c, d, a) * cross(c, d, b);
  return ab < 0 && cd < 0;
}

function slice(ring: XY[], i: number, j: number): XY[] {
  const out: XY[] = [];
  let k = i;
  while (true) {
    out.push(ring[k]);
    if (k === j) break;
    k = (k + 1) % ring.length;
    if (out.length > ring.length + 1) break;
  }
  return out;
}

export function splitWings(ring: XY[]): XY[][] {
  const start = orient(ring, true);
  const out: XY[][] = [];
  const stack = [start];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur.length < 6 || Math.abs(signedArea(cur)) < 36) { out.push(cur); continue; }
    const ci = concaveAt(cur);
    if (ci < 0) { out.push(cur); continue; }
    let best: [number, number] | null = null, bestD = 0;
    for (let j = 0; j < cur.length; j++) {
      const gap = Math.min((j - ci + cur.length) % cur.length, (ci - j + cur.length) % cur.length);
      if (gap < 2) continue;
      if (!chordInside(cur, ci, j)) continue;
      const d = Math.hypot(cur[j][0] - cur[ci][0], cur[j][1] - cur[ci][1]);
      if (d > bestD) { bestD = d; best = [ci, j]; }
    }
    if (!best) { out.push(cur); continue; }
    const a = orient(slice(cur, best[0], best[1]), true);
    const b = orient(slice(cur, best[1], best[0]), true);
    if (a.length < 3 || b.length < 3 || Math.abs(signedArea(a)) < 16 || Math.abs(signedArea(b)) < 16) { out.push(cur); continue; }
    stack.push(a, b);
    if (out.length + stack.length > 6) { out.push(...stack); break; }
  }
  const clean = out.filter((w) => w.length >= 3 && w.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])) && Math.abs(signedArea(w)) >= 12);
  return clean.length ? clean : [start];
}
