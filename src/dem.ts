import { lngLatToTile, tileBounds } from "./geo";

export interface HeightField {
  west: number;
  south: number;
  east: number;
  north: number;
  cols: number;
  rows: number;
  data: Float32Array;
}

const TILE = 256;
const cache = new Map<string, Promise<ImageData>>();

function terrariumHeight(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

async function loadTile(z: number, x: number, y: number): Promise<ImageData> {
  const key = `${z}/${x}/${y}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = (async () => {
      const res = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`);
      if (!res.ok) throw new Error(`Elevation tile ${key} failed`);
      const blob = await res.blob();
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = TILE;
      canvas.height = TILE;
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(bmp, 0, 0);
      bmp.close();
      return ctx.getImageData(0, 0, TILE, TILE);
    })();
    cache.set(key, pending);
  }
  return pending;
}

export async function loadHeightField(lng: number, lat: number, radiusM = 900, zoom = 15): Promise<HeightField> {
  const dLat = radiusM / 111320;
  const dLng = radiusM / (111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const west = lng - dLng;
  const east = lng + dLng;
  const south = lat - dLat;
  const north = lat + dLat;
  const a = lngLatToTile(west, north, zoom);
  const b = lngLatToTile(east, south, zoom);
  const tiles: Array<{ x: number; y: number; img: ImageData; bounds: ReturnType<typeof tileBounds> }> = [];
  const jobs: Promise<void>[] = [];
  for (let x = a.x; x <= b.x; x++) {
    for (let y = a.y; y <= b.y; y++) {
      jobs.push(
        loadTile(zoom, x, y).then((img) => {
          tiles.push({ x, y, img, bounds: tileBounds(x, y, zoom) });
        }),
      );
    }
  }
  await Promise.all(jobs);

  const cols = 161;
  const rows = 161;
  const data = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row++) {
    const tLat = north + (south - north) * (row / (rows - 1));
    for (let col = 0; col < cols; col++) {
      const tLng = west + (east - west) * (col / (cols - 1));
      data[row * cols + col] = sampleTiles(tiles, tLng, tLat);
    }
  }
  return { west, south, east, north, cols, rows, data };
}

function sampleTiles(
  tiles: Array<{ img: ImageData; bounds: { west: number; south: number; east: number; north: number } }>,
  lng: number,
  lat: number,
): number {
  for (const tile of tiles) {
    const { west, south, east, north } = tile.bounds;
    if (lng < west || lng > east || lat < south || lat > north) continue;
    const u = ((lng - west) / (east - west)) * (TILE - 1);
    const v = ((north - lat) / (north - south)) * (TILE - 1);
    return bilinear(tile.img, u, v);
  }
  return 0;
}

function bilinear(img: ImageData, u: number, v: number): number {
  const x0 = Math.max(0, Math.min(TILE - 2, Math.floor(u)));
  const y0 = Math.max(0, Math.min(TILE - 2, Math.floor(v)));
  const tx = u - x0;
  const ty = v - y0;
  const h = (x: number, y: number) => {
    const i = (y * TILE + x) * 4;
    return terrariumHeight(img.data[i], img.data[i + 1], img.data[i + 2]);
  };
  const a = h(x0, y0);
  const b = h(x0 + 1, y0);
  const c = h(x0, y0 + 1);
  const d = h(x0 + 1, y0 + 1);
  return a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty;
}

export function sampleHeight(field: HeightField, lng: number, lat: number): number {
  const u = ((lng - field.west) / (field.east - field.west)) * (field.cols - 1);
  const v = ((field.north - lat) / (field.north - field.south)) * (field.rows - 1);
  const x0 = Math.max(0, Math.min(field.cols - 2, Math.floor(u)));
  const y0 = Math.max(0, Math.min(field.rows - 2, Math.floor(v)));
  const tx = Math.max(0, Math.min(1, u - x0));
  const ty = Math.max(0, Math.min(1, v - y0));
  const i = (x: number, y: number) => field.data[y * field.cols + x];
  const a = i(x0, y0);
  const b = i(x0 + 1, y0);
  const c = i(x0, y0 + 1);
  const d = i(x0 + 1, y0 + 1);
  return a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty;
}
