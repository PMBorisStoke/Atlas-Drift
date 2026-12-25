import type { StyleSpecification } from "maplibre-gl";
import { TIMES, type TimeOfDay } from "./data";

export function atlasStyle(time: TimeOfDay): StyleSpecification {
  const look = TIMES[time];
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
        attribution:
          "Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community",
      },
      terrain: {
        type: "raster-dem",
        tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 15,
        encoding: "terrarium",
        attribution: "Elevation © Mapzen / AWS Terrain Tiles",
      },
      hillshade: {
        type: "raster-dem",
        tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 15,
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
      "sky-horizon-blend": 0.72,
      "horizon-fog-blend": 0.7,
      "fog-ground-blend": 0.55,
      "atmosphere-blend": 0.85,
    },
    light: {
      anchor: "map",
      color: look.sun,
      intensity: time === "night" ? 0.28 : 0.55,
      position: [1.4, look.lightAzimuth, look.lightPolar],
    },
    layers: [
      {
        id: "satellite",
        type: "raster",
        source: "satellite",
        paint: {
          "raster-brightness-min": time === "night" ? 0.02 : 0.04,
          "raster-brightness-max": time === "night" ? 0.55 : 1,
          "raster-contrast": look.rasterContrast,
          "raster-saturation": look.rasterSaturation,
          "raster-fade-duration": 180,
        },
      },
      {
        id: "hillshade",
        type: "hillshade",
        source: "hillshade",
        paint: {
          "hillshade-exaggeration": time === "night" ? 0.18 : 0.26,
          "hillshade-shadow-color": time === "night" ? "#05070c" : "#1a140e",
          "hillshade-highlight-color": time === "night" ? "#8ea0c4" : "#fff4dc",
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
          "fill-color": time === "night" ? "#0b1a2c" : "#1b4f6b",
          "fill-opacity": 0.0,
        },
      },
      {
        id: "buildings",
        type: "fill-extrusion",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 13,
        filter: ["!=", ["get", "hide_3d"], true],
        paint: {
          "fill-extrusion-color": [
            "interpolate",
            ["linear"],
            ["coalesce", ["get", "render_height"], 8],
            0,
            time === "night" ? "#3a332c" : "#b08968",
            24,
            look.buildingLow,
            70,
            look.buildingHigh,
            160,
            time === "night" ? "#e0c27a" : "#d5dee8",
            280,
            time === "night" ? "#f0d48a" : "#f7fbff",
          ],
          "fill-extrusion-height": [
            "interpolate",
            ["linear"],
            ["zoom"],
            13,
            0,
            15.2,
            ["coalesce", ["get", "render_height"], 8],
          ],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": time === "night" ? 0.92 : 0.86,
          "fill-extrusion-vertical-gradient": true,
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
          "line-color": time === "night" ? "#d7b56a" : "#f2e6cc",
          "line-opacity": time === "night" ? 0.28 : 0.12,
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
          "text-color": time === "night" ? "#f0e6c8" : "#fff8ea",
          "text-halo-color": "rgba(8,10,14,0.72)",
          "text-halo-width": 1.4,
          "text-opacity": 0.88,
        },
      },
    ],
  };
}
