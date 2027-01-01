/** Egypt's rock tombs. The map draws the cutting before each tomb as if it were a house, and the rooms below as walls. Here: a low stone wall round the cutting and, where the rooms are mapped, a doorway set in the side they lie on. */
import type { House, Wall } from "./place";
import type { Tags } from "./data";

const TOMB = /^(KV|WV|QV|TT|DB|BH)[ -]?[A-Z]?\d+/;
export const ancientGraves = (t: Tags): boolean => /archaeological_site|necropolis/.test(String(t.source_tags));
/** Rooms underground, mapped as walls. */
export const below = (t: Tags): boolean => /"historic":"tomb"/.test(String(t.source_tags)) && /"tunnel":"yes"|"level":"-/.test(String(t.source_tags));

/** Compass heading of the first passage, where the rooms are not mapped. */
const LEADS: Record<string, number> = { KV62: 270, KV16: 222 };
const ROCK = "d8c3a0", SHADE = "1b1510";

/** True when the outline was a tomb's or stands in a burial ground and is done with. */
export function tomb(t: Tags, ring: Float64Array, cx: number, cz: number, area: number, rooms: Float64Array[], inGrounds: boolean, houses: House[], walls: Wall[]): boolean {
  const named = TOMB.test(String(t["@name"] ?? ""));
  if (!named && !inGrounds || area > 700 || t.class === "roof") return false;
  if (!named) {
    // Shelters for the waiting visitors, and the keepers' huts.
    if (!Number(t.height) && !Number(t.num_floors)) { if (area > 90) t.class = "roof"; else Object.assign(t, { height: 2.6, facade_color: `#${ROCK}`, roof_color: "#cdb78f", facade_material: "stone", statue: true }); }
    return false;
  }
  // The rooms that begin here, and the way they lead.
  let best = 9, dx = 0, dz = 0;
  for (const r of rooms) {
    let near = 1e9, a = 0, b = 0, n = 0;
    for (let i = 0; i < r.length; i += 2) { const u = r[i] - cx, v = r[i + 1] - cz, d = Math.hypot(u, v); near = Math.min(near, d - Math.sqrt(area) / 2); if (d > 6 && d < 75) { a += u / d; b += v / d; n++; } }
    const l = Math.hypot(a, b); if (near < best && n > 2 && l / n > 0.5) { best = near; dx = a / l; dz = b / l; }
  }
  const way = LEADS[String(t["@name"])]; if (way !== undefined && !(dx || dz)) { dx = Math.sin(way * Math.PI / 180); dz = -Math.cos(way * Math.PI / 180); }
  const n = ring.length / 2, wall = (a: number, b: number, c: number, d: number, h: number) => walls.push({ line: Float64Array.of(a, b, c, d), kind: "wall", h, thick: 0.4, rgb: ROCK });
  if (!dx && !dz) { if (area < 200) for (let i = 0; i < n; i++) { const j = (i + 1) % n; wall(ring[i * 2], ring[i * 2 + 1], ring[j * 2], ring[j * 2 + 1], 0.9); } return true; }
  // Set square to the side of the cutting nearest that way.
  let side = -2, ux = dx, uz = dz;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, ex = ring[j * 2] - ring[i * 2], ez = ring[j * 2 + 1] - ring[i * 2 + 1], l = Math.hypot(ex, ez); if (l < 2.5) continue; for (const s of [1, -1]) { const k = (-ez * s / l) * dx + (ex * s / l) * dz; if (k > side) { side = k; ux = (-ez * s) / l; uz = (ex * s) / l; } } }
  const rx = -uz, rz = ux;
  let f0 = 1e9, f1 = -1e9, r0 = 1e9, r1 = -1e9;
  for (let i = 0; i < n; i++) { const a = ring[i * 2] - cx, b = ring[i * 2 + 1] - cz, f = a * ux + b * uz, r = a * rx + b * rz; f0 = Math.min(f0, f); f1 = Math.max(f1, f); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
  const mid = (r0 + r1) / 2, half = Math.min(3.4, Math.max(2, (r1 - r0) / 2)), at = (f: number, r: number): [number, number] => [cx + ux * f + rx * (r + mid), cz + uz * f + rz * (r + mid)], own = `tomb${String(t.id)}`;
  const block = (k: string, fa: number, fb: number, ra: number, rb: number, min: number, top: number, rgb: string) => {
    const ringed = Float64Array.from([...at(fa, ra), ...at(fb, ra), ...at(fb, rb), ...at(fa, rb)]);
    houses.push({ id: own + k, ring: ringed, h: top, floors: 0, kind: "tomb", name: "", tags: { facade_color: `#${rgb}`, roof_color: `#${rgb}`, facade_material: "stone", statue: true, height: top, min_height: min }, roof: "", cx: at((fa + fb) / 2, (ra + rb) / 2)[0], cz: at((fa + fb) / 2, (ra + rb) / 2)[1], area: Math.abs((fb - fa) * (rb - ra)), part: true, own, solid: true, min, rank: -1 });
  };
  block("a", f1 - 1.6, f1, -half, -1.15, 0, 2.7, ROCK); block("b", f1 - 1.6, f1, 1.15, half, 0, 2.7, ROCK);
  block("c", f1 - 1.7, f1, -half, half, 2.7, 3.5, ROCK); block("d", f1 - 0.5, f1 - 0.05, -1.15, 1.15, 0, 2.7, SHADE);
  for (const s of [-half, half]) { const a = at(f1 - 1.6, s), b = at(Math.max(f0, f1 - 9), s); wall(a[0], a[1], b[0], b[1], 1.3); }
  return true;
}

/** What the map calls a roof is open below: a thin deck on posts, never a closed house. */
export function shelter(t: Tags, ring: Float64Array, cx: number, cz: number, area: number): House[] {
  const id = `roof${String(t.id)}`, top = Math.min(9, Math.max(2.9, Number(t.height) || (area > 250 ? 5 : area > 40 ? 3.4 : 2.9))), paint = /^#[0-9a-f]{6}$/i, deck = paint.test(String(t.roof_color)) ? String(t.roof_color) : "#d9d4c8", out: House[] = [];
  const part = (k: string, r: Float64Array, x: number, z: number, a: number, min: number, h: number, rgb: string): void => { out.push({ id: id + k, ring: r, h, floors: 0, kind: "shelter", name: "", tags: { facade_color: rgb, roof_color: rgb, facade_material: "stone", statue: true, height: h, min_height: min }, roof: "", cx: x, cz: z, area: a, part: true, own: id, solid: true, min, rank: -1 }); };
  part("", ring, cx, cz, area, top - 0.25, top, deck);
  const n = ring.length / 2; let round = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; round += Math.hypot(ring[j * 2] - ring[i * 2], ring[j * 2 + 1] - ring[i * 2 + 1]); }
  const gap = Math.max(5.5, round / 14); let left = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = ring[i * 2], az = ring[i * 2 + 1], ex = ring[j * 2] - ax, ez = ring[j * 2 + 1] - az, l = Math.hypot(ex, ez);
    for (let d = left; d < l - 0.3; d += Math.max(gap * 0.6, l / Math.max(1, Math.round(l / gap)))) {
      const px = ax + (ex * d) / l, pz = az + (ez * d) / l, c = Math.hypot(px - cx, pz - cz) || 1, x = px + ((cx - px) / c) * 0.45, z = pz + ((cz - pz) / c) * 0.45, w = 0.09;
      part(`p${out.length}`, Float64Array.of(x - w, z - w, x + w, z - w, x + w, z + w, x - w, z + w), x, z, 0.033, 0, top - 0.25, "#8a857b");
    }
    left = l < 1.5 ? Math.max(0, gap * 0.5 - l) : 0;
  }
  return out;
}
