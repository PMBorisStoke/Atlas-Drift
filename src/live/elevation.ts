/** AWS Terrain Tiles (Terrarium) sampled onto a local height grid. */

const TILE = 256;
const SRC = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";

export async function fetchElevation(
  lat0: number, lon0: number,
  x0: number, z0: number, x1: number, z1: number, step: number,
  toLl: (x: number, z: number) => [number, number],
  onTile?: (done: number, total: number) => void,
): Promise<{ h: Float32Array; cols: number; rows: number; base: number }> {
  const cols = Math.round((x1 - x0) / step) + 1;
  const rows = Math.round((z1 - z0) / step) + 1;
  const z = 14;
  const corners = [toLl(x0, z0), toLl(x1, z0), toLl(x0, z1), toLl(x1, z1)];
  let west = 180, east = -180, south = 90, north = -90;
  for (const [lat, lon] of corners) { west = Math.min(west, lon); east = Math.max(east, lon); south = Math.min(south, lat); north = Math.max(north, lat); }
  const [tx0, ty0] = tileXY(west, north, z);
  const [tx1, ty1] = tileXY(east, south, z);
  const tiles = new Map<string, Float32Array>();
  const jobs: Promise<void>[] = [];
  const total = (tx1 - tx0 + 1) * (ty1 - ty0 + 1);
  let done = 0;
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    jobs.push(loadTile(z, tx, ty).then((data) => { tiles.set(`${tx},${ty}`, data); onTile?.(++done, total); }));
  }
  await Promise.all(jobs);

  const h = new Float32Array(cols * rows);
  let sum = 0, n = 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const [lat, lon] = toLl(x0 + i * step, z0 + j * step);
    const v = sample(tiles, lon, lat, z);
    h[j * cols + i] = v;
    if (Number.isFinite(v)) { sum += v; n++; }
  }
  const base = n ? sum / n : 0;
  for (let i = 0; i < h.length; i++) h[i] = (Number.isFinite(h[i]) ? h[i] : base) - base;
  void lat0; void lon0;
  return { h, cols, rows, base };
}

function tileXY(lon: number, lat: number, z: number): [number, number] {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const s = Math.sin((lat * Math.PI) / 180);
  const y = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n);
  return [x, y];
}

async function loadTile(z: number, x: number, y: number): Promise<Float32Array> {
  const r = await fetch(`${SRC}/${z}/${x}/${y}.png`);
  if (!r.ok) throw new Error(`elevation tile ${z}/${x}/${y} (${r.status})`);
  const bmp = await createImageBitmap(await r.blob());
  const c = document.createElement("canvas");
  c.width = TILE; c.height = TILE;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(bmp, 0, 0);
  const px = ctx.getImageData(0, 0, TILE, TILE).data;
  const out = new Float32Array(TILE * TILE);
  for (let i = 0; i < out.length; i++) {
    const R = px[i * 4], G = px[i * 4 + 1], B = px[i * 4 + 2];
    out[i] = R * 256 + G + B / 256 - 32768;
  }
  return out;
}

function sample(tiles: Map<string, Float32Array>, lon: number, lat: number, z: number): number {
  const n = 2 ** z;
  const fx = ((lon + 180) / 360) * n;
  const s = Math.sin((lat * Math.PI) / 180);
  const fy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
  const tx = Math.floor(fx), ty = Math.floor(fy);
  const data = tiles.get(`${tx},${ty}`);
  if (!data) return NaN;
  const u = (fx - tx) * (TILE - 1), v = (fy - ty) * (TILE - 1);
  const i = Math.min(TILE - 2, Math.floor(u)), j = Math.min(TILE - 2, Math.floor(v));
  const p = u - i, q = v - j;
  const a = data[j * TILE + i], b = data[j * TILE + i + 1], c = data[(j + 1) * TILE + i], d = data[(j + 1) * TILE + i + 1];
  return (a * (1 - p) + b * p) * (1 - q) + (c * (1 - p) + d * p) * q;
}
