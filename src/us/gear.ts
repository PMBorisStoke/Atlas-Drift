import type { Build } from "./piece";

/** Benches, bins, post boxes and the like, each where the map has one. The map knows the place and often the kind; the exact model is a plain stand-in. */
export interface Gear { kind: string; x: number; z: number; tags: Record<string, string> }
export const GEAR = /^(bench|waste_basket|fire_hydrant|bollard|post_box|bus_stop|information|drinking_water|bicycle_parking|recycling|planter|block|picnic_table)$/;

type V = [number, number, number];
const hex = (h: string): V => [0, 2, 4].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2) as V;
const WOOD = hex("8a6848"), IRON = hex("2b302f"), STONE = hex("b4aea2"), STEEL = hex("9aa0a2"), WHITE = hex("e9e8e2"), LEAF = hex("55703a"), GREEN = hex("2f6647");
const NAMED: Record<string, string> = { red: "b3261c", yellow: "dba51c", black: "26282a", white: "e6e5df", silver: "b5b9ba", grey: "8b8f90", gray: "8b8f90", green: "2f6b45", blue: "24508f", orange: "d2691e", brown: "6d4c33" };
const told = (s: string | undefined): V | null => { const c = (s ?? "").toLowerCase().split(";")[0].trim(), h = NAMED[c] ?? (/^#[0-9a-f]{6}$/.test(c) ? c.slice(1) : ""); return h ? hex(h) : null; };
/** Colours of the letter boxes on the street. */
const POST: Record<string, string> = { US: "1f3f7a", GB: "b01c1c", IN: "b01c1c", IE: "2a6b3c", FR: "e8b610", DE: "e8b610", ES: "e8b610", AT: "e8b610", CH: "e8b610", GR: "e8b610", TR: "e8b610", SE: "e8b610", UA: "e8b610", NL: "d9641c", CZ: "d9641c", FI: "d9641c", CN: "24603d", RU: "24508f" };
/** Hydrants differ from city to city. These are the usual ones; a colour on the map wins. */
const hydrant = (lat: number, lon: number, country: string): string => country !== "US" ? "b3261c" : lat > 40.49 && lat < 40.92 && lon > -74.26 && lon < -73.7 ? "26282a" : lat > 37.7 && lat < 37.84 && lon > -122.52 && lon < -122.35 ? "e6e5df" : lat > 33.6 && lat < 34.4 && lon > -118.7 && lon < -117.2 ? "dba51c" : "b3261c";

export interface Lay {
  /** height of the ground or pavement */ top: (x: number, z: number) => number;
  /** metres to the edge of the road, less than nothing on it */ edge: (x: number, z: number) => number;
  /** whether a place lies in this square and outside every building */ free: (x: number, z: number) => boolean;
  /** the closest footpath or street: which way to it, and how far */ way: (x: number, z: number, street: boolean) => { dx: number; dz: number; d: number } | null;
  bars: number[]; country: string; lat: number; lon: number;
}

export function gear(m: Build, list: Gear[], o: Lay): void {
  let n = 0;
  const taken: [number, number][] = [];
  for (const g of list) {
    const t = g.tags, k = g.kind;
    if (n > 900) return;
    if (t.indoor === "yes" || t.level && !/^0(;|$)/.test(t.level) || t.location === "underground" || /^-/.test(t.layer ?? "")) continue;
    let { x, z } = g;
    // What the map puts just inside the road stands at its edge.
    if (k !== "bollard" && k !== "block") {
      let e = o.edge(x, z);
      if (e < 0.45) { const q = 0.5, a = o.edge(x + q, z) - o.edge(x - q, z), b = o.edge(x, z + q) - o.edge(x, z - q), l = Math.hypot(a, b); if (e < -2.5 || l < 0.1) continue; x += (a / l) * (0.55 - e); z += (b / l) * (0.55 - e); e = o.edge(x, z); if (e < 0.15) continue; }
    }
    if (!o.free(x, z) || taken.some(([a, b]) => Math.hypot(a - x, b - z) < 0.5)) continue;
    taken.push([x, z]); n++;
    const y = o.top(x, z), mapped = parseFloat(t.direction ?? ""), near = o.way(x, z, k === "bus_stop" || k === "bicycle_parking" || k === "post_box");
    // Which way it faces: as mapped, or towards the closest way.
    const f: [number, number] = Number.isFinite(mapped) ? [Math.sin((mapped * Math.PI) / 180), -Math.cos((mapped * Math.PI) / 180)] : near && near.d > 0.05 ? [near.dx, near.dz] : [0, 1], r: [number, number] = [-f[1], f[0]];
    const at = (u: number, h: number, w: number): V => [x + r[0] * u + f[0] * w, y + h, z + r[1] * u + f[1] * w];
    /** A box by its middle on the ground plane, its foot, and its full width, height and depth. */
    const box = (u: number, h: number, w: number, W: number, H: number, D: number, c: V, lean = 0) => {
      const p = (a: number, b: number, d: number) => at(u + (a * W) / 2, h + (b + 1) * (H / 2), w + (d * D) / 2 + lean * (b + 1) * (H / 2));
      const side = (n: V, q: V[], s: number) => { const i = q.map((v) => m.v(v[0], v[1], v[2], n, 2, c[0] * s, c[1] * s, c[2] * s)); m.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]); };
      side([f[0], 0, f[1]], [p(-1, -1, 1), p(-1, 1, 1), p(1, 1, 1), p(1, -1, 1)], 1);
      side([-f[0], 0, -f[1]], [p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1), p(-1, -1, -1)], 1);
      side([r[0], 0, r[1]], [p(1, -1, 1), p(1, 1, 1), p(1, 1, -1), p(1, -1, -1)], 1);
      side([-r[0], 0, -r[1]], [p(-1, -1, -1), p(-1, 1, -1), p(-1, 1, 1), p(-1, -1, 1)], 1);
      side([0, 1, 0], [p(-1, 1, 1), p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1)], 1);
    };
    /** Something round, by radius and height from the foot up. */
    const turn = (u: number, w: number, s: [number, number][], c: V, sides = 8) => {
      const a = s.map(([q, h], j) => { const [q2, h2] = s[Math.min(s.length - 1, j + 1)], [q1, h1] = s[Math.max(0, j - 1)], l = Math.hypot(h2 - h1, q1 - q2) || 1, ny = (q1 - q2) / l, nr = (h2 - h1) / l; return Array.from({ length: sides + 1 }, (_, i) => { const e = (i / sides) * Math.PI * 2, ca = Math.cos(e), sa = Math.sin(e), v = at(u, h, w); return m.v(v[0] + ca * q, v[1], v[2] + sa * q, [ca * nr, ny, sa * nr], 2, c[0], c[1], c[2]); })[0]; });
      for (let j = 1; j < a.length; j++) for (let i = 0; i < sides; i++) m.idx.push(a[j - 1] + i, a[j] + i, a[j] + i + 1, a[j - 1] + i, a[j] + i + 1, a[j - 1] + i + 1);
    };
    const bar = (u0: number, u1: number, w: number, half: number, h: number) => { const a = at(u0, 0, w), b = at(u1, 0, w); o.bars.push(a[0], a[2], b[0] + 0.01, b[2], half, y + h); };
    const paint = told(t.colour ?? t["seat:colour"]);
    if (k === "bench") {
      const W = Math.max(0.6, Math.min(5, parseFloat(t.length ?? "") || (parseFloat(t.seats ?? "") || 2.8) * 0.6)), stone = /stone|concrete|granite|marble|brick/.test(t.material ?? ""), c = paint ?? (stone ? STONE : /metal|steel|iron/.test(t.material ?? "") ? IRON : WOOD), back = t.backrest !== "no" && !(stone && t.backrest !== "yes");
      if (stone) { box(0, 0.36, 0, W, 0.1, 0.46, c); for (const s of [-1, 1]) box(s * W * 0.36, 0, 0, 0.16, 0.36, 0.36, c); }
      else { for (const w of [-0.14, 0.02, 0.18]) box(0, 0.41, w, W, 0.035, 0.13, c); for (const s of [-1, 1]) { box(s * (W / 2 - 0.14), 0, 0.02, 0.05, 0.41, 0.4, IRON); if (back) box(s * (W / 2 - 0.14), 0.41, -0.23, 0.05, 0.42, 0.045, IRON, -0.2); } }
      if (back) for (const h of [0.52, 0.68]) box(0, h, -0.22 - (h - 0.41) * 0.2, W, 0.12, 0.035, c, -0.2);
      bar(-W / 2 + 0.15, W / 2 - 0.15, 0, 0.24, 0.9);
    } else if (k === "picnic_table") {
      const c = paint ?? (/stone|concrete/.test(t.material ?? "") ? STONE : WOOD);
      box(0, 0.7, 0, 1.8, 0.05, 0.75, c); for (const s of [-1, 1]) { box(0, 0.42, s * 0.68, 1.8, 0.05, 0.27, c); box(s * 0.62, 0, 0, 0.09, 0.7, 0.12, c); box(s * 0.62, 0.34, 0, 0.09, 0.09, 1.5, c); }
      bar(-0.7, 0.7, 0, 0.7, 0.9);
    } else if (k === "waste_basket") { turn(0, 0, [[0.24, 0], [0.28, 0.82], [0.3, 0.86], [0.29, 0.9], [0.2, 0.9], [0.18, 0.72], [0, 0.72]], paint ?? (o.country === "US" ? IRON : GREEN)); bar(0, 0, 0, 0.27, 0.9); }
    else if (k === "recycling") { if (t.recycling_type === "centre") continue; const c = paint ?? GREEN; box(0, 0.04, 0, 0.9, 1.15, 0.7, c); box(0, 1.19, 0, 0.98, 0.09, 0.78, IRON); bar(-0.25, 0.25, 0, 0.36, 1.3); }
    else if (k === "fire_hydrant") {
      if (/underground|wall|pond|pipe/.test(t["fire_hydrant:type"] ?? "") || o.country !== "US" && o.country !== "CA" && t["fire_hydrant:type"] !== "pillar") continue;
      const c = paint ?? hex(hydrant(o.lat, o.lon, o.country));
      turn(0, 0, [[0.17, 0], [0.17, 0.05], [0.1, 0.07], [0.1, 0.52], [0.14, 0.53], [0.14, 0.57], [0.11, 0.64], [0.04, 0.7], [0.03, 0.75], [0, 0.75]], c); box(0, 0.36, 0, 0.36, 0.1, 0.1, c); box(0, 0.33, 0.1, 0.14, 0.14, 0.12, c); bar(0, 0, 0, 0.15, 0.9);
    } else if (k === "bollard") {
      if (/rising|removable|foldable|flexible/.test(t.bollard ?? "")) continue;
      const h = Math.max(0.4, Math.min(1.4, parseFloat(t.height ?? "") || 0.9)), stone = /stone|concrete|granite/.test(t.material ?? ""), q = stone ? 0.16 : 0.07; turn(0, 0, [[q, 0], [q, h - 0.06], [q * 0.7, h], [0, h]], paint ?? (stone ? STONE : IRON)); bar(0, 0, 0, q, h);
    } else if (k === "block") { const c = paint ?? STONE; box(0, 0, 0, 1, 0.7, 0.6, c); bar(-0.25, 0.25, 0, 0.3, 0.7); }
    else if (k === "planter") { turn(0, 0, [[0.42, 0], [0.55, 0.6], [0.48, 0.6], [0.46, 0.52]], paint ?? STONE); turn(0, 0, [[0.47, 0.54], [0.5, 0.75], [0.3, 0.98], [0, 1.04]], LEAF); bar(0, 0, 0, 0.5, 1); }
    else if (k === "post_box") {
      if (/wall|lamp/.test(t["post_box:type"] ?? "")) continue;
      const c = paint ?? hex(POST[o.country] ?? "b01c1c");
      if (o.country === "GB" || o.country === "IE" || o.country === "IN" || o.country === "MT" || o.country === "CY") { turn(0, 0, [[0.27, 0], [0.27, 0.18]], IRON, 12); turn(0, 0, [[0.24, 0.18], [0.24, 1.38], [0.29, 1.4], [0.29, 1.47], [0.2, 1.56], [0, 1.6]], c, 12); box(0, 1.2, 0.235, 0.26, 0.045, 0.02, IRON); box(0, 0.86, 0.235, 0.16, 0.2, 0.02, WHITE); }
      else if (o.country === "US") { for (const a of [-1, 1]) for (const b of [-1, 1]) box(a * 0.22, 0, b * 0.22, 0.05, 0.16, 0.05, c); box(0, 0.14, 0, 0.54, 0.88, 0.54, c); for (const [h, D] of [[1.02, 0.5], [1.1, 0.4], [1.17, 0.24]]) box(0, h, 0, 0.54, 0.08, D, c); box(0, 0.62, 0.272, 0.3, 0.14, 0.01, WHITE); }
      else { box(0, 0, 0, 0.09, 0.75, 0.09, IRON); box(0, 0.7, 0, 0.48, 0.72, 0.36, c); box(0, 1.28, 0.182, 0.32, 0.035, 0.01, IRON); }
      bar(0, 0, 0, 0.28, 1.5);
    } else if (k === "drinking_water") { if (t.fountain === "nasone" || o.country === "IT") { turn(0, 0, [[0.24, 0], [0.2, 0.1], [0.19, 0.95], [0.22, 0.98], [0.13, 1.1], [0, 1.16]], IRON); box(0, 0.68, 0.24, 0.04, 0.04, 0.16, IRON); } else { turn(0, 0, [[0.14, 0], [0.1, 0.1], [0.1, 0.78], [0.23, 0.86], [0.23, 0.92], [0.18, 0.92], [0, 0.87]], STEEL); } bar(0, 0, 0, 0.2, 1); }
    else if (k === "information") {
      const i = t.information ?? "";
      if (i === "guidepost") { turn(0, 0, [[0.05, 0], [0.05, 2.3], [0, 2.34]], WOOD, 6); box(0.36, 1.98, 0, 0.72, 0.15, 0.03, paint ?? WOOD); box(-0.3, 1.76, 0, 0.6, 0.15, 0.03, paint ?? WOOD); bar(0, 0, 0, 0.07, 2); }
      else if (i === "map" || i === "board") { for (const s of [-1, 1]) box(s * 0.6, 0, 0, 0.08, 1.9, 0.08, IRON); box(0, 0.85, 0, 1.12, 0.95, 0.05, WHITE); box(0, 0.98, 0.03, 0.96, 0.68, 0.01, i === "map" ? LEAF : hex("a99f86")); bar(-0.6, 0.6, 0, 0.06, 1.9); }
      else if (i === "terminal") { box(0, 0, 0, 0.75, 2.6, 0.24, IRON); bar(-0.25, 0.25, 0, 0.14, 2.6); }
      else continue;
    } else if (k === "bicycle_parking") {
      if (!/^(stands|wide_stands|rack|bollard|)$/.test(t.bicycle_parking ?? "") || t.covered === "yes") continue;
      const c = Math.max(1, Math.min(10, Math.round((parseFloat(t.capacity ?? "") || 2) / 2)));
      for (let i = 0; i < c; i++) { const u = (i - (c - 1) / 2) * 0.9, a = at(u, 0, 0); if (!o.free(a[0], a[2]) || o.edge(a[0], a[2]) < 0.2) continue; for (const s of [-1, 1]) box(u, 0, s * 0.35, 0.05, 0.8, 0.05, STEEL); box(u, 0.8, 0, 0.05, 0.05, 0.75, STEEL); const q = at(u, 0, 0.33); o.bars.push(q[0], q[2], 2 * a[0] - q[0], 2 * a[2] - q[2], 0.04, y + 0.9); }
    } else if (k === "bus_stop") {
      const pole = paint ?? hex("24508f");
      turn(0, 0, [[0.04, 0], [0.04, 2.7], [0, 2.71]], STEEL, 6); box(0.24, 2.2, 0, 0.4, 0.45, 0.03, pole); box(0.24, 2.3, 0, 0.3, 0.12, 0.04, WHITE); bar(0, 0, 0, 0.06, 2.7);
      // Its shelter stands back from the kerb, open towards the street.
      const p = [[-3.6, -1.9], [-0.6, -1.9], [-3.6, -0.6], [-0.6, -0.6], [-2.1, -1.9]].map(([u, w]) => at(u, 0, w));
      if (t.shelter === "yes" && near && p.every((q) => o.free(q[0], q[2]) && o.edge(q[0], q[2]) > 0.4 && Math.abs(o.top(q[0], q[2]) - y) < 0.35)) {
        for (const u of [-3.55, -0.65]) for (const w of [-1.85, -0.75]) box(u, -0.3, w, 0.07, 2.75, 0.07, IRON);
        box(-2.1, 2.42, -1.25, 3.2, 0.09, 1.5, IRON); box(-2.1, 0.44, -1.55, 2.1, 0.05, 0.34, WOOD); for (const u of [-3, -1.2]) box(u, 0, -1.55, 0.05, 0.44, 0.3, IRON); box(-2.1, 0.25, -1.86, 2.9, 0.05, 0.03, STEEL); box(-2.1, 1.3, -1.86, 2.9, 0.05, 0.03, STEEL);
        bar(-3.55, -0.65, -1.86, 0.05, 2.4);
      }
    }
  }
}
