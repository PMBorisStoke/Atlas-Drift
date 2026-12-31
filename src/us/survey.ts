import wasm from "laz-perf/lib/web/laz-perf.wasm?url";
import { EARTH } from "./data";

/**
 * Heights and shapes of roofs in the United States, from the laser surveys of the U.S. Geological Survey (public domain).
 * They lie on Amazon as trees of small files, coarse to fine; one or two levels hold about a point for every square metre or two,
 * which is enough to tell a hip from a gable and one storey from two.
 */
const SHELF = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/";
/** Wanted points per square metre, and the most to download for one piece of about 500 metres. */
const DENSE = 0.28, HEAVY = 2e6;

type Row = [string, number, number, number, number, number];
interface Index { surveys: Row[]; cells: Map<number, number[]> }
let index: Promise<Index> | null = null;
const listed = () => (index ??= fetch(new URL(/* @vite-ignore */ `${import.meta.env.BASE_URL}data/survey.json`, self.location.href.replace(/assets\/[^/]*$/, ""))).then((r) => r.json()).then((j: { surveys: Row[]; cells: number[][] }) => {
  const cells = new Map<number, number[]>();
  for (const c of j.cells) { const k = c.indexOf(-1), who = c.slice(0, k); let at = 0; for (let i = k + 1; i < c.length; i++) cells.set((at += c[i]), who); }
  return { surveys: j.surveys, cells };
}).catch((e) => { index = null; throw e; }));

interface Laz { _malloc(n: number): number; _free(p: number): void; HEAPU8: Uint8Array; LASZip: new () => { delete(): void; open(p: number, n: number): void; getPoint(p: number): void; getCount(): number; getPointLength(): number; getPointFormat(): number } }
let codec: Promise<Laz> | null = null;
const laz = () => (codec ??= import("laz-perf/lib/web/laz-perf.js").then((m) => (m.default as (o: object) => Promise<Laz>)({ locateFile: () => wasm })));

const pages = new Map<string, Promise<Record<string, number>>>();
function page(name: string, key: string): Promise<Record<string, number>> {
  const u = `${name}/ept-hierarchy/${key}.json`;
  let p = pages.get(u);
  if (!p) pages.set(u, (p = fetch(SHELF + u, { signal: AbortSignal.timeout(12000) }).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json(); }).catch((e) => { pages.delete(u); throw e; })));
  return p;
}

/** x and y in web Mercator metres, z in metres above the sea; kind 1 for ground, 2 for a roof, 0 for not told. */
interface Cloud { n: number; x: Float64Array; y: Float64Array; z: Float32Array; kind: Uint8Array }
const nodes = new Map<string, Promise<Cloud>>();
function node(name: string, key: string): Promise<Cloud> {
  const u = `${name}/ept-data/${key}.laz`;
  let p = nodes.get(u);
  if (p) { nodes.delete(u); nodes.set(u, p); return p; }
  p = fetch(SHELF + u, { signal: AbortSignal.timeout(25000) }).then(async (r) => { if (!r.ok) throw new Error(`${r.status}`); return unpack(await laz(), new Uint8Array(await r.arrayBuffer())); });
  p.catch(() => nodes.delete(u));
  nodes.set(u, p);
  for (const k of nodes.keys()) { if (nodes.size <= 36) break; nodes.delete(k); }
  return p;
}

function unpack(L: Laz, file: Uint8Array): Cloud {
  const v = new DataView(file.buffer, file.byteOffset), [sx, sy, sz, ox, oy, oz] = [131, 139, 147, 155, 163, 171].map((o) => v.getFloat64(o, true));
  const src = L._malloc(file.length), zip = new L.LASZip();
  let dst = 0;
  try {
    L.HEAPU8.set(file, src);
    zip.open(src, file.length);
    const n = zip.getCount(), form = zip.getPointFormat(), c: Cloud = { n: 0, x: new Float64Array(n), y: new Float64Array(n), z: new Float32Array(n), kind: new Uint8Array(n) };
    dst = L._malloc(zip.getPointLength());
    for (let i = 0; i < n; i++) {
      zip.getPoint(dst);
      const H = L.HEAPU8, b = H[dst + 14], last = form < 6 ? (b & 7) >= ((b >> 3) & 7) : (b & 15) >= (b >> 4), k = form < 6 ? H[dst + 15] & 31 : H[dst + 16];
      // Plants, noise, water, wires and bridges are of no use; nor is what the beam met on its way to something lower.
      if (!last || (k > 2 && k !== 6 && k !== 8 && k !== 12 && k !== 10)) continue;
      const int = (o: number) => H[dst + o] | (H[dst + o + 1] << 8) | (H[dst + o + 2] << 16) | (H[dst + o + 3] << 24);
      c.x[c.n] = int(0) * sx + ox; c.y[c.n] = int(4) * sy + oy; c.z[c.n] = int(8) * sz + oz; c.kind[c.n++] = k === 2 || k === 8 ? 1 : k === 6 ? 2 : 0;
    }
    return c;
  } finally { zip.delete(); L._free(src); if (dst) L._free(dst); }
}

/** Points over one piece, in metres from its north-west corner. */
export interface Points { name: string; year: number; bytes: number; x: Float32Array; z: Float32Array; y: Float32Array; kind: Uint8Array; grid: Map<number, number[]>; /** how far the points were moved to match the outlines */ dx?: number; dz?: number }
const CELL = 8, spot = (x: number, z: number) => (Math.floor(x / CELL) + 8) * 1024 + Math.floor(z / CELL) + 8;

/** Fetches what tells where the points of a place lie, before the buildings are known. */
export async function scout(d: number, x: number, y: number): Promise<void> {
  const s = 2 ** (d - 10), book = await listed(), who = book.cells.get(Math.floor(y / s) * 1024 + Math.floor(x / s));
  await Promise.all([laz(), who && page(book.surveys[who[0]][0], "0-0-0-0")]);
}

/** The survey of the buildings on the piece of map `x`, `y` at depth `d`, or null where there is none. */
export async function survey(d: number, x: number, y: number, size: number, rings: ArrayLike<number>[]): Promise<Points | null> {
  const book = await listed(), n = 2 ** d, s = 2 ** (d - 10), who = book.cells.get(Math.floor(y / s) * 1024 + Math.floor(x / s));
  if (!who) return null;
  const step = EARTH / n, west = x * step - EARTH / 2, north = EARTH / 2 - y * step, k = size / step, rim = 3 / k;
  const plots = rings.map((r) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); } return [west + x0 / k - rim, west + x1 / k + rim, north - z1 / k - rim, north - z0 / k + rim]; });
  if (!plots.length) return null;
  for (const w of who) {
    const [name, bx, by, wide, span, year] = book.surveys[w];
    const over = (q: string) => { const [e, i, j] = q.split("-").map(Number), c = wide / 2 ** e, a = bx + i * c, b = by + j * c; return plots.some((p) => a < p[1] && a + c > p[0] && b < p[3] && b + c > p[2]); };
    const found: [number, string, number][] = [];
    const walk = async (at: string): Promise<void> => { const p = await page(name, at), more: Promise<void>[] = []; for (const q in p) if (over(q)) { if (p[q] < 0) { if (q !== at) more.push(walk(q)); } else if (p[q]) found.push([+q.slice(0, q.indexOf("-")), q, p[q]]); } await Promise.all(more); };
    await walk("0-0-0-0");
    // Coarse levels hold few points for many bytes. Go down from where points lie some five metres apart until there are enough.
    const take: string[] = [];
    let dense = 0, bytes = 0;
    for (let e = 0; e < 24 && dense < DENSE; e++) {
      const gap = ((wide / 2 ** e) * k) / span; if (gap > 3.2) continue;
      const here = found.filter((q) => q[0] === e); if (!here.length) break;
      const pts = here.reduce((a, q) => a + q[2], 0), cost = pts * (gap > 3 ? 9 : gap > 1.6 ? 7.5 : gap > 0.9 ? 6 : 4.6);
      if (take.length && bytes + cost > HEAVY && dense > 0.25) break;
      take.push(...here.map((q) => q[1])); bytes += cost;
      dense += pts / (here.length * ((wide / 2 ** e) * k) ** 2);
    }
    if (dense < 0.2) continue;
    const got = await Promise.all(take.map((q) => node(name, q)));
    const px: number[] = [], pz: number[] = [], py: number[] = [], kind: number[] = [], grid = new Map<number, number[]>();
    for (const c of got) for (let i = 0; i < c.n; i++) {
      const a = (c.x[i] - west) * k, b = (north - c.y[i]) * k;
      if (a < -60 || b < -60 || a > size + 60 || b > size + 60) continue;
      const g = spot(a, b), l = grid.get(g); if (l) l.push(px.length); else grid.set(g, [px.length]);
      px.push(a); pz.push(b); py.push(c.z[i]); kind.push(c.kind[i]);
    }
    if (px.length < 60) continue;
    return { name, year, bytes, x: Float32Array.from(px), z: Float32Array.from(pz), y: Float32Array.from(py), kind: Uint8Array.from(kind), grid };
  }
  return null;
}

/**
 * National surveys of heights that hand out any rectangle as a picture of heights: with all that stands on the ground, and the bare ground.
 * The ground may instead be given as the height of things above it. N is the picture's side, B its west, south, east and north in web Mercator.
 */
const GRIDS: Record<string, { top: string; bare?: string; tall?: string }> = (() => {
  const nl = (k: string) => `https://service.pdok.nl/rws/ahn/wcs/v1_0?SERVICE=WCS&VERSION=1.0.0&REQUEST=GetCoverage&COVERAGE=${k}_05m&CRS=EPSG:3857&BBOX=B&WIDTH=N&HEIGHT=N&FORMAT=image/tiff`;
  const fr = (k: string) => `https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=IGNF_LIDAR-HD_${k}_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93&STYLES=normal&CRS=EPSG:3857&BBOX=B&WIDTH=N&HEIGHT=N&FORMAT=image/geotiff`;
  const be = (k: string) => `https://geo.api.vlaanderen.be/DHMV/wcs?SERVICE=WCS&VERSION=1.0.0&REQUEST=GetCoverage&COVERAGE=DHMVII_${k}_1m&FORMAT=GeoTIFF&CRS=EPSG:3857&BBOX=B&WIDTH=N&HEIGHT=N&_=`;
  const ca = (k: string) => `https://datacube.services.geo.ca/wrapper/ogc/elevation-hrdem-mosaic?SERVICE=WCS&VERSION=1.1.1&REQUEST=GetCoverage&IDENTIFIER=${k}&FORMAT=image/geotiff&BOUNDINGBOX=B,urn:ogc:def:crs:EPSG::3857&GRIDBASECRS=urn:ogc:def:crs:EPSG::3857&GRIDOFFSETS=S,-S`;
  return { BE: { top: be("DSM"), bare: be("DTM") }, CA: { top: ca("dsm"), bare: ca("dtm") }, NL: { top: nl("dsm"), bare: nl("dtm") }, FR: { top: fr("MNS"), tall: fr("MNH") } };
})();
/** Whether roofs can be measured in a country, at least in part of it. */
export const surveyed = (country: string) => country === "US" || country === "CH" || country in GRIDS;

/** Reads a picture of heights: one band of 32-bit numbers in strips or tiles, plain or deflated. */
async function heights(url: string): Promise<{ w: number; h: number; v: Float32Array; bytes: number }> {
  const r = await fetch(url, { signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error(`${r.status}`);
  const buf = await r.arrayBuffer(), d = new DataView(buf), le = d.getUint16(0) === 0x4949, at = d.getUint32(4, le), tag = new Map<number, number[]>();
  if (d.getUint16(2, le) !== 42) throw new Error("not a picture of heights");
  for (let i = 0, n = d.getUint16(at, le); i < n; i++) {
    const o = at + 2 + i * 12, type = d.getUint16(o + 2, le), c = d.getUint32(o + 4, le), wide = type === 3 ? 2 : type === 4 ? 4 : 0; if (!wide) continue;
    const from = c * wide > 4 ? d.getUint32(o + 8, le) : o + 8; tag.set(d.getUint16(o, le), Array.from({ length: c }, (_, k) => (wide === 2 ? d.getUint16(from + k * 2, le) : d.getUint32(from + k * 4, le))));
  }
  const one = (k: number, or: number) => tag.get(k)?.[0] ?? or, w = one(256, 0), h = one(257, 0), zip = one(259, 1), guess = one(317, 1), tiled = tag.has(322), tw = tiled ? one(322, w) : w, th = tiled ? one(323, h) : Math.min(h, one(278, h));
  if (one(258, 0) !== 32 || ![1, 8, 32946].includes(zip) || ![1, 2, 3].includes(guess)) throw new Error("unknown kind of picture");
  const v = new Float32Array(w * h), from = tag.get(tiled ? 324 : 273)!, len = tag.get(tiled ? 325 : 279)!;
  await Promise.all(from.map(async (o, k) => {
    let b = new Uint8Array(buf, o, Math.min(len[k], buf.byteLength - o));
    if (zip !== 1) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
    const x0 = tiled ? (k % Math.ceil(w / tw)) * tw : 0, y0 = tiled ? Math.floor(k / Math.ceil(w / tw)) * th : k * th, row = new Uint8Array(tw * 4), q = new DataView(b.buffer, b.byteOffset), p = new DataView(row.buffer);
    for (let y = 0; y < th && y0 + y < h; y++) {
      const s = y * tw * 4; if (s + tw * 4 > b.length) break;
      if (guess === 3) { // bytes of all numbers sorted by weight, each less the one before
        let a = 0; const c = b.slice(s, s + tw * 4); for (let i = 0; i < c.length; i++) c[i] = a = (a + c[i]) & 255;
        for (let i = 0; i < tw; i++) for (let j = 0; j < 4; j++) row[i * 4 + j] = c[j * tw + i];
        for (let x = 0; x < tw && x0 + x < w; x++) v[(y0 + y) * w + x0 + x] = p.getFloat32(x * 4, false);
      } else { let a = 0; for (let x = 0; x < tw && x0 + x < w; x++) { let n = q.getInt32(s + x * 4, le); if (guess === 2) n = a = (a + n) | 0; p.setInt32(0, n); v[(y0 + y) * w + x0 + x] = p.getFloat32(0); } }
    }
  }));
  return { w, h, v, bytes: buf.byteLength };
}

/** Bern's own coordinates, by the national survey's short formulas, good to a metre. */
const lv95 = (lat: number, lon: number): [number, number] => {
  const p = (lat * 3600 - 169028.66) / 10000, l = (lon * 3600 - 26782.5) / 10000;
  return [2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l ** 3, 1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p ** 3];
};
/** Unpacks LZW as pictures of heights use it. */
function lzw(b: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size), from = new Int32Array(4097), len = new Int32Array(4097);
  let n = 258, wide = 9, bits = 0, have = 0, at = 0, prev = -1, o = 0;
  while (o < size) {
    while (have < wide && at < b.length) { bits = ((bits << 8) | b[at++]) & 0xffffff; have += 8; }
    if (have < wide) break;
    const c = (bits >> (have - wide)) & ((1 << wide) - 1); have -= wide;
    if (c === 257) break;
    if (c === 256) { n = 258; wide = 9; prev = -1; continue; }
    const start = o;
    if (c < 256) out[o++] = c;
    else { const f = c < n ? from[c] : prev, l = c < n ? len[c] : len[n]; for (let i = 0; i < l && o < size; i++) out[o++] = out[f + i]; }
    // Each new word is the one before with one more letter, which now follows it in what is written.
    if (prev >= 0 && n < 4096) { from[n] = prev; len[n] = start - prev + 1; n++; }
    prev = start; if (n < 4096) { from[n] = start; len[n] = o - start + 1; }
    wide = n >= 2047 ? 12 : n >= 1023 ? 11 : n >= 511 ? 10 : 9;
  }
  return out;
}
const sheets = new Map<string, Promise<string | null>>();
/** Switzerland's survey comes as sheets of a kilometre; only the tiles of the half-size picture that a square needs are read. The ground is our own, which is the same survey's. */
async function swiss(west: number, north: number, side: number, N: number, land: (c: number, j: number) => number): Promise<[{ v: Float32Array; bytes: number }, { v: Float32Array; bytes: number }]> {
  const v = new Float32Array(N * N).fill(-9999), bare = new Float32Array(N * N), want = new Map<string, number[]>(), E = new Float64Array(N * N), U = new Float64Array(N * N);
  for (let j = 0, i = 0; j < N; j++) for (let c = 0; c < N; c++, i++) {
    const lon = ((west + ((c + 0.5) * side) / N) / EARTH) * 360, lat = (Math.atan(Math.sinh(((north - ((j + 0.5) * side) / N) / EARTH) * 2 * Math.PI)) * 180) / Math.PI;
    [E[i], U[i]] = lv95(lat, lon); const k = `${Math.floor(E[i] / 1000)}-${Math.floor(U[i] / 1000)}`, l = want.get(k); if (l) l.push(i); else want.set(k, [i]);
    bare[i] = land(c, j);
  }
  let bytes = 0;
  const pull = async (u: string, a: number, n: number) => { const r = await fetch(u, { headers: { Range: `bytes=${a}-${a + n - 1}` }, signal: AbortSignal.timeout(20000) }); if (r.status !== 206) throw new Error(`${r.status}`); const b = await r.arrayBuffer(); bytes += b.byteLength; return b; };
  await Promise.all([...want].map(async ([k, list]) => {
    if (list.length < 60) return;
    let s = sheets.get(k);
    if (!s) {
      const i = list[list.length >> 1], lon = ((west + (((i % N) + 0.5) * side) / N) / EARTH) * 360, lat = (Math.atan(Math.sinh(((north - ((Math.floor(i / N) + 0.5) * side) / N) / EARTH) * 2 * Math.PI)) * 180) / Math.PI;
      sheets.set(k, s = fetch(`https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swisssurface3d-raster/items?bbox=${[lon - 1e-5, lat - 1e-5, lon + 1e-5, lat + 1e-5].map((q) => q.toFixed(6)).join()}`, { signal: AbortSignal.timeout(15000) }).then((r) => r.text()).then((t) => (t.match(/https:[^"]*_0\.5_2056_5728\.tif/g) ?? []).filter((u) => u.includes(`_${k}_`)).sort().pop() ?? null));
      s.catch(() => sheets.delete(k));
    }
    const url = await s; if (!url) return;
    const head = new DataView(await pull(url, 0, 4096)), le = head.getUint16(0) === 0x4949;
    let at = head.getUint32(4, le); at = head.getUint32(at + 2 + head.getUint16(at, le) * 12, le); // the second picture, a metre to a point
    const tag = new Map<number, number[]>();
    for (let q = 0, n = head.getUint16(at, le); q < n; q++) { const o = at + 2 + q * 12, type = head.getUint16(o + 2, le), c = head.getUint32(o + 4, le), wide = type === 3 ? 2 : type === 4 ? 4 : 0; if (!wide || c > 64) continue; const f = c * wide > 4 ? head.getUint32(o + 8, le) : o + 8; if (f + c * wide <= 4096) tag.set(head.getUint16(o, le), Array.from({ length: c }, (_, m) => (wide === 2 ? head.getUint16(f + m * 2, le) : head.getUint32(f + m * 4, le)))); }
    const w = tag.get(256)?.[0], tw = tag.get(322)?.[0], from = tag.get(324), len = tag.get(325);
    if (!w || !tw || !from || !len || tag.get(259)?.[0] !== 5 || (tag.get(317)?.[0] ?? 1) !== 1 || tag.get(258)?.[0] !== 32) throw new Error("unknown kind of picture");
    const res = 1000 / w, across = Math.ceil(w / tw), [e0, n0] = k.split("-").map(Number), by = new Map<number, number[]>();
    for (const i of list) { const x = Math.min(w - 1, Math.floor((E[i] - e0 * 1000) / res)), y = Math.min(w - 1, Math.floor(((n0 + 1) * 1000 - U[i]) / res)), t = Math.floor(y / tw) * across + Math.floor(x / tw), l = by.get(t); const o = (y % tw) * tw + (x % tw); if (l) l.push(i, o); else by.set(t, [i, o]); }
    await Promise.all([...by].map(async ([t, l]) => { const b = lzw(new Uint8Array(await pull(url, from[t], len[t])), tw * tw * 4), d = new DataView(b.buffer); for (let q = 0; q < l.length; q += 2) v[l[q]] = d.getFloat32(l[q + 1] * 4, le); }));
  }));
  // The two may differ by a constant; most open ground shows it.
  const bins = new Map<number, number>(); let most = 0, off = 0;
  for (let i = 0; i < v.length; i += 3) { const q = Math.round((v[i] - bare[i]) * 5); if (Math.abs(q) < 20) { const n = (bins.get(q) ?? 0) + 1; bins.set(q, n); if (n > most) { most = n; off = q / 5; } } }
  for (let i = 0; i < bare.length; i++) bare[i] += off;
  return [{ v, bytes }, { v: bare, bytes: 0 }];
}

/** The same as `survey`, from a national grid of heights. */
export async function gridded(country: string, d: number, x: number, y: number, size: number, rings: ArrayLike<number>[], land: (x: number, z: number) => number): Promise<Points | null> {
  const src = GRIDS[country] as (typeof GRIDS)[string] | undefined; if (!rings.length) return null;
  // Ten metres more on every side, for buildings across the edge.
  const step = EARTH / 2 ** d, more = (10 / size) * step, west = x * step - EARTH / 2 - more, north = EARTH / 2 - y * step + more, side = step + 2 * more, N = Math.round((size + 20) / 0.9);
  const url = (u: string) => u.replace("BOX=B", `BOX=${[west, north - side, west + side, north].map((v) => v.toFixed(2)).join()}`).replace("=N&", `=${N}&`).replace("=N&", `=${N}&`).replace("=S,-S", `=${side / (N - 1)},${-side / (N - 1)}`);
  const square = async (u: string) => { const p = await heights(url(u)); if (p.w === N && p.h === N) return p; const v = new Float32Array(N * N); for (let j = 0, i = 0; j < N; j++) for (let c = 0; c < N; c++, i++) v[i] = p.v[Math.floor(((j + 0.5) * p.h) / N) * p.w + Math.floor(((c + 0.5) * p.w) / N)]; return { ...p, v }; };
  const told = (v: number) => v > -500 && v < 9000;
  const [top, low] = src ? await Promise.all([square(src.top), square((src.bare ?? src.tall)!)]) : await swiss(west, north, side, N, (c, j) => land((c + 0.5) * ((size + 20) / N) - 10, (j + 0.5) * ((size + 20) / N) - 10));
  const near = new Uint8Array(N * N), k = (size + 20) / N;
  for (const r of rings) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); } for (let j = Math.max(0, Math.floor((z0 + 4) / k)); j <= Math.min(N - 1, (z1 + 16) / k); j++) near.fill(1, Math.max(j * N, j * N + Math.floor((x0 + 4) / k)), Math.max(j * N, Math.min(j * N + N, j * N + Math.ceil((x1 + 16) / k)))); }
  const px: number[] = [], pz: number[] = [], py: number[] = [], kind: number[] = [], grid = new Map<number, number[]>();
  for (let j = 0, i = 0; j < N; j++) for (let c = 0; c < N; c++, i++) {
    if (!near[i] || !told(top.v[i])) continue;
    const up = src?.tall ? low.v[i] : told(low.v[i]) ? top.v[i] - low.v[i] : 9, ground = Math.abs(up) < 0.4;
    if (up > -500 && up < 1.5 && !ground || ground && (c + j) % 2) continue; // cars, hedges and shrubs say nothing
    const a = (c + 0.5) * k - 10, b = (j + 0.5) * k - 10, g = spot(a, b), l = grid.get(g); if (l) l.push(px.length); else grid.set(g, [px.length]);
    px.push(a); pz.push(b); py.push(top.v[i]); kind.push(ground ? 1 : 0);
  }
  return px.length < 60 ? null : { name: country, year: 0, bytes: top.bytes + low.bytes, x: Float32Array.from(px), z: Float32Array.from(pz), y: Float32Array.from(py), kind: Uint8Array.from(kind), grid };
}

/** Outlines on the map were traced from aerials that lean or lie a metre or two off. Moves the points to where most roofs fill their outlines. */
export function align(s: Points, rings: ArrayLike<number>[], size: number): void {
  const W = Math.ceil(size) + 8, mask = new Uint8Array(W * W), hits: number[] = [], base = new Map<number, number>();
  for (const r of rings) {
    let z0 = 1e9, z1 = -1e9; for (let i = 1; i < r.length; i += 2) { z0 = Math.min(z0, r[i]); z1 = Math.max(z1, r[i]); }
    for (let j = Math.max(0, Math.ceil(z0 + 3.5)); j < Math.min(W, z1 + 4); j++) {
      const z = j - 3.5, cut: number[] = [];
      for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) if (r[i + 1] > z !== r[k + 1] > z) cut.push(((r[k] - r[i]) * (z - r[i + 1])) / (r[k + 1] - r[i + 1]) + r[i]);
      cut.sort((a, b) => a - b);
      for (let q = 0; q + 1 < cut.length; q += 2) mask.fill(1, Math.max(j * W, j * W + Math.ceil(cut[q] + 3.5)), Math.min(j * W + W, j * W + Math.ceil(cut[q + 1] + 3.5)));
    }
  }
  const cell = (x: number, z: number) => Math.floor(x / 24) * 1024 + Math.floor(z / 24), low = new Map<number, number[]>();
  for (let i = 0; i < s.x.length; i += 2) if (s.kind[i] === 1) { const k = cell(s.x[i], s.z[i]), l = low.get(k); if (l) l.push(s.y[i]); else low.set(k, [s.y[i]]); }
  for (const [k, l] of low) base.set(k, l.sort((a, b) => a - b)[l.length >> 1]);
  const step = Math.max(1, Math.floor(s.x.length / 50000));
  for (let i = 0; i < s.x.length; i += step) {
    if (s.x[i] < 4 || s.z[i] < 4 || s.x[i] > size - 4 || s.z[i] > size - 4) continue;
    const up = s.y[i] - (base.get(cell(s.x[i], s.z[i])) ?? 1e9);
    if (s.kind[i] === 1) hits.push(s.x[i], s.z[i], -1); else if (up > 2.4 && up < 60) hits.push(s.x[i], s.z[i], 1);
  }
  const score = (dx: number, dz: number) => { let n = 0; for (let i = 0; i < hits.length; i += 3) if (mask[Math.floor(hits[i + 1] + dz + 4) * W + Math.floor(hits[i] + dx + 4)]) n += hits[i + 2]; return n; };
  const still = score(0, 0);
  let best = still, bx = 0, bz = 0;
  for (const [r, by] of [[3, 1], [0.5, 0.5]]) { const cx = bx, cz = bz; for (let i = -r; i <= r; i += by) for (let j = -r; j <= r; j += by) { const n = score(cx + i, cz + j); if (n > best) { best = n; bx = cx + i; bz = cz + j; } } }
  if (best < still * 1.02 + 20) return;
  s.dx = bx; s.dz = bz;
  for (let i = 0; i < s.x.length; i++) { s.x[i] += bx; s.z[i] += bz; }
  s.grid.clear();
  for (let i = 0; i < s.x.length; i++) { const g = spot(s.x[i], s.z[i]), l = s.grid.get(g); if (l) l.push(i); else s.grid.set(g, [i]); }
}

/** A roof over a rectangle: the planes it is made of, as a·u + b·v + c from the rectangle's corner, and its height at the outline and at the ridge. `miss` is the usual distance of the points from it. */
export interface Roof { t: "flat" | "shed" | "gable" | "hip"; e: number; r: number; ax: 0 | 1; miss: number; /** share of the points that lie on it */ sure: number; n: number; planes: [number, number, number][] }
export type Hits = number[]; // x, z and height above sea of each point, in threes

/** Points on a building's roof, heights in the frame of the ground as drawn. Null where the survey saw no such building. */
export function above(s: Points, inside: (x: number, z: number) => boolean, box: [number, number, number, number], land: (x: number, z: number) => number): Hits | null {
  const [x0, z0, x1, z1] = box, off: number[] = [], raw: number[] = [];
  let bare = 0;
  for (let i = Math.floor((x0 - 10) / CELL); i <= (x1 + 10) / CELL; i++) for (let j = Math.floor((z0 - 10) / CELL); j <= (z1 + 10) / CELL; j++) for (const q of s.grid.get((i + 8) * 1024 + j + 8) ?? []) {
    const x = s.x[q], z = s.z[q], is = x > x0 && x < x1 && z > z0 && z < z1 && inside(x, z);
    if (s.kind[q] === 1) { if (is) bare++; else off.push(s.y[q] - land(x, z)); } else if (is) raw.push(x, z, s.y[q]);
  }
  if (off.length < 3 || raw.length < 18) return null;
  const base = off.sort((a, b) => a - b)[off.length >> 1];
  const out: Hits = [];
  for (let i = 0; i < raw.length; i += 3) { const y = raw[i + 2] - base; if (y - land(raw[i], raw[i + 1]) > 1.7) out.push(raw[i], raw[i + 1], y); }
  return out.length < 18 || bare > out.length / 3 * 1.2 ? null : out;
}

/** Fits height = c + k·f by the smallest usual error, so that a few leaves, chimneys or the yard below do not count. Tried from several beginnings: from all points, from the most common height, and from a few pairs. */
function line(f: number[], y: number[], level = false): [number, number, number, number] {
  const n = f.length, w = new Float64Array(n), out: [number, number, number, number] = [0, 0, 9, 0];
  const settle = () => {
    let c = 0, k = 0;
    for (let go = 0; go < 6; go++) {
      let s = 0, sf = 0, sy = 0, ff = 0, fy = 0;
      for (let i = 0; i < n; i++) { const q = w[i]; s += q; sf += q * f[i]; sy += q * y[i]; ff += q * f[i] * f[i]; fy += q * f[i] * y[i]; }
      const det = s * ff - sf * sf;
      k = !level && det > 1e-6 * s * s ? (s * fy - sf * sy) / det : 0; c = (sy - k * sf) / s;
      for (let i = 0; i < n; i++) { const d = Math.max(0.08, Math.abs(y[i] - c - k * f[i])); w[i] = 1 / (d * Math.sqrt(d)); }
    }
    let m = 0, on = 0;
    for (let i = 0; i < n; i++) { const d = Math.abs(y[i] - c - k * f[i]); m += d < 0.9 ? d : 0.9; if (d < 0.35) on++; }
    if (m / n < out[2]) { out[0] = c; out[1] = k; out[2] = m / n; out[3] = on / n; }
  };
  w.fill(1); settle();
  if (out[2] < 0.25) return out;
  const bins = new Map<number, number>(); let most = 0, at = 0;
  for (const v of y) { const b = Math.round(v * 2), q = (bins.get(b) ?? 0) + 1; bins.set(b, q); if (q > most) { most = q; at = b / 2; } }
  for (let i = 0; i < n; i++) w[i] = Math.abs(y[i] - at) < 0.8 ? 1 : 0.01; settle();
  if (!level) for (let t = 0; t < 4 && out[2] > 0.2; t++) {
    const a = (t * 7 + 1) % n, b = (a + (n >> 1) + t * 3) % n; if (Math.abs(f[a] - f[b]) < 1) continue;
    const k = (y[a] - y[b]) / (f[a] - f[b]); if (Math.abs(k) > 1.6) continue;
    for (let i = 0; i < n; i++) w[i] = Math.abs(y[i] - y[a] - k * (f[i] - f[a])) < 0.5 ? 1 : 0.01; settle();
  }
  return out;
}

/** Which of the plain kinds of roof lies closest to the points: level, leaning one way, gable either way, or hipped. u and v run along the rectangle's sides. */
export function fit(u: number[], v: number[], y: number[], w: number, d: number): Roof | null {
  if (u.length < 6) return null;
  const flat = line(u.map(() => 0), y, true), out: Roof = { t: "flat", e: flat[0], r: flat[0], ax: w >= d ? 0 : 1, miss: flat[2], sure: flat[3], n: u.length, planes: [[0, 0, flat[0]]] }, min = Math.min(w, d);
  if (min < 2.4 || u.length < 10) return out;
  let best = flat[2] - 0.05;
  const tryIt = (f: number[], bias: number, make: (c: number, k: number) => Partial<Roof>, low = 0.09) => {
    const [c, k, m, sure] = line(f, y);
    if (Math.abs(k) < low || k < 0 && low < 0.1 || Math.abs(k) > 1.9 || m * bias >= best || m > flat[2] * 0.72) return false;
    best = m * bias; Object.assign(out, make(c, k), { miss: m, sure }); return true;
  };
  for (const [t, len, ax] of [[v, d, 0], [u, w, 1]] as const) {
    const tilt = (k: number, c: number): [number, number, number] => (ax ? [k, 0, c] : [0, k, c]);
    // The ridge need not lie in the middle: outlines are often a metre off, and many roofs reach lower on one side.
    for (const at of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74]) {
      const r = at * len;
      tryIt(t.map((q) => -Math.abs(q - r)), (len <= (ax ? d : w) ? 1 : 1.08) * (at === 0.5 ? 1 : 1.06), (c, k) => ({ t: "gable", ax, r: c, e: c - k * Math.max(r, len - r), planes: [tilt(k, c - k * r), tilt(-k, c + k * r)] }));
    }
    tryIt(t, 1.15, (c, k) => ({ t: "shed", ax, e: Math.min(c, c + k * len), r: Math.max(c, c + k * len), planes: [tilt(k, c)] }), 0.12);
  }
  tryIt(u.map((_, i) => Math.min(u[i], w - u[i], v[i], d - v[i])), 1, (c, k) => ({ t: "hip", ax: w >= d ? 0 : 1, e: c, r: c + (k * min) / 2, planes: [[k, 0, c], [-k, 0, c + k * w], [0, k, c], [0, -k, c + k * d]] }));
  return out;
}
