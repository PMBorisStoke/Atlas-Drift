/** Shares of the homes around a point built before 1940, and from 1940 to 1979, by census tract. */
export type Ages = (lat: number, lon: number) => [old: number, mid: number];

const files = new Map<string, Promise<DataView | null>>();
export async function ages(lat: number, lon: number): Promise<Ages | null> {
  const X = (lon + 180) / 4, Y = (90 - lat) / 4, cx = Math.floor(X), cy = Math.floor(Y), key = `${cx}_${cy}`;
  let f = files.get(key);
  if (!f) files.set(key, f = fetch(new URL(/* @vite-ignore */ `${import.meta.env.BASE_URL}data/age/${key}.bin`, self.location.href.replace(/assets\/[^/]*$/, "")), { signal: AbortSignal.timeout(6000) }).then(async (r) => (r.ok && !/html/.test(r.headers.get("content-type") ?? "") ? new DataView(await r.arrayBuffer()) : null)).catch(() => { files.delete(key); return null; }));
  const v = await f;
  if (!v) return null;
  // The tracts that can be the nearest to anything in this square.
  const list: [number, number, number, number, number][] = [], k = Math.cos((lat * Math.PI) / 180);
  for (let i = 0; i + 6 <= v.byteLength; i += 6) {
    const x = cx + v.getUint16(i, true) / 65535, y = cy + v.getUint16(i + 2, true) / 65535;
    list.push([Math.hypot((x - X) * k, y - Y), x, y, v.getUint8(i + 4) / 255, v.getUint8(i + 5) / 255]);
  }
  list.sort((a, b) => a[0] - b[0]);
  const near = list.slice(0, 9);
  if (!near.length || near[0][0] > 0.25) return null;
  return (a, o) => { const x = (o + 180) / 4, y = (90 - a) / 4; let b = near[0], d = 1e9; for (const n of near) { const e = Math.hypot((n[1] - x) * k, n[2] - y); if (e < d) { d = e; b = n; } } return [b[3], b[4]]; };
}
