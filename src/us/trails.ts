import * as THREE from "three";
import { EARTH, english, ground, vector, type Tags } from "./data";
import type { Sight } from "./sights";
import { ARCHES } from "./arches";
import type { Country } from "./country";

/** A named trail: where it sets out, and the way itself as latitude and longitude. */
export interface Hike extends Sight { way: [number, number][]; long: number; board: string }
export interface Outdoors { park: string; hikes: Hike[]; views: Sight[] }

const FOOT = /^(path|footway|track|bridleway|steps|pedestrian|cycleway)$/;
/** Names on footways that are no trail to a visitor. */
const NOT = /clos(ed|ure)|approach|descent|descender|scramble|sidewalk|crossing|climber|cutover|access|climbing|exit route|(road|rd\.?|street|drive|lane|avenue)$|parking|driveway|campground|cemetery|social trail|fire ?road|greenway|bike path|bicycle|residential|stock trail|street trail|village loop|\b4x4\b|jeep/i;
const Z = 14;
type P = [number, number];

const mile = (m: number, us: boolean) => (us ? (m < 400 ? `${Math.round(m * 0.3281) * 10} ft` : `${(m / 1609.34).toFixed(1)} mi`) : m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
const tall = (m: number, us: boolean) => (us ? `${(Math.round((m * 3.281) / 10) * 10).toLocaleString("en-US")} ft` : `${(Math.round(m / 5) * 5).toLocaleString("en-US")} m`);
const inside = (r: Float64Array, x: number, y: number) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; };

const kept = new Map<string, Promise<Outdoors | null>>();
/** The trails, overlooks and falls of the park a point is in, or nothing when it is not in one. */
export function outdoors(lat: number, lon: number, us: boolean): Promise<Outdoors | null> {
  const n = 2 ** Z, X = ((lon + 180) / 360) * n, Y = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n, key = `${X >> 1}/${Y >> 1}`;
  let p = kept.get(key);
  if (!p) { kept.set(key, p = look(X, Y, n, lat, us)); p.catch(() => kept.delete(key)); }
  return p;
}

async function look(X: number, Y: number, n: number, lat: number, us: boolean): Promise<Outdoors | null> {
  const m = (EARTH * Math.cos((lat * Math.PI) / 180)) / n, geo = (u: number, v: number): P => [(Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / n))) * 180) / Math.PI, (u / n) * 360 - 180];
  const bx = Math.floor(X / 2), by = Math.floor(Y / 2), here = await vector("base", 13, bx, by);
  // Only in protected country: a city has footways without end, and none of them is a hike.
  let park = "", rank = 0;
  for (const q of here.find((l) => l.name === "land_use")?.list ?? []) if (q.type === 3 && (q.tags.subtype === "protected" || /national_park|nature_reserve|state_park/.test(String(q.tags.class)))) {
    let on = false; for (const r of q.parts) if (inside(r, X / 2 - bx, Y / 2 - by)) on = !on;
    const k = String(q.tags.class), g = !on ? 0 : /national_park/.test(k) ? 4 : /monument|state_park/.test(k) ? 3 : /wilderness|study/.test(k) ? 1 : 2, name = english(q.tags);
    if (g > rank || (g === rank && g && !park)) { rank = g; park = name; }
  }
  if (!rank) return null;

  const x0 = Math.floor(X), y0 = Math.floor(Y), lines = new Map<string, P[][]>(), roads: P[] = [], views: (Sight & { d: number; k: number })[] = [], jobs: Promise<void>[] = [];
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) jobs.push(vector("transportation", Z, x0 + i, y0 + j).then((ls) => {
    for (const q of ls.find((l) => l.name === "segment")?.list ?? []) {
      if (q.type !== 2) continue;
      const kind = String(q.tags.class ?? ""), name = english(q.tags);
      for (const r of q.parts) {
        const p: P[] = []; for (let k = 0; k < r.length; k += 2) p.push([x0 + i + r[k], y0 + j + r[k + 1]]);
        if (!FOOT.test(kind)) { if (!/rail/.test(String(q.tags.subtype))) for (let k = 0; k < p.length; k++) roads.push(p[k]); continue; }
        if (!name || NOT.test(name) || p.length < 2) continue;
        const l = lines.get(name); if (l) l.push(p); else lines.set(name, [p]);
      }
    }
  }).catch(() => {}));
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) jobs.push((i || j ? vector("base", 13, bx + i, by + j) : Promise.resolve(here)).then((ls) => {
    for (const l of ls) for (const q of l.list) {
      const what = sort(l.name, q.tags); if (!what) continue;
      const r = q.parts[0]; let u = 0, v = 0; for (let k = 0; k < r.length; k += 2) { u += r[k]; v += r[k + 1]; }
      u = (bx + i + (u * 2) / r.length) * 2; v = (by + j + (v * 2) / r.length) * 2;
      const [a, b] = geo(u, v), name = english(q.tags);
      if (q.type === 1 && /parking/.test(String(q.tags.class))) roads.push([u, v]);
      if (!views.some((o) => o.name === name)) views.push({ name, note: what[0], lat: a, lon: b, k: what[1], d: Math.hypot(u - X, v - Y) * m });
    }
  }).catch(() => {}));
  await Promise.all(jobs);
  for (const a of ARCHES) { const u = ((a.lon + 180) / 360) * n, v = ((1 - Math.asinh(Math.tan((a.lat * Math.PI) / 180)) / Math.PI) / 2) * n, d = Math.hypot(u - X, v - Y) * m; if (a.name && d < 9000) { const i = views.findIndex((o) => o.name === a.name); if (i >= 0) views.splice(i, 1); views.push({ name: a.name, note: a.note, lat: a.lat, lon: a.lon, k: -9, d }); } }

  const hikes: (Hike & { d: number })[] = [];
  for (const [name, parts] of lines) {
    const w = route(parts, m, roads); if (!w || w.long < 260) continue;
    const way = w.way.map(([u, v]) => geo(u, v)), [a, b] = way[0];
    // What it climbs or drops, from the heights along it.
    let up = 0;
    try { const h = await Promise.all(w.way.filter((_, i) => i % 6 === 0 || i === w.way.length - 1).map(async ([u, v]) => { const s = u / 2, t = v / 2, g = await ground(13, Math.floor(s), Math.floor(t)); return g[Math.min(255, Math.floor((t % 1) * 256)) * 256 + Math.min(255, Math.floor((s % 1) * 256))]; })); const hi = Math.max(...h) - h[0], lo = h[0] - Math.min(...h); up = hi > lo ? hi : -lo; } catch { /* heights are missing here */ }
    const far = mile(w.long, us);
    hikes.push({ name, note: `${far}${w.loop ? " around" : " one way"}${Math.abs(up) > 25 ? `, ${up > 0 ? "climbs" : "drops"} ${tall(Math.abs(up), us)}` : ""}`, board: far, lat: a, lon: b, way, long: w.long, d: Math.hypot(w.way[0][0] - X, w.way[0][1] - Y) * m });
  }
  if (!hikes.length && !views.length) return null;
  hikes.sort((a, b) => a.d - b.d); views.sort((a, b) => a.k * 1500 + a.d - (b.k * 1500 + b.d));
  return { park, hikes: hikes.slice(0, 40), views: views.slice(0, 30) };
}

/** What kind of sight a thing on the map is, and how far down the list it belongs. */
function sort(layer: string, t: Tags): [string, number] | null {
  const k = String(t.class ?? ""), name = english(t);
  if (!name || name.length > 60) return null;
  if (/\barch$|natural bridge/i.test(name) && /^(land|infrastructure)$/.test(layer) && !/viewpoint|information|parking|bridge$/.test(k)) return ["Natural arch", 0];
  if (k === "viewpoint" && !/trail$|closed/i.test(name)) return ["Overlook", 1];
  if (k === "waterfall") return ["Waterfall", 0];
  if (k === "geyser") return ["Geyser", 0];
  if (k === "hot_spring") return ["Hot spring", 1];
  if (k === "cave_entrance") return ["Cave", 1];
  if (k === "rock" || k === "stone") return ["Rock", 2];
  return null;
}

/** Joins the pieces of a trail and picks the way along it: from the end nearest to a road to the farthest point that can be reached. */
function route(parts: P[][], m: number, roads: P[]): { way: P[]; long: number; loop: boolean } | null {
  const snap = 9 / m, id = new Map<string, number>(), at: P[] = [], near = (p: P): number => {
    const i = Math.round(p[0] / snap), j = Math.round(p[1] / snap);
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const k = id.get(`${i + a},${j + b}`); if (k !== undefined && Math.hypot(at[k][0] - p[0], at[k][1] - p[1]) < snap * 1.1) return k; }
    id.set(`${i},${j}`, at.length); at.push(p); return at.length - 1;
  };
  const edges: { a: number; b: number; l: number; p: P[] }[] = [], by: number[][] = [];
  // Cut the pieces where another begins or ends on them.
  const ends = parts.flatMap((p) => [p[0], p[p.length - 1]]);
  for (const p of parts) {
    let run: P[] = [p[0]], l = 0;
    for (let i = 1; i < p.length; i++) {
      run.push(p[i]); l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * m;
      if (i === p.length - 1 || ends.some((e) => Math.abs(e[0] - p[i][0]) < snap * 0.4 && Math.abs(e[1] - p[i][1]) < snap * 0.4)) { const a = near(run[0]), b = near(p[i]); if (a !== b || l > 30) { (by[a] ??= []).push(edges.length); if (a !== b) (by[b] ??= []).push(edges.length); edges.push({ a, b, l, p: run }); } run = [p[i]]; l = 0; }
    }
  }
  if (!edges.length) return null;
  const walk = (s: number) => {
    const d = at.map(() => 1e9), from = at.map(() => -1), open = new Set([s]); d[s] = 0;
    while (open.size) { let u = -1; for (const o of open) if (u < 0 || d[o] < d[u]) u = o; open.delete(u); for (const e of by[u] ?? []) { const v = edges[e].a === u ? edges[e].b : edges[e].a; if (d[u] + edges[e].l < d[v]) { d[v] = d[u] + edges[e].l; from[v] = e; open.add(v); } } }
    return { d, from };
  };
  // Trails may lie in several stretches; the longest is the trail.
  const seen = new Set<number>(); let best: number[] = [], most = 0;
  at.forEach((_, s) => { if (seen.has(s) || !by[s]) return; const group = [s]; seen.add(s); let sum = 0; for (let i = 0; i < group.length; i++) for (const e of by[group[i]] ?? []) { sum += edges[e].l; for (const v of [edges[e].a, edges[e].b]) if (!seen.has(v)) { seen.add(v); group.push(v); } } if (sum > most) { most = sum; best = group; } });
  const tips = best.filter((v) => (by[v] ?? []).length === 1 && edges[by[v][0]].a !== edges[by[v][0]].b), road = (v: number) => { let d = 1e9; for (const r of roads) { const e = Math.abs(r[0] - at[v][0]) + Math.abs(r[1] - at[v][1]); if (e < d) d = e; } return d * m; };
  const starts = (tips.length ? tips : best).map((v) => ({ v, d: road(v) })).sort((a, b) => a.d - b.d), s = starts[0].v, { d, from } = walk(s);
  // A ring with no loose end is walked all the way round.
  if (!tips.length) { const e = edges[by[s][0]], way = e.a === s ? e.p.slice() : e.p.slice().reverse(); let u = e.a === s ? e.b : e.a, used = new Set([by[s][0]]), long = e.l; for (let g = 0; g < 400 && u !== s; g++) { const k = (by[u] ?? []).find((q) => !used.has(q)); if (k === undefined) break; used.add(k); const o = edges[k], fwd = o.a === u; way.push(...(fwd ? o.p : o.p.slice().reverse())); u = fwd ? o.b : o.a; long += o.l; } if (u === s) return { way, long, loop: true }; }
  let goal = s; for (const v of best) if (d[v] < 1e8 && d[v] > d[goal]) goal = v;
  const way: P[] = []; for (let u = goal; u !== s;) { const e = edges[from[u]], fwd = e.b === u; way.unshift(...(fwd ? e.p : e.p.slice().reverse())); u = fwd ? e.a : e.b; }
  return way.length > 1 ? { way, long: d[goal], loop: false } : null;
}

/** Wooden boards at the trailheads: the trail's name and how long it is. */
export class Boards {
  readonly group = new THREE.Group();
  private list: { h: Hike; mesh: THREE.Group; set: boolean }[] = [];
  constructor(hikes: Hike[]) {
    const wood = new THREE.MeshLambertMaterial({ color: "#5d4330" }), post = new THREE.CylinderGeometry(0.07, 0.08, 1.9, 6).translate(0, 0.75, 0), plank = new THREE.BoxGeometry(1.5, 0.62, 0.07);
    for (const h of hikes) {
      const c = document.createElement("canvas"); c.width = 384; c.height = 152;
      const g = c.getContext("2d")!; g.fillStyle = "#4d3626"; g.fillRect(0, 0, 384, 152); g.strokeStyle = "#ead9b0"; g.lineWidth = 3; g.strokeRect(9, 9, 366, 134); g.fillStyle = "#f3e6c4"; g.textAlign = "center";
      const words = h.name.split(" "), rows = [""]; g.font = "600 34px Figtree, sans-serif";
      for (const w of words) { const t = `${rows[rows.length - 1]} ${w}`.trim(); if (g.measureText(t).width > 344 && rows[rows.length - 1] && rows.length < 2) rows.push(w); else rows[rows.length - 1] = t; }
      rows.forEach((r, i) => g.fillText(r, 192, rows.length === 1 ? 70 : 52 + i * 38, 348)); g.font = "500 25px Figtree, sans-serif"; g.fillText(h.board, 192, 126);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const face = new THREE.MeshLambertMaterial({ map: t }), m = new THREE.Group(), b = new THREE.Mesh(plank, [wood, wood, wood, wood, face, face]); b.position.y = 1.42; m.add(b);
      for (const x of [-0.6, 0.6]) { const p = new THREE.Mesh(post, wood); p.position.x = x; p.position.z = -0.08; m.add(p); }
      m.traverse((o) => { o.castShadow = true; }); m.visible = false; this.group.add(m); this.list.push({ h, mesh: m, set: false });
    }
  }
  /** Stands each board beside the first steps of its trail once the ground there is drawn. */
  update(land: Country, x: number, z: number): void {
    const taken: { x: number; z: number }[] = [];
    for (const s of this.list) {
      const p = land.local(s.h.lat, s.h.lon), d = Math.hypot(p.x - x, p.z - z);
      s.mesh.visible = d < 500 && land.solid(p.x, p.z);
      if (!s.mesh.visible) continue;
      const w = s.h.way, q = land.local(...w[Math.min(w.length - 1, 2)]), l = Math.hypot(q.x - p.x, q.z - p.z) || 1, ux = (q.x - p.x) / l, uz = (q.z - p.z) / l;
      let k = 0; while (taken.some((t) => Math.hypot(t.x - (p.x + uz * (1.9 + k)), t.z - (p.z - ux * (1.9 + k))) < 1.7)) k += 1.8;
      const px = p.x + uz * (1.9 + k) + ux * 6, pz = p.z - ux * (1.9 + k) + uz * 6; taken.push({ x: px - ux * 6, z: pz - uz * 6 });
      s.mesh.position.set(px, land.heightAt(px, pz, 1e6), pz); s.mesh.rotation.y = Math.atan2(-ux, -uz);
    }
  }
  dispose(): void { this.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (const q of Array.isArray(m.material) ? m.material : [m.material]) { (q as THREE.MeshLambertMaterial).map?.dispose(); q.dispose(); } }); this.group.removeFromParent(); }
}
/** The trail underfoot, if any: its name. */
export function under(hikes: Hike[], lat: number, lon: number): Hike | null {
  let best: Hike | null = null, near = 9;
  const c = 111320 * Math.cos((lat * Math.PI) / 180);
  for (const h of hikes) for (let i = 1; i < h.way.length; i++) {
    const ax = (h.way[i - 1][1] - lon) * c, az = (h.way[i - 1][0] - lat) * 111320, bx = (h.way[i][1] - lon) * c - ax, bz = (h.way[i][0] - lat) * 111320 - az, t = Math.max(0, Math.min(1, -(ax * bx + az * bz) / (bx * bx + bz * bz || 1))), d = Math.hypot(ax + bx * t, az + bz * t);
    if (d < near) { near = d; best = h; }
  }
  return best;
}

/** Waterfalls beyond the streets and paths that are drawn in detail: white threads down the far cliffs. */
export class Falls {
  readonly mesh: THREE.Mesh;
  private at: { lat: number; lon: number }[]; private runs: [number, number, number][][] = []; private from = [1e9, 1e9]; private busy = false;
  constructor(views: Sight[]) {
    this.at = views.filter((v) => v.note === "Waterfall").slice(0, 14);
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: "#e9eef0", emissive: "#7d878c", side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  async update(land: Country, x: number, z: number): Promise<void> {
    if (!this.at.length || this.busy) return;
    const [lat, lon] = land.latLon(x, z), c = Math.cos((lat * Math.PI) / 180), n = 2 ** 13;
    if (Math.hypot(lat - this.from[0], (lon - this.from[1]) * c) * 111320 < 120) return;
    this.busy = true; this.from = [lat, lon];
    try {
      const tiles = new Map<string, Float32Array>(), load = async (a: number, b: number) => { const k = `${a}/${b}`; if (!tiles.has(k)) tiles.set(k, await ground(13, a, b)); };
      const uv = (la: number, lo: number): P => [((lo + 180) / 360) * n, ((1 - Math.asinh(Math.tan((la * Math.PI) / 180)) / Math.PI) / 2) * n], cell = (EARTH * c) / n / 256;
      const height = ([u, v]: P) => { const g = tiles.get(`${Math.floor(u)}/${Math.floor(v)}`); return g ? g[Math.min(255, Math.floor((v % 1) * 256)) * 256 + Math.min(255, Math.floor((u % 1) * 256))] : NaN; };
      const me = uv(lat, lon), pts = this.at.map((q) => uv(q.lat, q.lon)), need = new Set<string>();
      for (const p of pts) for (let i = 0; i <= 40; i++) need.add(`${Math.floor(me[0] + ((p[0] - me[0]) * i) / 40)}/${Math.floor(me[1] + ((p[1] - me[1]) * i) / 40)}`);
      await Promise.all([...need].slice(0, 30).map((k) => { const [a, b] = k.split("/").map(Number); return load(a, b).catch(() => {}); }));
      // Down the steepest way from the point, and up it.
      if (!this.runs.length) this.runs = pts.map((p) => { const go = (dir: number) => { const out: [number, number, number][] = []; let q = p, h = height(q), flat = 0; for (let k = 0; k < 40 && flat < 2; k++) { let best = q, bh = h; for (let a = 0; a < 16; a++) { const t: P = [q[0] + (Math.cos(a * 0.3927) * 1.5) / 256, q[1] + (Math.sin(a * 0.3927) * 1.5) / 256], e = height(t); if ((e - bh) * dir > 0) { bh = e; best = t; } } if (best === q) break; flat = Math.abs(bh - h) < cell * 0.75 ? flat + 1 : 0; q = best; h = bh; if (!flat) out.push([q[0], q[1], h]); } return out; }; return [...go(1).reverse(), [p[0], p[1], height(p)] as [number, number, number], ...go(-1)]; });
      const pos: number[] = [], idx: number[] = [], eye = height(me) + 2;
      for (const run of this.runs) {
        if (run.length < 3) continue;
        const mid = run[run.length >> 1], L = run.map(([u, v, h]) => { const p = land.local((Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / n))) * 180) / Math.PI, (u / n) * 360 - 180); return [p.x, h, p.z]; }), m = L[run.length >> 1], d = Math.hypot(m[0] - x, m[2] - z);
        if (d > 6000 || land.solid(m[0], m[2])) continue;
        let hidden = false; for (let i = 2; i < 37 && !hidden; i++) { const t = i / 40, h = height([me[0] + (mid[0] - me[0]) * t, me[1] + (mid[1] - me[1]) * t]); if (h > eye + (Math.max(...run.map((r) => r[2])) - eye) * t + 6) hidden = true; }
        if (hidden) continue;
        const px = -(m[2] - z) / d, pz = (m[0] - x) / d, o = pos.length / 3;
        L.forEach(([a, h, b], i) => { const w = 3.2 + (i / L.length) * 4, s = 12; for (const k of [-w, w]) pos.push(a + px * k - ((m[0] - x) / d) * s, h + 3, b + pz * k - ((m[2] - z) / d) * s); if (i) idx.push(o + i * 2 - 2, o + i * 2 - 1, o + i * 2, o + i * 2, o + i * 2 - 1, o + i * 2 + 1); });
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
      this.mesh.geometry.dispose(); this.mesh.geometry = g; this.mesh.position.set(0, 0, 0); this.mesh.visible = idx.length > 0;
    } finally { this.busy = false; }
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}
