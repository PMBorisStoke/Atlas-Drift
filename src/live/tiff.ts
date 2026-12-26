/** Uncompressed 32-bit float GeoTIFF from the USGS 3DEP ImageServer, tiled or stripped. */
export function readFloatTiff(buf: ArrayBuffer): { w: number; h: number; v: Float32Array; west?: number; south?: number; east?: number; north?: number } {
  const b = new DataView(buf);
  const le = b.getUint16(0, false) === 0x4949;
  const u16 = (o: number) => b.getUint16(o, le);
  const u32 = (o: number) => b.getUint32(o, le);
  if (u16(2) !== 42) throw new Error("Not a TIFF");
  const tags = new Map<number, { type: number; count: number; value: number }>();
  const ifd = u32(4);
  const n = u16(ifd);
  for (let i = 0; i < n; i++) {
    const o = ifd + 2 + i * 12;
    tags.set(u16(o), { type: u16(o + 2), count: u32(o + 4), value: u32(o + 8) });
  }
  const num = (tag: number, fallback = 0) => tags.get(tag)?.value ?? fallback;
  const w = num(256), h = num(257), compress = num(259, 1), bits = num(258, 32), fmt = num(339, 1);
  if (compress !== 1 || bits !== 32 || fmt !== 3) throw new Error(`Unsupported TIFF ${compress}/${bits}/${fmt}`);
  const v = new Float32Array(w * h);
  const read = (src: number, dst: number) => v[dst] = b.getFloat32(src, le);
  if (tags.has(322)) {
    const tw = num(322), th = num(323), across = Math.ceil(w / tw);
    const offs = values(b, le, tags.get(324)!), lens = values(b, le, tags.get(325)!);
    for (let t = 0; t < offs.length; t++) {
      const x0 = (t % across) * tw, y0 = Math.floor(t / across) * th;
      for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
        const x = x0 + i, y = y0 + j;
        if (x < w && y < h) read(offs[t] + (j * tw + i) * 4, y * w + x);
      }
      void lens;
    }
  } else {
    const rows = num(278, h), offs = values(b, le, tags.get(273)!);
    for (let s = 0; s < offs.length; s++) {
      const y0 = s * rows;
      for (let j = 0; j < rows && y0 + j < h; j++) for (let i = 0; i < w; i++) read(offs[s] + (j * w + i) * 4, (y0 + j) * w + i);
    }
  }
  const scale = doubles(b, le, tags.get(33550));
  const tie = doubles(b, le, tags.get(33922));
  if (scale && tie && scale[0] > 0 && scale[1] > 0) {
    const west = tie[3], north = tie[4];
    return { w, h, v, west, north, east: west + w * scale[0], south: north - h * scale[1] };
  }
  return { w, h, v };
}

function doubles(b: DataView, le: boolean, tag: { type: number; count: number; value: number } | undefined): number[] | null {
  if (!tag || tag.type !== 12 || tag.count < 1) return null;
  const out: number[] = [];
  for (let i = 0; i < tag.count; i++) out.push(b.getFloat64(tag.value + i * 8, le));
  return out;
}

function values(b: DataView, le: boolean, tag: { type: number; count: number; value: number }): number[] {
  if (tag.count === 1) return [tag.value];
  const size = tag.type === 3 ? 2 : 4, out: number[] = [];
  for (let i = 0; i < tag.count; i++) out.push(size === 2 ? b.getUint16(tag.value + i * 2, le) : b.getUint32(tag.value + i * 4, le));
  return out;
}
