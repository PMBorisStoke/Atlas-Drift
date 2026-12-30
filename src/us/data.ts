/**
 * Reads the whole world from public open data, one square of about two kilometres at a time:
 * Overture Maps for streets, buildings, places, water and street furniture; AWS Terrain Tiles for the ground's height;
 * aerials that governments give away for what covers the ground, and where there are none a map of tree heights. Runs in a worker.
 */
import { PHOTOS } from "./lands";

const SHELF = "https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/";
const FALLBACK = "tiles/2026-12-16.0/";
const HEIGHTS = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
const NAIP = "https://apps.geo.fpac.usda.gov/geo-imagery/rest/services/naip/conus_naip/ImageServer/exportImage";
const NAIP2 = "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage";
const PLAIN = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile";
/** Meta and WRI's map of tree heights, about a metre sharp, the world over (CC BY 4.0). */
const CROWNS = "https://data.source.coop/tge-labs/meta-chm-v2/chm";
export const EARTH = 40075016.685578488;

/** Keeps downloads on the device so that a place loads at once the second time. */
let shelf: Promise<Cache | null> | null = null;
const saved = () => (shelf ??= typeof caches === "undefined" ? Promise.resolve(null) : caches.open("atlas-us-1").catch(() => null));
let puts = 0;
async function kept(key: string, get: () => Promise<ArrayBuffer | null>): Promise<ArrayBuffer | null> {
  const box = await saved(), url = `https://atlas.invalid/${key}`;
  const hit = await box?.match(url).catch(() => undefined);
  if (hit) { const b = await hit.arrayBuffer(); return b.byteLength ? b : null; }
  const b = await get();
  if (box) {
    void box.put(url, new Response(b ?? new ArrayBuffer(0))).catch(() => {});
    if (++puts % 40 === 0) void box.keys().then((k) => { if (k.length > 1500) for (const q of k.slice(0, k.length - 1200)) void box.delete(q); });
  }
  return b;
}

async function pull(url: string, ms: number, range?: [number, number]): Promise<ArrayBuffer> {
  let last: unknown;
  for (let go = 0; go < 3; go++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: range ? { Range: `bytes=${range[0]}-${range[0] + range[1] - 1}` } : undefined });
      if (r.ok) return await r.arrayBuffer();
      last = new Error(`${r.status}`);
      if (r.status === 404 || r.status === 403) break;
    } catch (e) { last = e; }
    await new Promise((ok) => setTimeout(ok, 400 * (go + 1)));
  }
  throw last;
}

const gunzip = async (b: ArrayBuffer) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());

// --- PMTiles: one big file per theme, read a few kilobytes at a time ---------------------------------------------

interface Entry { id: number; run: number; len: number; off: number }
interface Archive { url: string; key: string; dir: Entry[]; leaf: number; data: number; max: number; leaves: Map<number, Promise<Entry[]>> }

class Reader {
  i = 0;
  constructor(readonly b: Uint8Array, readonly end = b.length) {}
  int(): number { let r = 0, s = 1, c: number; do { c = this.b[this.i++]; r += (c & 127) * s; s *= 128; } while (c > 127); return r; }
}

function directory(b: Uint8Array): Entry[] {
  const r = new Reader(b), n = r.int(), e: Entry[] = [];
  for (let i = 0, id = 0; i < n; i++) e.push({ id: (id += r.int()), run: 0, len: 0, off: 0 });
  for (const q of e) q.run = r.int();
  for (const q of e) q.len = r.int();
  e.forEach((q, i) => { const v = r.int(); q.off = v ? v - 1 : e[i - 1].off + e[i - 1].len; });
  return e;
}

let folder: Promise<string> | null = null;
/** The newest release on the shelf; the older ones are taken down after two months. */
const release = () => (folder ??= pull(`${SHELF}?list-type=2&delimiter=/&prefix=tiles/`, 6000)
  .then((b) => [...new TextDecoder().decode(b).matchAll(/<Prefix>(tiles\/\d[^<]+\/)<\/Prefix>/g)].map((m) => m[1]).sort().pop() ?? FALLBACK).catch(() => FALLBACK));

const archives = new Map<string, Promise<Archive>>();
function archive(theme: string): Promise<Archive> {
  let a = archives.get(theme);
  if (!a) archives.set(theme, a = (async () => {
    const at = await release(), url = `${SHELF}${at}${theme}.pmtiles`, key = `${at}${theme}`;
    const h = (await kept(`${key}/head`, () => pull(url, 9000, [0, 16384])))!, v = new DataView(h), u = (o: number) => Number(v.getBigUint64(o, true));
    return { url, key, dir: directory(await gunzip(h.slice(u(8), u(8) + u(16)))), leaf: u(40), data: u(56), max: v.getUint8(101), leaves: new Map() };
  })());
  a.catch(() => archives.delete(theme));
  return a;
}

/** Position of a tile along the Hilbert curve that orders the file. */
function curve(z: number, x: number, y: number): number {
  let a = 0, d = 0;
  for (let t = 0; t < z; t++) a += 4 ** t;
  for (let s = 2 ** (z - 1); s >= 1; s /= 2) {
    const rx = x & s ? 1 : 0, ry = y & s ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    x &= s - 1; y &= s - 1;
    if (!ry) { if (rx) { x = s - 1 - x; y = s - 1 - y; } [x, y] = [y, x]; }
  }
  return a + d;
}

export async function vector(theme: string, z: number, x: number, y: number): Promise<Layer[]> {
  const a = await archive(theme), id = curve(z, x, y);
  let dir = a.dir;
  for (let k = 0; k < 4; k++) {
    let lo = 0, hi = dir.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (dir[m].id <= id) lo = m; else hi = m - 1; }
    const e = dir[lo];
    if (!e || e.id > id) return [];
    if (e.run) {
      if (id >= e.id + e.run) return [];
      const b = await kept(`${a.key}/${z}/${x}/${y}`, () => pull(a.url, 25000, [a.data + e.off, e.len]));
      return b ? layers(await gunzip(b)) : [];
    }
    let leaf = a.leaves.get(e.off);
    if (!leaf) {
      a.leaves.set(e.off, leaf = kept(`${a.key}/leaf/${e.off}`, () => pull(a.url, 12000, [a.leaf + e.off, e.len])).then((b) => gunzip(b!)).then(directory));
      leaf.catch(() => a.leaves.delete(e.off));
    }
    dir = await leaf;
  }
  return [];
}
export const deepest = async (theme: string) => (await archive(theme)).max;

// --- Mapbox vector tiles ------------------------------------------------------------------------------------------

export type Tags = Record<string, string | number | boolean>;
/** 1 point, 2 line, 3 polygon. Rings and lines hold x, y pairs, 0 to 1 across the tile. */
export interface Feature { type: number; tags: Tags; parts: Float64Array[] }
export interface Layer { name: string; list: Feature[] }

const utf = new TextDecoder();
function layers(b: Uint8Array): Layer[] {
  const out: Layer[] = [], r = new Reader(b);
  while (r.i < b.length) {
    if (r.int() >> 3 !== 3) { const n = r.int(); r.i += n; continue; }
    const end = r.int() + r.i, keys: string[] = [], vals: (string | number | boolean)[] = [], spans: [number, number][] = [];
    let name = "", ext = 4096;
    while (r.i < end) {
      const w = r.int(), f = w >> 3;
      if (!(w & 7)) { const v = r.int(); if (f === 5) ext = v; continue; }
      const n = r.int(), s = r.i;
      if (f === 1) name = utf.decode(b.subarray(s, s + n));
      else if (f === 3) keys.push(utf.decode(b.subarray(s, s + n)));
      else if (f === 2) spans.push([s, s + n]);
      else if (f === 4) {
        const t = r.int() >> 3, v = new DataView(b.buffer, b.byteOffset);
        vals.push(t === 1 ? (() => { const g = r.int(); return utf.decode(b.subarray(r.i, r.i + g)); })() : t === 2 ? v.getFloat32(r.i, true) : t === 3 ? v.getFloat64(r.i, true) : t === 7 ? !!r.int() : t === 6 ? (() => { const g = r.int(); return g % 2 ? -(g + 1) / 2 : g / 2; })() : r.int());
      }
      r.i = s + n;
    }
    const list = spans.map(([s, e]): Feature => {
      const o: Feature = { type: 0, tags: {}, parts: [] };
      r.i = s;
      while (r.i < e) {
        const w = r.int(), f = w >> 3;
        if (!(w & 7)) { const v = r.int(); if (f === 3) o.type = v; continue; }
        const stop = r.int() + r.i;
        if (f === 2) while (r.i < stop) { const k = keys[r.int()], v = vals[r.int()]; if (k !== "sources") o.tags[k] = v; }
        else if (f === 4) {
          let x = 0, y = 0, cur: number[] = [];
          const flush = () => { if (cur.length) o.parts.push(Float64Array.from(cur)); cur = []; };
          while (r.i < stop) {
            const c = r.int(), op = c & 7, n = c >> 3;
            if (op === 7) continue;
            for (let k = 0; k < n; k++) {
              const a = r.int(), q = r.int();
              x += a % 2 ? -(a + 1) / 2 : a / 2; y += q % 2 ? -(q + 1) / 2 : q / 2;
              if (op === 1) flush();
              cur.push(x / ext, y / ext);
            }
          }
          flush();
        }
        r.i = stop;
      }
      return o;
    });
    r.i = end;
    out.push({ name, list });
  }
  return out;
}

// --- Pictures -----------------------------------------------------------------------------------------------------

async function pixels(b: ArrayBuffer, w?: number): Promise<ImageData> {
  const img = await createImageBitmap(new Blob([b]), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const c = new OffscreenCanvas(w ?? img.width, w ?? img.height), g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return g.getImageData(0, 0, c.width, c.height);
}

const heights = new Map<string, Promise<Float32Array>>();
/** One 256 by 256 square of ground heights in metres. */
export function ground(z: number, x: number, y: number): Promise<Float32Array> {
  const k = `${z}/${x}/${y}`;
  let p = heights.get(k);
  if (!p) {
    heights.set(k, p = kept(`dem/${k}`, () => pull(`${HEIGHTS}/${k}.png`, 12000)).then((b) => pixels(b!)).then(({ data: d }) => {
      const h = new Float32Array(65536);
      for (let i = 0; i < 65536; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
      return h;
    }));
    p.catch(() => heights.delete(k));
    if (heights.size > 60) heights.delete(heights.keys().next().value!);
  }
  return p;
}

/** The aerial over a square, in colour and with near infrared, where green leaves shine. */
export async function aerial(z: number, x: number, y: number, size: number, land: string): Promise<{ rgb: ImageData; nir: ImageData | null } | null> {
  if (land !== "US") {
    const from = PHOTOS[land];
    if (!from) return null;
    const [a, b] = await Promise.all([mosaic(`${land}/rgb`, from.rgb, z, x, y, 3, size), from.nir ? mosaic(`${land}/nir`, from.nir, z, x, y, 2, size) : null]);
    return a && { rgb: a, nir: b };
  }
  const s = EARTH / 2 ** z, w = -EARTH / 2 + x * s, n = EARTH / 2 - y * s;
  const q = `?bbox=${w},${n - s},${w + s},${n}&bboxSR=3857&imageSR=3857&size=${size},${size}&format=jpg&compressionQuality=60&f=image`;
  const get = (key: string, more: string) => kept(`naip/${key}/${z}/${x}/${y}/${size}`, () => pull(NAIP + q + more, 9000).then(jpeg).catch(() => pull(NAIP2 + q + more, 9000).then(jpeg)));
  const [a, b] = await Promise.all([get("rgb", ""), get("nir3", "&bandIds=3,3,3").catch(() => null)].map((p) => p.catch(() => null)));
  if (!a) return null;
  return { rgb: await pixels(a, size), nir: b ? await pixels(b, size) : null };
}
/** Many ready-made squares put together; null when a good part of them is missing or blank, as past a border. */
async function mosaic(key: string, url: string, z: number, x: number, y: number, deep: number, size: number): Promise<ImageData | null> {
  const b = await kept(`photo/${key}/${z}/${x}/${y}`, async () => {
    const n = 2 ** deep, c = new OffscreenCanvas(n * 256, n * 256), g = c.getContext("2d", { willReadFrequently: true })!;
    let got = 0;
    await Promise.all(Array.from({ length: n * n }, async (_, i) => {
      const u = i % n, v = (i / n) | 0;
      try {
        const img = await createImageBitmap(new Blob([await pull(url.replace("{z}", String(z + deep)).replace("{x}", String(x * n + u)).replace("{y}", String(y * n + v)), 9000)]), { colorSpaceConversion: "none" });
        g.drawImage(img, u * 256, v * 256, 256, 256); img.close(); got++;
      } catch { /* counted below */ }
    }));
    if (got < n * n * 0.8) return null;
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let blank = 0, all = 0;
    for (let i = 0; i < d.length; i += 4 * 997) { all++; if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250 || d[i] + d[i + 1] + d[i + 2] < 6) blank++; }
    return blank > all * 0.3 ? null : (await c.convertToBlob({ type: "image/jpeg", quality: 0.72 })).arrayBuffer();
  }).catch(() => null);
  return b && pixels(b, size);
}

/** One file of the tree map: where each of its blocks of 512 by 512 lies. */
const crowns = new Map<string, Promise<{ at: number[]; len: number[] }>>();
const quad = (z: number, x: number, y: number) => Array.from({ length: z }, (_, i) => ((x >> (z - 1 - i)) & 1) + 2 * ((y >> (z - 1 - i)) & 1)).join("");
/** Tree heights in metres over a zoom 14 square, 2048 points a side. Null where the map has nothing. */
export async function crown(x: number, y: number): Promise<Uint8Array | null> {
  const name = quad(10, x >> 4, y >> 4), url = `${CROWNS}/${name}.tif`;
  let f = crowns.get(name);
  if (!f) {
    crowns.set(name, f = (async () => {
      const b = await kept(`chm/${name}/head`, () => pull(url, 9000, [0, 98304]));
      if (!b) throw new Error("no trees here");
      const v = new DataView(b), big = v.getUint16(2, true) === 43, p0 = big ? Number(v.getBigUint64(8, true)) : v.getUint32(4, true), n = big ? Number(v.getBigUint64(p0, true)) : v.getUint16(p0, true), tag = new Map<number, [number, number, number]>();
      for (let i = 0, p = p0 + (big ? 8 : 2); i < n; i++, p += big ? 20 : 12) tag.set(v.getUint16(p, true), [v.getUint16(p + 2, true), big ? Number(v.getBigUint64(p + 4, true)) : v.getUint32(p + 4, true), big ? Number(v.getBigUint64(p + 12, true)) : v.getUint32(p + 8, true)]);
      const list = async (t: number) => {
        const [kind, count, at] = tag.get(t)!, w = kind === 16 ? 8 : kind === 4 ? 4 : 2, d = at + count * w <= b.byteLength ? new DataView(b, at) : new DataView((await kept(`chm/${name}/${t}`, () => pull(url, 9000, [at, count * w])))!);
        return Array.from({ length: count }, (_, i) => (w === 8 ? Number(d.getBigUint64(i * 8, true)) : w === 4 ? d.getUint32(i * 4, true) : d.getUint16(i * 2, true)));
      };
      if (tag.get(322)?.[2] !== 512 && (tag.get(322)?.[2] ?? 0) % 65536 !== 512) throw new Error("another kind of file");
      return { at: await list(324), len: await list(325) };
    })());
    f.catch(() => setTimeout(() => crowns.delete(name), 20000));
    if (crowns.size > 6) crowns.delete(crowns.keys().next().value!);
  }
  const { at, len } = await f, out = new Uint8Array(2048 * 2048), u0 = (x & 15) * 4, v0 = (y & 15) * 4;
  await Promise.all([0, 1, 2, 3].flatMap((v) => [0, 1, 2, 3].map(async (u) => {
    const k = (v0 + v) * 64 + u0 + u;
    if (!len[k]) return;
    const raw = await kept(`chm/${name}/${k}`, () => pull(url, 12000, [at[k], len[k]]));
    if (!raw) return;
    const d = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
    for (let j = 0; j < 512; j++) out.set(d.subarray(j * 512, j * 512 + 512), (v * 512 + j) * 2048 + u * 512);
  })));
  return out;
}
const jpeg = (b: ArrayBuffer) => { if (new Uint8Array(b)[0] !== 0xff) throw new Error("not a picture"); return b; };

/** Ready-made aerial squares, used for the far country only. Abroad a satellite picture of the whole world stands in, sharp to half a kilometre. */
export async function far(z: number, x: number, y: number, land = "US"): Promise<ImageData | null> {
  const from = PHOTOS[land]?.rgb;
  if (land === "US" || z < 9) return kept(`far/${z}/${x}/${y}`, () => pull(`${PLAIN}/${z}/${y}/${x}`, 9000)).then((b) => (b ? pixels(b, 256) : null)).catch(() => null);
  if (from) { const b = await kept(`far/${land}/${z}/${x}/${y}`, () => pull(from.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y)), 9000)).catch(() => null); if (b) return pixels(b, 256).catch(() => null); }
  const d = z - 8, n = 2 ** d, p = await far(8, x >> d, y >> d);
  if (!p) return null;
  const o = new ImageData(256, 256), s = p.data, X = ((x % n) * 256) / n - 0.5, Y = ((y % n) * 256) / n - 0.5;
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const u = Math.max(0, Math.min(254.999, X + (i + 0.5) / n)), v = Math.max(0, Math.min(254.999, Y + (j + 0.5) / n)), a = u | 0, b = v | 0, q = u - a, w = v - b, k = (b * 256 + a) * 4;
    for (let c = 0; c < 4; c++) o.data[(j * 256 + i) * 4 + c] = (s[k + c] * (1 - q) + s[k + 4 + c] * q) * (1 - w) + (s[k + 1024 + c] * (1 - q) + s[k + 1028 + c] * q) * w;
  }
  return o;
}
