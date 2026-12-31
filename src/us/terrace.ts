import { tidy } from "./homes";
import { within, type House } from "./place";
import type { Sink, V } from "./sculpt";

/** Terraces and grand stairs that the map gives as pieces of a building: something to climb, not walls to stop at.
 *  A level is a flat outline or a slope: y = a + b x + c z. */
export interface Level { ring: Float64Array; a: number; b: number; c: number }
type P2 = [number, number];
/** The pieces of buildings that have a stair of their own from the ground: that stair, and the flat levels it leads to. */
export function climbs(list: House[]): Set<House> {
  const out = new Set<House>(), by = new Map<string, House[]>();
  for (const b of list) if (b.solid && b.own && b.min < 0.5 && b.h > 0.4 && b.h < 16 && !b.tags.form && /^(flat|skillion)$/.test(String(b.tags.roof_shape ?? "flat"))) { const l = by.get(b.own); if (l) l.push(b); else by.set(b.own, [b]); }
  for (const l of by.values()) if (l.some((b) => stair(b))) for (const b of l) if (stair(b) || String(b.tags.roof_shape ?? "flat") === "flat") out.add(b);
  return out;
}
/** A slope that comes all the way down, no steeper than a stair can be. */
export const stair = (b: House): boolean => { if (b.tags.roof_shape !== "skillion" || !(Number(b.tags.roof_height) >= b.h * 0.9)) return false; const [u0, u1] = run(b); return b.h / (u1 - u0 || 1e-6) < 1.05; };
const down = (b: House): P2 => { const d = (Number(b.tags.roof_direction) * Math.PI) / 180; return [-Math.sin(d), Math.cos(d)]; }; // points uphill
function run(b: House): P2 { const [ux, uz] = down(b); let p = 1e9, q = -1e9; for (let i = 0; i < b.ring.length; i += 2) { const w = b.ring[i] * ux + b.ring[i + 1] * uz; p = Math.min(p, w); q = Math.max(q, w); } return [p, q]; }
export function level(b: House, low: number): Level { if (!stair(b)) return { ring: b.ring, a: low + b.h, b: 0, c: 0 }; const [ux, uz] = down(b), [p, q] = run(b), k = b.h / (q - p); // Reaches a little into the level above, so that no crack is left to fall through.
  return { ring: b.ring.map((v, i) => { const j = i - (i % 2); return b.ring[j] * ux + b.ring[j + 1] * uz > (p + q) / 2 ? v + (i % 2 ? uz : ux) * 0.7 : v; }), a: low - p * k, b: ux * k, c: uz * k }; }

/** The faces that stop a walker, stretch by stretch: none where a stair passes. Marble rails along the rims, where asked. */
export function rims(b: House, low: number, all: House[], bars: number[], m: Sink | null, c: V): void {
  const ring = tidy(b.ring), L = level(b, low), ramp = stair(b), kin = all.filter((o) => o !== b && o.own === b.own), y = (l: Level, x: number, z: number) => l.a + l.b * x + l.c * z;
  const levels = kin.map((o) => ({ o, l: level(o, low), s: stair(o) }));
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(d / 1.5)), ux = (q[0] - p[0]) / (d || 1), uz = (q[1] - p[1]) / (d || 1);
    for (let k = 0; k < n; k++) {
      const s0 = (k * d) / n, s1 = ((k + 1) * d) / n, x = p[0] + (ux * (s0 + s1)) / 2, z = p[1] + (uz * (s0 + s1)) / 2, top = y(L, x, z);
      let open = false;
      for (const { o, l, s } of levels) {
        const inside = [[0, 0], [uz * 0.7, -ux * 0.7], [-uz * 0.7, ux * 0.7]].some(([a, e]) => within(o.ring, x + a, z + e)); if (!inside) continue;
        if (s || ramp ? Math.abs(y(l, x, z) - top) < (s && !ramp ? 1.2 : 0.6) || (s && !ramp) : y(l, x, z) > top) { open = true; break; }
      }
      if (open || top < low + 0.5) continue;
      const A: P2 = [p[0] + ux * s0, p[1] + uz * s0], B: P2 = [p[0] + ux * s1, p[1] + uz * s1], ya = y(L, ...A), yb = y(L, ...B);
      bars.push(A[0], A[1], B[0], B[1], 0.08, Math.max(ya, yb) + (m ? 1.1 : 0));
      if (m) {
        const block = (e0: number, e1: number, h0: number, h1: number, w: number) => {
          const at = (e: number, o: number, h: number): V => { const t = e / (s1 - s0); return [A[0] + ux * e - uz * o, ya + (yb - ya) * t + h, A[1] + uz * e + ux * o]; };
          const face = (v: V[], k3: V) => { const r = v.map((t) => m.v(t[0], t[1], t[2], k3, 2, c[0], c[1], c[2])), g = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]], h = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]], f = (g[1] * h[2] - g[2] * h[1]) * k3[0] + (g[2] * h[0] - g[0] * h[2]) * k3[1] + (g[0] * h[1] - g[1] * h[0]) * k3[2]; if (f > 0) m.idx.push(r[0], r[1], r[2], r[0], r[2], r[3]); else m.idx.push(r[0], r[2], r[1], r[0], r[3], r[2]); };
          for (const o of [-w, w]) face([at(e0, o, h0), at(e1, o, h0), at(e1, o, h1), at(e0, o, h1)], [(-uz * o) / w, 0, (ux * o) / w]);
          face([at(e0, -w, h1), at(e1, -w, h1), at(e1, w, h1), at(e0, w, h1)], [0, 1, 0]);
          if (e1 - e0 < 0.4) for (const [e, g] of [[e0, -1], [e1, 1]]) face([at(e, -w, h0), at(e, w, h0), at(e, w, h1), at(e, -w, h1)], [ux * g, 0, uz * g]);
        };
        block(0, 0.2, 0, 1.3, 0.11); block(0.2, s1 - s0, 0.05, 0.5, 0.06); block(0.2, s1 - s0, 0.72, 0.92, 0.08);
      }
    }
  });
}
