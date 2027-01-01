import { oldFloors } from "./grounds";
import { masada } from "./masada";
import { cladOf } from "./clad";
import { HARBOUR, roadway } from "./harbour";
import { sandAt, RUST, rustAt } from "./dunes";
import { basins } from "./basin";
import { canals, type Water } from "./quay";
import { remains } from "./remains";
import { GEAR, type Gear } from "./gear";
import { guides, type Guide } from "./guides";
import { signed } from "./signlist";
import { ROWS } from "./torii";
import { yards } from "./yards";
import { regionOf } from "./region";
import { antique, fact, revive } from "./ancient";
import { pieceOf, wholeOf, eastern, easternLand, inPalace, palace } from "./halls";
import { ancientGraves, below, shelter, tomb } from "./necropolis";
import { dress, fallen, mastaba, granada, MADE, mount, outline, scheme, SHELLS } from "./made";
import { type Cliff, gorge } from "./petra";
import { aerial, crown, deepest, EARTH, english, far, flats, vector, type Feature, type Tags } from "./data";
import { atlas, countryAt, waysOf, type Ways } from "./lands";
import { jetty } from "./jetty";
import { bigBook, wholeLine, book, cuts, deckNear, land as height } from "./bridges";

/** What covers the ground, sorted from the aerial. */
export const GREEN = 0, ASPHALT = 1, CONCRETE = 2, SOIL = 3, WATER = 4;
export const PX = 2048;
/** Squares of data are zoom 14; each is built in 4 by 4 pieces. */
export const Z = 14, CUT = 4;

/** Where the piers of a masonry bridge stand: distances along the bridge's own axis. `rows` of statues on its parapets. */
export interface Arches { x: number; z: number; ux: number; uz: number; piers: number[]; half: number; statues: boolean }
export interface Road {
  line: Float64Array; kind: string; sub: string; name: string; half: number; oneway: boolean; bridge: boolean; paved: boolean;
  /** Kerbs, and the strip between kerb and sidewalk on each side (-1: no sidewalk). */ urban: boolean; walk: [number, number]; rank: number; len: number; /** heights of a bridge's roadway, evenly spaced */ deck?: Float64Array; /** a boardwalk: planks a hand above the ground, all along */ board?: boolean; /** masonry arches carry it */ arch?: Arches; /** half the width of the whole bridge, sidewalks and all */ broad?: number; /** the bridge to Mont-Saint-Michel */ jetty?: boolean; speed: number;
  /** ends that meet nothing */ loose: [boolean, boolean]; bulb: [number, number];
}
/** Twice the area inside a ring, with its sign telling which way it runs. */
const turn = (l: Float64Array) => { let s = 0; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) s += l[j] * l[i + 1] - l[i] * l[j + 1]; return s; };
export interface House { id: string; ring: Float64Array; h: number; floors: number; kind: string; name: string; tags: Tags; roof: string; cx: number; cz: number; area: number; part: boolean; /** level it stands on, where the survey cannot tell */ foot?: number; /** courtyards */ yards?: Float64Array[]; min: number; /** where its height stands among the homes nearby, 0 lowest to 1 */ rank: number; /** the building this is a piece of, and the ground that whole stands on */ own?: string; base?: number; /** drawn as the bare solid it is mapped as */ solid?: boolean }
export interface Spot { kind: string; x: number; z: number; name: string; dir?: number; r?: number; /** height of its sign above the ground */ up?: number }
export const CIVIC = /government|civic|public|courthouse|capitol|museum|library|monument|memorial|townhall|city_hall|entertainment|cathedral|basilica|theatre|university|triumphal_arch|train_station/;
const nearRing = (l: Float64Array, x: number, z: number) => { let d = 1e9; for (let i = 2; i < l.length; i += 2) d = Math.min(d, toSegment(x, z, l, i)); return d; };
/** The way the longest side of an outline runs. */
/** Direction in which a many-cornered outline is longest as a whole. */
function grain(l: Float64Array): number {
  let x = 0, z = 0, w = 0, xx = 0, zz = 0, xz = 0; const each = (f: (px: number, pz: number, d: number) => void) => { for (let i = 0; i < l.length; i += 2) { const j = (i + 2) % l.length, d = Math.hypot(l[j] - l[i], l[j + 1] - l[i + 1]), n = Math.max(1, Math.ceil(d / 3)); for (let k = 0; k < n; k++) f(l[i] + ((l[j] - l[i]) * (k + 0.5)) / n, l[i + 1] + ((l[j + 1] - l[i + 1]) * (k + 0.5)) / n, d / n); } };
  each((a, b, d) => { x += a * d; z += b * d; w += d; }); x /= w; z /= w; each((a, b, d) => { xx += (a - x) ** 2 * d; zz += (b - z) ** 2 * d; xz += (a - x) * (b - z) * d; });
  return Math.atan2(2 * xz, xx - zz) / 2;
}
function axis(l: Float64Array): number { let best = 0, a = 0; for (let i = 0; i < l.length; i += 2) { const j = (i + 2) % l.length, dx = l[j] - l[i], dz = l[j + 1] - l[i + 1], d = Math.hypot(dx, dz); if (d > best) { best = d; a = Math.atan2(dz, dx); } } return a; }
/** A tower that carries a bridge: its middle, the way it spans the road, half its width and thickness, top, colour. */
export interface Pylon { x: number; z: number; ux: number; uz: number; wide: number; thick: number; h: number; stone: boolean; /** already mapped piece by piece */ done?: boolean; rgb: [number, number, number] }
/** A main cable from one tower top to the next, or down to the bank: ends, their heights, the height at its lowest point, and the roadway under each end. */
export interface Cable { x0: number; z0: number; y0: number; x1: number; z1: number; y1: number; low: number; deck0: number; deck1: number; rgb: [number, number, number] }
/** A wall or hedge along a line. */
export interface Wall { line: Float64Array; kind: "wall" | "city" | "retain" | "hedge" | "wood"; h: number; thick: number; rgb: string; /** worked out from the houses, not mapped */ yard?: boolean; /** rendered instead of laid in blocks */ smooth?: boolean; /** without battlements */ plain?: boolean; /** rough stones */ rubble?: boolean }
export interface Place {
  x: number; y: number; size: number; lat: number; lon: number; roads: Road[]; paths: Road[]; houses: House[]; spots: Spot[]; shops: Spot[];
  /** swimming pools */ swims: Float64Array[];
  pylons: Pylon[]; cables: Cable[]; walls: Wall[]; /** lines across squares, for standing on */ open: Float64Array[]; /** benches mapped as lines */ benches: Float64Array[]; /** what stands along the streets */ gear: Gear[]; /** direction signs of the roads */ guides: Guide[]; /** cliffs of gorges the survey cannot see */ cliffs: Cliff[]; /** cemeteries, with slabs or upright stones */ graves: { rings: Float64Array[]; flat: boolean }[];
  /** canals between quay walls: outlines, and where they lie */ canals?: Float64Array[][]; canal?: Uint8Array | null;
  cover: Uint8Array; tree: Uint8Array | null; /** heights of crowns in metres */ high: Uint8Array | null; /** open sand: how much, for each cell of `tint` */ sand: Uint8Array | null; /** shrubs in open country: x and z in pixels, and how dark each is against the ground */ brush: Float32Array | null; tint: Uint8Array; seen: boolean;
}

const HALF: Record<string, number> = { motorway: 7, trunk: 6.5, primary: 7, secondary: 6.4, tertiary: 5.6, residential: 4.9, unclassified: 4, living_street: 3.6, service: 2.6, unknown: 3.2, busway: 3.6 };
const RANK: Record<string, number> = { motorway: 7, trunk: 6, primary: 5, secondary: 4, tertiary: 3, residential: 2, unclassified: 2, living_street: 1 };
const SHOP = /store|shop|restaurant|cafe|coffee|bar|bank|pharmacy|hotel|market|bakery|grocery|gas|fuel|theat|museum|food|salon|gym|dining|motel|pub|deli|pizza/;
const PATHS = new Set(["footway", "path", "steps", "pedestrian", "cycleway", "track", "bridleway"]);
const json = <T,>(v: unknown, d: T): T => { try { return typeof v === "string" ? JSON.parse(v) as T : d; } catch { return d; } };

export function length(l: Float64Array): number { let s = 0; for (let i = 2; i < l.length; i += 2) s += Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]); return s; }
/** The stretch of a line between two fractions of its length. */
export function stretch(l: Float64Array, a: number, b: number): Float64Array {
  const total = length(l), A = a * total, B = b * total, out: number[] = [];
  let s = 0;
  for (let i = 2; i < l.length; i += 2) {
    const d = Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]) || 1e-9, at = (t: number) => [l[i - 2] + ((l[i] - l[i - 2]) * (t - s)) / d, l[i - 1] + ((l[i + 1] - l[i - 1]) * (t - s)) / d];
    if (s + d >= A && s <= B) { if (!out.length) out.push(...at(Math.max(A, s))); out.push(...at(Math.min(B, s + d))); }
    s += d;
  }
  return Float64Array.from(out);
}

const places = new Map<string, Promise<Place>>();
export function place(x: number, y: number): Promise<Place> {
  const k = `${x}/${y}`;
  let p = places.get(k);
  if (p) { places.delete(k); places.set(k, p); return p; }
  places.set(k, p = make(x, y));
  p.catch(() => places.delete(k));
  if (places.size > 5) places.delete(places.keys().next().value!);
  return p;
}

/** Whether a large road runs over a bridge here: its deck is worked out from a coarser map. */
const bridged = (ls: Awaited<ReturnType<typeof vector>>) => !!ls.find((l) => l.name === "segment")?.list.some((q) => typeof q.tags.road_flags === "string" && /is_bridge|is_tunnel/.test(q.tags.road_flags) && (RANK[String(q.tags.class)] ?? 0) >= 4);

async function make(x: number, y: number): Promise<Place> {
  const n = 2 ** Z, lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n))) * 180) / Math.PI, lon = ((x + 0.5) / n) * 360 - 180;
  const size = (EARTH / n) * Math.cos((lat * Math.PI) / 180);
  await atlas();
  const country = countryAt(lat, lon), ways = waysOf(lat, lon);
  const zb = await deepest("base"), d = Z - zb, f = 2 ** d;
  const [streets, blocks, base, trade, photo, high] = await Promise.all([vector("transportation", Z, x, y).then((ls) => { if (bridged(ls)) void bigBook(Z, x, y).catch(() => {}); return ls; }), vector("buildings", Z, x, y), vector("base", zb, x >> d, y >> d).catch(() => []), vector("places", Z, x, y).catch(() => []), aerial(Z, x, y, PX, country), country === "US" ? null : crown(x, y).catch(() => null)]).then(async (all) => { if (!all[4] && !all[5]) all[5] = await crown(x, y).catch(() => null); return all; });
  const local = (p: Float64Array) => p.map((v) => v * size);
  const deep = (p: Float64Array) => p.map((v, i) => (v * f - (i % 2 ? y - (y >> d) * f : x - (x >> d) * f)) * size);
  const layer = (ls: typeof base, name: string) => ls.find((l) => l.name === name)?.list ?? [];

  const flagged: { base: Road; q: Feature; afoot: boolean; world: Float64Array }[] = [], small: Road[] = [], roads: Road[] = [], paths: Road[] = [];
  for (const q of layer(streets, "segment")) if (q.type === 2 && (q.tags.subtype ?? "road") === "road") for (const part of q.parts) {
    const t = q.tags, kind = String(t.class ?? "unknown"), sub = String(t.subclass ?? ""), line = local(part);
    if (line.length < 4) continue;
    const walkway = PATHS.has(kind), link = sub === "link";
    const half = walkway ? (kind === "track" ? 1.5 : kind === "pedestrian" ? 2.4 : kind === "path" || kind === "bridleway" ? 0.8 : 1) : link ? 3.9 : sub === "driveway" ? 1.6 : sub === "alley" ? 2.2 : sub === "parking_aisle" ? 3.1 : HALF[kind] ?? 3;
    const rules = json<{ access_type?: string; when?: { heading?: string } }[]>(t.access_restrictions, []);
    const oneway = kind === "motorway" || link || rules.some((r) => r.access_type === "denied" && r.when?.heading === "backward");
    const surface = json<{ value?: string }[]>(t.road_surface, [])[0]?.value ?? "";
    const paved = surface ? !/unpaved|gravel|dirt/.test(surface) : !["track", "path", "bridleway"].includes(kind);
    const limit = json<{ max_speed?: { value: number; unit: string } }[]>(t.speed_limits, []).find((s) => s.max_speed)?.max_speed;
    const told = Number(json<{ value?: number }[]>(t.width_rules, [])[0]?.value) || 0, slim = walkway || country === "US" || country === "CA" ? 1 : ways?.wide ?? 0.8;
    const base: Road = {
      line, kind, sub, name: english(t), half: told > 1.5 && told < 40 ? told / 2 : (oneway && !link && kind !== "motorway" && kind !== "service" ? half * 0.8 : half) * (kind === "motorway" ? Math.max(slim, 0.85) : slim), oneway, bridge: false, paved, urban: false, walk: [-1, -1], rank: RANK[kind] ?? 0, len: length(line),
      speed: limit ? limit.value * (limit.unit === "km/h" ? 1 / 1.609 : 1) : 0, loose: [false, false], bulb: [0, 0],
    };
    // A bridge for walking only, wide as a street.
    if (kind === "pedestrian" && !told) base.half = /is_bridge/.test(String(t.road_flags)) ? 4.4 : base.half;
    const marked = typeof t.road_flags === "string" && /is_bridge|is_tunnel/.test(t.road_flags), afoot = walkway && !(kind === "pedestrian" && /is_bridge/.test(String(t.road_flags)));
    if (afoot && !marked) { paths.push(base); continue; }
    if (marked) flagged.push({ base, q, afoot, world: part.map((v, i) => (v + (i % 2 ? y : x)) / n) });
    else roads.push(base);
  }
  if (flagged.length) {
    const big = flagged.some((f) => f.base.rank >= 4) ? await bigBook(Z, x, y).catch(() => null) : null, rest = flagged.filter((f) => !big?.has(String(f.q.tags.id)));
    // Those that go on into the next square are followed there.
    const lines = await Promise.all(rest.map(async (f) => (f.world.some((v, i) => { const u = v * n - (i % 2 ? y : x); return u < 0 || u > 1; }) ? await wholeLine(String(f.q.tags.id), Z, x, y).catch(() => null) : null) ?? f.world));
    const near = book(rest.map((f, i) => ({ id: String(f.q.tags.id), line: lines[i], q: f.q })), EARTH * Math.cos((lat * Math.PI) / 180), () => false);
    for (const { base, q, afoot, world } of flagged) {
      const rest = afoot ? paths : roads;
      const w = big?.get(String(q.tags.id)) ?? near.get(String(q.tags.id));
      let from = 0;
      for (const c of w ? await cuts(w, world) : []) {
        if (c.a > from + 1e-3) rest.push({ ...base, line: stretch(base.line, from, c.a) });
        const l = stretch(base.line, c.a, c.b);
        if (c.deck && l.length >= 4) (afoot ? small : roads).push({ ...base, line: l, bridge: true, deck: c.deck });
        from = Math.max(from, c.b);
      }
      if (from < 1 - 1e-3) rest.push({ ...base, line: stretch(base.line, from, 1) });
    }
    // Footbridges over water, gorges and in parks. Those over a street begin at the head of stairs or a lift that the map gives no height for.
    for (const b of small) if (length(b.line) > 2.5 && b.deck!.every(Number.isFinite) && !roads.some((r) => !r.bridge && r.rank > 0 && meets(r.line, b.line))) roads.push(b);
  }
  // Boardwalks are marked as bridges too, but follow the ground. Their own lines stand in for the path beneath.
  const planks = layer(base, "infrastructure").filter((q) => q.type === 2 && q.tags.class === "boardwalk").flatMap((q) => q.parts.map(deep)).filter((l) => l.length >= 4);
  if (planks.length) {
    const on = (px: number, pz: number) => planks.some((l) => { for (let i = 2; i < l.length; i += 2) if (toSegment(px, pz, l, i) < 1.4) return true; return false; });
    for (let i = roads.length - 1; i >= 0; i--) if (roads[i].bridge && roads[i].rank === 0 && on(...midway(roads[i].line))) roads.splice(i, 1);
    for (const r of paths.splice(0)) {
      const m = Math.max(2, Math.ceil(length(r.line) / 2)), hit = Array.from({ length: m }, (_, k) => on(...midway(stretch(r.line, k / m, (k + 1) / m))));
      if (!hit.includes(true)) { paths.push(r); continue; }
      for (let a = 0; a < m;) { if (hit[a]) { a++; continue; } let b = a; while (b < m && !hit[b]) b++; if (b - a > 1) paths.push({ ...r, line: stretch(r.line, a / m, b / m) }); a = b; }
    }
    for (const l of planks) roads.push({ line: l, kind: "footway", sub: "", name: "", half: 1.15, oneway: false, bridge: true, board: true, deck: new Float64Array(2), paved: true, urban: false, walk: [-1, -1], rank: 0, len: 0, speed: 0, loose: [false, false], bulb: [0, 0] });
  }
  jetty(lat, lon, roads, paths, (a, b) => [(((b + 180) / 360) * n - x) * size, ((0.5 - Math.asinh(Math.tan((a * Math.PI) / 180)) / (2 * Math.PI)) * n - y) * size]);
  for (const r of roads) r.len = length(r.line);

  // Old bridges stand on masonry arches. The map tells which, and often where their piers are; otherwise the spans are made even.
  const footings = layer(base, "infrastructure").filter((q) => q.tags.class === "bridge_support" && !(Number(q.tags.height) > 40)).map((q) => { const l = deep(q.parts[0]); let a = 0, b = 0; for (let i = 0; i < l.length; i += 2) { a += l[i]; b += l[i + 1]; } return [a / (l.length / 2), b / (l.length / 2)]; });
  for (const q of layer(base, "infrastructure")) if (q.type === 3 && q.tags.class === "bridge") {
    const t = json<Record<string, string>>(q.tags.source_tags, {}), said = `${t.material ?? ""} ${t["building:material"] ?? ""}`;
    if (t["bridge:structure"] !== "arch" || /steel|iron|metal|wood/.test(said)) {
      // One bridge, one deck: mapped sidewalks beside the roadway do not float next to it.
      const l = deep(q.parts[0]), a = l.length > 16 ? grain(l) : axis(l), ux = Math.cos(a), uz = Math.sin(a); let u0 = 1e9, u1 = -1e9; for (let i = 0; i < l.length; i += 2) { const u = l[i] * ux + l[i + 1] * uz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
      const long = u1 - u0, wide = Math.abs(turn(l)) / 2 / long; if (long < 15 || long > 900 || wide > 45 || long < wide * 1.2) continue;
      const lies = (r: Road) => { const e = r.line.length; return Math.abs((r.line[e - 2] - r.line[0]) * ux + (r.line[e - 1] - r.line[1]) * uz) > 0.9 * length(r.line); }, mine = roads.filter((r) => r.bridge && !r.board && lies(r) && within(l, ...midway(r.line))), main = mine.filter((r) => r.rank > 0), side = roads.filter((r) => r.bridge && !r.board && r.rank === 0 && r.half < 2.6 && [0.05, 0.25, 0.5, 0.75, 0.95].some((t) => { const p = midway(stretch(r.line, Math.max(0, t - 0.04), Math.min(1, t + 0.04))); return within(l, ...p) || nearRing(l, ...p) < 1.5; }) && (lies(r) || length(r.line) < 25));
      const across = main.map((r) => { const [x, z] = midway(r.line); return -x * uz + z * ux; }); if (!main.length || !side.length || Math.max(...across) - Math.min(...across) > 2.5) continue;
      for (const r of main) if (wide / 2 > r.half + 0.8 && wide / 2 < r.half + 9) r.broad = wide / 2 - 0.4;
      if (main.every((r) => r.broad)) for (const r of side) roads.splice(roads.indexOf(r), 1);
      continue;
    }
    const l = deep(q.parts[0]), a = l.length > 16 ? grain(l) : axis(l), ux = Math.cos(a), uz = Math.sin(a), x = l[0], z = l[1]; let u0 = 1e9, u1 = -1e9;
    for (let i = 0; i < l.length; i += 2) { const u = (l[i] - x) * ux + (l[i + 1] - z) * uz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
    const long = u1 - u0, wide = Math.abs(turn(l)) / 2 / long, old = /stone|brick|granite|marble|masonry/.test(said) || !!t.historic || !!t.heritage || Number(t.start_date?.slice(0, 4)) < 1880;
    if (long < 8 || (long > 420 && !old) || wide > 45) continue;
    const mine = roads.filter((r) => { const p = midway(r.line); return r.bridge && !r.board && (within(l, ...p) || nearRing(l, ...p) < 2.5); }), main = mine.filter((r) => r.rank > 0 || r.half >= 2.6);
    if (!mine.length) continue;
    // Pointed cutwaters in the outline give piers away too.
    const flow = turn(l) > 0 ? 1 : -1, points: number[][] = [];
    for (let i = 0; i < l.length - 2; i += 2) { const h = (i + l.length - 4) % (l.length - 2), j = i + 2, dx = l[j] - l[h], dz = l[j + 1] - l[h + 1], d = Math.hypot(dx, dz), out = (((l[i] - l[h]) * dz - (l[i + 1] - l[h + 1]) * dx) / (d || 1)) * flow; if (d > 2.5 && d < 12 && out > 1.5 && out < 11 && Math.abs(dx * ux + dz * uz) > d * 0.8) points.push([l[i], l[i + 1]]); }
    let piers = [...footings, ...points].filter(([a2, b2]) => within(l, a2, b2) || nearRing(l, a2, b2) < 6).map(([a2, b2]) => (a2 - x) * ux + (b2 - z) * uz).sort((a2, b2) => a2 - b2).reduce<number[][]>((w, u) => { const g = w[w.length - 1]; if (g && u - g[0] < 9) g.push(u); else w.push([u]); return w; }, []).map((g) => (g[0] + g[g.length - 1]) / 2);
    if (piers.length < 2) { const n = Math.max(1, Math.round(long / 21)); piers = Array.from({ length: n - 1 }, (_, i) => u0 + (long * (i + 1)) / n); }
    const arch: Arches = { x, z, ux, uz, piers: [u0 - 1, ...piers.filter((u) => u > u0 + 4 && u < u1 - 4), u1 + 1], half: main.length ? Math.max(...main.map((r) => r.half)) : wide / 2, statues: /^(Karlův most|Charles Bridge|Ponte Sant'Angelo)$/.test(String(q.tags["@name"])) };
    // One roadway fills the bridge from parapet to parapet, and its sidewalks need no decks of their own.
    const pool = main.length ? main : mine, abreast = pool.some((r) => pool.some((o) => { if (o === r) return false; const [a2, b2] = midway(o.line), [c, d] = midway(r.line); return Math.abs(-(a2 - c) * uz + (b2 - d) * ux) > 3 && Math.abs((a2 - c) * ux + (b2 - d) * uz) < (length(o.line) + length(r.line)) / 2; }));
    // Where the pieces of one bridge were given different heights, the higher ones are right: the low ones were read off the water.
    const parts = mine.map((r) => ({ r, L: length(r.line), n: r.deck?.length ?? 0 })).filter((p) => p.n > 1), bins = Math.max(3, Math.round(long / 12)), seen: number[][] = Array.from({ length: bins + 1 }, () => []), at = (p: number[]) => Math.max(0, Math.min(bins, ((p[0] - x) * ux + (p[1] - z) * uz - u0) / long * bins));
    for (const p of parts) for (let i = 0; i < p.n; i++) seen[Math.round(at(midway(stretch(p.r.line, Math.max(0, i / (p.n - 1) - 0.01), Math.min(1, i / (p.n - 1) + 0.01)))))].push(p.r.deck![i]);
    const best = seen.map((v) => v.sort((a2, b2) => a2 - b2)[Math.floor(v.length * 0.7)]); for (let i = 0; i <= bins; i++) if (best[i] === undefined) { let k = 1; while (k <= bins && best[i - k] === undefined && best[i + k] === undefined) k++; best[i] = best[i - k] ?? best[i + k]; }
    const torn = parts.length > 1 && seen.some((v) => v.length > 1 && v[v.length - 1] - v[0] > 2.2), even = best.map((_, i) => { let t = 0, c = 0; for (let k = -2; k < 3; k++) if (best[i + k] !== undefined) { t += best[i + k]; c++; } return t / c; }), curve = (u: number) => { const k = Math.max(0, Math.min(bins - 0.001, u)), i = Math.floor(k); return even[i] + (even[i + 1] - even[i]) * (k - i); };
    if (torn) for (const p of parts) for (let i = 0; i < p.n; i++) p.r.deck![i] = curve(at(midway(stretch(p.r.line, Math.max(0, i / (p.n - 1) - 0.01), Math.min(1, i / (p.n - 1) + 0.01)))));
    // Two one-way roadways and their sidewalks share one bridge: a single deck as wide as all of them.
    if (abreast) {
      let v0 = 1e9, v1 = -1e9; for (const { r, L } of parts) { const e = r.line.length, dx = r.line[e - 2] - r.line[0], dz = r.line[e - 1] - r.line[1]; if (L < 12 || Math.abs(dx * ux + dz * uz) < 0.94 * L) continue; for (let i = 0; i < e; i += 2) { const v = -(r.line[i] - x) * uz + (r.line[i + 1] - z) * ux; v0 = Math.min(v0, v - r.half); v1 = Math.max(v1, v + r.half); } }
      if (v1 - v0 > 6 && v1 - v0 < 42) {
        const c = (v0 + v1) / 2, half = (v1 - v0) / 2 + 0.4, lead = pool.reduce((a2, b2) => length(b2.line) > length(a2.line) ? b2 : a2), n = Math.max(3, Math.round(long / 4)), p = (u: number): [number, number] => [x + ux * u - uz * c, z + uz * u + ux * c];
        for (const r of mine) roads.splice(roads.indexOf(r), 1);
        roads.push({ ...lead, line: Float64Array.from([...p(u0), ...p((u0 + u1) / 2), ...p(u1)]), half, oneway: false, deck: Float64Array.from({ length: n }, (_, i) => curve((i / (n - 1)) * bins)), len: long, arch: { ...arch, half } });
        continue;
      }
    }
    if (main.length && !abreast) { arch.half = Math.max(arch.half, wide / 2 - 0.5); for (const r of mine) if (!main.includes(r)) roads.splice(roads.indexOf(r), 1); }
    for (const r of main.length ? main : mine) r.arch = abreast ? { ...arch, half: r.half } : arch;
  }
  // The Sydney Harbour Bridge hangs from an arch, drawn in `harbour.ts`; every lane, track and path on it lies at the height of its one deck.
  const sydney = Math.abs(lat - HARBOUR.lat) < 0.03 && Math.abs(lon - HARBOUR.lon) < 0.03;
  if (sydney) {
    const k = (HARBOUR.turn * Math.PI) / 180, c = Math.cos(k), s = Math.sin(k), X = ((HARBOUR.lon + 180) / 360 * n - x) * size, v = Math.sin((HARBOUR.lat * Math.PI) / 180), Y = ((0.5 - Math.log((1 + v) / (1 - v)) / (4 * Math.PI)) * n - y) * size;
    for (const r of roads) if (r.bridge && r.deck) { const d = Float64Array.from({ length: Math.max(r.deck.length, 2 + Math.ceil(r.len / 30)) }, (_, i) => i), m = d.length - 1; let on = 0; for (let i = 0; i <= m; i++) { const p = midway(stretch(r.line, Math.max(0, i / m - 0.005), Math.min(1, i / m + 0.005))), u = (p[0] - X) * c + (p[1] - Y) * s, w = -(p[0] - X) * s + (p[1] - Y) * c, q = (i / m) * (r.deck.length - 1), a = Math.floor(Math.min(q, r.deck.length - 2)), was = r.deck[a] + (r.deck[a + 1] - r.deck[a]) * (q - a); const inside = Math.abs(w) < 27 && Math.abs(u) < 700; if (inside && Math.abs(u) < 290) on++; d[i] = inside ? Math.abs(u) < 290 ? roadway(u) : Math.max(was, roadway(u)) : was; } if (on) r.deck = d; }
  }
  // Great bridges hang from towers.
  const pylons: Pylon[] = [], cables: Cable[] = [];
  for (const q of layer(base, "infrastructure")) if (!sydney && q.type === 3 && q.tags.class === "bridge_support" && Number(q.tags.height) > 40) {
    const l = deep(q.parts[0]), a = axis(l), c = Math.cos(a), d = Math.sin(a), t = json<Record<string, string>>(q.tags.source_tags, {});
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let i = 0; i < l.length; i += 2) { const u = l[i] * c + l[i + 1] * d, v = -l[i] * d + l[i + 1] * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const across = u1 - u0 > v1 - v0, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, hex = /^#[0-9a-f]{6}$/i.test(t["building:colour"] ?? t.colour ?? "") ? t["building:colour"] ?? t.colour : "", stone = /stone|brick|concrete|granite/.test(t.material ?? t["building:material"] ?? "");
    if (!/pylon|yes/.test(t["bridge:support"] ?? "")) continue;
    pylons.push({ x: um * c - vm * d, z: um * d + vm * c, ux: across ? c : -d, uz: across ? d : c, wide: (across ? u1 - u0 : v1 - v0) / 2, thick: (across ? v1 - v0 : u1 - u0) / 2, h: Number(q.tags.height), stone, rgb: hex ? [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number] : stone ? [0.42, 0.37, 0.29] : [0.3, 0.33, 0.35] });
  }
  // Some towers are mapped as buildings made of many pieces. Their partner may stand in the next square.
  const spans = roads.filter((r) => r.bridge && r.rank >= 4), towers = (list: typeof blocks, u: number, v: number) => {
    const tall = new Map<string, { h: number; a: number; b: number; c: number; d: number; rgb: string }>();
    for (const q of layer(list, "building_part")) if (Number(q.tags.height) > 0) {
      const id = String(q.tags.building_id), w = tall.get(id) ?? { h: 0, a: 1e9, b: -1e9, c: 1e9, d: -1e9, rgb: "" }, h = Number(q.tags.height), l = q.parts[0];
      if (h > w.h) { w.h = h; w.rgb = String(q.tags.facade_color ?? w.rgb); }
      if (h > 60) for (let i = 0; i < l.length; i += 2) { const X = (l[i] + u) * size, Y = (l[i + 1] + v) * size; w.a = Math.min(w.a, X); w.b = Math.max(w.b, X); w.c = Math.min(w.c, Y); w.d = Math.max(w.d, Y); }
      tall.set(id, w);
    }
    return [...tall.values()].filter((w) => w.h > 90 && w.b - w.a < 60 && w.d - w.c < 60);
  };
  if (spans.length && !sydney) {
    const add = (list: typeof blocks, u: number, v: number, dir?: [number, number]): [number, number][] => towers(list, u, v).flatMap((w) => {
      const X = (w.a + w.b) / 2, Y = (w.c + w.d) / 2; let d = dir ?? null;
      if (!d) for (const r of spans) for (let i = 2; i < r.line.length; i += 2) { const s = toSegment(X, Y, r.line, i); if (s < 16) { const l = Math.hypot(r.line[i] - r.line[i - 2], r.line[i + 1] - r.line[i - 1]) || 1; d = [(r.line[i] - r.line[i - 2]) / l, (r.line[i + 1] - r.line[i - 1]) / l]; } }
      if (!d || pylons.some((p) => Math.hypot(p.x - X, p.z - Y) < 40)) return [];
      const wide = (Math.abs(d[1]) * (w.b - w.a) + Math.abs(d[0]) * (w.d - w.c)) / 2, hex = /^#[0-9a-f]{6}$/i.test(w.rgb) ? w.rgb : "#8f979b";
      pylons.push({ x: X, z: Y, ux: -d[1], uz: d[0], wide, thick: 3, h: w.h, stone: false, done: true, rgb: [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number] });
      return [d];
    });
    const own = add(blocks, 0, 0);
    if (own.length === 1) {
      const p = pylons[pylons.length - 1], next = new Set<string>();
      for (const s of [-1, 1]) { const u = Math.floor((p.x + own[0][0] * 1200 * s) / size), v = Math.floor((p.z + own[0][1] * 1200 * s) / size); if (u || v) next.add(`${u},${v}`); }
      for (const k of next) { const [u, v] = k.split(",").map(Number); add(await vector("buildings", Z, x + u, y + v).catch(() => []), u, v, own[0]); }
    }
  }
  if (pylons.length > 1) {
    const big = await bigBook(Z, x, y).catch(() => null), deck = (px: number, pz: number) => (big ? deckNear(big, (x + px / size) / n, (y + pz / size) / n, size * n) : Promise.resolve(null));
    const next = pylons.map(() => 0);
    for (let i = 0; i < pylons.length; i++) for (let j = i + 1; j < pylons.length; j++) {
      const a = pylons[i], b = pylons[j], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), ex = dx / L, ez = dz / L;
      if (L < 150 || L > 1800 || Math.abs(a.h - b.h) > 12 || Math.abs(ex * a.ux + ez * a.uz) > 0.12 || Math.abs(ex * b.ux + ez * b.uz) > 0.12 || pylons.some((c, k) => k !== i && k !== j && Math.abs((c.x - a.x) * ez - (c.z - a.z) * ex) < 20 && (c.x - a.x) * ex + (c.z - a.z) * ez > 0 && (c.x - a.x) * ex + (c.z - a.z) * ez < L)) continue;
      const mid = await deck((a.x + b.x) / 2, (a.z + b.z) / 2), da = await deck(a.x, a.z), db = await deck(b.x, b.z);
      if (mid === null || da === null || db === null) continue;
      next[i]++; next[j]++;
      const w = Math.min(a.wide, b.wide) * 0.86, side = async (p: Pylon, s: number, own: number) => {
        // The side spans come down to the road nearer the bank.
        const r = L * 0.46, d = await deck(p.x + ex * s * r, p.z + ez * s * r);
        if (d === null) return;
        for (const o of [-w, w]) cables.push({ x0: p.x + p.ux * o, z0: p.z + p.uz * o, y0: p.h - 1, x1: p.x + p.ux * o + ex * s * r, z1: p.z + p.uz * o + ez * s * r, y1: d + 1, low: NaN, deck0: own, deck1: d, rgb: p.rgb });
      };
      const flip = Math.sign(a.ux * b.ux + a.uz * b.uz) || 1;
      for (const o of [-w, w]) cables.push({ x0: a.x + a.ux * o, z0: a.z + a.uz * o, y0: a.h - 1, x1: b.x + b.ux * o * flip, z1: b.z + b.uz * o * flip, y1: b.h - 1, low: mid + 2.5, deck0: da, deck1: db, rgb: a.rgb });
      const beyond = (p: Pylon, s: number) => pylons.some((c) => { const t = ((c.x - p.x) * ex + (c.z - p.z) * ez) * s; return c !== p && t > 150 && t < 1800 && Math.abs((c.x - p.x) * ez - (c.z - p.z) * ex) < 20; });
      if (!beyond(a, -1)) await side(a, -1, da);
      if (!beyond(b, 1)) await side(b, 1, db);
    }
  }

  // Where there are neither buildings nor streets, pale or grey ground is rock and sand, not paving.
  const lived0 = new Uint8Array(4096), homed = new Uint8Array(4096), tame = (x: number, z: number) => { const i = Math.floor((x / size) * 64), j = Math.floor((z / size) * 64); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (i + a >= 0 && j + b >= 0 && i + a < 64 && j + b < 64) lived0[(j + b) * 64 + i + a] = 1; };
  for (const q of layer(blocks, "building")) if (q.type === 3) for (let i = 0; i < q.parts[0].length; i += 2) tame(q.parts[0][i] * size, q.parts[0][i + 1] * size);
  homed.set(lived0);
  for (const r of roads) if (r.paved) { const n = Math.max(1, Math.ceil(r.len / 25)); for (let i = 2; i < r.line.length; i += 2) for (let k = 0; k <= n; k++) tame(r.line[i - 2] + ((r.line[i] - r.line[i - 2]) * k) / n, r.line[i - 1] + ((r.line[i + 1] - r.line[i - 1]) * k) / n); }
  const { cover, tree: seenTrees, tint, brush: low } = photo ? sort(photo, roads, size, lived0, homed) : await guess(x, y, size, !!(ways ? ways.dry : /^(desert|southwest)$/.test(regionOf(lat, lon).id)), layer(base, "land_cover"), [...layer(base, "land"), ...layer(base, "land_use")], layer(blocks, "building"), roads, deep);
  const sand = sands(layer(base, "land"), cover, tint, size, lat, lon, !!photo, deep);
  // A mountain of known rock is not sand, whatever the map calls its slopes.
  if (sand) for (const g of oldFloors(x, y, size)) if (g.rock) for (let j = 0; j < TINT; j++) for (let i = 0; i < TINT; i++) if (within(g.ring, ((i + 0.5) * size) / TINT, ((j + 0.5) * size) / TINT)) { sand[j * TINT + i] = 0; for (let c = 0; c < 3; c++) tint[(j * TINT + i) * 3 + c] = g.rock[c]; }
  // Abroad crowns come from the map of tree heights, which shadows and green roofs cannot fool.
  // Its edges blur, so between close walls only tall crowns count.
  const packed = high && crowded(layer(blocks, "building")), tree = high ? high.map((v, i) => (v < 90 && v > (packed![((i / PX) >> 4) * 128 + ((i % PX) >> 4)] > 0.2 ? 6 : 2) ? 1 : 0)) : seenTrees;

  const houses: House[] = [], abroad = !!ways, ruins: { ring: Float64Array; cx: number; cz: number; area: number; tags: Tags }[] = [];
  const shapes = [...layer(blocks, "building").filter((q) => q.tags.has_parts !== true || wholeOf(q.tags.id)), ...layer(blocks, "building_part").filter((q) => !pieceOf(q.tags.building_id))];
  const whole = layer(blocks, "building").filter((q) => q.tags.has_parts === true);
  // A building mapped in pieces is drawn from them; the pieces take after the whole where they say nothing themselves.
  const covered = new Map<string, number>(), lifted = new Map<string, [number, number]>();
  for (const q of layer(blocks, "building_part")) if (!(Number(q.tags.min_height) > 3)) { const l = q.parts[0], id = String(q.tags.building_id); let a = 0; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) a += l[j] * l[i + 1] - l[i] * l[j + 1]; covered.set(id, (covered.get(id) ?? 0) + (Math.abs(a) / 2) * size * size); }
  // Gates and towers on legs: a roof overhead and several pieces that reach the ground.
  for (const q of layer(blocks, "building_part")) { const l = q.parts[0], id = String(q.tags.building_id), e = lifted.get(id) ?? [0, 0]; let a = 0; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) a += l[j] * l[i + 1] - l[i] * l[j + 1]; if (Number(q.tags.min_height) > 3) e[0] = Math.max(e[0], (Math.abs(a) / 2) * size * size); else e[1]++; lifted.set(id, e); }
  const peak = new Map<string, number>(); for (const q of layer(blocks, "building_part")) { const id = String(q.tags.building_id); peak.set(id, Math.max(peak.get(id) ?? 0, Number(q.tags.height) || 0)); }
  // Where a tower or a dome stands on a building whose outline gives only the total height, the rest ends where they begin.
  const shelf = (id: string, m2: number): number => { let y = 1e9; for (const q of layer(blocks, "building_part")) if (String(q.tags.building_id) === id && Number(q.tags.min_height) > 6 && Number(q.tags.height) > (peak.get(id) ?? 0) * 0.55 && Math.abs(turn(local(q.parts[0]))) / 2 > m2 * 0.05) y = Math.min(y, Number(q.tags.min_height)); return y; };
  const wholes = new Map<string, { t: Tags; cx: number; cz: number }>(), used = new Set(layer(blocks, "building_part").map((q) => String(q.tags.building_id)));
  for (const q of whole) {
    if (KNOWN[String(q.tags.id)]) Object.assign(q.tags, KNOWN[String(q.tags.id)]);
    if (!used.has(String(q.tags.id)) || SHELLS[String(q.tags.id)] || fact(q.tags.id)) { shapes.push(q); continue; }
    const r = local(q.parts[0]); let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); b = Math.max(b, r[i]); c = Math.min(c, r[i + 1]); d = Math.max(d, r[i + 1]); }
    wholes.set(String(q.tags.id), { t: q.tags, cx: (a + b) / 2, cz: (c + d) / 2 });
    // When only a dome or a tower of it is mapped as a piece, the outline still stands for the rest.
    let m2 = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) m2 += r[j] * r[i + 1] - r[i] * r[j + 1];
    if ((covered.get(String(q.tags.id)) ?? 0) < (Math.abs(m2) / 2) * 0.55 && !((lifted.get(String(q.tags.id))?.[0] ?? 0) > (Math.abs(m2) / 2) * 0.28 && lifted.get(String(q.tags.id))![1] > 3) && !(Number(q.tags.min_height) > 0)) { const y = shelf(String(q.tags.id), Math.abs(m2) / 2); if (y < Number(q.tags.height) * 0.9) { q.tags.height = y; delete q.tags.num_floors; } shapes.push(q); }
  }
  const instead = new Set(MADE.flatMap((w) => w.instead ?? []));
  const geo = (a: number, b: number): [number, number] => [lat - (b - size / 2) / 111320, lon + (a - size / 2) / (111320 * Math.cos((lat * Math.PI) / 180))];
  const east = easternLand(country), holy = east ? layer(base, "land_use").filter((q) => q.type === 3 && q.tags.class === "religious" && !/church|教会|教堂|성당|교회/i.test(String(q.tags["@name"]))).map((q) => deep(q.parts[0])) : [];
  const pharaohs = country === "EG", grounds = pharaohs ? [...layer(base, "land"), ...layer(base, "land_use")].filter((q) => q.type === 3 && ancientGraves(q.tags)).map((q) => deep(q.parts[0])) : [], rooms = pharaohs ? layer(base, "infrastructure").filter((q) => q.type !== 1 && below(q.tags)).map((q) => deep(q.parts[0])) : [], pits: Wall[] = [];
  for (const q of shapes) if (q.type === 3 && !q.tags.is_underground) {
    const ring = local(q.parts[0]);
    // Courtyards run the other way round than the outline they follow.
    const yards: Float64Array[] = [];
    for (let i = 1, way = turn(ring); i < q.parts.length; i++) { const l = local(q.parts[i]), s = turn(l); if (s * way > 0) break; if (Math.abs(s) > 40) yards.push(l); }
    let area = 0, cx = 0, cz = 0;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) { const c = ring[j] * ring[i + 1] - ring[i] * ring[j + 1]; area += c; cx += (ring[j] + ring[i]) * c; cz += (ring[j + 1] + ring[i + 1]) * c; }
    const piece = q.tags.has_parts === undefined, home = piece ? wholes.get(String(q.tags.building_id)) : undefined;
    if (Math.abs(area) < (piece ? 0.6 : country === "IT" ? 9 : 16)) continue;
    cx /= 3 * area; cz /= 3 * area;
    // The Kremlin: dark red brick, and walls without windows that end in swallow-tailed merlons.
    if (country === "RU" && String(q.tags.facade_color).toUpperCase() === "#EC8859" || country === "RU" && String(q.tags.facade_color).toUpperCase() === "#BA5744") { const red = String(q.tags.facade_color).toUpperCase() === String(q.tags.roof_color).toUpperCase(); Object.assign(q.tags, { facade_color: "#944837", facade_material: "brick", statue: true, ...(red || /EC8859/i.test(String(q.tags.roof_color)) ? { roof_color: "#854336" } : {}), ...(q.tags.roof_shape === "flat" && Number(q.tags.height) < 13 ? { battlements: 2 } : {}) }); }
    if (country === "RU" && q.tags.roof_shape === "skillion" && String(q.tags.facade_color).toUpperCase() === "#AFAC9D") q.tags.statue = true; // the stands on Red Square
    // Saint Basil's: its towers are drawn by hand in `basil.ts`; the galleries and porches below keep their mapped shapes, in brick and white under green roofs.
    if (String(q.tags.building_id).startsWith("6c4452d6")) { const top = Number(q.tags.height) || 0; if (top > 14.6 || Number(q.tags.min_height) >= 12) continue; Object.assign(q.tags, { facade_color: top < 5 ? "#ece4d4" : "#a5452f", roof_color: "#3f7f55", facade_material: "brick" }); }
    if (piece && SHELLS[String(q.tags.building_id)] || instead.has(String(q.tags.id)) || instead.has(String(q.tags.id).slice(0, 8)) || instead.has(String(q.tags.building_id)) || instead.has(String(q.tags.building_id).slice(0, 8))) continue;
    dress(q.tags);
    if (abroad && !revive(q.tags, Math.abs(area) / 2, ring, geo(cx, cz), piece)) continue;
    if (east && !piece && !home) eastern(q.tags, Math.abs(area) / 2, ring, geo(cx, cz), country, holy.some((g) => within(g, cx, cz))); if (q.tags.skip) continue;
    if (String(q.tags.building_id).startsWith("6e59981f")) Object.assign(q.tags, { facade_color: "#e0d3b9", roof_color: "#e0d3b9" }); // the Parthenon is honey-coloured, not chalk
    if (String(q.tags.building_id ?? q.tags.id).startsWith("901ab1bd")) Object.assign(q.tags, { statue: true, facade_material: "stone" }); // the Statue of Liberty's pedestal and star fort: solid granite
    if (country === "ES") granada(q.tags, Math.abs(area) / 2, geo(cx, cz));
    if ((country === "IL" || country === "PS") && !fallen(...geo(cx, cz))) mount(q.tags, Math.abs(area) / 2, geo(cx, cz));
    if (home) { cx = home.cx; cz = home.cz; } // kept together, whichever square they lie in
    if (KNOWN[String(q.tags.id)]) Object.assign(q.tags, KNOWN[String(q.tags.id)]);
    if (country === "EG" && !piece && !q.tags["@name"] && !q.tags.height && !q.tags.num_floors && !q.tags.class && mastaba(...geo(cx, cz))) Object.assign(q.tags, { height: 4, facade_color: "#c9b48c", roof_color: "#cbb78f", facade_material: "stone", statue: true });
    const left = country === "IT" && !piece && !q.tags.ancient ? remains(...geo(cx, cz)) : null;
    if (left?.pier) Object.assign(q.tags, { height: 0.4, facade_color: "#d9cfb8", roof_color: "#ded5c0", facade_material: "stone", statue: true });
    else if (left) { ruins.push({ ring, cx, cz, area: Math.abs(area) / 2, tags: { height: Math.abs(area) > 200 ? 2.2 : 1.4, facade_color: "#b08d6d" } }); continue; }
    const gone = abroad && !piece && !q.tags.ancient && !q.tags.height && !q.tags.num_floors && q.tags.class !== "roof" && !q.tags.has_parts ? fallen(...geo(cx, cz)) : 0;
    if (gone) { ruins.push({ ring, cx, cz, area: Math.abs(area) / 2, tags: { height: gone, ...q.tags } }); continue; }
    if (abroad && !piece && !q.tags.ancient && (q.tags.columns || q.tags.class === "ruins" || country === "EG" && q.tags.class === "temple") && !q.tags.num_floors) { ruins.push({ ring, cx, cz, area: Math.abs(area) / 2, tags: q.tags }); continue; }
    // Egypt's ancient monuments are mapped in a warning orange; the stone is pale sand.
    if (country === "EG" && /^#f[0-9a-f]9[0-9a-f]3/i.test(String(q.tags.facade_color ?? ""))) { q.tags.facade_color = q.tags.roof_color = "#cbb489"; q.tags.facade_material = "stone"; q.tags.statue = true; }
    if (home?.t.arcade && !q.tags.facade_color) q.tags.arcade = true;
    // Egypt's pyramids are mapped in a bright orange, or without a height.
    if (q.tags.roof_shape === "pyramidal" && (country === "EG" || country === "SD") && !/house|residential/.test(String(q.tags.class)) && Math.abs(area) > 300 && !(Number(q.tags.height) > 0 && Number(q.tags.roof_height) < Number(q.tags.height) * 0.8)) { const h = Number(q.tags.height) || Math.sqrt(Math.abs(area) / 2) * 0.62; Object.assign(q.tags, { height: h, roof_height: h - 0.5, roof_color: "#c9ad7f", facade_color: "#c9ad7f", class: "monument", courses: !/^(10a51925|fc5a22de)/.test(String(q.tags.id)) || undefined }); }
    if (pharaohs && !piece && !q.tags.ancient && tomb(q.tags, ring, cx, cz, Math.abs(area) / 2, rooms, grounds.some((g) => within(g, cx, cz)), cx < 0 || cz < 0 || cx >= size || cz >= size ? [] : houses, cx < 0 || cz < 0 || cx >= size || cz >= size ? [] : pits)) continue;
    if (cx < 0 || cz < 0 || cx >= size || cz >= size) continue; // the neighbouring square draws it
    if (!piece && !home && q.tags.class === "roof" && !q.tags.form && !q.tags.ancient && !q.tags.has_parts && !Number(q.tags.num_floors) && !(Number(q.tags.height) > 12) && Math.abs(area) < 8000 && !cladOf(q.tags.id, q.tags.building_id)) { houses.push(...shelter(q.tags, ring, cx, cz, Math.abs(area) / 2)); continue; }
    const t: Tags = home ? { ...q.tags, class: q.tags.class ?? home.t.class ?? home.t.subtype ?? "", facade_color: q.tags.facade_color ?? home.t.facade_color ?? "", facade_material: q.tags.facade_material ?? (q.tags.facade_color ? "" : home.t.facade_material) ?? "", num_floors: q.tags.num_floors ?? (q.tags.height ? 0 : home.t.num_floors) ?? 0, height: q.tags.height ?? (q.tags.num_floors || home.t.num_floors ? 0 : home.t.height) ?? 0 } : q.tags;
    if (/^(cabin|hut|shed|garage)$/.test(String(t.class)) && Math.abs(area) > 1600 && !t.height && !t.num_floors) continue; // no cabin is that big: a slip on the map, such as one laid over the Lincoln Memorial's steps
    const coat = abroad && !t.facade_color && !(Number(t.height) < 10 && piece) ? scheme(...geo(cx, cz)) : null;
    if (coat) Object.assign(t, coat);
    if (piece && String(q.tags.building_id).startsWith("b8313fde")) t.class = "tomb"; // the Taj Mahal
    const dressing = t.form ? undefined : cladOf(q.tags.id, q.tags.building_id); if (dressing) Object.assign(t, dressing.eaves && !piece ? { height: dressing.eaves, roof_shape: "flat" } : !piece && !Number(t.height) && !Number(t.num_floors) ? { height: dressing.tall ?? 18 } : {}, { facade_color: `#${dressing.wall}`, facade_material: "stone", roof_color: `#${/dome|onion/.test(String(t.roof_shape)) && t.roof_color ? String(t.roof_color).slice(1) : dressing.roof ?? dressing.wall}` });
    const tall = Number(t.height) || Number(t.num_floors) * 3.6 || 0, m2 = Math.abs(area) / 2, rs = String(t.roof_shape ?? "flat");
    const plinth = abroad && piece && tall > 0 && tall < 10 && (!!scheme(...geo(cx, cz)) || (peak.get(String(q.tags.building_id)) ?? 0) > tall * 1.9); // the terrace a hall stands on
    const broad = abroad && !t.statue && !plinth && m2 > 120 && !(Number(t.min_height) > 3) && !/dome|onion|cone|spire|pyramid|round/.test(rs) && !SHELLS[String(t.id)] && !(tall > 0 && tall - (Number(t.min_height) || 0) < 3 && piece) && !(m2 < 460 && (tall > Math.sqrt(m2) * 2.4 || disc(ring, m2))); // big enough for windows and stonework
    // Towers mapped in parts: a part without a material of its own is clad like the whole, and glass is drawn as a curtain of panes.
    if (piece && !t.facade_material && !t.facade_color && /glass/.test(String(home?.t.facade_material ?? ""))) t.facade_material = "glass";
    const solid = !!t.statue || (piece && tall > 25 || tall > 60 && rs !== "" && rs !== "flat") && /glass/.test(String(t.facade_material ?? "")) || !!cladOf(t.id, q.tags.building_id) && (tall > 5 || !!t.form) || !!t.battlements || !!t.form || plinth || !!SHELLS[String(t.id)] || abroad && piece && tall > 0 && tall - (Number(t.min_height) || 0) < 3 || abroad && m2 < 460 && (tall > 12 && disc(ring, m2) || tall > 25 && tall > Math.sqrt(m2) * 2.4 && /religious|entertainment|tower|church|cathedral|monument|castle|mosque/.test(String(t.class || t.subtype))) || !broad && (piece && (rs !== "flat" && rs !== "" || m2 < 70 || Number(t.min_height) > 0 && tall - Number(t.min_height) < 9 || /bridge/.test(String(t.class)) || CIVIC.test(String(t.class ?? t.subtype)) && (Number(t.min_height) > 0 || tall < 9 && !Number(t.num_floors))) || !piece && /dome|onion|cone|spire|pyramid/.test(rs) && /monument|memorial|tower/.test(String(t.class)) || !piece && /pyramid|cone|spire/.test(rs) && tall > 25 && tall > Math.sqrt(m2) * 4 || !piece && /pyramid|cone|dome|onion/.test(rs) && tall > 4 && Number(t.roof_height) > tall * 0.7 || !piece && Number(t.roof_height) > 0 && rs !== "flat" && /mosque|shrine|temple|religious|church|cathedral/.test(String(t.class ?? t.subtype)));
    // The mapped edge of the Opera House is the foot of its great stair; the podium begins thirty metres behind.
    if (String(t.id).startsWith("50aedfbd")) for (const i of [ring.length - 4, ring.length - 2]) { ring[i] += 6.9; ring[i + 1] -= 29.2; }
    houses.push({ id: String(t.id ?? `${cx | 0},${cz | 0}`), ring, h: Number(t.height) || 0, floors: Number(t.num_floors) || 0, kind: String(t.class ?? t.subtype ?? ""), name: english(t), tags: t, roof: photo ? roofColour(photo.rgb, ring, size) : "", cx, cz, area: Math.abs(area) / 2, part: piece, own: home ? String(q.tags.building_id) : undefined, yards: yards.length ? yards : undefined, solid, min: Number(t.min_height) || 0, rank: -1 });
  }

  // A tower mapped twice, as a part of its church and again as a plain building on the same spot: the part is the better drawing.
  const mid = (r: ArrayLike<number>): [number, number] => { let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; } return [(x * 2) / r.length, (z * 2) / r.length]; };
  for (let k = houses.length - 1; k >= 0; k--) {
    const b = houses[k]; if (b.part || b.own || b.h < 20 || b.tags.form || b.tags.has_parts) continue;
    const [x, z] = mid(b.ring), twin = houses.find((p) => { if (!p.part || Math.abs(p.h - b.h) > b.h * 0.05 || p.area > b.area * 2 || p.area < b.area * 0.5) return false; const [u, v] = mid(p.ring); return Math.hypot(u - x, v - z) < 3; });
    if (twin && houses.some((p) => p.part && p.own === twin.own && p.min < 2 && within(p.ring, x, z))) houses.splice(k, 1);
  }

  if (ways) stand(houses, ways);
  ground(houses);
  // Mapped heights of houses run metres low in some towns and not in others; their order is right even so.
  const lived = houses.filter((b) => b.h > 0 && b.area > 60 && b.area < 460).sort((a, b) => a.h - b.h);
  lived.forEach((b, i) => { b.rank = i / lived.length; });

  const spots: Spot[] = [];
  const point = (q: Feature): [number, number] | null => { const p = deep(q.parts[0]); return p[0] >= 0 && p[1] >= 0 && p[0] < size && p[1] < size ? [p[0], p[1]] : null; };
  for (const q of layer(base, "infrastructure")) if (q.type === 1) { const p = point(q); if (p) spots.push({ kind: String(q.tags.class ?? ""), x: p[0], z: p[1], name: english(q.tags) }); }
  // Eight ancient olive trees stand in the garden of Gethsemane. That there are eight is known; where each stands in it is set by eye.
  if (Math.abs(lat - 31.78) < 0.02 && Math.abs(lon - 35.24) < 0.02) for (const [u, v] of [[-23, -47], [-13, -46], [-4, -43], [-22, -34], [-12, -33], [-2, -31], [-20, -21], [-8, -20]]) { const a = ((35.2398 + u / 94640 + 180) / 360 * n - x) * size, b = ((1 - Math.asinh(Math.tan(((31.7793 - v / 111132) * Math.PI) / 180)) / Math.PI) / 2 * n - y) * size; if (a >= 0 && b >= 0 && a < size && b < size) spots.push({ kind: "tree", x: a, z: b, name: "" }); }
  for (const q of layer(base, "land")) if (q.type === 1 && q.tags.class === "tree") { const p = point(q); if (p) { const [a, b] = geo(...p); spots.push({ kind: "tree", x: p[0], z: p[1], name: /cupress/i.test(String(q.tags.source_tags)) || Math.abs(a - 27.17375) < 0.0011 && Math.abs(b - 78.04215) < 0.0003 ? "cypress" : "" }); } }
  const things: Gear[] = [];
  for (const q of layer(base, "infrastructure")) if (q.type === 1 && GEAR.test(String(q.tags.class))) { const p = point(q); if (p && !(q.tags.class === "information" && signed(...geo(...p), 16))) things.push({ kind: String(q.tags.class), x: p[0], z: p[1], tags: json<Record<string, string>>(q.tags.source_tags, {}) }); }
  const parks = layer(base, "land_use").filter((q) => q.type === 3 && q.tags.class === "national_park").flatMap((q) => q.parts.map(deep));
  const walls: Wall[] = pits, great: Float64Array[] = [];
  // Parapets are drawn with their bridge; as walls they would stand in the river below.
  const spansOver = layer(base, "infrastructure").filter((q) => q.type === 3 && q.tags.class === "bridge").map((q) => deep(q.parts[0])), onBridge = (l: Float64Array) => { const p = midway(l); return spansOver.some((b) => within(b, ...p) || nearRing(b, ...p) < 1.5); };
  const owned = oldFloors(x, y, size).filter((g) => g.own).map((g) => Float64Array.from(g.ring));
  const clear = (l: Float64Array): Float64Array[] => { if (!owned.length) return [l]; const out: Float64Array[] = []; let run: number[] = []; for (let i = 0; i + 3 < l.length; i += 2) { const mx = (l[i] + l[i + 2]) / 2, mz = (l[i + 1] + l[i + 3]) / 2; if (owned.some((o) => within(o, mx, mz))) { if (run.length > 2) out.push(Float64Array.from(run)); run = []; } else { if (!run.length) run.push(l[i], l[i + 1]); run.push(l[i + 2], l[i + 3]); } } if (run.length > 2) out.push(Float64Array.from(run)); return out; };
  for (const q of layer(base, "infrastructure")) if (q.type === 2 && /^(wall|city_wall|retaining_wall|hedge)$/.test(String(q.tags.class)) && !below(q.tags)) {
    const t = json<Record<string, string>>(q.tags.source_tags, {}), kind = q.tags.class === "city_wall" ? "city" : q.tags.class === "hedge" ? "hedge" : q.tags.class === "retaining_wall" ? "retain" : "wall", hex = t["barrier:colour"] ?? t.colour ?? "";
    const relic = antique(...geo(...midway(deep(q.parts[0])))), rustic = country === "US" && kind === "wall" && parks.some((l) => within(l, ...midway(deep(q.parts[0])))); /* the low walls of field stone in America's parks */ const h = LOW[String(q.tags.id).slice(0, 8)] || parseFloat(String(q.tags.height ?? t.height ?? "")) || 0, wide = parseFloat(String(t.width ?? "")) || 0;
    // The Great Wall is walked along its top.
    if (kind === "city" && country === "CN" && /imperial_chinese|长城/.test(`${q.tags.source_tags} ${q.tags["@name"]}`)) { for (const p of q.parts) great.push(deep(p)); continue; }
    // The west side of the Temple Mount: great dressed blocks of Herod's time below, small stones above, and no battlements.
    if (String(q.tags.id).startsWith("1e51fb2f")) { for (const p of q.parts) { let run: number[] = []; const end = () => { if (run.length > 2) walls.push({ line: Float64Array.from(run), kind, h: 11, thick: 2.2, rgb: "cdbf9f", plain: true }); run = []; }; const l = deep(p); for (let i = 0; i + 3 < l.length; i += 2) { const n = Math.ceil(Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]) / 2); for (let k = 0; k <= n; k++) { const a = l[i] + ((l[i + 2] - l[i]) * k) / n, b = l[i + 1] + ((l[i + 3] - l[i + 1]) * k) / n; if (owned.some((o) => within(o, a, b))) end(); else if (k === 0 || k === n || !run.length) run.push(a, b); else if (owned.some((o) => within(o, l[i] + ((l[i + 2] - l[i]) * (k + 1)) / n, l[i + 1] + ((l[i + 3] - l[i + 1]) * (k + 1)) / n))) run.push(a, b); } } end(); } continue; }
    for (const p of q.parts) if (!onBridge(deep(p))) for (const line of clear(deep(p))) walls.push({ line, kind, plain: relic || undefined, h: Math.min(40, h || (kind === "city" ? (relic ? 3.6 : 10) : kind === "hedge" ? 1.4 : kind === "wall" ? (rustic ? 1.05 : 1.7) : 0)), thick: Math.min(8, wide || (kind === "city" ? 2.2 : kind === "hedge" ? 0.8 : rustic ? 0.5 : 0.3)), rgb: /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : country === "EG" && lat < 28.6 && lon > 33.9 ? "bd9f7e" : kind === "hedge" ? "3f5a2c" : rustic ? "94836a" : ways && ways.walls[0][1] === "stone" || kind === "city" || country === "US" ? "c9bd9f" : "bfb29a" });
  }
  const crags = oldFloors(x, y, size).filter((g) => g.rock); if (crags.length) for (const w of walls) if (w.kind !== "hedge" && crags.some((g) => within(g.ring, ...midway(w.line)))) { w.rgb = "85786a"; if (w.kind === "wall") { w.h = 2.6; w.thick = 0.8; } } // the castle's own walls
  const rock = masada(x, y, size); if (rock) { for (let i = walls.length - 1; i >= 0; i--) if (rock.gone(...midway(walls[i].line))) walls.splice(i, 1); else { walls[i].rubble = true; } for (let i = ruins.length - 1; i >= 0; i--) if (rock.gone(ruins[i].cx, ruins[i].cz)) ruins.splice(i, 1); walls.push(...rock.walls); }
  // The outline of the Alhambra is its ring of walls.
  if (country === "ES") for (const q of layer(base, "infrastructure")) if (q.type === 3 && q.tags["@name"] === "Alhambra") { const l = deep(q.parts[0]); walls.push({ line: Float64Array.from([...l, l[0], l[1]]), kind: "city", h: 9, thick: 1.6, rgb: "b98660", smooth: true }); }
  if (country === "CN") palace(houses, (b) => inPalace(...geo(b.cx, b.cz)));
  if (great.length) await rampart(great, houses, roads, size, (a, b) => height((x + a / size) / n, (y + b / size) / n, Z));
  // Ruins: what is left of the walls, with a way in, and rows of columns where some still stand.
  for (const r of ruins) {
    const n = r.ring.length / 2, P = (i: number) => [r.ring[(i % n) * 2], r.ring[(i % n) * 2 + 1]] as const, L = (i: number) => Math.hypot(P(i + 1)[0] - P(i)[0], P(i + 1)[1] - P(i)[1]);
    let e = 0; for (let i = 1; i < n; i++) if (L(i) > L(e)) e = i;
    const [ax, az] = P(e), [bx, bz] = P(e + 1), l = L(e) || 1, ux = (bx - ax) / l, uz = (bz - az) / l, gap = Math.min(2.2, l * 0.3), rgb = String(r.tags.facade_color ?? "#cdbf9f").slice(1), line = [ax + ux * (l / 2 + gap), az + uz * (l / 2 + gap)];
    for (let i = 1; i <= n; i++) line.push(...P(e + i));
    line.push(ax + ux * (l / 2 - gap), az + uz * (l / 2 - gap));
    walls.push({ rubble: !!rock || undefined, line: Float64Array.from(line), kind: "wall", h: Math.min(6, Number(r.tags.height) || (country === "EG" ? 4 : 1.6)), thick: 0.8, rgb });
    if (r.tags.columns) for (const side of [-1, 1]) for (let t = -0.36; t < 0.37; t += 0.12) {
      const w = r.area / l, x = r.cx + ux * l * t - uz * w * 0.24 * side, z = r.cz + uz * l * t + ux * w * 0.24 * side, h = Number(r.tags.columns), at = (q: number, k: number) => Float64Array.from({ length: k * 2 }, (_, i) => (i % 2 ? z + Math.sin(((i >> 1) / k) * Math.PI * 2 + 0.785) * q : x + Math.cos(((i >> 1) / k) * Math.PI * 2 + 0.785) * q));
      for (const [q, k, min, top] of [[0.55, 4, 0, 0.7], [0.34, 10, 0.7, h - 0.7], [0.6, 4, h - 0.7, h]]) houses.push({ id: `column${x | 0},${z | 0},${min}`, ring: at(q, k), h: top, floors: 0, kind: "tower", name: "", tags: { facade_color: `#${rgb}`, roof_color: `#${rgb}` }, roof: "", cx: x, cz: z, area: q * q * 3, part: true, own: `column${x | 0},${z | 0}`, solid: true, min, rank: -1 });
    }
  }
  /** Takes the trees away around a point; metres. */
  const fell = (ax: number, az: number, reach: number) => { if (!tree || ax < -reach || az < -reach || ax > size + reach || az > size + reach) return; const k = PX / size, r = reach * k; for (let j = Math.max(0, Math.floor(az * k - r)); j <= Math.min(PX - 1, az * k + r); j++) for (let i = Math.max(0, Math.floor(ax * k - r)); i <= Math.min(PX - 1, ax * k + r); i++) if (Math.hypot(i - ax * k, j - az * k) < r) tree[j * PX + i] = 0; };
  for (const r of roads) if (r.bridge && r.rank === 0) for (let i = 2; i < r.line.length; i += 2) { const d = Math.hypot(r.line[i] - r.line[i - 2], r.line[i + 1] - r.line[i - 1]), n = Math.max(1, Math.ceil(d / 4)); for (let k = 0; k <= n; k++) fell(r.line[i - 2] + ((r.line[i] - r.line[i - 2]) * k) / n, r.line[i - 1] + ((r.line[i + 1] - r.line[i - 1]) * k) / n, r.half + (r.kind === "rampart" || r.kind === "watch" ? 6 : 3)); }
  if (country === "JP") for (const r of ROWS) r.line.forEach(([a, b], i) => { const [c, e] = r.line[Math.max(0, i - 1)]; for (let k = 0; k <= 8; k++) fell((((c0(b, e, k) + 180) / 360) * n - x) * size, (((1 - Math.asinh(Math.tan((c0(a, c, k) * Math.PI) / 180)) / Math.PI) / 2) * n - y) * size, r.w / 2 + 1.6); });
  for (const w of MADE) {
    const ax = ((w.lon + 180) / 360 * n - x) * size, az = ((1 - Math.asinh(Math.tan((w.lat * Math.PI) / 180)) / Math.PI) / 2 * n - y) * size;
    if (ax < 0 || az < 0 || ax >= size || az >= size) continue;
    if (w.clear) fell(ax, az, w.clear);
    if (w.clear && low) { const k = PX / size, r = w.form?.[0] === "stone" ? 22 * k : w.clear * k; for (let i = 0; i < low.length; i += 3) if (Math.hypot(low[i] - ax * k, low[i + 1] - az * k) < r) low[i] = -9; }
    if (w.form) { const [form, h, wide, turn, sides] = w.form, l = outline({ x: ax, z: az, w: wide, d: form === "front" ? 1.5 : wide, turn, min: 0, top: h, rgb: "", n: sides }).flat(); houses.push({ id: w.id, ring: Float64Array.from(l), h, floors: 0, kind: "monument", name: w.name, tags: { form, turn, wide, facade_color: `#${w.rgb}` }, roof: "", cx: ax, cz: az, area: form === "front" ? wide * 1.5 : wide * wide, part: true, own: w.own ?? w.id, solid: true, min: 0, rank: -1 }); }
    w.pieces?.forEach((p, i) => { const l = outline(p).flat(), alone = w.id === "stonehenge" || p.set !== undefined, own = p.set !== undefined ? `${w.id}-${p.set}` : alone ? `${w.id}${i}` : w.id; houses.push({ id: `${w.id}${i}`, ring: Float64Array.from(l, (v, k) => v + (k % 2 ? az : ax)), h: p.top, floors: 0, kind: "monument", name: "", tags: { facade_color: `#${p.rgb}`, roof_color: `#${p.rgb}`, ...(p.roof ? { roof_shape: p.roof, roof_height: p.rise ?? 1.6 } : {}) }, roof: "", cx: alone ? ax + p.x : ax, cz: alone ? az + p.z : az, area: p.w * p.d, part: true, own, solid: true, min: p.min, rank: -1 }); });
  }
  const benches = layer(base, "infrastructure").filter((q) => q.type === 2 && q.tags.class === "bench").flatMap((q) => q.parts.map(deep));
  // Graves stand in rows wherever the map knows a cemetery. How they are laid out is worked out, not mapped.
  const graves = [...layer(base, "land_use"), ...layer(base, "infrastructure")].filter((q) => q.type === 3 && /^(cemetery|grave_yard)$/.test(String(q.tags.class)) && !ancientGraves(q.tags)).map((q) => ({ rings: q.parts.map(deep), flat: /jewish|muslim/.test(String(q.tags.source_tags)) || country === "IL" || country === "PS" || country === "EG" }));
  const cliffs: Cliff[] = []; if (gorge(lat, lon) || abroad && MADE.some((w) => w.form?.[0] === "tomb" && Math.abs(w.lat - lat) < 0.02 && Math.abs(w.lon - lon) < 0.02)) for (const q of layer(base, "land")) if (q.type === 2 && q.tags.class === "cliff") for (const p of q.parts) {
    let run: number[] = [], as: ReturnType<typeof gorge> = null; const l = deep(p), end = () => { if (run.length > 2 && as) cliffs.push({ line: Float64Array.from(run), ...as }); run = []; };
    for (let i = 0; i < l.length; i += 2) { const g = gorge((Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + l[i + 1] / size)) / n))) * 180) / Math.PI, ((x + l[i] / size) / n) * 360 - 180); if (!g) end(); else { as = g; run.push(l[i], l[i + 1]); } }
    end();
  }
  const open: Float64Array[] = [];
  for (const q of layer(base, "land_use")) if (q.type === 3 && /^(pedestrian|plaza)$/.test(String(q.tags.class ?? q.tags.subtype))) {
    const l = deep(q.parts[0]); let u = 0, v = 0; for (let i = 0; i < l.length; i += 2) { u += (l[i] * 2) / l.length; v += (l[i + 1] * 2) / l.length; }
    for (const k of [0.3, 0.7]) open.push(Float64Array.from(l, (t, i) => (i % 2 ? v + (t - v) * k : u + (t - u) * k)));
  }
  // Minarets and bell towers mapped only as a point.
  for (const q of layer(base, "infrastructure")) if (q.type === 1 && /^(minaret|bell_tower)$/.test(String(q.tags.class))) {
    const p = deep(q.parts[0]); if (p[0] < 0 || p[1] < 0 || p[0] >= size || p[1] >= size) continue;
    if (houses.some((b) => b.part && b.area < 90 && Math.hypot(b.cx - p[0], b.cz - p[1]) < 8)) continue;
    const [pa, po] = geo(p[0], p[1]); if (Math.hypot(pa - 55.75245, (po - 37.6235) * 0.563) < 0.0002) continue; // drawn by hand with Saint Basil's
    const h = Number(q.tags.height) || 27, disc = (r: number, n: number) => Float64Array.from({ length: n * 2 }, (_, i) => (i % 2 ? p[1] + Math.sin(((i >> 1) / n) * Math.PI * 2 + 0.4) * r : p[0] + Math.cos(((i >> 1) / n) * Math.PI * 2 + 0.4) * r));
    const stack: [number, number, number, number, Tags][] = q.tags.class === "minaret" ? [[2, 4, 0, h * 0.62, {}], [2.6, 8, h * 0.62, h * 0.66, {}], [1.3, 8, h * 0.66, h, { roof_shape: "dome" }]] : [[2.6, 4, 0, h, { roof_shape: "pyramidal", roof_height: 3 }]];
    stack.forEach(([r, n, min, top, tags], i) => houses.push({ id: `tower${p[0] | 0},${p[1] | 0},${i}`, ring: disc(r, n), h: top, floors: 0, kind: "tower", name: "", tags: { facade_color: `#${ways?.tall[0][0] ?? "d6cfc0"}`, roof_color: `#${ways?.tall[0][0] ?? "d6cfc0"}`, ...tags }, roof: "", cx: p[0], cz: p[1], area: r * r * 3, part: true, own: `tower${p[0] | 0},${p[1] | 0}`, solid: true, min, rank: -1 }));
  }
  const shops: Spot[] = [];
  for (const q of layer(trade, "place")) if (q.type === 1 && Number(q.tags.confidence ?? 0) > 0.72 && q.tags["@name"]) {
    const kind = String(q.tags.basic_category ?? ""), p = local(q.parts[0]);
    if (p[0] >= 0 && p[1] >= 0 && p[0] < size && p[1] < size && SHOP.test(kind) && !BAR.test(`${kind} ${String(q.tags.taxonomy ?? "")} ${String(q.tags.categories ?? "")} ${String(q.tags["@name"])}`)) shops.push({ kind, x: p[0], z: p[1], name: english(q.tags) });
  }
  const s = PX / size;
  for (const q of layer(base, "infrastructure")) if (q.type === 3 && q.tags.class === "parking" && !photo) fill(cover, q.parts.map(deep), s, ASPHALT);
  // Many a famous fall is marked as dry for part of the year. It runs here wherever the map knows it as a waterfall.
  const falls = [...layer(base, "land"), ...layer(base, "water"), ...layer(base, "infrastructure")].filter((q) => q.type === 1 && q.tags.class === "waterfall").map(point).filter((p): p is [number, number] => !!p);
  for (const q of layer(base, "land")) if (q.type === 3 && /^(beach|sand|dune)/.test(String(q.tags.class))) fill(cover, q.parts.map(deep), s, SOIL);
  // Grey ground under trees and on gravel looks like asphalt from the air. Where the map knows it as open land, it is not.
  if (photo) for (const [t, kind] of [[/^(shingle|scree|bare_rock|rock|scrub|shrub|heath|wetland|mud)$/, SOIL], [/^(grassland|grass|meadow|wood|forest)$/, GREEN]] as const) for (const q of layer(base, "land")) if (q.type === 3 && t.test(String(q.tags.class))) fill(cover, q.parts.map(deep), s, kind, PAVED);
  const pools: Water[] = [], runs: Float64Array[] = [], swims: Float64Array[] = [];
  for (const q of layer(base, "water")) {
    if (/^(geyser|hot_spring)$/.test(String(q.tags.class))) {
      const l = deep(q.parts[0]); let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
      for (let i = 0; i < l.length; i += 2) { a = Math.min(a, l[i]); c = Math.max(c, l[i]); b = Math.min(b, l[i + 1]); d = Math.max(d, l[i + 1]); }
      spots.push({ kind: String(q.tags.class), x: (a + c) / 2, z: (b + d) / 2, name: english(q.tags), r: (c - a + d - b) / 4 });
    }
    // The footings of bridges are cut out of rivers; they are piers, not islands.
    if (q.type === 3 && q.tags.class === "swimming_pool") { const l = deep(q.parts[0]); if (Math.abs(turn(l)) > 8) swims.push(l); continue; }
    if (q.type === 3 && q.tags.is_intermittent !== true) fill(cover, q.parts.map(deep).filter((l, i) => !i || Math.abs(turn(l)) > 520), s, WATER);
    if (q.type === 3 && q.tags.is_intermittent !== true && !/pond|lake|ocean|swimming|fountain|reservoir|wastewater/.test(String(q.tags.class ?? ""))) pools.push({ rings: q.parts.map(deep).filter((l, i) => !i || Math.abs(turn(l)) > 520), kind: String(q.tags.class ?? q.tags.subtype) });
    if (q.type === 2 && q.tags.class === "canal") runs.push(...q.parts.map(deep));
    if (q.type === 3) continue;
    if (q.type === 2 && /stream|river|canal/.test(String(q.tags.class ?? q.tags.subtype)) && !/culvert/.test(String(q.tags.source_tags ?? ""))) for (const l of q.parts) {
      const d = deep(l), dry = q.tags.is_intermittent === true;
      if (!dry) brush(cover, d, s, q.tags.class === "river" ? 5 : 1.6, WATER);
      if (falls.length) for (let i = 2; i < d.length; i += 2) if (falls.some(([x, z]) => near2(x, z, d[i - 2], d[i - 1], d[i], d[i + 1]) < 260)) brush(cover, d.subarray(i - 2, i + 2), s, 2.6, WATER);
    }
  }

  // A bay that the survey saw lying dry is sand, which the sea covers for an hour or two at the highest tides: Mont-Saint-Michel.
  if (Math.abs(lat - 48.65) < 0.13 && Math.abs(lon + 1.5) < 0.25 && layer(base, "water").some((q) => q.type === 3 && (q.tags.subtype === "ocean" || q.tags.class === "ocean" || q.tags.class === "bay"))) { const h = await flats(Z, x, y); if (h) for (let j = 0; j < PX; j++) for (let i = 0; i < PX; i++) if (cover[j * PX + i] === WATER && h[Math.floor((j / PX) * 256) * 256 + Math.floor((i / PX) * 256)] > 2.2) cover[j * PX + i] = SOIL; }

  if (photo) for (const l of basins(photo.rgb.data, photo.nir?.data ?? null, PX, size, (x, z) => homed[Math.floor((z / size) * 64) * 64 + Math.floor((x / size) * 64)] > 0)) {
    let a = 0, b = 0; for (let i = 0; i < l.length; i += 2) { a += l[i]; b += l[i + 1]; } a /= l.length / 2; b /= l.length / 2;
    const k = cover[Math.floor((b / size) * PX) * PX + Math.floor((a / size) * PX)];
    if (k !== WATER && !swims.some((o) => within(o, a, b) || within(l, o[0], o[1])) && !houses.some((h) => Math.abs(h.cx - a) < 60 && Math.abs(h.cz - b) < 60 && (within(h.ring, a, b) || l.some((_, i) => !(i % 2) && within(h.ring, l[i] * 0.7 + a * 0.3, l[i + 1] * 0.7 + b * 0.3)))) && !roads.some((r) => { if (r.rank < 1) return false; for (let i = 2; i < r.line.length; i += 2) if (toSegment(a, b, r.line, i) < r.half + 2) return true; return false; })) swims.push(l);
  }
  const deck = new Uint8Array(PX * PX); for (const l of swims) { fill(deck, [l], s, 1); }
  const cut = canals(pools, runs, houses, roads, size), canal = cut.length ? new Uint8Array(PX * PX) : null;
  if (canal) for (const l of cut) fill(canal, l, s, 1);
  if (ways) squeeze([...roads, ...paths.filter((p) => p.kind === "pedestrian")], houses);
  settle(roads, paths, houses, cover, tree, photo?.rgb.data ?? null, size);
  walls.push(...yards(houses, roads, walls, size, lat, lon, (x, z) => { const k = cover[Math.floor((z / size) * PX) * PX + Math.floor((x / size) * PX)]; return k === WATER || k === ASPHALT || deck[Math.floor((z / size) * PX) * PX + Math.floor((x / size) * PX)] > 0; }, photo && tones(photo.rgb.data, size), (x, z) => deck[Math.floor((z / size) * PX) * PX + Math.floor((x / size) * PX)] > 0));
  if (ways && !photo) for (const r of roads) if (r.urban) r.walk = [10, 10];
  return { swims, canals: cut, canal, x, y, size, lat, lon, roads, paths, houses, spots, shops, pylons, cables, walls, open, benches, gear: things, guides: guides(layer(streets, "segment"), size, country, (k) => HALF[k] ?? 3), cliffs, graves, cover, tree, high, brush: low, tint, sand, seen: !!photo };
}

/** Nothing hangs in the air: a raised piece that no other piece reaches up to is taken down to the ground. */
function ground(houses: House[]): void {
  const set = new Map<string, House[]>();
  for (const b of houses) if (b.own) { const l = set.get(b.own); if (l) l.push(b); else set.set(b.own, [b]); }
  for (const [own, l] of set) {
    if (!l.some((b) => b.min > 3)) continue;
    const box = (b: House) => { let a = 1e9, c = 1e9, d = -1e9, e = -1e9; for (let i = 0; i < b.ring.length; i += 2) { a = Math.min(a, b.ring[i]); d = Math.max(d, b.ring[i]); c = Math.min(c, b.ring[i + 1]); e = Math.max(e, b.ring[i + 1]); } return [a - 1, c - 1, d + 1, e + 1]; };
    const all = [...l, ...houses.filter((b) => !b.own && b.id === own)].map((b) => ({ b, k: box(b), top: b.h || b.floors * 3.6 || 6 })), held = all.filter((v) => v.b.min <= 3), left = all.filter((v) => v.b.min > 3).sort((p, q) => p.b.min - q.b.min);
    for (let i = 0; left.length;) {
      if (i < held.length) { const h = held[i++]; for (let j = left.length - 1; j >= 0; j--) { const v = left[j]; if (h.top > v.b.min - 2.5 && h.k[0] < v.k[2] && v.k[0] < h.k[2] && h.k[1] < v.k[3] && v.k[1] < h.k[3]) held.push(...left.splice(j, 1)); } }
      else { const v = left.shift()!; v.b.min = 0; v.b.tags = { ...v.b.tags, min_height: 0 }; held.push(v); }
    }
  }
}
/** The Great Wall: seven metres of stone with a paved way on top, and a watchtower wherever the map has a house on it. Outlines of the wall itself, mapped as houses, make way. */
async function rampart(lines: Float64Array[], houses: House[], roads: Road[], size: number, at: (x: number, z: number) => Promise<number>): Promise<void> {
  const gap = 4;
  for (const l of lines) {
    const pts: [number, number, number, number][] = []; let s = 0, next = 0;
    for (let i = 2; i < l.length; i += 2) { const dx = l[i] - l[i - 2], dz = l[i + 1] - l[i - 1], d = Math.hypot(dx, dz) || 1e-6; for (; next <= s + d; next += gap) { const t = (next - s) / d; pts.push([l[i - 2] + dx * t, l[i - 1] + dz * t, dx / d, dz / d]); } s += d; }
    const near = pts.map(([a, b]) => a > -150 && b > -150 && a < size + 150 && b < size + 150);
    if (pts.length < 3 || !near.some(Boolean)) continue;
    const g = await Promise.all(pts.map(([a, b], i) => (near[i] ? at(a, b) : Promise.resolve(NaN))));
    const y = g.map((_, i) => { let n = 0, w = 0; for (let k = -4; k <= 4; k++) if (Number.isFinite(g[i + k])) { const c = 5 - Math.abs(k); n += g[i + k] * c; w += c; } return w ? n / w + 6.2 : NaN; });
    for (let i = houses.length - 1; i >= 0; i--) {
      const b = houses[i]; let k = -1, best = 1e9;
      pts.forEach(([a, c], j) => { const d = Math.hypot(a - b.cx, c - b.cz); if (d < best) { best = d; k = j; } });
      if (best > 60 || !near[k]) continue;
      if (b.area > 170) { if (pts.some(([a, c]) => within(b.ring, a, c))) houses.splice(i, 1); continue; }
      if (best > 7 || b.area < 40) continue;
      houses.splice(i, 1);
      const R = Math.max(4.2, Math.min(6.5, Math.sqrt(b.area) / 2)), from = pts[Math.max(0, k - 2)], to = pts[Math.min(pts.length - 1, k + 2)], run = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1, ux = (to[0] - from[0]) / run, uz = (to[1] - from[1]) / run, v = y[k], reach = Math.ceil((R + 2) / gap);
      for (let j = Math.max(0, k - reach); j <= Math.min(y.length - 1, k + reach); j++) y[j] = v;
      const cx = (pts[k][0] + (from[0] + to[0]) / 2) / 2, cz = (pts[k][1] + (from[1] + to[1]) / 2) / 2; // astride the way, so that it can be walked through
      roads.push({ ...WALK, name: b.name, kind: "watch", half: R, line: Float64Array.of(cx - ux * R, cz - uz * R, cx + ux * R, cz + uz * R), len: R * 2, deck: Float64Array.of(v, v) });
    }
    for (let i = 0; i < pts.length;) { if (y[i] !== y[i]) { i++; continue; } let j = i; while (j + 1 < pts.length && y[j + 1] === y[j + 1]) j++; if (j > i + 1) roads.push({ ...WALK, name: "", kind: "rampart", half: 2.3, line: Float64Array.from(pts.slice(i, j + 1).flatMap((p) => [p[0], p[1]])), len: (j - i) * gap, deck: Float64Array.from(y.slice(i, j + 1)) }); i = j + 1; }
  }
}
const c0 = (a: number, b: number, k: number): number => b + ((a - b) * k) / 8;
const WALK = { sub: "", oneway: false, bridge: true, paved: true, urban: false, walk: [-1, -1] as [number, number], rank: 0, speed: 0, loose: [false, false] as [boolean, boolean], bulb: [0, 0] as [number, number] };
/** Whether two lines cross. */
function meets(p: Float64Array, q: Float64Array): boolean {
  const side = (ax: number, ay: number, bx: number, by: number, x: number, y: number) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  for (let i = 2; i < p.length; i += 2) for (let j = 2; j < q.length; j += 2) {
    const a = [p[i - 2], p[i - 1], p[i], p[i + 1]] as const, b = [q[j - 2], q[j - 1], q[j], q[j + 1]] as const;
    if (side(...a, b[0], b[1]) * side(...a, b[2], b[3]) < 0 && side(...b, a[0], a[1]) * side(...b, a[2], a[3]) < 0) return true;
  }
  return false;
}
/** Whether an outline is close to a circle. */
const disc = (ring: Float64Array, m2: number): boolean => { if (ring.length < 20) return false; let l = 0; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) l += Math.hypot(ring[i] - ring[j], ring[i + 1] - ring[j + 1]); return (4 * Math.PI * m2) / (l * l) > 0.88; };

function roofColour(img: ImageData, ring: Float64Array, size: number): string {
  const s = PX / size, r: number[] = [], g: number[] = [], b: number[] = [];
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); y0 = Math.min(y0, ring[i + 1]); y1 = Math.max(y1, ring[i + 1]); }
  const step = Math.max(1, Math.sqrt((x1 - x0) * (y1 - y0)) / 14);
  for (let x = x0 + 1; x < x1; x += step) for (let y = y0 + 1; y < y1; y += step) if (within(ring, x, y)) {
    const k = ((y * s) | 0) * PX + ((x * s) | 0);
    if (k < 0 || k >= PX * PX) continue;
    r.push(img.data[k * 4]); g.push(img.data[k * 4 + 1]); b.push(img.data[k * 4 + 2]);
  }
  if (r.length < 3) return "";
  // The brighter half of the readings: the rest is the side in shade, trees and vents.
  const lum = r.map((v, i) => v * 0.3 + g[i] * 0.59 + b[i] * 0.11), order = lum.map((_, i) => i).sort((p, q) => lum[p] - lum[q]).slice((r.length * 0.4) | 0, Math.ceil(r.length * 0.85));
  const mid = (c: number[]) => { const v = order.map((i) => c[i]).sort((p, q) => p - q); return v[v.length >> 1]; };
  return [mid(r), mid(g), mid(b)].map((v) => (v & 0xf8).toString(16).padStart(2, "0")).join("");
}

export function within(p: ArrayLike<number>, x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  return c;
}

/** Fills polygons (outer ring and holes together) in the cover map. */
const PAVED = (k: number) => k === ASPHALT || k === CONCRETE;
function fill(m: Uint8Array, rings: Float64Array[], s: number, v: number, only?: (k: number) => boolean): void {
  let y0 = PX, y1 = 0;
  for (const r of rings) for (let i = 1; i < r.length; i += 2) { y0 = Math.min(y0, r[i] * s); y1 = Math.max(y1, r[i] * s); }
  const xs: number[] = [];
  for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(PX - 1, y1); y++) {
    xs.length = 0;
    for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const a = r[j + 1] * s, b = r[i + 1] * s, c = y + 0.5; if (a > c !== b > c) xs.push((r[j] + ((r[i] - r[j]) * (c - a)) / (b - a)) * s); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) { const a = y * PX + Math.max(0, Math.round(xs[k])), b = y * PX + Math.max(0, Math.min(PX, Math.round(xs[k + 1]))); if (only) { for (let i = a; i < b; i++) if (only(m[i])) m[i] = v; } else m.fill(v, a, b); }
  }
}
function brush(m: Uint8Array, l: Float64Array, s: number, half: number, v: number): void {
  for (let i = 2; i < l.length; i += 2) { const d = Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]), n = Math.ceil(d); for (let k = 0; k <= n; k++) { const x = (l[i - 2] + ((l[i] - l[i - 2]) * k) / n) * s, y = (l[i - 1] + ((l[i + 1] - l[i - 1]) * k) / n) * s, r = half * s; for (let b = Math.ceil(y - r); b <= y + r; b++) for (let a = Math.ceil(x - r); a <= x + r; a++) if (a >= 0 && b >= 0 && a < PX && b < PX && (a - x) ** 2 + (b - y) ** 2 < r * r) m[b * PX + a] = v; } }
}

/** Signs that have no place in a game for everyone. */
const BAR = /adult_(?:store|entertainment|shop|video)|strip_club|striptease|sex_shop|erotic|escort_|\b(?:strip ?club|gentlem[ae]n['’]?s club|topless|nudes?|xxx|sex|adult (?:store|superstore|video|book|toy|entertainment|world)|erotic|porn|hustler|peep ?show|love boutique|burlesque)\b/i;
const TINT = 128;
/** Published facts about landmarks that the map leaves out. Colours and heights only. */
/** Walls to sit on, which the map gives no height for: the rim of the Trevi Fountain and the terrace of San Nicolás in Granada. */
const LOW: Record<string, number> = { "13562e61": 0.55, "375e0005": 0.5 };
const KNOWN: Record<string, Tags> = {
  // St Peter's: walls and attic reach 45 m, and the nave's roof hides behind the front.
  "da91a21b-adba-357b-8471-a4833ab939fd": { height: 45, facade_color: "#ddd0b4", roof_color: "#a9967c" }, "0ad0177c-991a-301e-8e43-1d8b0cefe58e": { min_height: 45, height: 49.5, roof_height: 4, roof_color: "#a98468", facade_color: "#ddd0b4" },
  "87f13649-6ff8-3287-8846-966f838d14f8": { min_height: 45, height: 67, roof_height: 9, facade_color: "#ddd0b4", roof_color: "#a3acac" }, "628ec748-c245-3c4c-8080-fc30d632de6e": { min_height: 45, height: 67, roof_height: 9, facade_color: "#ddd0b4", roof_color: "#a3acac" },
  "702a83e0-6f74-30d5-80c2-6dcf81502cbe": { height: 44, facade_color: "#ddd1b6", roof_color: "#b3a387" }, "4a39d628-cbde-3956-9c06-a49aea61d502": { height: 44, facade_color: "#ddd1b6", roof_color: "#b3a387" }, "7f051142-10c8-3267-a104-1730bf60f41c": { height: 44, facade_color: "#ddd1b6", roof_color: "#b3a387" }, "f4a1249d-2b3e-3480-8e2b-8f38bb761c51": { height: 44, facade_color: "#ddd1b6", roof_color: "#b3a387" }, 
  "0c7976be-4075-36a6-9dad-14b313afabe5": { min_height: 45, height: 51 }, "70550dbd-b122-3252-a753-2d3aa7a0a5d7": { min_height: 45, height: 51 }, "31ee0cd2-1242-38ad-8eed-0813af5a62cc": { min_height: 45, height: 48 }, "ba3b7975-72eb-3f25-ae4b-715a33e657ba": { min_height: 45, height: 48 },
  // The cloister of Saint Catherine's beside the Church of the Nativity: a low walk around a court.
  "ed1aba2a-d6a1-434f-a3cb-9ec18c51dd08": { height: 5, facade_color: "#cbbd9d", facade_material: "stone" }, "054d7dab-e2fb-43e6-ab01-f15549287c2a": { height: 6, facade_color: "#cbbd9d", facade_material: "stone" },
  // The Dormition Abbey on Mount Zion: a round church under a steep lead roof, and its bell tower. Heights set by eye.
  "46910dd2-90a7-43a7-a93b-45f494ca8d01": { height: 16, facade_color: "#cbbd9d", facade_material: "stone" },
  "72cd2ec8-f432-3e18-a089-11e0414570be": { height: 34, roof_height: 14, roof_shape: "dome", facade_color: "#cbbd9d", roof_color: "#6a7075" },
  "11ac4e57-3784-427d-869b-a7a9a398d0f2": { height: 40, roof_height: 8, roof_shape: "pyramidal", facade_color: "#cbbd9d", roof_color: "#6a7075", class: "tower" },
  // Rome: the senate house of the Forum is a bare brick hall under a gable, 21 m high; the drum of the Pantheon is brick too.
  "fe6ed88f-7d1c-4da8-a454-b69d6471f126": { height: 24, roof_shape: "gabled", facade_material: "brick", facade_color: "#b58463", roof_color: "#a5704f", class: "temple", subtype: "religious" },
  "40fa430d-55dc-4301-aa4e-efcdf66bf3d3": { height: 27, facade_color: "#d8b98c", facade_material: "stucco" },
  "af149bd1-d970-3a6f-9da9-29eadb9f5609": { facade_material: "brick", facade_color: "#ad8f78" }, "5db44203-1d7d-3dd2-bed0-95ca04bb3603": { facade_material: "brick", facade_color: "#ad8f78" },
  "33b9891d-6cfa-4fcf-976e-4599fb3735b6": { height: 2.4, facade_color: "#8d8a82", roof_color: "#8d8a82", facade_material: "concrete" }, "e5d2d0e5-f5e9-4fe8-b981-ac45bd48a270": { height: 25, facade_color: "#d3c2a4", facade_material: "stucco" },
  // Saint Catherine's Monastery in Sinai: low roofs behind its walls, over which the church and the mosque rise. Heights set by eye.
  "09badfe2-ba92-49bd-99cb-14af401ce157": { height: 8, roof_shape: "flat" }, "c07a55ee-b7d7-4749-b868-10e9145fa957": { height: 15, roof_shape: "gabled", roof_color: "#8d8f8e" }, "faa3ac3c-65fa-4142-8652-3ccc73432e03": { height: 11, roof_shape: "flat" }, "7da61348-cc40-493b-ab63-cea1bee82672": { height: 10, roof_shape: "flat" },
  // The stalls facing the two great fronts of Petra are low.
  "ad45608b-cd9f-4010-bfef-2b4e1d76f77e": { height: 3.2 }, "9c173ffc-9d78-4b34-b754-b0f7d474589a": { height: 3.2 },
  // Lantern of the Basilica of the Annunciation, Nazareth.
  "26b0555c-2ba6-3f1c-940f-60e3260c10dd": { height: 55, min_height: 17, roof_shape: "cone", roof_height: 30, roof_color: "#b9b6ac", facade_color: "#cfc6b0" },
  // The Great Sphinx: its head is rounded.
  // Capernaum: the white limestone synagogue, roofless with part of its columns up again, and the dark modern church over Saint Peter's house.
  "07f80afa-a0ed-4bd1-afdf-23efc22e0b07": { columns: 6.6, height: 3.4, facade_color: "#e2dac6" },
  "cd6738be-2aa4-4b88-afdf-66fbf031a071": { height: 8, facade_color: "#8b8780", facade_material: "concrete", roof_color: "#77746e" },
  // The sphinx in front of the Luxor in Las Vegas: 34 m to the top of its head.
  "59c237f9-dabe-4383-8815-fb8990111ea6": { height: 14, facade_color: "#d3b184", roof_color: "#d9b98d", statue: true },
  "b0329504-9f64-4706-9ec0-a67af185ef22": { height: 34, num_floors: 0, facade_color: "#d3b184", roof_color: "#3f6f9a", roof_shape: "dome", roof_height: 7, statue: true },
  // The Sphere in Las Vegas: 112 m high, a single round shell.
  "579c1e8d-d00f-4a63-bd24-db4e9adf6ce2": { height: 112, roof_height: 111, statue: true },
  "50aedfbd-7dfc-4ab7-89a6-f9f4ea7cd58e": { height: 67 }, // Sydney Opera House
  // Shibuya: glass fronts over the crossing, and the low entrances of the subway around it.
  "6998eb53-fa9a-4061-9dd1-4f7b07cec7aa": { facade_material: "glass", facade_color: "#8f9fae", statue: true }, "2e3d3476-bc60-4d92-a59a-4cb2aaeaa3d3": { facade_color: "#aeb4bb", facade_material: "metal" },
  "902f4dee-2632-4432-9d7a-7c9dffe15f73": { height: 3, roof_shape: "flat", facade_material: "glass", facade_color: "#a9b4ba", roof_color: "#8d9295", statue: true }, "e592a415-451a-4014-a8c8-7acaf4cbea1b": { height: 3, roof_shape: "flat", facade_material: "glass", facade_color: "#a9b4ba", roof_color: "#8d9295", statue: true }, "5b6bfe3f-9cb3-4a39-9943-8fb35ee33b3b": { height: 3, roof_shape: "flat", facade_material: "glass", facade_color: "#a9b4ba", roof_color: "#8d9295", statue: true }, "23f68c5b-71c1-4e47-a535-4a092bd91854": { height: 3, roof_shape: "flat", facade_material: "glass", facade_color: "#a9b4ba", roof_color: "#8d9295", statue: true }, "d2ccd83d-76f2-4030-8627-7408892b3691": { height: 3, roof_shape: "flat", facade_material: "glass", facade_color: "#a9b4ba", roof_color: "#8d9295", statue: true }, "5b78aaa2-f38b-489b-b588-1fca076f9241": { height: 3, roof_shape: "flat", facade_material: "glass", facade_color: "#a9b4ba", roof_color: "#8d9295", statue: true }, "738b9c6f-6187-4bda-80d8-57bd648ddaaa": { height: 3, roof_shape: "flat", facade_material: "glass", facade_color: "#a9b4ba", roof_color: "#8d9295", statue: true },
  // Dubai Opera: a hull of glass and steel.
  "8af10775-e28e-4074-84eb-2becc91529c3": { facade_material: "glass", facade_color: "#93a6b0", statue: true },
  // Karnak: the two great gate towers in front.
  "dfdcbc06-aec8-4370-94b7-e14b9cc1d94f": { height: 30, facade_color: "#cbb489", facade_material: "stone", roof_color: "#cbb489", statue: true },
  "37bfa0cf-ab30-47a4-bc30-5e649cfc9ff1": { height: 24, facade_color: "#cbb489", facade_material: "stone", roof_color: "#cbb489", statue: true },
  // The palace behind the Trevi Fountain.
  "ceba58bb-79fb-4b89-bc54-1c8409ad2d6e": { height: 20.4, num_floors: 0, class: "palace", facade_color: "#d8cbb0", facade_material: "stucco", roof_color: "#a5704f" },
  // Neuschwanstein: slate cones on its two round towers.
  "0852cc13-6a0d-3821-9cb8-fef037f3fae6": { roof_shape: "cone", roof_color: "#59646a" },
  "4d296ccf-ef8f-33e5-861e-b4fe2881dd63": { roof_shape: "cone", roof_color: "#59646a" },
  "7ac77962-9203-3d60-9e04-90e250fee388": { roof_color: "#59646a" },
  // The Colosseum: travertine outside, brick within, storeys of arches.
  "3828708b-0d88-410f-8419-6f123c4aeac6": { arcade: true, facade_color: "#cdbd9c", facade_material: "stone" },
};
/** The share of ground under roofs within about fifty metres, on 128 by 128 points. */
function crowded(blocks: Feature[]): Float32Array {
  const G = 128, full = new Float32Array(G * G), near = new Float32Array(G * G);
  for (const q of blocks) if (q.type === 3 && !q.tags.is_underground) { const l = q.parts[0]; let a = 0, u = 0, v = 0; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) { a += l[j] * l[i + 1] - l[i] * l[j + 1]; u += l[i]; v += l[i + 1]; } u = Math.floor((u / l.length) * 2 * G); v = Math.floor((v / l.length) * 2 * G); if (u >= 0 && v >= 0 && u < G && v < G) full[v * G + u] += (Math.abs(a) / 2) * G * G; }
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { let t = 0, n = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (a * a + b * b < 11 && i + a >= 0 && j + b >= 0 && i + a < G && j + b < G) { t += full[(j + b) * G + i + a]; n++; } near[j * G + i] = t / n; }
  return near;
}
/** Where nobody has mapped how tall a building is, it takes after the buildings around it, and failing those after how closely they stand. */
function stand(houses: House[], w: Ways): void {
  // A piece without a height of its own stays below the tallest of its building.
  const top = new Map<string, number>();
  for (const b of houses) if (b.own && b.h) top.set(b.own, Math.max(top.get(b.own) ?? 0, b.h));
  for (const b of houses) if (!b.h && !b.floors && !b.part && /church|cathedral|mosque|temple|basilica|synagogue|monastery/.test(b.kind)) b.h = Math.max(5.5, Math.min(18, Math.sqrt(b.area) * 0.42));
  // Palaces and museums have rooms twice as high as a flat's.
  for (const b of houses) if (!b.h && b.floors > 1 && b.floors < 5 && b.area > 3000 && !b.part && /palace|castle|museum|entertainment|civic|government|library/.test(`${b.kind} ${b.tags.subtype}`)) b.h = b.floors * 5.6 + 3;
  const body = new Map(houses.filter((b) => !b.part).map((b) => [b.id, b.h]));
  for (const b of houses) if (b.own && b.part && !b.h && !b.floors && /dome|onion|cone|spire/.test(String(b.tags.roof_shape))) { b.min = b.min || (body.get(b.own) || 9) - 0.4; b.h = b.min + Math.sqrt(b.area / Math.PI) * 1.05; b.solid = true; }
  for (const b of houses) if (b.own && b.part && !b.h && !b.floors) b.h = b.min + Math.max(4, Math.min(12, (top.get(b.own) ?? 18) * 0.42));
  const cell = 60, crowd = new Map<number, number>(), known = new Map<number, number[]>(), key = (x: number, z: number) => Math.floor(x / cell) * 1000 + Math.floor(z / cell);
  for (const b of houses) { const k = key(b.cx, b.cz), h = b.h || (b.floors ? b.floors * 3.1 + 0.8 : 0); crowd.set(k, (crowd.get(k) ?? 0) + b.area); if (h > 4 && h < 40 && b.area > 60 && !b.part && !CIVIC.test(b.kind)) { const g = known.get(k); if (g) g.push(h); else known.set(k, [h]); } }
  for (const b of houses) if (!b.h && !b.floors && !b.part && b.area > 46 && !/shed|garage|carport|hut|greenhouse|roof|kiosk|church|chapel|mosque|cathedral|temple/.test(b.kind)) {
    let near: number[] = [], full = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = key(b.cx + i * cell, b.cz + j * cell); full += crowd.get(k) ?? 0; near = near.concat(known.get(k) ?? []); }
    const d = full / (9 * cell * cell), r = w.rise, usual = d < 0.16 ? r[0] : d < 0.42 ? r[0] + ((r[1] - r[0]) * (d - 0.16)) / 0.26 : r[1] + (r[2] - r[1]) * Math.min(1, (d - 0.42) / 0.16), i = parseInt(b.id.replace(/\W/g, "").slice(-6), 36) % 1000 / 1000;
    b.h = (near.length > 4 ? near.sort((p, q) => p - q)[Math.floor(near.length * (0.25 + i * 0.5))] : usual * (b.area < 90 ? 0.75 : 1) + (Math.floor(i * 3) - 1) * (usual > 7 ? 3 : 0.6));
  }
}
/** Old streets are as wide as the houses leave them. */
function squeeze(roads: Road[], houses: House[]): void {
  const cell = 16, grid = new Map<number, Float64Array[]>(), key = (x: number, z: number) => Math.floor(x / cell) * 1000 + Math.floor(z / cell);
  for (const b of houses) if (b.min < 3 && b.area > 30 && !b.solid) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < b.ring.length; i += 2) { x0 = Math.min(x0, b.ring[i]); x1 = Math.max(x1, b.ring[i]); z0 = Math.min(z0, b.ring[i + 1]); z1 = Math.max(z1, b.ring[i + 1]); } for (let i = Math.floor(x0 / cell); i <= x1 / cell; i++) for (let j = Math.floor(z0 / cell); j <= z1 / cell; j++) { const k = i * 1000 + j, g = grid.get(k); if (g) g.push(b.ring); else grid.set(k, [b.ring]); } }
  for (const r of roads) {
    const free: number[] = [];
    for (let i = 2, s = 0; i < r.line.length; i += 2) {
      const ax = r.line[i - 2], az = r.line[i - 1], dx = r.line[i] - ax, dz = r.line[i + 1] - az, d = Math.hypot(dx, dz) || 1e-9;
      for (let t = (12 - (s % 8)) % 8; t < d; t += 8) {
        const x = ax + (dx * t) / d, z = az + (dz * t) / d; let wide = 0;
        for (const side of [1, -1]) { let k = 0.5; for (; k < 15; k += 0.5) { const u = x - (dz / d) * k * side, v = z + (dx / d) * k * side; if ((grid.get(key(u, v)) ?? []).some((g) => within(g, u, v))) break; } wide += k; }
        free.push(wide);
      }
      s += d;
    }
    if (free.length < 2) continue;
    const w = free.sort((a, b) => a - b)[Math.floor(free.length * 0.3)], walk = w > 11 ? 1.9 : w > 7.5 ? 1.2 : 0.35;
    if (r.kind === "pedestrian") { if (w < 14) r.half = Math.max(1, w / 2 - 0.2); }
    else if (w < 29) r.half = Math.max(1.1, Math.min(r.half, w / 2 - walk));
  }
}
/** The ground without a photo: what the map calls each patch, and between the patches what is likely from how closely things are built. */
async function guess(x: number, y: number, size: number, dry: boolean, covers: Feature[], uses: Feature[], blocks: Feature[], roads: Road[], deep: (p: Float64Array) => Float64Array): Promise<{ cover: Uint8Array; tree: null; brush: null; tint: Uint8Array }> {
  const order = (q: Feature) => Number(q.tags["cartography:sort_key"] ?? 0), size2 = (q: Feature) => { let a = 0; for (const l of q.parts) for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) a += l[j] * l[i + 1] - l[i] * l[j + 1]; return Math.abs(a); };
  // Where most of the land is bare the rest is desert too, whatever the country is like elsewhere.
  let bald = 0; for (const q of covers) if (q.type === 3 && q.tags.subtype === "barren") for (const l of q.parts) for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) bald += (l[j] * l[i + 1] - l[i] * l[j + 1]) / 2;
  const north = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** Z))) * (180 / Math.PI), east = ((x + 0.5) / 2 ** Z) * 360 - 180;
  // The red middle of Australia: sand and rock coated in rust.
  const rust = rustAt(north, east);
  const waste = Math.abs(bald) > 0.55; dry ||= waste || rust > 0.5;
  const N = PX * PX, cover = new Uint8Array(N), s = PX / size, G = 128, bare = dry ? SOIL : GREEN; cover.fill(bare);
  for (const q of [...covers].sort((a, b) => order(a) - order(b))) if (q.type === 3) { const k = String(q.tags.subtype); fill(cover, q.parts.map(deep), s, k === "barren" ? SOIL : k === "urban" ? bare : k === "shrub" && dry ? SOIL : GREEN); }
  // How much of the ground is under roofs, within about fifty metres.
  const near = crowded(blocks), kept = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const u = ((i % PX) / PX) * G - 0.5, v = (((i / PX) | 0) / PX) * G - 0.5, a = Math.max(0, Math.min(G - 2, u | 0)), b = Math.max(0, Math.min(G - 2, v | 0)), p = u - a, q = v - b, k = b * G + a; if ((near[k] * (1 - p) + near[k + 1] * p) * (1 - q) + (near[k + G] * (1 - p) + near[k + G + 1] * p) * q > (dry ? 0.24 : 0.33)) cover[i] = CONCRETE; }
  const KIND: [RegExp, number][] = [[/^(residential|commercial|protected|national_park|nature_reserve|education|school|university|college|kindergarten|religious|hospital|medical|clinic|military|base|barracks|land|island|peninsula|hill|valley|archaeological|theme_park|resort|zoo)$/, -1], [/^(pedestrian|plaza|platform|marina|pier|schoolyard)$/, CONCRETE], [/^(industrial|retail|garages|aeroway|helipad)$/, ASPHALT], [/^(railway|construction|brownfield|quarry|landfill|bunker|playground|bare_rock|rock|scree|shingle|sand|beach|dune|desert|farmyard|cave_entrance|cliff|stone|greenfield|track)$/, SOIL], [/^(cemetery|grave_yard|scrub|shrub|heath|orchard|olive|vineyard|meadow|recreation_ground|dog_park|animal_keeping|shrubbery|farmland|grassland)$/, dry ? SOIL : GREEN], [/^(peak|water_hazard|stadium)$/, -1]];
  // Paving seldom stops where a square is drawn: it runs on to the walls around it, unless something else is mapped there.
  for (const q of uses) if (q.type === 3 && /^(pedestrian|plaza)$/.test(String(q.tags.class ?? q.tags.subtype))) {
    const l = deep(q.parts[0]), n = l.length / 2; let a = 0; for (let i = 0, j = n - 1; i < n; j = i++) a += l[j * 2] * l[i * 2 + 1] - l[i * 2] * l[j * 2 + 1];
    if (Math.abs(a) < 2400) continue;
    fill(cover, [Float64Array.from(l, (t, k) => { const i = k >> 1, p = (i + n - 1) % n, m = (i + 1) % n, dx = l[m * 2] - l[p * 2], dz = l[m * 2 + 1] - l[p * 2 + 1], d = Math.hypot(dx, dz) || 1, o = 14 * Math.sign(a); return t + (k % 2 ? -dx / d : dz / d) * o; })], s, CONCRETE);
  }
  for (const q of [...uses].filter((q) => q.type === 3).sort((a, b) => size2(b) - size2(a))) { const c = String(q.tags.class ?? q.tags.subtype), k = waste && /^(wetland|grass|grassland|salt|physical)$/.test(c) || dry && c === "garden" && size2(q) * size * size > 8000 ? SOIL : KIND.find(([t]) => t.test(c))?.[1] ?? GREEN; if (k >= 0) { fill(cover, q.parts.map(deep), s, k); fill(kept, q.parts.map(deep), s, k === GREEN && !/meadow|farmland|grassland|scrub|heath|orchard|forest|wood/.test(c) ? 1 : 0); } }
  for (const g of oldFloors(x, y, size)) if (g.bare) { fill(cover, [Float64Array.from(g.ring)], s, SOIL); fill(kept, [Float64Array.from(g.ring)], s, 0); }
  void roads;
  // Colours of open land from a satellite picture of the whole world, sharp to half a kilometre.
  const p = await far(14, x, y, "").catch(() => null), tint = new Uint8Array(TINT * TINT * 3), f = PX / TINT;
  for (let j = 0; j < TINT; j++) for (let i = 0; i < TINT; i++) {
    let green = 0, lawns = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) if (cover[(j * f + b * 4 + 2) * PX + i * f + a * 4 + 2] === GREEN) { green++; lawns += kept[(j * f + b * 4 + 2) * PX + i * f + a * 4 + 2]; }
    const o = (j * 2 * 256 + i * 2) * 4, c = p ? [p.data[o], p.data[o + 1], p.data[o + 2]] : [120, 110, 84], l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 || 1, want = dry ? 150 : 112, g = (lawns + (green - lawns) * (dry ? 0.35 : 0.8)) / 16, sea = c[2] > c[0] + 14;
    for (let k = 0; k < 3; k++) { const soil = (sea ? [156, 140, 108][k] : ((c[k] - l) * 0.55 + l) * (want * 0.55 + l * 0.45) / l + (dry ? [6, 0, -4][k] : 0)) * (1 - rust * 0.75) + RUST[k] * rust * 0.75, lawn = (dry ? [86, 106, 56] : [84, 108, 56])[k]; tint[(j * TINT + i) * 3 + k] = Math.max(0, Math.min(205, soil + (lawn - soil) * g * 0.8)); }
  }
  for (const g of oldFloors(x, y, size)) if (g.rock) for (let j = 0; j < TINT; j++) for (let i = 0; i < TINT; i++) if (within(g.ring, ((i + 0.5) * size) / TINT, ((j + 0.5) * size) / TINT)) for (let k = 0; k < 3; k++) tint[(j * TINT + i) * 3 + k] = g.rock[k];
  return { cover, tree: null, brush: null, tint };
}
/** Marks open sand and gives it its colour; what a picture shows as paving there is only pale. */
function sands(land: Feature[], cover: Uint8Array, tint: Uint8Array, size: number, lat: number, lon: number, seen: boolean, deep: (p: Float64Array) => Float64Array): Uint8Array | null {
  const list = land.filter((q) => q.type === 3 && /^(sand|dune)$/.test(String(q.tags.class))); if (!list.length) return null;
  const m = new Uint8Array(PX * PX), out = new Uint8Array(TINT * TINT), f = PX / TINT, { rgb: c, sure } = sandAt(lat, lon), own = seen ? sure * 0.75 : 1; let any = false;
  for (const q of list) fill(m, q.parts.map(deep), PX / size, 1);
  for (let i = 0; i < m.length; i++) if (m[i] && (cover[i] === CONCRETE || cover[i] === ASPHALT || !seen && cover[i] === GREEN)) cover[i] = SOIL;
  for (let j = 0; j < TINT; j++) for (let i = 0; i < TINT; i++) {
    let n = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) n += m[(j * f + b * 4 + 2) * PX + i * f + a * 4 + 2];
    if (!n) continue; any = true; const o = (j * TINT + i) * 3, k = n / 16; out[j * TINT + i] = k * 255;
    for (let e = 0; e < 3; e++) tint[o + e] = tint[o + e] * (1 - k * own) + c[e] * k * own;
  }
  return any ? out : null;
}
/** Sorts every square metre into grass, asphalt, concrete or bare soil by its colour and by how it shines in near infrared. */
function sort(photo: { rgb: ImageData; nir: ImageData | null }, roads: Road[], size: number, tame: Uint8Array, homed: Uint8Array): { cover: Uint8Array; tree: Uint8Array | null; brush: Float32Array; tint: Uint8Array } {
  const N = PX * PX, tint = new Uint8Array(TINT * TINT * 3);
  const c = photo.rgb.data, q = photo.nir?.data, raw = new Uint8Array(N), tree = new Uint8Array(N), HIDE = 9;
  const sum = new Float32Array(TINT * TINT * 4), f = PX / TINT;
  // Photos differ in brightness. The middle of the streets, known to be asphalt, sets the scale; the darkest corners show the haze.
  const shine = (o: number) => (q ? (q[o] - c[o]) / (q[o] + c[o] + 1) : (2 * c[o + 1] - c[o] - c[o + 2]) / (c[o] * 0.3 + c[o + 1] * 0.59 + c[o + 2] * 0.11 + 1));
  const mids: number[] = [], bare: number[] = [], darks: number[] = [], S = PX / size;
  for (const r of roads) if (r.rank > 0 && r.rank < 6 && r.paved && !r.bridge) for (let i = 2; i < r.line.length; i += 2) {
    const n = Math.max(1, Math.hypot(r.line[i] - r.line[i - 2], r.line[i + 1] - r.line[i - 1]) / 9);
    for (let k = 0; k < n; k++) { const x = ((r.line[i - 2] + ((r.line[i] - r.line[i - 2]) * k) / n) * S) | 0, y = ((r.line[i - 1] + ((r.line[i + 1] - r.line[i - 1]) * k) / n) * S) | 0; if (x >= 0 && y >= 0 && x < PX && y < PX) { const o = (y * PX + x) * 4; mids.push(c[o] * 0.3 + c[o + 1] * 0.59 + c[o + 2] * 0.11); bare.push(shine(o)); } }
  }
  for (let i = 0; i < N; i += 97) darks.push(Math.min(c[i * 4], c[i * 4 + 1], c[i * 4 + 2]));
  darks.sort((a, b) => a - b); mids.sort((a, b) => a - b);
  const leafy = Array.from({ length: Math.floor(N / 97) }, (_, i) => shine(i * 97 * 4)).sort((a, b) => a - b);
  bare.sort((a, b) => a - b);
  // Between what the streets show and what the greenest tenth shows, a little nearer the streets. Deserts keep a floor.
  const dull = bare.length > 60 ? bare[(bare.length * 0.4) | 0] : q ? -0.05 : 0, lush = dull + Math.max(q ? 0.16 : 0.09, (leafy[(leafy.length * 0.9) | 0] - dull) * 0.42);
  const haze = Math.min(60, darks[(darks.length * 0.02) | 0]), tar = mids.length > 60 ? Math.max(75, Math.min(165, mids[(mids.length * 0.55) | 0])) : 112, pale = Math.max(132, haze + (tar - haze) * 1.42), shady = Math.max(70, Math.min(100, haze + (tar - haze) * 0.62));
  // Rows and columns of the coarse grids, worked out once: this loop runs four million times.
  const part = Uint8Array.from({ length: PX }, (_, x) => (x * 64) / PX), tile = Uint16Array.from({ length: PX }, (_, x) => x / f);
  for (let y = 0, i = 0; y < PX; y++) {
    const street = part[y] * 64, tr = tile[y] * TINT;
    for (let x = 0; x < PX; x++, i++) {
      const o = i * 4, r = c[o], g = c[o + 1], b = c[o + 2], lum = r * 0.3 + g * 0.59 + b * 0.11, warm = r - b;
      const veg = q ? (q[o] - r) / (q[o] + r + 1) : (2 * g - r - b) / (lum + 1);
      let k = veg > lush ? GREEN : lum < 40 ? HIDE : warm > 13 && warm / (lum + 1) > 0.165 ? SOIL : lum >= pale || (lum >= pale - 16 && warm > 14) ? CONCRETE : ASPHALT;
      if (b > r + 26 && g > r + 20) k = CONCRETE; // pools and their decks
      if ((k === ASPHALT || k === CONCRETE || (k === GREEN && r >= g - 3)) && !tame[street + part[x]]) k = SOIL; // also dry grass and brush, not lawn
      raw[i] = k;
      if (veg > lush + 0.03 && lum < shady) tree[i] = 1;
      else if (k === GREEN || k === SOIL) { const t = (tr + tile[x]) * 4; sum[t] += r; sum[t + 1] += g; sum[t + 2] += b; sum[t + 3]++; }
    }
  }
  // Deep shadow says nothing: take what lies next to it.
  for (let i = 1; i < N; i++) if (raw[i] === HIDE) raw[i] = raw[i - 1] !== HIDE ? raw[i - 1] : i >= PX ? raw[i - PX] : ASPHALT;
  for (let i = N - 2; i >= 0; i--) if (raw[i] === HIDE) raw[i] = raw[i + 1];
  // The commonest kind within a car's length wins, so vehicles, bay lines and cracks disappear.
  // Counts within one and within three metres, the near ones worth more: 245 to 27 is 1 / 9 to 0.6 / 49.
  const cover = new Uint8Array(N), near = new Uint8Array(5 * PX), wider = new Uint8Array(5 * PX), best = new Int32Array(PX);
  const line = (col: Uint8Array, y: number, by: number) => { if (y >= 0 && y < PX) for (let x = 0, i = y * PX; x < PX; x++, i++) col[raw[i] * PX + x] += by; };
  for (let y = -3; y < PX; y++) {
    line(wider, y + 3, 1); line(wider, y - 4, -1);
    if (y >= -1) { line(near, y + 1, 1); line(near, y - 2, -1); }
    if (y < 0) continue;
    best.fill(-1);
    for (let k = 0, row = y * PX; k < 4; k++) {
      const a = k * PX;
      let s1 = near[a], s3 = wider[a] + wider[a + 1] + wider[a + 2];
      for (let x = 0; x < PX; x++) {
        if (x + 1 < PX) s1 += near[a + x + 1]; if (x > 1) s1 -= near[a + x - 2];
        if (x + 3 < PX) s3 += wider[a + x + 3]; if (x > 3) s3 -= wider[a + x - 4];
        const v = s1 * 245 + s3 * 27;
        if (v > best[x]) { best[x] = v; cover[row + x] = k; }
      }
    }
  }
  specks(cover, [9, 40, 30, 30]);
  // Colour of the open ground, averaged over sixteen metres.
  let R = 0, G = 0, B = 0, n = 0;
  for (let i = 0; i < TINT * TINT; i++) if (sum[i * 4 + 3] > 20) { R += sum[i * 4]; G += sum[i * 4 + 1]; B += sum[i * 4 + 2]; n += sum[i * 4 + 3]; }
  const all = n ? [R / n, G / n, B / n] : [110, 112, 84];
  for (let i = 0; i < TINT * TINT; i++) for (let k = 0; k < 3; k++) tint[i * 3 + k] = (sum[i * 4 + k] + all[k] * 60) / (sum[i * 4 + 3] + 60);
  // Take some haze off, by the same measure everywhere so that no seam shows, and give the colours back their strength.
  for (let i = 0; i < TINT * TINT; i++) { const v = [0, 1, 2].map((k) => Math.max(4, (tint[i * 3 + k] - 20) * 1.16)), l = v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11; for (let k = 0; k < 3; k++) { const q = l > 128 ? (128 + (l - 128) * 0.36) / l : 1; tint[i * 3 + k] = Math.max(0, Math.min(205, (l + (v[k] - l) * (l > 110 ? 1 : 1.25)) * q)); }
    { const o = i * 3, e = tint[o + 2] - tint[o]; if (e > 0) { tint[o] = Math.min(205, tint[o] + e * 0.8); tint[o + 1] = tint[o + 1] + e * 0.2; tint[o + 2] -= e * 0.4; } } // shade is blue
    // A mountain's shadow in the picture is not the colour of the rock.
    const o = i * 3, dark = tint[o] * 0.3 + tint[o + 1] * 0.59 + tint[o + 2] * 0.11, least = 74; if (dark < least) { const g = Math.min(1, (least - dark) / least * 1.6), m = all[0] * 0.3 + all[1] * 0.59 + all[2] * 0.11 || 1; for (let k = 0; k < 3; k++) tint[o + k] = Math.min(205, (tint[o + k] * least / Math.max(6, dark)) * (1 - g) + (all[k] / m) * least * g); } }
  // Away from streets and houses a small dark dot on lighter ground is a shrub, or a stone and its shadow.
  const lum = new Uint8Array(N), low: number[] = []; for (let i = 0; i < N; i++) lum[i] = c[i * 4] * 0.3 + c[i * 4 + 1] * 0.59 + c[i * 4 + 2] * 0.11;
  for (let v = 5; v < PX - 5; v++) for (let u = 5; u < PX - 5; u++) {
    if (homed[part[v] * 64 + part[u]]) { u |= PX / 64 - 1; continue; }
    const i = v * PX + u, l = lum[i];
    if (l > lum[i - 1] || l >= lum[i + 1] || l > lum[i - PX] || l >= lum[i + PX] || l < 24) continue;
    const ring = (lum[i - 4] + lum[i + 4] + lum[i - 4 * PX] + lum[i + 4 * PX] + lum[i - 3 - 3 * PX] + lum[i + 3 - 3 * PX] + lum[i - 3 + 3 * PX] + lum[i + 3 + 3 * PX]) / 8, deep = 1 - l / ring;
    if (deep < 0.13 || cover[i] !== SOIL && cover[i] !== GREEN || tree[i] && tree[i - 2] && tree[i + 2] && tree[i - 2 * PX] && tree[i + 2 * PX]) continue;
    low.push(u, v, deep);
  }
  return { cover, tree, brush: Float32Array.from(low), tint };
}

/** Brightness of the photo at any point, between its dots. */
function tones(c: Uint8ClampedArray, size: number): (x: number, z: number) => number {
  const s = PX / size, l = new Uint8Array(PX * PX); for (let i = 0, o = 0; i < l.length; i++, o += 4) l[i] = c[o] * 0.3 + c[o + 1] * 0.59 + c[o + 2] * 0.11;
  return (x, z) => { const u = Math.max(0, Math.min(PX - 1.001, x * s - 0.5)), v = Math.max(0, Math.min(PX - 1.001, z * s - 0.5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * PX + i; return (l[k] * (1 - a) + l[k + 1] * a) * (1 - b) + (l[k + PX] * (1 - a) + l[k + PX + 1] * a) * b; };
}
const near2 = (x: number, z: number, a: number, b: number, c: number, d: number) => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(x - a - u * t, z - b - v * t); };
/** Patches smaller than a kind's least size take on what lies beside them. */
function specks(m: Uint8Array, least: number[]): void {
  const N = PX * PX, up = new Int32Array(N), root = (i: number) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let i = 0; i < N; i++) {
    up[i] = i;
    if (i % PX && m[i - 1] === m[i]) up[i] = root(i - 1);
    if (i >= PX && m[i - PX] === m[i]) { const a = root(i), b = root(i - PX); if (a !== b) up[Math.max(a, b)] = Math.min(a, b); }
  }
  const size = new Uint32Array(N);
  for (let i = 0; i < N; i++) size[(up[i] = root(i))]++;
  for (let i = 1; i < N; i++) { const r = up[i]; if (size[r] < least[m[r]]) { if (i === r) { m[i] = m[i - 1]; size[r] = 0; } else m[i] = m[r]; } }
}

/** Width, sidewalks, kerbs and dead ends of every street, measured on the aerial where there is one. */
function settle(roads: Road[], paths: Road[], houses: House[], cover: Uint8Array, tree: Uint8Array | null, rgb: Uint8ClampedArray | null, size: number): void {
  const seen = !!rgb;
  const cell = 60, near = new Map<number, number>(), key = (x: number, z: number) => Math.floor(x / cell) * 1000 + Math.floor(z / cell);
  for (const h of houses) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = key(h.cx + i * cell, h.cz + j * cell); near.set(k, (near.get(k) ?? 0) + (h.area < 40 ? 0 : 1 + h.area / 600)); }
  const tallest = new Map<number, number>();
  for (const h of houses) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = key(h.cx + i * cell, h.cz + j * cell); tallest.set(k, (tallest.get(k) ?? 0) + (h.area > 80 ? h.h : 0)); }
  const ends = new Map<string, number>(), id = (x: number, z: number) => `${Math.round(x)},${Math.round(z)}`;
  for (const r of roads) for (const i of [0, r.line.length - 2]) ends.set(id(r.line[i], r.line[i + 1]), (ends.get(id(r.line[i], r.line[i + 1])) ?? 0) + 1);
  const joints = new Set<string>();
  for (const r of roads) for (let i = 2; i < r.line.length - 2; i += 2) joints.add(id(r.line[i], r.line[i + 1]));
  const footpath = paths.filter((p) => p.sub === "sidewalk");
  const s = PX / size, at = (x: number, z: number) => { const i = (x * s) | 0, j = (z * s) | 0; return x < 0 || z < 0 || i >= PX || j >= PX ? -1 : cover[j * PX + i]; };
  const mid = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];
  for (const r of roads) {
    if (r.rank < 1) continue;
    let homes = 0, high = 0;
    // Readings across the street, half a metre apart, on both sides: brightness, warmth and green.
    const across: [number, number, number][][][] = [[], []];
    for (let i = 2, s0 = 0; i < r.line.length; i += 2) {
      const ax = r.line[i - 2], az = r.line[i - 1], dx = r.line[i] - ax, dz = r.line[i + 1] - az, d = Math.hypot(dx, dz);
      for (let t = 4 - (s0 % 4); t < d; t += 4) {
        const x = ax + (dx * t) / d, z = az + (dz * t) / d;
        homes = Math.max(homes, near.get(key(x, z)) ?? 0); high = Math.max(high, tallest.get(key(x, z)) ?? 0);
        if (!seen || s0 + t < 9 || r.len - s0 - t < 9) continue;
        for (const side of [0, 1] as const) {
          const nx = ((side ? -1 : 1) * dz) / d, nz = ((side ? 1 : -1) * dx) / d;
          for (let k = 0; k < 40; k++) {
            const a = ((x + nx * k * 0.5) * s) | 0, b = ((z + nz * k * 0.5) * s) | 0;
            if (a < 0 || b < 0 || a >= PX || b >= PX) break;
            const q = b * PX + a;
            if (tree![q]) continue;
            const R = rgb![q * 4], G = rgb![q * 4 + 1], B = rgb![q * 4 + 2];
            (across[side][k] ??= []).push([R * 0.3 + G * 0.59 + B * 0.11, R - B, cover[q] === GREEN ? 1 : 0]);
          }
        }
      }
      s0 += d;
    }
    r.urban = homes >= 6 && r.kind !== "motorway" && r.sub !== "link" && r.paved && (r.rank < 6 || homes > 14);
    const line = across.map((list) => Array.from({ length: 40 }, (_, k) => { const v = list[k]; return v && v.length >= 4 ? [mid(v.map((q) => q[0])), mid(v.map((q) => q[1])), v.reduce((a, q) => a + q[2], 0) / v.length] : null; }));
    const found: number[] = [-2, -2], kerb: number[] = [0, 0], usual = HALF[r.kind];
    if (line[0][4] && line[1][4]) {
      const inner = line.flatMap((l) => l.slice(1, Math.max(5, Math.round(usual))).filter(Boolean) as number[][]), lum = mid(inner.map((q) => q[0])), warm = mid(inner.map((q) => q[1]));
      const pale = (q: number[] | null) => !!q && q[2] < 0.5 && (q[0] - lum > lum * 0.13 || (q[1] - warm > 3.5 && q[0] - lum > lum * 0.02) || q[1] - warm > 9);
      line.forEach((l, side) => {
        for (let k = Math.max(4, Math.round(usual * 0.8)); k < 34; k++) if (l[k] && (l[k]![2] >= 0.5 || pale(l[k]))) { kerb[side] = k * 0.5 - 0.25; break; }
        if (!kerb[side]) return;
        const k0 = Math.round(kerb[side] * 2 + 0.5);
        found[side] = -1;
        // A sidewalk is a pale strip with something else behind it, at the kerb or past a strip of grass.
        for (let k = k0; k < k0 + 9; k++) if (pale(l[k])) { let n = 0; while (n < 9 && pale(l[k + n])) n++; if (n >= 2 && n < 9) found[side] = (k - k0) * 0.5; break; }
      });
      const w = kerb[0] + kerb[1];
      if (kerb[0] && kerb[1] && Math.abs(kerb[0] - kerb[1]) < 5 && w > Math.max(4.6, usual) && w < usual * 4) r.half = Math.round(w) / 2;
    }
    if (r.urban && !footpath.some((p) => beside(p.line, r))) {
      const other = Math.max(...found), dense = homes >= 26 || r.rank >= 4;
      if (high > 13 * 9 && homes > 14) r.walk = [10, 10];
      else r.walk = found.map((g) => (g === -2 ? (other >= 0 ? other : dense ? 0 : -1) : g >= 0 ? (g > 0.8 ? g : 0) : -1)) as [number, number];
    }
    for (const e of [0, 1] as const) {
      const i = e ? r.line.length - 2 : 0, x = r.line[i], z = r.line[i + 1];
      r.loose[e] = x > 3 && z > 3 && x < size - 3 && z < size - 3 && ends.get(id(x, z)) === 1 && !joints.has(id(x, z));
      if (r.loose[e] && r.rank <= 2 && r.urban) {
        let hit = 0;
        for (let k = 0; k < 16; k++) if (at(x + 8 * Math.cos(k * 0.393), z + 8 * Math.sin(k * 0.393)) === ASPHALT) hit++;
        r.bulb[e] = !seen ? 11 : hit >= 11 ? 11.5 : hit >= 8 ? 9.5 : 0;
      }
    }
  }
}

function beside(p: Float64Array, r: Road): boolean {
  const i = (p.length >> 2) << 1, x = p[i], z = p[i + 1];
  for (let k = 2; k < r.line.length; k += 2) if (toSegment(x, z, r.line, k) < r.half + 6) return true;
  return false;
}

/** The point half way along a line. */
function midway(l: Float64Array): [number, number] {
  let s = length(l) / 2;
  for (let i = 2; i < l.length; i += 2) { const d = Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]); if (d >= s) { const t = s / (d || 1); return [l[i - 2] + (l[i] - l[i - 2]) * t, l[i - 1] + (l[i + 1] - l[i - 1]) * t]; } s -= d; }
  return [l[0], l[1]];
}
/** Distance from a point to the k-th stretch of a line. */
export function toSegment(x: number, z: number, l: Float64Array, k: number): number {
  const ax = l[k - 2], az = l[k - 1], dx = l[k] - ax, dz = l[k + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
