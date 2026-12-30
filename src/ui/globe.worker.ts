/** Draws the squares of the map: land cover, water, parks and roads, shaded by the relief of the ground. */
import { ground, vector, type Feature, type Layer } from "../us/data";

const N = 512;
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

async function draw(z: number, x: number, y: number): Promise<ImageBitmap> {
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
    else if (f.type === 2 && /^(river|canal)$/.test(String(f.tags.subtype))) { g.lineWidth = z < 10 ? 1 : 1.6; line(g, f); }
  }
  const px = N / (40075016 * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z)))) / 2 ** z), segs = roads.find((l) => l.name === "segment")?.list ?? [];
  g.lineCap = g.lineJoin = "round";
  // Below the deepest squares most streets come without their kind; they are drawn as one fine web.
  g.strokeStyle = z > 10 ? "rgb(250 243 228 / .8)" : "rgb(250 243 228 / .4)"; g.lineWidth = z > 10 ? 1.1 : 0.7;
  if (z > 8 && z < 13) for (const f of segs) if (f.type === 2) line(g, f);
  for (const [what, wide, colour, from] of ROADS) {
    if (z < 13 || z < from) continue;
    const w = Math.max(wide * px, z < 9 ? 1.1 : 1.3), set = segs.filter((f) => f.type === 2 && what.test(String(f.tags.class)));
    if (w > 1.6 && from < 11) { g.strokeStyle = "rgb(120 98 62 / .45)"; g.lineWidth = w + 1.6; for (const f of set) line(g, f); }
    g.strokeStyle = colour; g.lineWidth = w;
    for (const f of set) line(g, f);
  }
  return c.transferToImageBitmap();
}
function line(g: OffscreenCanvasRenderingContext2D, f: Feature): void {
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
  g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, N, N);
}

self.onmessage = (e: MessageEvent<{ id: number; z: number; x: number; y: number }>) => {
  const { id, z, x, y } = e.data;
  draw(z, x, y).then((got) => (self as unknown as Worker).postMessage({ id, got }, [got]), (error) => self.postMessage({ id, error: String(error) }));
};
