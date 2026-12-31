/** Draws the squares of the map: land cover, water, parks and roads, shaded by the relief of the ground. */
import { english, ground, vector, type Feature, type Layer } from "../us/data";

const N0 = 512;
const COVER: Record<string, string> = { forest: "#7f9a68", grass: "#b9bf8b", shrub: "#c6bd90", crop: "#cfc794", barren: "#d8c7a3", snow: "#f2f4f3", moss: "#b4bd92", wetland: "#93aa87", mangrove: "#7f9f73", urban: "#cfc6b8" };
const WATER = "#6b9db9";
/** width in metres and colour, least important first */
const ROADS: [RegExp, number, string, number][] = [
  [/^(residential|unclassified|living_street)$/, 8, "#f4eee0", 12],
  [/^tertiary$/, 10, "#f8f1e2", 11],
  [/^secondary$/, 12, "#fbf3df", 10],
  [/^primary$/, 15, "#fae3ad", 9],
  [/^trunk$/, 18, "#f3cf86", 7],
  [/^motorway$/, 24, "#e2a552", 5],
];

/** Only the deepest squares say what kind each street is, so close up four of those are put together. */
async function streets(z: number, x: number, y: number): Promise<Layer[]> {
  if (z !== 13) return z < 9 ? [] : vector("transportation", z, x, y).catch(() => []);
  const four = await Promise.all([0, 1, 2, 3].map((q) => vector("transportation", 14, x * 2 + (q & 1), y * 2 + (q >> 1)).catch((): Layer[] => [])));
  return [{ name: "segment", list: four.flatMap((l, q) => (l.find((k) => k.name === "segment")?.list ?? []).map((f) => ({ ...f, parts: f.parts.map((p) => p.map((v, i) => (v + (i & 1 ? q >> 1 : q & 1)) / 2)) }))) }];
}

/** A street's name: where along it, which way it runs in degrees, how long the straight is in metres and how wide a view still shows it. */
export type Lane = [text: string, u: number, v: number, turn: number, length: number, up: number];
const RANK: Record<string, number> = { motorway: 14, trunk: 12, primary: 9, secondary: 6.5, tertiary: 4.6, residential: 2.7, unclassified: 2.7, living_street: 2.2, pedestrian: 2.2 };
function lanes(list: Feature[], wide: number, least: number): Lane[] {
  // Streets come in short pieces, from crossing to crossing: those that carry on from one another are put together first.
  interface Run { u: number; v: number; c: number; s: number; lo: number; hi: number; up: number }
  const runs = new Map<string, Run[]>(), best = new Map<string, Lane>(), cut = (v: number) => Math.max(0, Math.min(1, v)), near = 16 / wide;
  for (const f of list) if (f.type === 2) {
    const up = RANK[String(f.tags.class)], text = f.tags["@name"] ? english(f.tags) : ""; if (!up || !text || up < least) continue;
    for (const p of f.parts) for (let i = 0; i + 2 < p.length;) {
      let k = i + 2; const a0 = Math.atan2(p[i + 3] - p[i + 1], p[i + 2] - p[i]);
      while (k + 2 < p.length && Math.abs(Math.sin(Math.atan2(p[k + 3] - p[k + 1], p[k + 2] - p[k]) - a0)) < 0.16) k += 2;
      const x0 = cut(p[i]), y0 = cut(p[i + 1]), x1 = cut(p[k]), y1 = cut(p[k + 1]), l = Math.hypot(x1 - x0, y1 - y0); i = k; if (l < 1e-4 || (x0 + x1) % 2 === 0 && x0 === x1 || (y0 + y1) % 2 === 0 && y0 === y1) continue;
      let set = runs.get(text); if (!set) runs.set(text, set = []);
      const c = (x1 - x0) / l, s = (y1 - y0) / l, at = (r: Run, x: number, y: number) => [(x - r.u) * r.c + (y - r.v) * r.s, (y - r.v) * r.c - (x - r.u) * r.s];
      const r = set.find((r) => { if (Math.abs(r.c * s - r.s * c) > 0.09) return false; const [p0, q0] = at(r, x0, y0), [p1, q1] = at(r, x1, y1); return Math.abs(q0) < near && Math.abs(q1) < near && Math.min(p0, p1) < r.hi + near * 2 && Math.max(p0, p1) > r.lo - near * 2; });
      if (r) { const t0 = at(r, x0, y0)[0], t1 = at(r, x1, y1)[0]; r.lo = Math.min(r.lo, t0, t1); r.hi = Math.max(r.hi, t0, t1); r.up = Math.max(r.up, up); } else set.push({ u: x0, v: y0, c, s, lo: 0, hi: l, up });
    }
  }
  for (const [text, set] of runs) for (const r of set) {
    const len = (r.hi - r.lo) * wide, had = best.get(text), m = (r.lo + r.hi) / 2; if (had && had[4] >= len) continue;
    let t = (Math.atan2(r.s, r.c) * 180) / Math.PI; if (t > 90) t -= 180; if (t < -90) t += 180;
    best.set(text, [text, r.u + r.c * m, r.v + r.s * m, t, len, r.up]);
  }
  return [...best.values()].sort((a, b) => b[5] - a[5] || b[4] - a[4]);
}
/** The part of a wider square that a smaller one covers. */
const part = (list: Feature[], k: number, x: number, y: number): Feature[] => list.map((f) => ({ ...f, parts: f.parts.map((p) => p.map((v, i) => v * k - ((i & 1 ? y : x) % k))) }));

/** Close to the ground: every street, path and building. */
async function near(z: number, x: number, y: number): Promise<{ got: ImageBitmap; names: Lane[] }> {
  const N = 1024;
  const c = new OffscreenCanvas(N, N), g = c.getContext("2d")!, wide = (40075016 * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z))))) / 2 ** z, px = N / wide;
  const [base, roads, homes, relief] = await Promise.all([vector("base", 13, x >> 2, y >> 2), vector("transportation", 14, x >> 1, y >> 1), vector("buildings", 14, x >> 1, y >> 1).catch((): Layer[] => []), relieved(13, x >> 2, y >> 2).catch(() => null)]);
  const of = (l: Layer[], n: string, k: number) => part(l.find((q) => q.name === n)?.list ?? [], k, x, y), segs = of(roads, "segment", 2), fill = (f: Feature) => { g.beginPath(); for (const p of f.parts) { for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(p[i] * N, p[i + 1] * N); else g.moveTo(p[0] * N, p[1] * N); g.closePath(); } g.fill("evenodd"); };
  g.fillStyle = "#d3cdb4"; g.fillRect(0, 0, N, N);
  for (const f of of(base, "land_cover", 4).sort((a, b) => Number(a.tags["cartography:sort_key"] ?? 0) - Number(b.tags["cartography:sort_key"] ?? 0))) { const k = COVER[String(f.tags.subtype)]; if (k && f.type === 3) { g.fillStyle = k; fill(f); } }
  for (const f of of(base, "land_use", 4)) if (f.type === 3 && /^(park|recreation|golf|cemetery|pedestrian)$/.test(String(f.tags.subtype))) { g.fillStyle = "#a3b97c"; fill(f); }
  if (relief) { const o = new OffscreenCanvas(256, 256), k = 64; o.getContext("2d")!.putImageData(relief, 0, 0); g.globalAlpha = 0.6; g.imageSmoothingQuality = "high"; g.drawImage(o, (x & 3) * k, (y & 3) * k, k, k, 0, 0, N, N); g.globalAlpha = 1; }
  g.fillStyle = g.strokeStyle = WATER; g.lineCap = g.lineJoin = "round";
  for (const f of of(base, "water", 4)) if (f.type === 3) fill(f); else if (f.type === 2 && /^(river|canal|stream)$/.test(String(f.tags.subtype))) { g.lineWidth = 3; line(g, f, N); }
  g.strokeStyle = "rgb(150 128 92 / .55)"; g.lineWidth = Math.max(1.2, 1.6 * px); g.setLineDash([5, 4]);
  for (const f of segs) if (f.type === 2 && /^(footway|path|track|steps|pedestrian|bridleway)$/.test(String(f.tags.class)) && !/sidewalk|crosswalk/.test(String(f.tags.subclass))) line(g, f, N);
  g.setLineDash([]); g.strokeStyle = "#ece5d3"; g.lineWidth = Math.max(1.4, 3.5 * px); for (const f of segs) if (f.type === 2 && f.tags.class === "service") line(g, f, N);
  const plain = ROADS.map(([w, m, col]) => [segs.filter((f) => f.type === 2 && w.test(String(f.tags.class))), Math.max(2.5, m * px * 1.15), col] as const);
  g.strokeStyle = "rgb(128 108 76 / .6)"; for (const [set, w] of plain) { g.lineWidth = w + 2.4; for (const f of set) line(g, f, N); }
  for (const [set, w, col] of plain) { g.strokeStyle = col; g.lineWidth = w; for (const f of set) line(g, f, N); }
  g.fillStyle = "#b9a98d"; for (const f of of(homes, "building", 2)) if (f.type === 3) fill(f);
  return { got: c.transferToImageBitmap(), names: lanes(segs, wide, 0) };
}

async function draw(z: number, x: number, y: number): Promise<{ got: ImageBitmap; names: Lane[] }> {
  if (z > 13) return near(z, x, y);
  const N = N0;
  const c = new OffscreenCanvas(N, N), g = c.getContext("2d", { willReadFrequently: true })!;
  const [base, roads, relief] = await Promise.all([vector("base", Math.min(z, 13), x, y), streets(z, x, y), relieved(z, x, y).catch(() => null)]);
  const of = (n: string) => base.find((l) => l.name === n)?.list ?? [];
  const fill = (f: Feature) => { g.beginPath(); for (const p of f.parts) { for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(p[i] * N, p[i + 1] * N); else g.moveTo(p[0] * N, p[1] * N); g.closePath(); } g.fill("evenodd"); };
  const cover = of("land_cover");
  g.fillStyle = cover.length ? "#c9c39a" : WATER; g.fillRect(0, 0, N, N);
  for (const f of of("land")) if (f.type === 3) { const s = String(f.tags.subtype ?? ""), k = String(f.tags.class ?? ""); if (s && s !== "land") continue; void k; g.fillStyle = "#c9c39a"; fill(f); }
  for (const f of [...cover].sort((a, b) => Number(a.tags["cartography:sort_key"] ?? 0) - Number(b.tags["cartography:sort_key"] ?? 0))) { const k = COVER[String(f.tags.subtype)]; if (k && f.type === 3) { g.fillStyle = k; fill(f); } }
  if (z > 10) for (const f of of("land_use")) if (f.type === 3 && /^(park|recreation|golf|cemetery|pedestrian)$/.test(String(f.tags.subtype))) { g.fillStyle = "#a3b97c"; fill(f); }
  if (relief) shade(g, relief);
  g.fillStyle = g.strokeStyle = WATER;
  for (const f of of("water")) {
    if (/swimming|wastewater|fountain/.test(String(f.tags.class))) continue;
    if (f.type === 3) fill(f);
    else if (f.type === 2 && /^(river|canal)$/.test(String(f.tags.subtype))) { g.lineWidth = z < 10 ? 1 : 1.6; line(g, f, N); }
  }
  const px = N / (40075016 * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z)))) / 2 ** z), segs = roads.find((l) => l.name === "segment")?.list ?? [];
  g.lineCap = g.lineJoin = "round";
  // Below the deepest squares most streets come without their kind; they are drawn as one fine web.
  g.strokeStyle = z > 10 ? "rgb(250 243 228 / .8)" : "rgb(250 243 228 / .4)"; g.lineWidth = z > 10 ? 1.1 : 0.7;
  if (z > 8 && z < 13) for (const f of segs) if (f.type === 2) line(g, f, N);
  for (const [what, wide, colour, from] of ROADS) {
    if (z < 13 || z < from) continue;
    const w = Math.max(wide * px, z < 9 ? 1.1 : 1.3), set = segs.filter((f) => f.type === 2 && what.test(String(f.tags.class)));
    if (w > 1.6 && from < 11) { g.strokeStyle = "rgb(120 98 62 / .45)"; g.lineWidth = w + 1.6; for (const f of set) line(g, f, N); }
    g.strokeStyle = colour; g.lineWidth = w;
    for (const f of set) line(g, f, N);
  }
  return { got: c.transferToImageBitmap(), names: z === 13 ? lanes(segs, N / px, 6) : [] };
}
function line(g: OffscreenCanvasRenderingContext2D, f: Feature, N: number): void {
  g.beginPath();
  for (const p of f.parts) for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(p[i] * N, p[i + 1] * N); else g.moveTo(p[0] * N, p[1] * N);
  g.stroke();
}
async function relieved(z: number, x: number, y: number): Promise<ImageData> {
  const h = await ground(z, x, y), W = 256, o = new ImageData(W, W), step = (40075016 * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z))))) / 2 ** z / W, k = z < 8 ? 7 : z < 10 ? 4 : z < 12 ? 2.4 : 1.7;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const a = Math.max(0, h[j * W + Math.max(0, i - 1)]), b = Math.max(0, h[j * W + Math.min(W - 1, i + 1)]), c = Math.max(0, h[Math.max(0, j - 1) * W + i]), d = Math.max(0, h[Math.min(W - 1, j + 1) * W + i]);
    const wx = i && i < W - 1 ? 2 : 1, wy = j && j < W - 1 ? 2 : 1, sx = ((b - a) / (wx * step)) * k, sy = ((d - c) / (wy * step)) * k, l = (0.72 + sx * 0.42 + sy * 0.42) / Math.hypot(1, sx, sy), e = l - 0.72, q = (j * W + i) * 4;
    if (e < 0) { o.data[q] = 52; o.data[q + 1] = 48; o.data[q + 2] = 74; o.data[q + 3] = Math.min(190, -e * 330); } else { o.data[q] = 255; o.data[q + 1] = 248; o.data[q + 2] = 226; o.data[q + 3] = Math.min(150, e * 420); }
  }
  return o;
}
function shade(g: OffscreenCanvasRenderingContext2D, d: ImageData): void {
  const c = new OffscreenCanvas(256, 256); c.getContext("2d")!.putImageData(d, 0, 0);
  g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, N0, N0);
}

self.onmessage = (e: MessageEvent<{ id: number; z: number; x: number; y: number }>) => {
  const { id, z, x, y } = e.data;
  draw(z, x, y).then(({ got, names }) => (self as unknown as Worker).postMessage({ id, got, names }, [got]), (error) => self.postMessage({ id, error: String(error) }));
};
