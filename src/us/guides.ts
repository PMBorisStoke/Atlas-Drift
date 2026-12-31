import type { Feature } from "./data";
import { keepsLeft } from "./lands";

/** A direction sign: where it stands, which way its face looks (degrees), and what is on it, one panel for each way one can go. */
export interface Guide { x: number; z: number; heading: number; big: boolean; panels: { rows: string[]; back: string; fore: string }[] }

const json = <T,>(v: unknown, d: T): T => { try { return typeof v === "string" ? JSON.parse(v) as T : d; } catch { return d; } };
const WORD: [string, string] = ["1d6b45", "f5f4ee"], BLUE: [string, string] = ["1f4f96", "f5f4ee"], PALE: [string, string] = ["f1f0ea", "17191a"], YELLOW: [string, string] = ["e8bf2e", "17191a"];
/** Usual colours of direction signs: on motorways, and on other roads. */
function colours(country: string, fast: boolean, main: boolean): [string, string] {
  if (/^(US|CA|AU|NZ|MX|BR|IL|TH)$/.test(country)) return WORD;
  if (fast) return /^(IT|CH|SI|HR|GR|CY|TR|SE|DK|FI|CZ|SK|RS|BG|AL|JP|CN|KR)$/.test(country) ? WORD : BLUE;
  if (country === "DE") return YELLOW; if (/^(GB|FR)$/.test(country)) return main ? WORD : PALE; if (/^(AT|ES|PT|BE|CH)$/.test(country)) return country === "CH" && main ? BLUE : PALE;
  return BLUE;
}
const arrow = (a: number) => (Math.abs(a) < 25 ? "↑" : Math.abs(a) < 70 ? (a > 0 ? "↗" : "↖") : a > 0 ? "→" : "←");

/** The direction signs the map records for its roads: what they say and for which way on. Where along the road each stands is worked out: a little before the junction, on the side one drives on. */
export function guides(list: Feature[], size: number, country: string, half: (kind: string) => number): Guide[] {
  type To = { labels?: { type?: string; value?: string }[]; when?: { heading?: string }; from_connector_id?: string; to_segment_id?: string; final_heading?: string };
  const roads = new Map<string, Float64Array[]>(), out: Guide[] = [], side = keepsLeft(country) ? -1 : 1;
  const longest = (q: Feature) => q.parts.reduce((a, b) => (b.length > a.length ? b : a));
  for (const q of list) if (q.type === 2 && q.tags.id) { const k = String(q.tags.id); roads.set(k, [...(roads.get(k) ?? []), ...q.parts]); }
  for (const q of list) {
    const all = q.type === 2 && q.tags.destinations ? json<To[]>(q.tags.destinations, []) : []; if (!all.length || /footway|cycleway|path|steps|pedestrian|track|bridleway/.test(String(q.tags.class))) continue;
    const l = longest(q), ends = json<{ connector_id: string; at: number }[]>(q.tags.connectors, []), kind = String(q.tags.class), fast = kind === "motorway";
    const over = json<{ values?: string[]; between?: [number, number] | null }[]>(q.tags.road_flags, []).filter((f) => f.values?.some((v) => /is_bridge|is_tunnel/.test(v)));
    for (const back of [false, true]) {
      const mine = all.filter((t) => t.when?.heading === (back ? "backward" : "forward") && ends.some((e) => e.connector_id === t.from_connector_id && Math.abs(e.at - (back ? 0 : 1)) < 0.001)); if (!mine.length) continue;
      const pts: [number, number][] = []; for (let i = 0; i < l.length; i += 2) pts.push([l[i], l[i + 1]]); if (back) pts.reverse();
      const [ex, ez] = pts[pts.length - 1]; if (ex < 0.001 || ez < 0.001 || ex > 0.999 || ez > 0.999) continue; // cut off by the edge of the map tile
      let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) * size; if (len < 14) continue;
      const before = Math.min(fast ? 70 : 32, len * 0.6), at = back ? before / len : 1 - before / len; if (over.some((f) => !f.between || (at > f.between[0] - 0.02 && at < f.between[1] + 0.02))) continue;
      let go = before, x = ex, z = ez, dx = 0, dz = 0; for (let i = pts.length - 1; i > 0; i--) { const ax = (pts[i][0] - pts[i - 1][0]) * size, az = (pts[i][1] - pts[i - 1][1]) * size, d = Math.hypot(ax, az); if (!d) continue; dx = ax / d; dz = az / d; if (go <= d) { x = pts[i][0] - (dx * go) / size; z = pts[i][1] - (dz * go) / size; break; } go -= d; }
      const n = pts.length - 1, ix = pts[n][0] - pts[n - 1][0], iz = pts[n][1] - pts[n - 1][1], come = Math.atan2(ix, -iz), panels: (Guide["panels"][number] & { a: number })[] = [];
      for (const t of mine) {
        const words = (t.labels ?? []).filter((w) => w.value).map((w) => ({ ref: /ref/.test(w.type ?? ""), s: String(w.value).trim() })), refs = [...new Set(words.filter((w) => w.ref).map((w) => w.s))].slice(0, 3), names = [...new Set(words.filter((w) => !w.ref).map((w) => w.s))].slice(0, 3); if (!refs.length && !names.length) continue;
        let a = NaN; for (const p of roads.get(t.to_segment_id ?? "") ?? []) { const flip = t.final_heading === "backward", m = p.length, c = flip ? [p[m - 2], p[m - 1], p[m - 4], p[m - 3]] : [p[0], p[1], p[2], p[3]]; if (Math.hypot(c[0] - ex, c[1] - ez) * size < 1.5) a = ((Math.atan2(c[2] - c[0], -(c[3] - c[1])) - come) * 180) / Math.PI; }
        if (Number.isNaN(a)) continue; a = ((a + 540) % 360) - 180; if (Math.abs(a) > 150) continue;
        const [bg, fg] = colours(country, fast || /motorway/.test(kind) || refs.some((r) => /^(I |A ?\d|M ?\d)/.test(r)), /trunk|primary/.test(kind)), rows = [...(refs.length ? [refs.join("  ")] : []), ...names]; 
        if (!panels.some((p) => p.rows.join() === rows.join())) panels.push({ rows, back: `#${bg}`, fore: `#${fg}`, a });
      }
      if (!panels.length) continue; panels.sort((p, r) => Math.abs(p.a) - Math.abs(r.a));
      // Where a road forks the two ways differ by a few degrees only: the arrows still part.
      const few = panels.map((p) => p.a), lo = Math.min(...few), hi = Math.max(...few); for (const p of panels) { const w = hi - lo > 6 && Math.abs(p.a) < 25 ? (p.a === hi && hi > 2 ? 30 : p.a === lo && lo < -2 ? -30 : p.a) : p.a; p.rows[0] = w > 25 ? `${p.rows[0]}  ${arrow(w)}` : `${arrow(w)}  ${p.rows[0]}`; }
      const off = half(kind) * (q.tags.subclass === "link" ? 0.6 : 1) + (fast ? 2.4 : 1.1), sx = x * size - dz * off * side, sz = z * size + dx * off * side;
      if (out.some((g) => Math.hypot(g.x - sx, g.z - sz) < 14)) continue;
      out.push({ x: sx, z: sz, heading: (Math.atan2(-dx, dz) * 180) / Math.PI, big: fast || q.tags.subclass === "link", panels: panels.slice(0, 3).map(({ rows, back: b, fore }) => ({ rows, back: b, fore })) });
    }
  }
  return out;
}
