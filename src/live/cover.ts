/** NLCD 2021 land cover and tree canopy from MRLC WMS. CORS-open, no key. */

import { fetchRaster, sampleIndex, sampleRgb, type Raster } from "./raster";

export type CoverKind = "water" | "developed" | "barren" | "forest" | "shrub" | "grass" | "pasture" | "crop" | "wetland" | "snow";

export interface CoverSample {
  kind: CoverKind;
  canopy: number;
  rgb: [number, number, number];
  mat: number;
}

export interface CoverMaps {
  land: Raster | null;
  canopy: Raster | null;
  landSrc: string | null;
  canopySrc: string | null;
}

const LAND_WMS = "https://www.mrlc.gov/geoserver/mrlc_display/NLCD_2021_Land_Cover_L48/wms";
const CANOPY_WMS = "https://www.mrlc.gov/geoserver/ows";

/** Official NLCD class colours as rendered by the MRLC WMS. */
const NLCD: { rgb: [number, number, number]; kind: CoverKind; ground: [number, number, number]; mat: number }[] = [
  { rgb: [70, 107, 159], kind: "water", ground: [48, 78, 92], mat: 16 },
  { rgb: [209, 222, 248], kind: "snow", ground: [220, 224, 228], mat: 16 },
  { rgb: [221, 201, 201], kind: "developed", ground: [118, 128, 78], mat: 11 },
  { rgb: [216, 147, 130], kind: "developed", ground: [112, 122, 74], mat: 11 },
  // Medium/high developed is yards, dirt and plaza — asphalt is drawn only on mapped roads and lots.
  { rgb: [237, 0, 0], kind: "developed", ground: [118, 122, 82], mat: 11 },
  { rgb: [170, 0, 0], kind: "developed", ground: [146, 140, 116], mat: 11 },
  { rgb: [179, 172, 159], kind: "barren", ground: [168, 150, 118], mat: 14 },
  { rgb: [104, 171, 99], kind: "forest", ground: [52, 78, 42], mat: 12 },
  { rgb: [28, 99, 48], kind: "forest", ground: [46, 72, 40], mat: 12 },
  { rgb: [181, 201, 142], kind: "forest", ground: [62, 86, 48], mat: 12 },
  { rgb: [204, 186, 124], kind: "shrub", ground: [138, 124, 78], mat: 14 },
  { rgb: [226, 226, 193], kind: "grass", ground: [132, 138, 86], mat: 11 },
  { rgb: [219, 216, 61], kind: "pasture", ground: [142, 148, 72], mat: 11 },
  { rgb: [171, 112, 40], kind: "crop", ground: [138, 112, 62], mat: 14 },
  { rgb: [186, 216, 234], kind: "wetland", ground: [62, 86, 70], mat: 12 },
  { rgb: [112, 163, 186], kind: "wetland", ground: [70, 96, 88], mat: 12 },
];

export async function fetchCover(west: number, south: number, east: number, north: number): Promise<CoverMaps> {
  const size = 160;
  const landUrl = `${LAND_WMS}?service=WMS&version=1.1.1&request=GetMap&layers=NLCD_2021_Land_Cover_L48&styles=&bbox=${west},${south},${east},${north}&width=${size}&height=${size}&srs=EPSG:4326&format=image/png`;
  const canopyUrl = `${CANOPY_WMS}?service=WMS&version=1.1.1&request=GetMap&layers=mrlc_display:nlcd_tcc_conus_2021_v2021-4&styles=&bbox=${west},${south},${east},${north}&width=${size}&height=${size}&srs=EPSG:4326&format=image/png`;
  const [land, canopy] = await Promise.all([
    fetchRaster(landUrl, west, south, east, north, 16000),
    fetchRaster(canopyUrl, west, south, east, north, 16000),
  ]);
  return {
    land, canopy,
    landSrc: land ? "NLCD 2021 land cover (MRLC WMS)" : null,
    canopySrc: canopy ? "NLCD 2021 tree canopy (MRLC WMS)" : null,
  };
}

export function classifyLand(rgb: [number, number, number] | null): { kind: CoverKind; ground: [number, number, number]; mat: number } {
  if (!rgb) return { kind: "grass", ground: [92, 118, 62], mat: 11 };
  let best = NLCD[0], dist = Infinity;
  for (const row of NLCD) {
    const d = (rgb[0] - row.rgb[0]) ** 2 + (rgb[1] - row.rgb[1]) ** 2 + (rgb[2] - row.rgb[2]) ** 2;
    if (d < dist) { dist = d; best = row; }
  }
  if (dist > 80 * 80) return { kind: "grass", ground: [92, 118, 62], mat: 11 };
  return best;
}

export function canopyAt(maps: CoverMaps, lat: number, lon: number): number {
  if (!maps.canopy) return 0;
  const idx = sampleIndex(maps.canopy, lat, lon);
  if (idx != null) return idx >= 254 ? 0 : Math.max(0, Math.min(100, idx));
  const rgb = sampleRgb(maps.canopy, lat, lon);
  if (!rgb) return 0;
  if (rgb[0] > 248 && rgb[1] > 248 && rgb[2] > 248) return 0;
  return Math.max(0, Math.min(100, Math.round((255 - rgb[0]) * 0.7)));
}

export function coverAt(maps: CoverMaps, lat: number, lon: number, osm?: CoverKind | null): CoverSample {
  const rgb = maps.land ? sampleRgb(maps.land, lat, lon) : null;
  const nlcd = classifyLand(rgb);
  const kind = osm ?? nlcd.kind;
  const canopy = canopyAt(maps, lat, lon);
  let ground = nlcd.ground;
  let mat = nlcd.mat;
  if (osm === "forest" || canopy >= 45) { ground = [52, 78, 42]; mat = 12; }
  else if (osm === "shrub") { ground = [138, 124, 78]; mat = 14; }
  else if (osm === "barren") { ground = [168, 150, 118]; mat = 14; }
  else if (osm === "water") { ground = [48, 78, 92]; mat = 16; }
  else if (osm === "crop" || osm === "pasture") { ground = osm === "crop" ? [138, 112, 62] : [142, 148, 72]; mat = osm === "crop" ? 14 : 11; }
  else if (osm === "grass") { ground = [92, 118, 62]; mat = 11; }
  if (kind === "developed" && canopy < 20 && nlcd.kind === "developed") {
    ground = nlcd.ground;
    mat = nlcd.mat;
  }
  // Residential OSM polygons stay yard-coloured even when NLCD calls the 30 m cell paved.
  if (osm === "developed" && nlcd.kind === "developed" && nlcd.mat !== 11) {
    ground = canopy >= 12 ? [108, 120, 74] : [118, 122, 82];
    mat = 11;
  }
  return { kind, canopy, rgb: ground, mat };
}

export function osmCover(tags: { landuse?: string; natural?: string; leisure?: string }): CoverKind | null {
  const n = tags.natural ?? "", l = tags.landuse ?? "", e = tags.leisure ?? "";
  if (n === "water" || l === "reservoir" || l === "basin") return "water";
  if (n === "wood" || l === "forest") return "forest";
  if (n === "scrub" || n === "heath" || l === "scrub") return "shrub";
  if (n === "sand" || n === "beach" || n === "bare_rock" || n === "scree" || l === "quarry") return "barren";
  if (n === "grassland" || l === "grass" || l === "meadow" || l === "village_green" || e === "park" || e === "garden" || e === "pitch") return "grass";
  if (l === "farmland" || l === "farmyard" || l === "orchard" || l === "vineyard") return "crop";
  if (l === "residential" || l === "commercial" || l === "industrial" || l === "retail") return "developed";
  if (l === "cemetery" || l === "recreation_ground") return "grass";
  return null;
}
