import { box } from "./ancient";
import type { Tags } from "./data";
import { pagoda, roof, storey, STYLES, type Roof, type Style } from "./eaves";
import { beam, linear, paintOf } from "./sculpt";
import { Front } from "./fronts";
import type { House } from "./place";
import type { Sink } from "./sculpt";

/** Temples, shrines and palaces of eastern Asia, drawn from no more than their outline, name and country: a timber hall under a curving tiled roof. The outline is the edge of the roof, as it is seen from the air. */
type P2 = [number, number];
/** What is known of single halls: first part of the map's id. Height, storeys of roof, how it ends, bearing it faces. */
interface Known { h?: number; tiers?: number; kind?: Roof["kind"]; face?: number; style?: string; gate?: boolean; /** drawn whole, without the pieces the map has */ whole?: boolean }
const KNOWN: Record<string, Known> = {
  "339d93ed": { h: 24.5, tiers: 2, face: 180, style: "korea", whole: true }, // Geunjeongjeon
  "6c861d35": { h: 48.7, tiers: 2, kind: "hip", face: 184, style: "japan" }, // the Great Buddha Hall, Nara
  e3210ece: { h: 14, tiers: 2, face: 262, style: "red", gate: true }, "0fb343c6": { h: 21, face: 90 }, // Kiyomizu's red gate; Gyeonghoeru
};
/** Palaces and temple towns: everything unnamed inside belongs. Centre, reach, style. */
const SITES: [number, number, number, string?][] = [
  [35.7143, 139.7966, 125, "red"], [39.9163, 116.3907, 640, "palace"], [37.5796, 126.977, 330], [37.5826, 126.9916, 330], [37.5659, 126.9752, 130], [37.5749, 126.994, 190], [16.4698, 107.5786, 420, "palace"], [39.8822, 116.4066, 300, "palace"], [39.9999, 116.2755, 500],
  [34.8394, 134.6939, 240, "castle"], [34.68735, 135.52585, 90, "castle"], [36.2386, 137.9689, 160, "castle"], [35.0142, 135.7482, 260, "castle"],
  [34.96715, 135.7731, 150, "red"], [34.2959, 132.3198, 120, "red"], [34.6814, 135.8484, 170, "red"], [35.6764, 139.6993, 160], [36.758, 139.5988, 170, "red"], [39.9475, 116.4171, 150, "palace"], [34.55, 109.17, 0],
];
const LANDS: Record<string, string> = { JP: "japan", KR: "korea", KP: "korea", CN: "china", TW: "south", HK: "south", MO: "south", VN: "south" };
export const easternLand = (country: string): boolean => country in LANDS;
const NAMES: Record<string, RegExp> = {
  japan: /(堂|殿|門|塔|庫裏|庫裡|寺|神社|鐘楼|鼓楼|楼門|拝所|方丈|櫓|経蔵|宝蔵|社殿|舞台|多寶閣|多宝閣)$/, korea: /(전|사찰|대문|탑|암|대웅전|종각|일주문)$/, china: /(殿|寺|庙|廟|祠|宝塔|山门|钟楼|鼓楼)$/, south: /(殿|寺|廟|祠|宮|塔|山門|Chùa.*|Đền.*|Miếu.*|Điện.*)$|^(Chùa|Đền|Miếu|Điện) /,
};
const NOT = /食堂|教堂|天主|教会|教會|講堂館|公会堂|議事堂|국회|식당|주차|화장실|toilet|トイレ|駐車|売店|授与所|ホテル|hotel|museum|博物|資料館|church|駅|Station|센터|회관/i, FAITH = /^(temple|shrine|pagoda|religious|monastery|palace)$/;
export const pieceOf = (own: unknown): boolean => !!KNOWN[String(own ?? "").slice(0, 8)]?.whole, wholeOf = (id: unknown): boolean => pieceOf(id);
/** Gives such a building its form. `ground`: it stands on land mapped as belonging to a temple. */
export function eastern(t: Tags, area: number, flat: ArrayLike<number>, at: P2, country: string, ground: boolean): void {
  if (t.form || t.ancient || t.has_parts === true && !KNOWN[String(t.id).slice(0, 8)] || area < 7 || area > 7000) return;
  const land = LANDS[country], name = String(t["@name"] ?? ""), names = `${name} ${String(t.names ?? "")}`, cls = String(t.class ?? ""), floors = Number(t.num_floors) || 0, k = KNOWN[String(t.id).slice(0, 8)];
  const site = SITES.find(([a, b, r]) => Math.hypot((at[0] - a) * 111000, (at[1] - b) * 111320 * Math.cos((a * Math.PI) / 180)) < r), faith = FAITH.test(cls) || t.subtype === "religious" && !/church|chapel|cathedral|mosque|synagogue/.test(cls), called = NAMES[land].test(name) && (!cls || faith || cls === "roof");
  const tower = /塔|탑|Tháp|pagoda/i.test(names) && !/門|電|电|テレビ|TV/.test(names) && (floors > 2 || Number(t.height) > 14 || /三重|五重|七重/.test(name));
  if (!k && !tower) { if (NOT.test(names) || floors > 2 || Number(t.height) > 32) return; if (!faith && !called && !(site || ground) || (site || ground) && !faith && !called && cls && cls !== "roof" && cls !== "shelter") return; }
  const ring: P2[] = []; for (let i = 0; i < flat.length; i += 2) ring.push([flat[i], flat[i + 1]]);
  const q = box(ring), fill = area / Math.max(1, q.l * q.w); if (q.w < 1.8) return;
  if (fill < 0.68 && !k) { let per = 0; ring.forEach((p, i) => { const n = ring[(i + 1) % ring.length]; per += Math.hypot(n[0] - p[0], n[1] - p[1]); }); if (area < 60 || !(site || ground || faith)) return; Object.assign(t, { statue: true, style: site?.[3] ?? land, form: "eavesgallery", height: Number(t.height) > 3 && Number(t.height) < 12 ? Number(t.height) : 0 }); return; }
  if (site?.[3] === "palace" && area < 60 && !name && !t.height && Math.abs(at[1] - 116.3907) < 0.0012) { t.skip = true; return; }
  const style = k?.style ?? site?.[3] ?? land; Object.assign(t, { statue: true, style, known: String(t.id).slice(0, 8) });
  const gate = k?.gate ?? /(門|门|문|Gate)$/.test(name), W = q.w, steep = land === "japan" ? 0.6 : 0.52, e = Math.max(2.3, Math.min(6.6, 2.1 + 0.12 * W)), guess = e + (W / 2) * steep + 0.4 * (W > 6 ? 1 : 0.4);
  if (tower) { const n = floors || (/七/.test(name) ? 7 : /三/.test(name) ? 3 : 5); Object.assign(t, { form: "eavestower", storeys: n, height: Number(t.height) || q.w * (n > 3 ? 2.9 : 2.1) }); }
  else Object.assign(t, { form: "eaves", gate, height: k?.h ?? (Number(t.height) > e + 0.8 ? Number(t.height) : guess) });
}
function shape(b: House, ring: P2[]): { f: (m: Sink, low: number) => Front; a: number; b: number; s: Style; k?: Known } {
  const q = box(ring), k = KNOWN[String(b.tags.known)], want = ((k?.face ?? 180) * Math.PI) / 180, aim: P2 = [Math.sin(want), -Math.cos(want)], n: P2 = [-q.u[1], q.u[0]], sides: [P2, number, number][] = [[n, q.l, q.w], [[-n[0], -n[1]], q.l, q.w]]; if (k?.face !== undefined || q.l < q.w * 1.12) sides.push([q.u, q.w, q.l], [[-q.u[0], -q.u[1]], q.w, q.l]);
  const [o, l, w] = sides.sort((x, y) => y[0][0] * aim[0] + y[0][1] * aim[1] - (x[0][0] * aim[0] + x[0][1] * aim[1]))[0], turn = (Math.atan2(-o[0], o[1]) * 180) / Math.PI; let s = STYLES[String(b.tags.style)] ?? STYLES.japan; const rc = String(b.tags.roof_color ?? ""); if (/^#[0-9a-f]{6}$/i.test(rc) && b.tags.style !== "red") s = { ...s, tile: paintOf(rc, "") || s.tile };
  return { f: (m, low) => new Front(m, q.x, low, q.z, turn), a: l / 2, b: w / 2, s, k };
}
const inset = (a: number, b: number): number => Math.min(b * 0.42, a * 0.34, Math.max(0.45, 0.35 + b * 0.19));
export function hall(m: Sink, b: House, ring: P2[], low: number): void {
  const q = shape(b, ring), { a, b: d, s, k } = q, f = q.f(m, low), o = inset(a, d), aw = a - o, bw = d - o, H = b.h, big = a * d > 60, fine = a * d > 260, at = (u: number, y: number, w: number) => f.at(u, y, w), y0 = big ? 0.5 : 0.2;
  const kind: Roof["kind"] = k?.kind ?? (a > d * 3.2 || a * d < 14 ? "gable" : s === STYLES.palace && a * d > 320 ? "hip" : "hipgable"), two = k?.tiers === 2, run = kind === "hip" ? Math.min(a, d) : d, rise = two ? (H - 0.6) * 0.34 : Math.min((H - y0) * 0.62, Math.max(run * 0.42, H - Math.max(2.3, Math.min(6.6, 2.1 + 0.24 * d)) - 0.3)), e = H - rise - (big ? 0.5 : 0.15);
  f.block(-aw - o * 0.55, aw + o * 0.55, -1.5, y0, -bw - o * 0.55, bw + o * 0.55, s.stone); if (big && !b.tags.gate) for (let i = 0; i < 3; i++) f.block(-aw * 0.28, aw * 0.28, -1, y0 - 0.12 - i * 0.13, bw + o * 0.5, bw + o * 0.55 + 0.3 * (i + 1), s.stone);
  const body = (y1: number) => { if (!b.tags.gate) { storey(f, aw, bw, y0, y1, s, { fine }); return; } const g = pass(aw), h = Math.min(y1 - 0.6, y0 + Math.max(2.5, (y1 - y0) * 0.72)), w = (aw - g) / 2; for (const sgn of [-1, 1]) storey(f.shift(sgn * (g + w)), w, bw, y0, y1, s, { doors: "none", fine }); f.block(-g, g, h, y1, -bw, bw, s.wall); for (const z of [-bw, bw]) f.block(-g - 0.1, g + 0.1, h - 0.1, h + 0.28, z - 0.14, z + 0.14, s.post); for (const sgn of [-1, 1]) f.block(Math.min(sgn * g, sgn * (g - 0.08)), Math.max(sgn * g, sgn * (g - 0.08)), y0, h, -Math.min(bw, g), 0, s.door); };
  if (two) {
    const e1 = y0 + (H - y0) * 0.36, r1 = (H - y0) * 0.1, ai = aw * 0.86, bi = bw * 0.84; body(e1 + 0.3); roof(m, at, { a, b: d, aw, bw, e: e1, rise: r1, kind: "skirt", ai, bi, fine }, s); storey(f, ai, bi, e1 + r1 - 0.3, e + 0.3, s, { doors: "none", fine }); roof(m, at, { a: ai + o * 1.05, b: bi + o * 1.05, aw: ai, bw: bi, e, rise, kind, fine }, s); return;
  }
  body(e + 0.25); roof(m, at, { a, b: d, aw, bw, e, rise, kind, fine }, s);
}
const pass = (aw: number): number => Math.max(0.8, Math.min(3.4, aw * 0.38));
export function tower(m: Sink, b: House, ring: P2[], low: number): void { const q = shape(b, ring), f = q.f(m, low), r = Math.min(q.a, q.b); f.block(-r * 0.75, r * 0.75, -1.5, 0.8, -r * 0.75, r * 0.75, q.s.stone); pagoda(f, r, Number(b.tags.storeys) || 5, 0.8, b.h, q.s, true); }
/** What stops a visitor: the walls, not the eaves. */
export function hallStops(b: House, ring: P2[], low: number): number[] | null {
  if (b.tags.form === "eavesgallery") { const out: number[] = []; for (const r of [ring, ...(b.yards ?? []).map(points)]) r.forEach((p, i) => { const n = r[(i + 1) % r.length]; for (const [s, e] of left(b, p, n, 0, 0)) out.push(p[0] + (n[0] - p[0]) * s, p[1] + (n[1] - p[1]) * s, p[0] + (n[0] - p[0]) * e, p[1] + (n[1] - p[1]) * e, 0.05, low + 5); }); return out; }
  if (b.tags.form !== "eaves" && b.tags.form !== "eavestower") return null;
  const q = shape(b, ring), dummy = { v: () => 0, idx: [] } as unknown as Sink, f = q.f(dummy, low), out: number[] = [], bar = (u0: number, w0: number, u1: number, w1: number) => { const p = f.at(u0, 0, w0), r = f.at(u1, 0, w1); out.push(p[0], p[2], r[0], r[2], 0.1, low + b.h); };
  const ringOf = (u0: number, u1: number, w: number) => { bar(u0, -w, u1, -w); bar(u1, -w, u1, w); bar(u1, w, u0, w); bar(u0, w, u0, -w); };
  if (b.tags.form === "eavestower") { const r = Math.min(q.a, q.b) * 0.75; ringOf(-r, r, r); return out; }
  const o = inset(q.a, q.b), e = o * 0.55, aw = q.a - o + e, bw = q.b - o + e; if (b.tags.gate) { const g = pass(q.a - o); ringOf(-aw, -g, bw); ringOf(g, aw, bw); } else ringOf(-aw, aw, bw); return out;
}

/** The Forbidden City is mapped piece by piece: terraces, walls, skirts of roof and top roofs, each a plain solid. The terraces stay; the rest gets its timber, lattice and curving tiles. The three great halls are mapped too tall, and are brought to their measured heights. */
const TALL: Record<string, number> = { "7eebff65": 0.83, bceb70d1: 0.83, "988d": 0.82 };
export function palace(list: House[], site: (b: House) => boolean): void {
  const by = new Map<string, House[]>(); for (const b of list) if (b.part && b.own && !b.tags.form && site(b)) { const l = by.get(b.own); if (l) l.push(b); else by.set(b.own, [b]); }
  for (const [own, l] of by) {
    const sh = (b: House) => String(b.tags.roof_shape ?? "flat"), roofs = l.filter((b) => b.min > 3 && /hip|pyram|gabl/.test(sh(b)) && b.area > 40), skirts = l.filter((b) => b.min > 3 && sh(b) === "skillion" && b.area > 20); for (const b of l) if (b.min < 0.5 && /gabl|hip/.test(sh(b)) && b.area > 50 && box(points(b.ring)).w > 4.5) Object.assign(b, { solid: true, tags: { ...b.tags, form: "eaves", style: "palace", gate: false } }); if (!roofs.length) continue;
    const k = Object.entries(TALL).find(([i]) => own.startsWith(i))?.[1] ?? 1, base = l.filter((b) => b.min < 0.5 && b.h < 10 && sh(b) === "flat"), fit = (y: number) => (y > 9 ? 9 + (y - 9) * k : y), gone = new Set<House>();
    const walls = l.filter((b) => b.min < 0.5 && sh(b) === "flat" && b.area > 30 && [...roofs, ...skirts].some((r) => Math.abs(r.min - b.h) < 0.6)), dress = (b: House, form: string, more: Tags) => Object.assign(b, { solid: true, tags: { ...b.tags, form, style: "palace", statue: true, ...more } });
    const stand = (w: House) => Math.max(0, ...base.filter((b) => b !== w && !walls.includes(b) && b.h < w.h - 2 && b.area > w.area * 0.9).map((b) => b.h));
    for (const r of roofs) { const q = box(points(r.ring)), under = walls.filter((w) => Math.abs(w.h - r.min) < 0.6 && Math.hypot(w.cx - r.cx, w.cz - r.cz) < 6)[0], s = under ? box(points(under.ring)) : null; const kind = /hip/.test(sh(r)) || /pyram/.test(sh(r)) ? "hip" : skirts.length || q.l < q.w * 2.6 ? "hipgable" : "gable"; dress(r, "eavesroof", { kind, wl: s?.l ?? 0, ww: s?.w ?? 0 }); r.min = fit(r.min); r.h = fit(r.h); }
    for (const w of walls) { const b = stand(w); dress(w, "eaveswall", { base: b }); w.h = fit(w.h); }
    for (const m of new Set(skirts.map((s) => s.min))) { const g = skirts.filter((s) => s.min === m); if (g.length < 3) { for (const s of g) dress(s, "", {}); for (const s of g) delete s.tags.form; continue; }
      const q = box(g.flatMap((s) => points(s.ring))), deepest = Math.min(...g.map((s) => box(points(s.ring)).w)), low = walls.filter((w) => Math.abs(w.h - fit(m)) < 0.6)[0], lw = low ? box(points(low.ring)) : null, c = (a: number, b: number) => [q.x + q.u[0] * a - q.u[1] * b, q.z + q.u[1] * a + q.u[0] * b], h = g[0]; for (const s of g.slice(1)) gone.add(s);
      const y = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => c((a * q.l) / 2, (b * q.w) / 2)); dress(h, "eavesroof", { kind: "skirt", il: q.l - deepest * 2, iw: q.w - deepest * 2, wl: lw?.l ?? 0, ww: lw?.w ?? 0 }); Object.assign(h, { ring: Float64Array.from(y), cx: q.x, cz: q.z, area: q.l * q.w, h: fit(h.h), min: fit(h.min) }); }
    for (let i = list.length - 1; i >= 0; i--) if (gone.has(list[i])) list.splice(i, 1);
  }
}
const points = (r: ArrayLike<number>): P2[] => { const o: P2[] = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };
export const inPalace = (lat: number, lon: number): boolean => Math.hypot((lat - 39.9163) * 111000, (lon - 116.3907) * 85400) < 640;
export function partRoof(m: Sink, b: House, ring: P2[], low: number): void {
  const q = shape(b, ring), f = q.f(m, low), t = b.tags, kind = t.kind as Roof["kind"], o = inset(q.a, q.b), wide = q.a >= q.b, w = (v: unknown, other: unknown, half: number) => { const n = Number(wide ? v : other) / 2; return n > 1 && n < half - 0.3 ? n : half - o; }, aw = w(t.wl, t.ww, q.a), bw = w(t.ww, t.wl, q.b);
  roof(m, (u, y, z) => f.at(u, y, z), { a: q.a, b: q.b, aw, bw, e: b.min, rise: b.h - b.min, kind, ai: Number(wide ? t.il : t.iw) / 2 || aw, bi: Number(wide ? t.iw : t.il) / 2 || bw, fine: q.a * q.b > 200 }, { ...q.s, tile: STYLES.palace.tile });
}
export function partWall(m: Sink, b: House, ring: P2[], low: number): void { const q = shape(b, ring), y0 = Number(b.tags.base) || 0; storey(q.f(m, low), q.a, q.b, y0, b.h + 0.2, STYLES.palace, { fine: q.a * q.b > 200, bay: Math.max(3, Math.min(5.6, (b.h - y0) * 0.5)) }); }

/** Where a gate stands in a gallery, the way through stays open: marks the gates on every gallery they stand in. */
export function openings(list: House[]): void {
  const gates = list.filter((b) => b.tags.form === "eaves" && b.tags.gate).map((b) => { const q = shape(b, points(b.ring)), p = q.f({ v: () => 0, idx: [] } as unknown as Sink, 0), o = p.at(0, 0, 0), g = pass(q.a - inset(q.a, q.b)); return { x: o[0], z: o[2], nx: p.N[0], nz: p.N[2], g: g - 0.1, d: q.b + 3 }; });
  if (gates.length) for (const b of list) if (b.tags.form === "eavesgallery") WAYS.set(b, gates.filter((g) => Math.hypot(g.x - b.cx, g.z - b.cz) < 200));
}
const WAYS = new WeakMap<House, { x: number; z: number; nx: number; nz: number; g: number; d: number }[]>();
/** What is left of a stretch of wall, as shares of its length, once the ways through are taken out. */
function left(b: House, a: P2, c: P2, ox: number, oz: number): P2[] {
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.ceil(len / 0.4)), ways = WAYS.get(b); if (!ways?.length) return [[0, 1]]; const out: P2[] = []; let from = -1;
  for (let i = 0; i <= n; i++) { const t = (i + 0.5) / n, x = a[0] + (c[0] - a[0]) * t + ox, z = a[1] + (c[1] - a[1]) * t + oz, shut = i < n && !ways.some((w) => { const dx = x - w.x, dz = z - w.z; return Math.abs(dx * w.nz - dz * w.nx) < w.g && Math.abs(dx * w.nx + dz * w.nz) < w.d; }); if (shut && from < 0) from = i / n; if (!shut && from >= 0) { out.push([from, i / n]); from = -1; } }
  return out;
}
/** Covered galleries that run around a courtyard: two slopes of tiles meeting over the middle, on posts. Follows an outline of any shape, and the courtyards inside it. */
export function gallery(m: Sink, b: House, ring: P2[], low: number): void {
  const s = STYLES[String(b.tags.style)] ?? STYLES.japan, rings = [ring, ...(b.yards ?? []).map(points)]; const signed = (r: P2[]) => r.reduce((a, p, i) => { const n = r[(i + 1) % r.length]; return a + p[0] * n[1] - n[0] * p[1]; }, 0) / 2, per = (r: P2[]) => r.reduce((a, p, i) => { const n = r[(i + 1) % r.length]; return a + Math.hypot(n[0] - p[0], n[1] - p[1]); }, 0);
  const net = Math.abs(signed(ring)) - rings.slice(1).reduce((a, r) => a + Math.abs(signed(r)), 0), W = Math.max(2, Math.min(26, (2 * net) / rings.reduce((a, r) => a + per(r), 0))), rise = Math.min(5, W * 0.3), e = b.h > rise + 2.4 ? b.h - rise : Math.max(2.9, Math.min(5, 2.6 + W * 0.12)), o = Math.min(1.1, W * 0.14), tile = linear(s.tile), ridge = linear(s.ridge), wall = linear(s.wall), post = linear(s.post), under = linear(s.under), stone = linear(s.stone);
  rings.forEach((r0, k) => {
    const r = signed(r0) > 0 === (k === 0) ? r0 : [...r0].reverse(), n = r.length, dir = r.map((p, i): P2 => { const q = r[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; });
    const set = (d: number) => r.map((p, i): P2 => { const a = dir[(i + n - 1) % n], c = dir[i], x = -a[1] - c[1], z = a[0] + c[0], g = Math.max(0.35, (x * x + z * z) / 2); return [p[0] + (x / g) * d, p[1] + (z / g) * d]; }), wallAt = set(o), top = set(W / 2);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, N: V3 = [dir[i][1], 0, -dir[i][0]], quad = (v: V3[], nn: V3, c: V3, mat = 2) => { const id = v.map((p) => m.v(p[0], p[1], p[2], nn, mat, c[0], c[1], c[2])); m.idx.push(id[0], id[1], id[2], id[0], id[2], id[3], id[0], id[2], id[1], id[0], id[3], id[2]); }, P = (q: P2, y: number, out = 0): V3 => [q[0] + N[0] * out, low + y, q[1] + N[2] * out];
      const a0 = wallAt[i], c0 = wallAt[j], a = a0, c = c0; if ((c0[0] - a0[0]) * dir[i][0] + (c0[1] - a0[1]) * dir[i][1] > 0) for (const [s0, s1] of left(b, a0, c0, 0, 0)) { const a: P2 = [a0[0] + (c0[0] - a0[0]) * s0, a0[1] + (c0[1] - a0[1]) * s0], c: P2 = [a0[0] + (c0[0] - a0[0]) * s1, a0[1] + (c0[1] - a0[1]) * s1], len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < 0.3) continue;
        quad([P(a, -1.5), P(c, -1.5), P(c, e + 0.3), P(a, e + 0.3)], N, wall); quad([P(a, e - 0.75, 0.05), P(c, e - 0.75, 0.05), P(c, e + 0.1, 0.05), P(a, e + 0.1, 0.05)], N, under); quad([P(a, -1.5, 0.35), P(c, -1.5, 0.35), P(c, 0.3, 0.35), P(a, 0.3, 0.35)], N, stone); quad([P(a, 0.3), P(c, 0.3), P(c, 0.3, 0.35), P(a, 0.3, 0.35)], [0, 1, 0], stone);
        beam(m, P(a, e - 0.85, 0.08), P(c, e - 0.85, 0.08), 0.2, post); const bays = Math.max(1, Math.round(len / 3.4)); for (let q = 0; q <= bays; q++) { const t = Math.max(0.15, Math.min(len - 0.15, (q / bays) * len)) / len, x: P2 = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; beam(m, P(x, 0.2, 0.08), P(x, e, 0.08), 0.28, post); } }
      const sl: V3 = [N[0] * rise, W / 2, N[2] * rise], h = Math.hypot(...sl); quad([P(r[i], e), P(r[j], e), P(top[j], e + rise), P(top[i], e + rise)], [sl[0] / h, sl[1] / h, sl[2] / h], tile, 7); quad([P(r[i], e - 0.22), P(r[j], e - 0.22), P(r[j], e), P(r[i], e)], N, ridge); quad([P(r[i], e - 0.22), P(r[j], e - 0.22), P(c, e - 0.1), P(a, e - 0.1)], [0, -1, 0], under);
      if (!k) { if (Math.hypot(top[j][0] - top[i][0], top[j][1] - top[i][1]) > 0.5) beam(m, P(top[i], e + rise + 0.12), P(top[j], e + rise + 0.12), 0.42, ridge); }
    }
  });
}
type V3 = [number, number, number];
