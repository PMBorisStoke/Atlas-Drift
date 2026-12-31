/**
 * How a city was built, where that is well known and the map says nothing about a building: what the walls
 * are made of and in what shares, the colours, the cornices and shutters. Shares are estimates from the cities'
 * own preservation guides; which house gets which is chance.
 */
export type Stuff = "brick" | "painted" | "wood" | "stucco" | "stone" | "concrete" | "metal";
export type Mix = [Stuff, number, string[]?][];
export interface Manner {
  /** houses built wall to wall, and older shops with homes above */ rows: Mix;
  /** houses standing free */ homes: Mix;
  /** larger blocks of a few floors, if they differ from the rows */ blocks?: Mix;
  trim?: string[]; /** share of rows with a cornice, and its colours when not the trim's */ cornice?: number; crown?: string[];
  shutters?: [share: number, colours: string[]]; lintel?: ("stone" | "arch" | "hood" | "none")[];
  doors?: string[]; /** share of row houses with a garage at street level */ garage?: number; /** share of the houses from before the Second World War */ old: number; /** width and height of a window in a row house */ win?: [number, number];
}

const RED = ["#8f5040", "#82493b", "#985a46", "#8b5243", "#94604d", "#7d4b3e"], DEEP = ["#804437", "#744034", "#8a4a39", "#784538", "#905240"], BUFF = ["#c2a679", "#b89b70", "#cbb189", "#ad8f66"];
const PALE = ["#e8e2d2", "#dcd5c4", "#cfd3cf", "#c9bfa6", "#e3dccb"], WHITE = ["#efece4", "#e9e4d8", "#f2f0ea"], SAND = ["#d9ccb0", "#cdbd9d", "#e2d8c2"], GREY = ["#a9a69c", "#b7b3a7", "#9b9a93"];
const DARK = ["#1f2f28", "#20242a", "#232b38", "#26342c"];

const PHILADELPHIA: Manner = { old: 0.72,
  rows: [["brick", 84, RED], ["painted", 7, PALE], ["stone", 4, GREY], ["stucco", 5, PALE]], homes: [["brick", 45, RED], ["stone", 30, ["#9a9286", "#8c8577", "#a59c8c"]], ["stucco", 10, PALE], ["wood", 15]],
  trim: ["#ece8dc", "#e4dfd0", "#4a2f2a", "#2f3a33"], cornice: 0.95, shutters: [0.3, DARK], lintel: ["stone", "stone", "none"], win: [0.98, 1.85],
};
const BALTIMORE: Manner = { old: 0.66,
  // Formstone, a cast grey and tan facing of the 1950s, covers a good part of the brick.
  rows: [["brick", 56, RED], ["stone", 20, ["#b3aea2", "#a8a194", "#bdb39f", "#9f9b92"]], ["painted", 24, ["#d9d2c0", "#a34a3c", "#8d9ba0", "#c4b48f", "#e6e1d5", "#7d8c7c"]]], homes: [["wood", 45], ["brick", 40, RED], ["stone", 15, GREY]],
  trim: ["#efece2", "#e7e2d2"], cornice: 0.97, crown: ["#efece2", "#e4decc", "#26342c", "#5b2f2a", "#33302c"], shutters: [0.08, DARK], lintel: ["arch", "stone", "none"], win: [0.95, 1.8],
};
const WASHINGTON: Manner = { old: 0.7,
  rows: [["brick", 56, RED], ["painted", 38, ["#e6e0d1", "#c9b9a0", "#a7a89c", "#b98d78", "#8d9ba0", "#d8c68f", "#b7c0b4", "#8c6f66", "#efece4"]], ["stone", 6, SAND]], homes: [["brick", 62, RED], ["wood", 22], ["stucco", 10, PALE], ["stone", 6, GREY]],
  blocks: [["brick", 70, [...RED, ...BUFF]], ["stone", 30, SAND]], trim: ["#ece8dc", "#e7e2d2", "#efece2"], cornice: 0.95, crown: ["#e7e2d2", "#33302c", "#5b2f2a", "#3c4a41"], shutters: [0.14, DARK], lintel: ["arch", "stone", "hood"], win: [0.95, 1.85],
};
const NEWYORK: Manner = { old: 0.88,
  rows: [["stone", 38, ["#6f4a3a", "#7a5443", "#684537", "#805c49", "#8a6650"]], ["brick", 44, [...DEEP, ...RED]], ["stone", 10, SAND], ["painted", 8, PALE]], homes: [["wood", 48], ["brick", 44, RED], ["stucco", 8, PALE]],
  blocks: [["brick", 84, [...RED, "#a57c5c", "#b89b70", "#8f6a52"]], ["stone", 16, SAND]], trim: ["#e7e2d2", "#2c2c2c", "#33302c", "#4a3a30"], cornice: 1, crown: ["#4a342b", "#33302c", "#2f3a33", "#c9bfa6", "#5b2f2a"], shutters: [0, DARK], lintel: ["hood", "stone", "hood"], win: [0.98, 2],
};
const QUEENS: Manner = { ...NEWYORK, rows: [["brick", 78, [...RED, "#a86f55", "#b58a68"]], ["wood", 14], ["stone", 8, SAND]], cornice: 0.7, lintel: ["stone", "none"], win: [1, 1.7] };
const BOSTON: Manner = { old: 0.85,
  rows: [["brick", 86, DEEP], ["stone", 9, ["#7a5a48", "#c9bfa6", "#b7ad99"]], ["painted", 5, PALE]], homes: [["wood", 90, ["#e4e0d4", "#d9d2bd", "#c3cbc8", "#a9b6b4", "#d8c9a4", "#8d9ba0", "#b9a98c", "#a3ab93", "#cdb7a4"]], ["brick", 10, RED]],
  blocks: [["brick", 88, [...DEEP, "#b08a63"]], ["stone", 12, SAND]], trim: ["#ece8dc", "#e7e2d2", "#2c2c2c"], cornice: 0.95, crown: ["#4a342b", "#33302c", "#5d7268", "#e7e2d2"], shutters: [0.22, ["#1c1f22", "#20242a", "#1f2f28"]], lintel: ["stone", "arch"], win: [0.98, 1.9],
};
const TRIPLEDECKER: Manner = { ...BOSTON, rows: [["wood", 78, BOSTON.homes[0][2]], ["brick", 22, RED]], cornice: 0.85, crown: undefined };
const CHICAGO: Manner = { old: 0.62,
  rows: [["brick", 74, [...DEEP, "#9a5a44", "#a5785a"]], ["stone", 16, ["#b9b2a2", "#c4bcab", "#ada797"]], ["wood", 10]], homes: [["brick", 68, [...RED, "#b08a63", "#a5785a", "#9c6a4e"]], ["wood", 26], ["stone", 6, ["#b9b2a2", "#c4bcab"]]],
  blocks: [["brick", 92, [...RED, "#b89b70", "#a5785a"]], ["stone", 8, SAND]], trim: ["#e7e2d2", "#dcd6c6", "#3c4a41"], cornice: 0.85, shutters: [0.02, DARK], lintel: ["stone", "arch", "stone"], win: [1.02, 1.8],
};
const STLOUIS: Manner = { old: 0.75,
  rows: [["brick", 95, [...DEEP, "#84432f", "#904a34"]], ["stone", 5, SAND]], homes: [["brick", 86, [...DEEP, "#904a34", "#a36a4c"]], ["wood", 10], ["stucco", 4, PALE]],
  trim: ["#ece8dc", "#dcd6c6", "#5b2f2a"], cornice: 0.9, crown: ["#e7e2d2", "#743c31", "#3c4a41", "#6f352b"], shutters: [0.03, DARK], lintel: ["arch", "arch", "stone"], win: [0.98, 1.9],
};
const CINCINNATI: Manner = { old: 0.62,
  rows: [["brick", 48, RED], ["painted", 52, ["#d8cba8", "#b98d78", "#8d9ba0", "#a7a07c", "#e0d6bf", "#9c5a48", "#7f8f86", "#c9a96e"]]], homes: [["brick", 55, RED], ["wood", 40], ["stone", 5, GREY]],
  trim: ["#ece8dc", "#d8cba8", "#3c4a41", "#5b2f2a"], cornice: 1, crown: ["#e4decc", "#4d6459", "#6a4a2c", "#5b2f2a", "#33302c"], shutters: [0.06, DARK], lintel: ["hood", "stone", "hood"], win: [0.92, 2.1],
};
const RICHMOND: Manner = { old: 0.62, rows: [["brick", 66, RED], ["painted", 20, PALE], ["wood", 14]], homes: [["brick", 48, RED], ["wood", 46, WHITE], ["stucco", 6, PALE]], trim: WHITE, cornice: 0.9, crown: ["#efece4", "#3c4a41", "#33302c"], shutters: [0.35, DARK], lintel: ["stone", "arch"], win: [0.98, 1.9] };
const PITTSBURGH: Manner = { old: 0.7, rows: [["brick", 82, [...RED, "#b98f62", "#c09a6c"]], ["painted", 10, PALE], ["wood", 8]], homes: [["brick", 66, [...RED, "#b98f62", "#c09a6c", "#a97a55"]], ["wood", 30], ["stone", 4, GREY]], cornice: 0.7, shutters: [0.08, DARK], lintel: ["stone", "arch"], win: [0.95, 1.75] };
const MILWAUKEE: Manner = { old: 0.62, rows: [["brick", 80, ["#d0b987", "#c8ae7a", "#bfa67a", "#9a5a44"]], ["wood", 20]], homes: [["wood", 58], ["brick", 36, ["#c8ae7a", "#9a5a44", "#a5785a"]], ["stone", 6, SAND]], cornice: 0.8, lintel: ["arch", "stone"], win: [0.98, 1.85] };
const LOUISVILLE: Manner = { old: 0.5, rows: [["brick", 85, RED], ["painted", 15, PALE]], homes: [["brick", 56, RED], ["wood", 42], ["stone", 2, GREY]], cornice: 0.9, shutters: [0.1, DARK], lintel: ["arch", "stone"], win: [0.95, 2] };
const DENVER: Manner = { old: 0.52,
  rows: [["brick", 92, [...RED, "#a86a4c", "#b58a62"]], ["painted", 8, PALE]], homes: [["brick", 80, [...RED, "#a86a4c", "#b07a58", "#bd9468", "#9a5a44"]], ["wood", 10], ["stucco", 10, SAND]],
  trim: ["#ece8dc", "#e7e2d2", "#d9cdb6"], cornice: 0.7, shutters: [0.05, DARK], lintel: ["stone", "arch", "none"], win: [1, 1.7],
};
const SALTLAKE: Manner = { ...DENVER, homes: [["brick", 68, [...RED, "#b07a58", "#c0a37c"]], ["wood", 18], ["stucco", 14, SAND]] };
const PAINTED = ["#d9cfae", "#b9c7cc", "#e6e1d5", "#c8b0a0", "#a9b8a4", "#8fa3ad", "#e2cf9f", "#c9b7c0", "#d4c0a2", "#9aa7a0", "#efeadd", "#7f93a0"];
const SANFRANCISCO: Manner = { old: 0.8,
  rows: [["wood", 44, PAINTED], ["stucco", 56, ["#e6dcc8", "#d9c9a8", "#dfe0da", "#c9d2cf", "#e4cdb8", "#d8d4c6", "#c7bfae", "#e9dfb9", "#cfd9c8", "#d9bfae", "#efeadd"]]], homes: [["stucco", 60, ["#e6dcc8", "#dfe0da", "#e4cdb8", "#d8d4c6", "#efeadd"]], ["wood", 40, PAINTED]],
  trim: ["#f1eee6", "#efe8d8", "#f1eee6"], cornice: 1, crown: ["#f1eee6", "#efe8d8", "#e2d6b8"], shutters: [0, DARK], lintel: ["hood", "none"], doors: ["#5a2321", "#27403a", "#1f2a3a", "#6a4a2c", "#7a5a3a"], win: [1, 1.8], garage: 0.72,
};
const CREOLE = ["#e6e1d5", "#d8c68f", "#a9c0b0", "#c98f78", "#8fb0b8", "#e0b98a", "#c9a7a0", "#b9c79a", "#efece4", "#9aa9c0", "#d9a86a"], GREENS = ["#27463a", "#1f3a30", "#2f5a4a", "#26364a", "#5a2321"];
const NEWORLEANS: Manner = { old: 0.66, rows: [["stucco", 40, ["#d9c08f", "#cfa07e", "#e2d6bf", "#c9b089", "#b9785c", "#d8cbb4"]], ["brick", 26, RED], ["wood", 34, CREOLE]], homes: [["wood", 84, CREOLE], ["stucco", 8, PALE], ["brick", 8, RED]], trim: WHITE, cornice: 0.8, crown: WHITE, shutters: [0.78, GREENS], lintel: ["none", "stone"], win: [0.98, 2.2] };
const SAVANNAH: Manner = { old: 0.75, rows: [["brick", 48, ["#8f6a58", "#9c7762", "#86604f", ...RED]], ["stucco", 34, ["#d9c9ae", "#c9a98c", "#dfd9cb", "#b98d78", "#c4c0b0"]], ["wood", 18, PALE]], homes: [["wood", 74, [...WHITE, ...PALE]], ["brick", 20, RED], ["stucco", 6, PALE]], trim: WHITE, cornice: 0.95, crown: WHITE, shutters: [0.62, DARK], lintel: ["stone", "none"], win: [1, 2.1] };
const CHARLESTON: Manner = { old: 0.82, rows: [["stucco", 62, ["#e6cfa6", "#d9a98f", "#c9d2c0", "#e2d9c4", "#d8bf8f", "#b9c7cc", "#e8dcc6", "#c98f78"]], ["brick", 24, ["#8f5f4e", "#9a6a56"]], ["wood", 14, WHITE]], homes: [["wood", 74, [...WHITE, "#e6d9ae", "#c9d2cf"]], ["brick", 14, RED], ["stucco", 12, ["#e6cfa6", "#e2d9c4", "#d9a98f"]]], trim: WHITE, cornice: 0.95, crown: WHITE, shutters: [0.8, ["#16241e", "#1a1d20", "#1f3a30"]], lintel: ["none", "stone"], win: [1, 2.1] };
const MIAMI: Manner = { old: 0.12, rows: [["stucco", 100, ["#f0ece2", "#e8e0d0", "#f2e3cf", "#dfe8e4", "#f0d9c6", "#e9e2b8", "#d3e2e2"]]], homes: [["stucco", 100, ["#f0ece2", "#e8e0d0", "#ecd9bd", "#e6cfb4", "#dfe3dc", "#f2e9d6"]]], blocks: [["stucco", 100, ["#f0ece2", "#ece6da", "#f2e3cf", "#e6ecea", "#efe0cf"]]], trim: WHITE, cornice: 0.2, shutters: [0.04, DARK], lintel: ["none"], win: [1.4, 1.4] };
const KEYWEST: Manner = { old: 0.8, rows: [["wood", 90, [...WHITE, "#e6d9ae", "#c4d6d2", "#e8c9b8"]], ["stucco", 10, PALE]], homes: [["wood", 84, [...WHITE, ...WHITE, "#e6d9ae", "#c4d6d2", "#e8c9b8", "#b9cfd9"]], ["stucco", 16, PALE]], trim: WHITE, cornice: 0.5, shutters: [0.7, ["#2f5a4a", "#26463a", "#3a6b73", "#1f3a30", "#e8e4d8"]], lintel: ["none"], win: [0.95, 2] };
const SANTABARBARA: Manner = { old: 0.4, rows: [["stucco", 100, WHITE]], homes: [["stucco", 82, [...WHITE, ...SAND]], ["wood", 18]], blocks: [["stucco", 100, WHITE]], trim: ["#5a4030", "#efece4", "#4a3528"], cornice: 0, shutters: [0.12, ["#4a3528", "#27463a"]], lintel: ["none"], win: [1.1, 1.5] };
/** Oak Cliff to Tulsa: brick on nearly every house since the war. */
const TEXBRICK: Manner = { old: 0.08, rows: [["brick", 88, [...RED, "#a57c5c", "#b59674", "#9c6a4e"]], ["stucco", 12, SAND]], homes: [["brick", 80, [...RED, "#a57c5c", "#b59674", "#9c7a60", "#c2ab8c", "#a86f55"]], ["wood", 13], ["stone", 7, SAND]], trim: ["#ece8dc", "#e6dcc6", "#d9cdb6"], cornice: 0.4, shutters: [0.16, DARK], lintel: ["none", "arch"], win: [1.05, 1.6] };
const SANANTONIO: Manner = { old: 0.14, rows: [["stone", 34, ["#d6c7a5", "#cbb98f", "#dccfb2"]], ["brick", 36, ["#a57c5c", "#b59674", ...RED]], ["stucco", 30, SAND]], homes: [["brick", 42, ["#a57c5c", "#b59674", ...RED]], ["stone", 22, ["#d6c7a5", "#cbb98f", "#dccfb2"]], ["wood", 22], ["stucco", 14, SAND]], trim: ["#ece8dc", "#e6dcc6"], cornice: 0.5, shutters: [0.1, DARK], lintel: ["stone", "none"], win: [1.05, 1.7] };

const TORONTO: Manner = { old: 0.6, rows: [["brick", 82, [...RED, "#a86a4c", "#b89b70"]], ["painted", 10, PALE], ["stucco", 8, PALE]], homes: [["brick", 84, [...RED, "#a86a4c", "#b89b70", "#a5785a"]], ["wood", 8], ["stucco", 8, PALE]], trim: ["#ece8dc", "#e7e2d2", "#3c4a41", "#4a3a30"], cornice: 0.6, shutters: [0.03, DARK], lintel: ["arch", "stone"], win: [1, 1.8] };
const MONTREAL: Manner = { old: 0.66, rows: [["brick", 70, [...RED, "#a86a4c", "#8f6a52", "#b08a63"]], ["stone", 26, ["#a9a69c", "#b7b3a7", "#9b9a93"]], ["painted", 4, PALE]], homes: [["brick", 80, [...RED, "#a86a4c", "#b08a63"]], ["stone", 12, GREY], ["stucco", 8, PALE]], trim: ["#ece8dc", "#e7e2d2", "#3c4a41", "#5b2f2a"], cornice: 0.95, crown: ["#4d6459", "#5b2f2a", "#33302c", "#e4decc"], shutters: [0.02, DARK], lintel: ["stone", "arch"], win: [1, 1.95] };
const OLDQUEBEC: Manner = { old: 0.95, rows: [["stone", 58, ["#a9a69c", "#b0aa9c", "#9b9a93", "#8f8d86"]], ["brick", 18, RED], ["stucco", 24, ["#e8e2d2", "#e2d6bd", "#dcd5c4"]]], homes: [["stone", 40, GREY], ["wood", 40, WHITE], ["brick", 20, RED]], trim: ["#efece4", "#7b2d26", "#26364a", "#27463a"], cornice: 0.5, shutters: [0.12, ["#7b2d26", "#26364a", "#27463a"]], lintel: ["none", "stone"], win: [1, 1.75] };

/** Nearest first where they overlap: a centre, how far it reaches in kilometres, and the manner. */
const PLACES: [lat: number, lon: number, km: number, m: Manner][] = [
  [43.66, -79.4, 18, TORONTO], [45.52, -73.58, 14, MONTREAL], [46.813, -71.207, 1.6, OLDQUEBEC], [46.81, -71.22, 7, MONTREAL],
  [40.702, -73.985, 3, NEWYORK], [40.69, -73.96, 6.5, NEWYORK], [40.78, -73.965, 8, NEWYORK], [40.835, -73.915, 6, NEWYORK], [40.735, -74.04, 3.5, NEWYORK], [40.69, -73.84, 13, QUEENS],
  [42.352, -71.072, 2.6, BOSTON], [42.337, -71.078, 1.6, BOSTON], [42.33, -71.09, 10, TRIPLEDECKER], [42.262, -71.802, 7, TRIPLEDECKER], [41.824, -71.413, 7, TRIPLEDECKER],
  [39.98, -75.14, 15, PHILADELPHIA], [39.74, -75.55, 5, PHILADELPHIA], [40.336, -75.927, 4, PHILADELPHIA], [40.043, -76.306, 4, PHILADELPHIA], [39.963, -76.728, 3.5, PHILADELPHIA],
  [39.295, -76.61, 9, BALTIMORE], [38.905, -77.03, 9, WASHINGTON], [38.805, -77.05, 3, RICHMOND], [37.545, -77.45, 7, RICHMOND],
  [41.87, -87.67, 20, CHICAGO], [38.627, -90.245, 11, STLOUIS], [39.12, -84.51, 9, CINCINNATI], [38.25, -85.75, 9, LOUISVILLE], [40.44, -79.98, 10, PITTSBURGH], [43.04, -87.93, 9, MILWAUKEE],
  [39.735, -104.97, 11, DENVER], [40.75, -111.88, 9, SALTLAKE], [37.76, -122.445, 6.5, SANFRANCISCO], [34.42, -119.7, 5, SANTABARBARA],
  [29.965, -90.08, 12, NEWORLEANS], [32.073, -81.092, 4, SAVANNAH], [32.782, -79.935, 4, CHARLESTON], [25.79, -80.2, 28, MIAMI], [26.12, -80.15, 18, MIAMI], [24.555, -81.785, 5, KEYWEST],
  [32.85, -96.95, 55, TEXBRICK], [35.47, -97.52, 28, TEXBRICK], [36.13, -95.94, 22, TEXBRICK], [29.76, -95.42, 48, TEXBRICK], [29.43, -98.49, 24, SANANTONIO], [30.28, -97.74, 22, SANANTONIO],
];

/** Shops, offices and halls anywhere else in the country. East of the plains they are mostly brick, in the west mostly rendered. */
const EAST: Mix = [["brick", 60, [...RED, "#a57c5c", "#b09070"]], ["stucco", 16, SAND], ["concrete", 12, ["#b5afa3", "#a8a398", "#c2bcae"]], ["wood", 12]], WEST: Mix = [["stucco", 62, [...SAND, ...PALE]], ["brick", 16, [...RED, "#a57c5c"]], ["concrete", 16, ["#b9b3a7", "#c6bfb0", "#aaa59a"]], ["wood", 6]];
const SHEDS: Mix = [["metal", 46, ["#b9bbb6", "#a4a9a8", "#c9c4b4", "#8f9a9c"]], ["concrete", 36, ["#b5afa3", "#c6c0b2", "#a8a398"]], ["brick", 18, RED]];
/** Old houses built wall to wall in the towns of the North-east. */
export const TERRACES: Mix = [["brick", 62, RED], ["painted", 14, PALE], ["wood", 24]];
const CHURCHES: Mix = [["brick", 56, RED], ["stone", 18, GREY], ["wood", 26, WHITE]];
/** Share of houses from before the Second World War in the rest of the country, roughly as the census has it. */
const OLD: Record<string, number> = { northeast: 0.36, midwest: 0.32, plains: 0.3, chicago: 0.3, norcal: 0.18, pnw: 0.22, socal: 0.12, mountain: 0.16, southwest: 0.14, southeast: 0.12, texas: 0.07, florida: 0.05, desert: 0.03 };
export const oldShare = (lat: number, lon: number, region: string): number => mannerOf(lat, lon)?.old ?? OLD[region] ?? 0.2;
export const mixOf = (kind: string, west: boolean): Mix => kind === "warehouse" ? SHEDS : kind === "church" ? CHURCHES : west ? WEST : EAST;

let last: [number, number, Manner | null] = [NaN, NaN, null];
/** The manner of the city here, or nothing. */
export function mannerOf(lat: number, lon: number): Manner | null {
  if (last[0] === lat && last[1] === lon) return last[2];
  const m = PLACES.find(([a, b, km]) => Math.hypot((lat - a) * 111.3, (lon - b) * 111.3 * Math.cos((a * Math.PI) / 180)) < km)?.[3] ?? null;
  last = [lat, lon, m];
  return m;
}

/** Draws one of a mix: `h` picks the stuff, `k` its colour. */
export function draw(mix: Mix, h: number, k: number): { stuff: Stuff; colour?: string } {
  let t = h * mix.reduce((a, b) => a + b[1], 0);
  const [stuff, , cols] = mix.find((x) => (t -= x[1]) < 0) ?? mix[0];
  return { stuff, colour: cols && cols[Math.floor(k * cols.length) % cols.length] };
}
