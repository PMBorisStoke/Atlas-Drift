/** Bake-time Overture Maps Places. Prints JSON to the cache path. */
import fs from "node:fs";
import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";

const [west, south, east, north, out] = process.argv.slice(2).map((v, i) => (i < 4 ? Number(v) : v));
if (!out) {
  console.error("usage: node tools/baker/places.mjs west south east north out.json");
  process.exit(1);
}

const catalog = await fetch("https://stac.overturemaps.org/catalog.json").then((r) => r.json());
const release = String(catalog.latest || "2026-12-16.0");
const places = await readPlaces(release, west, south, east, north);
fs.writeFileSync(out, JSON.stringify({ release, places }));
console.log("overture places", release, places.length);

async function readPlaces(release, west, south, east, north) {
  const collection = await fetch(`https://stac.overturemaps.org/${release}/places/place/collection.json`).then((r) => r.json());
  const boxes = collection?.extent?.spatial?.bbox ?? [];
  const items = (collection.links ?? []).filter((l) => l.rel === "item").map((l) => l.href);
  const hits = [];
  for (let i = 0; i < items.length; i++) {
    const bb = boxes[i + 1] ?? boxes[0];
    if (!bb || bb[0] > east || bb[2] < west || bb[1] > north || bb[3] < south) continue;
    const item = await fetch(items[i]).then((r) => r.json());
    const href = item?.assets?.aws?.href;
    if (!href) continue;
    hits.push(...await readRows(href, west, south, east, north));
  }
  return hits;
}

async function readRows(url, west, south, east, north) {
  const file = await asyncBufferFromUrl({ url });
  const meta = await parquetMetadataAsync(file);
  const columns = ["id", "names", "brand", "taxonomy", "basic_category", "confidence", "bbox", "geometry", "operating_status"];
  const groups = [];
  for (let i = 0; i < meta.row_groups.length; i++) {
    const rg = meta.row_groups[i];
    const stat = (name) => rg.columns.find((c) => (c.meta_data?.path_in_schema ?? []).join(".") === name)?.meta_data?.statistics;
    const xmin = stat("bbox.xmin"), xmax = stat("bbox.xmax"), ymin = stat("bbox.ymin"), ymax = stat("bbox.ymax");
    if (!xmin || !xmax || !ymin || !ymax) { groups.push(i); continue; }
    if (Number(xmin.min) <= east && Number(xmax.max) >= west && Number(ymin.min) <= north && Number(ymax.max) >= south) groups.push(i);
  }
  const out = [];
  let row = 0;
  for (let i = 0; i < meta.row_groups.length; i++) {
    const n = Number(meta.row_groups[i].num_rows);
    if (groups.includes(i)) {
      const rows = await parquetReadObjects({ file, compressors, rowStart: row, rowEnd: row + n, columns });
      for (const r of rows) {
        const bb = r.bbox;
        if (!bb || bb.xmin > east || bb.xmax < west || bb.ymin > north || bb.ymax < south) continue;
        const name = String(r.names?.primary || r.brand?.names?.primary || "").trim();
        const confidence = typeof r.confidence === "number" ? r.confidence : 0;
        const status = String(r.operating_status || "").toLowerCase();
        if (name.length < 2 || confidence < 0.6 || status.includes("closed")) continue;
        const coords = r.geometry?.coordinates;
        const lon = Array.isArray(coords) ? Number(coords[0]) : (bb.xmin + bb.xmax) / 2;
        const lat = Array.isArray(coords) ? Number(coords[1]) : (bb.ymin + bb.ymax) / 2;
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
        out.push({
          lon, lat, name,
          brand: r.brand?.names?.primary || null,
          category: r.taxonomy?.primary || r.basic_category || "",
          basic: r.basic_category || null,
          confidence,
        });
      }
    }
    row += n;
  }
  return out;
}
