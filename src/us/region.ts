import { styleOf, waysOf, type Ways } from "./lands";

/** Regional architecture and tree species from location. Conservative defaults when tags are missing. */

export type RegionId =
  | "socal" | "norcal" | "pnw" | "desert" | "southwest" | "mountain"
  | "abroad" | "texas" | "midwest" | "chicago" | "northeast" | "southeast" | "florida" | "plains";

export interface RegionStyle {
  id: RegionId;
  look: "adobe" | "clapboard" | "brick" | "mixed";
  wallMats: ("stucco" | "wood" | "brick" | "stone" | "adobe")[];
  wallCols: string[];
  roofCols: string[];
  roofShape: "flat" | "gable" | "hip";
  porch: number;
  shutters: number;
  evergreen: number;
  palm: number;
  treeH: [number, number];
  /** how building is done outside the United States */ ways?: Ways;
}

export function regionOf(lat: number, lon: number): RegionStyle {
  const w = waysOf(lat, lon);
  if (w) return styleOf(w);
  if (lat > 32 && lat < 42.2 && lon < -117.1 && lon > -124.6) {
    if (lat >= 38.6) return STYLES.norcal;
    return STYLES.socal;
  }
  if (lat < 23 && lon < -154) return STYLES.florida; // Hawaii: painted walls, hipped roofs, palms
  if (lat >= 42 && lon < -116) return STYLES.pnw;
  if (lat < 37.2 && lon < -109 && lon > -117.5) return STYLES.desert;
  if (lat < 37.5 && lon <= -103 && lon >= -109.2) return STYLES.southwest;
  if (lon < -104 && lat >= 37) return STYLES.mountain;
  if (lat >= 25.5 && lat < 31.2 && lon > -87.8) return STYLES.florida;
  if (lon > -106.8 && lon < -93 && lat < 36.7) return STYLES.texas;
  if (lat > 41.6 && lat < 42.2 && lon > -88.1 && lon < -87.4) return STYLES.chicago;
  if (lon > -104 && lon < -90 && lat >= 36 && lat < 49) return lat < 41 && lon > -100 ? STYLES.plains : STYLES.midwest;
  if (lon >= -90 && lat >= 36.8) return STYLES.northeast;
  if (lon >= -95 && lat < 36.8) return STYLES.southeast;
  if (lon > -100 && lon <= -90) return STYLES.midwest;
  return STYLES.midwest;
}

const STYLES: Record<Exclude<RegionId, "abroad">, RegionStyle> = {
  socal: {
    id: "socal", look: "mixed", wallMats: ["stucco", "stucco", "wood"],
    wallCols: ["ece8de", "e3dccd", "d8cfbe", "cdc3b0", "c9c6ba", "dcd8ce", "bfb6a4", "b9beb8", "d6c8b8", "e9e3d6", "aeb3b3"],
    roofCols: ["8a4a38", "6e5344", "7a5a48", "5c534c", "9a5a40", "6a5a4c"],
    roofShape: "hip", porch: 0.18, shutters: 0.12, evergreen: 0.06, palm: 0.22, treeH: [5, 12],
  },
  norcal: {
    id: "norcal", look: "clapboard", wallMats: ["wood", "stucco", "wood"],
    wallCols: ["e4e0d4", "d9d2bd", "c3cbc8", "cbbfa8", "b7b9ae", "d8c9a4"],
    roofCols: ["5c534c", "4a4540", "6b5a4c", "6a4038"],
    roofShape: "gable", porch: 0.45, shutters: 0.28, evergreen: 0.4, palm: 0.04, treeH: [7, 16],
  },
  pnw: {
    id: "pnw", look: "clapboard", wallMats: ["wood", "wood", "stucco"],
    wallCols: ["d8d2c4", "c5cfc8", "b7c0b4", "8d9ba0", "d9d2bd", "efece2"],
    roofCols: ["3f4544", "4a4540", "5c534c", "6b5a4c"],
    roofShape: "gable", porch: 0.5, shutters: 0.18, evergreen: 0.72, palm: 0, treeH: [8, 18],
  },
  desert: {
    id: "desert", look: "adobe", wallMats: ["stucco", "stucco", "adobe"],
    wallCols: ["d2b48c", "c4a882", "cbb892", "e0d0b0", "b8956a"],
    roofCols: ["8a6a4a", "6e5344", "a08968", "7a5a48"],
    roofShape: "flat", porch: 0.08, shutters: 0.05, evergreen: 0.12, palm: 0.18, treeH: [4, 10],
  },
  southwest: {
    id: "southwest", look: "adobe", wallMats: ["adobe", "stucco", "adobe"],
    wallCols: ["c4a882", "d2b48c", "cbb892", "b8956a", "d8c4a0"],
    roofCols: ["b08968", "a07858", "8a6a4a"],
    roofShape: "flat", porch: 0.12, shutters: 0.04, evergreen: 0.08, palm: 0, treeH: [3, 7],
  },
  mountain: {
    id: "mountain", look: "mixed", wallMats: ["wood", "stucco", "stone"],
    wallCols: ["d9d2bd", "c4b496", "a9b6b4", "cbbfa8", "8d9ba0"],
    roofCols: ["5c534c", "6b5a4c", "4a4540", "6a4038"],
    roofShape: "gable", porch: 0.35, shutters: 0.16, evergreen: 0.55, palm: 0, treeH: [7, 16],
  },
  texas: {
    id: "texas", look: "mixed", wallMats: ["stucco", "stone", "brick", "wood"],
    wallCols: ["d8cfc0", "cfc3ae", "cbbfa8", "e2d6c4", "b9b0a0", "d9d2bd"],
    roofCols: ["6b5a4c", "5c534c", "7a5a48", "6a4038"],
    roofShape: "hip", porch: 0.4, shutters: 0.22, evergreen: 0.08, palm: 0.03, treeH: [6, 14],
  },
  midwest: {
    id: "midwest", look: "brick", wallMats: ["brick", "wood", "brick"],
    wallCols: ["8a5546", "7d4f43", "d9d2bd", "e4e0d4", "945f4c", "c3cbc8"],
    roofCols: ["5c534c", "4a4540", "6b5a4c", "6a4038"],
    roofShape: "gable", porch: 0.55, shutters: 0.4, evergreen: 0.22, palm: 0, treeH: [7, 16],
  },
  chicago: {
    id: "chicago", look: "brick", wallMats: ["brick", "brick", "stone"],
    wallCols: ["8a4034", "7a3b32", "945044", "6e3830", "8a5546"],
    roofCols: ["4a4540", "5c534c", "3f4544"],
    roofShape: "flat", porch: 0.2, shutters: 0.12, evergreen: 0.18, palm: 0, treeH: [7, 15],
  },
  northeast: {
    id: "northeast", look: "clapboard", wallMats: ["wood", "wood", "brick"],
    wallCols: ["e4e0d4", "efece2", "d9d2bd", "c3cbc8", "d8c9a4", "8a5546"],
    roofCols: ["4a4540", "5c534c", "3f4544", "6a4038"],
    roofShape: "gable", porch: 0.48, shutters: 0.55, evergreen: 0.28, palm: 0, treeH: [7, 16],
  },
  southeast: {
    id: "southeast", look: "brick", wallMats: ["brick", "wood", "stucco"],
    wallCols: ["8a5546", "d9d2bd", "e4e0d4", "cbbfa8", "945f4c", "cfc3ae"],
    roofCols: ["5c534c", "6b5a4c", "4a4540", "6e5344"],
    roofShape: "gable", porch: 0.62, shutters: 0.42, evergreen: 0.4, palm: 0.04, treeH: [7, 16],
  },
  florida: {
    id: "florida", look: "mixed", wallMats: ["stucco", "stucco", "wood"],
    wallCols: ["e8e0d0", "d8cfc0", "cfc3ae", "e2d6c4", "d2c4ae"],
    roofCols: ["8a8d8c", "6e5344", "7a5a48", "a3533a"],
    roofShape: "hip", porch: 0.22, shutters: 0.3, evergreen: 0.28, palm: 0.42, treeH: [6, 14],
  },
  plains: {
    id: "plains", look: "mixed", wallMats: ["wood", "brick", "stucco"],
    wallCols: ["d9d2bd", "e4e0d4", "cbbfa8", "8a5546", "c3cbc8"],
    roofCols: ["5c534c", "6b5a4c", "4a4540"],
    roofShape: "gable", porch: 0.5, shutters: 0.3, evergreen: 0.18, palm: 0, treeH: [6, 14],
  },
};

export function lookOfRegion(lat: number, lon: number): RegionStyle["look"] {
  return regionOf(lat, lon).look;
}

/** Warm winters keep broadleaf crowns in leaf. */
export function mildWinter(lat: number, lon: number): boolean {
  const { id, ways } = regionOf(lat, lon);
  if (ways) return !!ways.mild;
  return id === "socal" || id === "desert" || id === "florida" || id === "texas" || id === "southeast";
}
