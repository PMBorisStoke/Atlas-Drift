/** Bake-time Overture building and part attributes. Prints JSON to the cache path. */
import fs from "node:fs";
import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";

const [west, south, east, north, out] = process.argv.slice(2).map((v, i) => (i < 4 ? Number(v) : v));
if (!out) {
  console.error("usage: node tools/baker/overture.mjs west south east north out.json");
  process.exit(1);
}

const catalog = await fetch("https://stac.overturemaps.org/catalog.json").then((r) => r.json());
const release = String(catalog.latest || "2026-12-16.0");
const buildings = await readKind(release, "building", false);
const parts = await readKind(release, "building_part", true).catch((e) => {
  console.error("overture parts skipped", e.message || e);
  return [];
});
fs.writeFileSync(out, JSON.stringify({ release, buildings, parts }));
console.log("overture", release, "buildings", buildings.length, "parts", parts.length);

async function readKind(release, kind, part) {
  const collection = await fetch(`https://stac.overturemaps.org/${release}/buildings/${kind}/collection.json`).then((r) => r.json());
  const boxes = collection?.extent?.spatial?.bbox ?? [];
  const items = (collection.links ?? []).filter((l) => l.rel === "item").map((l) => l.href);
  const hits = [];
  for (let i = 0; i < items.length; i++) {
    const bb = boxes[i + 1] ?? boxes[0];
    if (!bb || bb[0] > east || bb[2] < west || bb[1] > north || bb[3] < south) continue;
    const item = await fetch(items[i]).then((r) => r.json());
    const href = item?.assets?.aws?.href;
    if (!href) continue;
    hits.push(...await readRows(href, west, south, east, north, part));
  }
  return hits;
}

async function readRows(url, west, south, east, north, part) {
  const file = await asyncBufferFromUrl({ url });
  const meta = await parquetMetadataAsync(file);
  const columns = part
    ? ["height", "num_floors", "bbox", "geometry", "roof_shape", "roof_material", "roof_color", "roof_height", "facade_material", "facade_color", "min_height", "building_id"]
    : ["height", "num_floors", "bbox", "geometry", "roof_shape", "roof_material", "roof_color", "roof_height", "facade_material", "facade_color", "class", "subtype", "min_height"];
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
        const ring = ringOf(r.geometry);
        if (ring.length < 3) continue;
        out.push({
          lon: (bb.xmin + bb.xmax) / 2, lat: (bb.ymin + bb.ymax) / 2, ring,
          h: typeof r.height === "number" ? r.height : null,
          n: typeof r.num_floors === "number" ? r.num_floors : null,
          roof_shape: r.roof_shape || null, roof_material: r.roof_material || null, roof_colour: r.roof_color || null,
          roof_height: typeof r.roof_height === "number" ? r.roof_height : null,
          material: r.facade_material || null, colour: r.facade_color || null,
          cls: r.class || null, subtype: r.subtype || null,
          min_h: typeof r.min_height === "number" ? r.min_height : null,
          part,
        });
      }
    }
    row += n;
  }
  return out;
}

function ringOf(geom) {
  if (!geom || typeof geom !== "object") return [];
  if (geom.type === "Polygon" && Array.isArray(geom.coordinates?.[0])) return geom.coordinates[0];
  if (geom.type === "MultiPolygon" && Array.isArray(geom.coordinates?.[0]?.[0])) return geom.coordinates[0][0];
  return [];
}
