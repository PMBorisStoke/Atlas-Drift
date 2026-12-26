type Typed = Float32Array | Uint32Array | Int16Array | Uint16Array | Uint8Array | Int8Array | Int32Array;
const TYPES = { Float32Array, Uint32Array, Int16Array, Uint16Array, Uint8Array, Int8Array, Int32Array };

export interface Pack<M = Record<string, unknown>> {
  meta: M;
  arrays: Record<string, Typed>;
  shapes: Record<string, number[]>;
}

/** Reads a file written by tools/pack.py. */
export async function loadPack<M>(url: string): Promise<Pack<M>> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  const raw = await new Response(res.body!.pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
  const n = new DataView(raw).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
  const out: Pack<M> = { meta: head.meta, arrays: {}, shapes: {} };
  for (const [name, a] of Object.entries<{ type: keyof typeof TYPES; enc: string; shape: number[]; off: number; len: number }>(head.arrays)) {
    const at = 4 + n + a.off;
    out.shapes[name] = a.shape;
    if (a.enc === "raw") {
      const T = TYPES[a.type];
      out.arrays[name] = new T(raw, at, a.len / T.BYTES_PER_ELEMENT);
      continue;
    }
    const [rows, cols] = a.shape;
    const size = rows * cols;
    const lo = new Uint8Array(raw, at, size);
    const hi = new Int8Array(raw, at + size, size);
    const v = a.enc === "index" ? new Uint32Array(size) : new Int16Array(size);
    if (a.enc === "grid")
      for (let j = 0, i = 0; j < rows; j++)
        for (let k = 0; k < cols; k++, i++) v[i] = lo[i] + hi[i] * 256 + (k ? v[i - 1] : 0) + (j ? v[i - cols] : 0) - (k && j ? v[i - cols - 1] : 0);
    else if (a.enc === "delta") for (let i = 0; i < size; i++) v[i] = lo[i] + hi[i] * 256 + (i % cols ? v[i - 1] : 0);
    else for (let i = 0, top = 0; i < size; i++) { v[i] = top - (lo[i] + hi[i] * 256); if (v[i] === top) top++; }
    out.arrays[name] = v;
  }
  return out;
}
