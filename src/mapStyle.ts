import type { StyleSpecification } from "maplibre-gl";
import { TIMES, type TimeOfDay } from "./data";

function landmarkBox(lng: number, lat: number, meters: number) {
  const dLat = meters / 111320;
  const dLng = meters / (111320 * Math.cos((lat * Math.PI) / 180));
  return {
    type: "Polygon" as const,
    coordinates: [[
      [lng - dLng, lat - dLat],
      [lng + dLng, lat - dLat],
      [lng + dLng, lat + dLat],
      [lng - dLng, lat + dLat],
      [lng - dLng, lat - dLat],
    ]],
  };
}

export function nightWindowImage(): { width: number; height: number; data: Uint8Array } {
  const width = 64;
  const height = 128;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const cellX = x % 8;
      const cellY = y % 10;
      const window = cellX >= 2 && cellX <= 5 && cellY >= 2 && cellY <= 6;
      const lit = window && ((x * 13 + y * 7) % 9) > 2;
      if (lit) {
        const warm = (x + y) % 4 === 0;
        data[i] = warm ? 255 : 232;
        data[i + 1] = warm ? 214 : 176;
        data[i + 2] = warm ? 140 : 96;
      } else {
        data[i] = 18;
        data[i + 1] = 16;
        data[i + 2] = 20;
      }
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

export function atlasStyle(time: TimeOfDay): StyleSpecification {
  const look = TIMES[time];
  const night = time === "night";
  return {
    version: 8,
    name: "Atlas Drift",
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      satellite: {
        type: "raster",
        tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
        tileSize: 256,
        maxzoom: 19,
        attribution: "Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community",
      },
      terrain: {
        type: "raster-dem",
        tiles: ["https://tiles.mapterhorn.com/{z}/{x}/{y}.webp"],
        tileSize: 512,
        maxzoom: 16,
        encoding: "terrarium",
        attribution: "Elevation © Mapterhorn",
      },
      hillshade: {
        type: "raster-dem",
        tiles: ["https://tiles.mapterhorn.com/{z}/{x}/{y}.webp"],
        tileSize: 512,
        maxzoom: 16,
        encoding: "terrarium",
      },
      openmaptiles: {
        type: "vector",
        url: "https://tiles.openfreemap.org/planet",
        attribution: "© OpenFreeMap © OpenMapTiles © OpenStreetMap",
      },
    },
    sky: {
      "sky-color": look.sky,
      "horizon-color": look.horizon,
      "fog-color": look.fog,
      "sky-horizon-blend": 0.62,
      "horizon-fog-blend": 0.7,
      "fog-ground-blend": 0.28,
      "atmosphere-blend": night ? 0.62 : 0.88,
    },
    light: {
      anchor: "map",
      color: look.sun,
      intensity: night ? 0.22 : time === "midday" ? 0.48 : 0.42,
      position: [1.35, look.lightAzimuth, look.lightPolar],
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: { "background-color": look.fog },
      },
      {
        id: "satellite",
        type: "raster",
        source: "satellite",
        paint: {
          "raster-brightness-min": night ? 0.02 : 0.04,
          "raster-brightness-max": night ? 0.38 : 1,
          "raster-contrast": look.rasterContrast,
          "raster-saturation": look.rasterSaturation,
          "raster-fade-duration": 180,
          "raster-resampling": "linear",
        },
      },
      {
        id: "hillshade",
        type: "hillshade",
        source: "hillshade",
        paint: {
          "hillshade-exaggeration": night ? 0.22 : 0.46,
          "hillshade-shadow-color": night ? "#05070c" : "#2a1c12",
          "hillshade-highlight-color": night ? "#8ea0c4" : "#ffe7c4",
          "hillshade-accent-color": "#6a5844",
          "hillshade-illumination-direction": look.lightAzimuth,
        },
      },
      {
        id: "water",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "water",
        paint: {
          "fill-color": night ? "#071828" : time === "twilight" ? "#1d3d62" : time === "midday" ? "#1a6f96" : "#176884",
          "fill-opacity": night ? 0.55 : 0.34,
        },
      },
      {
        id: "buildings",
        type: "fill-extrusion",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 14.6,
        filter: [
          "all",
          ["!=", ["get", "hide_3d"], true],
          [">", ["distance", landmarkBox(2.2945, 48.8584, 110)], 0],
          [">", ["distance", landmarkBox(139.7454, 35.6586, 80)], 0],
          [">", ["distance", landmarkBox(139.8107, 35.7101, 70)], 0],
        ],
        paint: {
          "fill-extrusion-color": [
            "interpolate",
            ["linear"],
            ["coalesce", ["get", "render_height"], 8],
            0,
            look.buildingLow,
            28,
            look.buildingHigh,
            90,
            night ? "#3a3028" : "#d5cfc4",
            180,
            night ? "#4a3c2c" : "#e4e0d8",
          ],
          "fill-extrusion-height": [
            "interpolate",
            ["linear"],
            ["zoom"],
            13.2,
            0,
            15,
            ["coalesce", ["get", "render_height"], 8],
          ],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": night ? 0.62 : 0.28,
          "fill-extrusion-vertical-gradient": true,
          ...(night ? { "fill-extrusion-pattern": "night-windows" } : {}),
        },
      },
      {
        id: "roads",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 13,
        filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary", "secondary"]]],
        paint: {
          "line-color": night ? "#d7b56a" : "#f2e6cc",
          "line-opacity": night ? 0.34 : 0.1,
          "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.4, 17, 1.6],
        },
      },
      {
        id: "place-labels",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        minzoom: 8,
        filter: ["in", ["get", "class"], ["literal", ["city", "town", "village"]]],
        layout: {
          "text-field": ["coalesce", ["get", "name_en"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 8, 11, 14, 15],
          "text-letter-spacing": 0.04,
        },
        paint: {
          "text-color": night ? "#f0e6c8" : "#fff8ea",
          "text-halo-color": "rgba(8,10,14,0.72)",
          "text-halo-width": 1.4,
          "text-opacity": 0.88,
        },
      },
    ],
  };
}
