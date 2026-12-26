import { finish, Mat, type Finish, type V2 } from "../render/mesh";
import type { Hero } from "./heroes";
import { redrawn, type Hole, type Plan } from "./kit";

/**
 * The park's Museum and Visitor Center, built to look like a group of farm buildings: a stone hall, a long red board
 * hall, the round "barn" of the Cyclorama and a crescent of galleries leaning against it. Outlines and roofs come from
 * the 2017 lidar and the 2021 aerial. The stone hall, the entrance front and the saloon's corner follow two photographs on
 * Wikimedia Commons (GettysburgVisitorCenter.JPG, Gettysburg Museum - Exterior.jpg); the boards on the drum and the
 * crescent carry those over, and no photograph of them has been checked.
 */
const P = (hex: string) => finish(Mat.Plain, hex);
const STONE = finish(Mat.Fieldstone, "#86837f"), RED = finish(Mat.Clapboard, "#6a2b27"), BLOCK = finish(Mat.Ashlar, "#a8a69f"), METAL = finish(Mat.Seam, "#a9aeb0"), BAND = P("#bdbab2"), WHITE = P("#e6e5e0"), FRAME = P("#7a7d7c"), TIMBER = P("#6d5138"), FLAT = P("#d3d2cc");
const LOOK = { wall: STONE, trim: WHITE, door: FRAME, lintel: "none" as const, panes: { across: 2, up: 2, down: 2 }, cornice: 0, winW: 1.2, winH: 1.5 };
const every = (from: number, to: number, step: number, make: (at: number) => Hole): Hole[] => { const n = Math.floor((to - from) / step + 0.001); return Array.from({ length: n + 1 }, (_, i) => make(from + i * step)); };
const C: V2 = [433.5, 2146.5], at = (x: number, z: number): V2 => [x - C[0], z - C[1]], round = (r: number, a: number): V2 => [Math.sin(a) * r, -Math.cos(a) * r];
const glass = (at: number, w = 3.4, h = 2.7, y = 1.35): Hole => ({ at, y, w, h, kind: "shop" });

/** Upright walls round an outline, listed so that the outside is on the right. */
function walls(p: Plan, ring: V2[], top: number, wall: Finish, base: number, foot: Finish, open: (len: number, i: number) => Hole[] = () => []): void {
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], s = p.side(a, b), l = Math.hypot(b[0] - a[0], b[1] - a[1]), holes = open(l, i);
    if (base > -4) s.wall("+v", 0, [[0, -5], [l, -5], [l, Math.min(base, top)], [0, Math.min(base, top)]], foot, holes.filter((h) => h.y < base));
    if (top > base) s.wall("+v", 0, [[0, base], [l, base], [l, top], [0, top]], wall, holes.filter((h) => h.y >= base), true);
  });
}

export const VISITOR_CENTER: Hero = {
  ...redrawn(C[0], C[1], 0, 24.3, LOOK, METAL, [], (p) => {
    // the Cyclorama drum, twelve sided, with a ridged metal cone and a lantern
    const n = 12, drum = Array.from({ length: n }, (_, i) => round(23.4, (-i / n) * Math.PI * 2));
    walls(p, drum, 19.8, RED, 7.5, BLOCK);
    for (let i = 0; i < n; i++) {
      const [a, b] = [round(24.5, (i / n) * Math.PI * 2), round(24.5, ((i + 1) / n) * Math.PI * 2)], [c, d] = [round(1.9, (i / n) * Math.PI * 2), round(1.9, ((i + 1) / n) * Math.PI * 2)];
      p.sheet([...a, 19.7], [...b, 19.7], [...d, 25.2], [...c, 25.2], METAL); p.sheet([...a, 19.35], [...b, 19.35], [...b, 19.72], [...a, 19.72], WHITE); p.sheet([...c, 25], [...d, 25], [...d, 26.9], [...c, 26.9], FRAME); p.sheet([...c, 26.9], [...d, 26.9], [0, 0, 28], [0, 0, 28], METAL);
    }
    // the crescent: four long facets climbing from the outer wall to the drum
    const outer = [at(425, 2097.5), at(399, 2115.6), at(388.1, 2137.5), at(389.5, 2162.4), at(407.7, 2189.2)], inner = outer.map((q): V2 => { const a = Math.atan2(q[0], -q[1]); return round(23.2, a); });
    const low = 4.9, high = 13.2;
    for (let i = 0; i < 4; i++) {
      const [a, b, c, d] = [outer[i], outer[i + 1], inner[i + 1], inner[i]], out = (q: V2): V2 => { const l = Math.hypot(...q); return [q[0] * (1 + 1 / l), q[1] * (1 + 1 / l)]; };
      const l = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const face = p.side(b, a); // walked south to north the outside is on the left, so turn about
      face.wall("-v", 0, [[0, -5], [l, -5], [l, 0.6], [0, 0.6]], BLOCK); face.wall("-v", 0, [[0, 0.6], [l, 0.6], [l, low], [0, low]], RED, [], true);
      p.sheet([...out(a), low - 0.25], [...out(b), low - 0.25], [...c, high], [...d, high], METAL); p.sheet([...out(a), low - 0.55], [...out(b), low - 0.55], [...out(b), low - 0.24], [...out(a), low - 0.24], WHITE);
    }
    for (const i of [0, 4]) {
      const l = Math.hypot(outer[i][0] - inner[i][0], outer[i][1] - inner[i][1]), s = p.side(i ? outer[i] : inner[i], i ? inner[i] : outer[i]);
      const cut: V2[] = i ? [[l, 0.6], [l, high - 0.1], [0, low], [0, 0.6]] : [[l, 0.6], [l, low], [0, high - 0.1], [0, 0.6]];
      for (const way of ["+v", "-v"] as const) { s.wall(way, 0, [[0, -5], [l, -5], [l, 0.6], [0, 0.6]], BLOCK); s.wall(way, 0, cut, RED, [], true); }
    }
    // flat-roofed links between the parts
    const link = [at(427.5, 2113.5), at(419, 2165), at(416.5, 2176), at(427, 2195), at(481, 2160), at(476, 2153), at(459.2, 2153), at(457, 2113.5)];
    walls(p, link, 7.3, STONE, 7.3, STONE, (l, i) => (i === 7 ? every(4, l - 4, 5.5, (x) => glass(x)) : i === 2 ? every(3.5, l - 5, 5, (x) => glass(x, 3.2, 2.6, 0.2)) : i === 4 ? [glass(l / 2)] : []));
    p.deck(link, 7.15, FLAT); const plant = [at(429.3, 2181.3), at(436.3, 2190), at(457, 2178), at(450, 2168)];
    walls(p, plant, 11.3, METAL, 7, METAL); p.deck(plant, 11.2, FLAT);

    // the long red hall: glass behind a stone-posted walk, small square windows above
    const h = p.turn(...at(464.9, 2127), 86.6), bays = every(-21.5, 23, 4.4, (u) => glass(u, 3.3, 2.7));
    h.block({ u: [-24.6, 25.6], v: [-7.1, 7], roof: [[-7.1, 8.7], [0, 12.4], [7, 8.8]], wall: RED, base: [4.6, STONE], upright: true, eave: 0.5, verge: 0.6, open: { "-v": [...bays, ...every(-21.5, 23, 4.4, (u) => ({ at: u, y: 7, w: 0.85, h: 0.85 }))], "-u": [{ at: 0, y: 9.4, w: 0.9, h: 0.9 }, glass(-3.5), glass(3.5)] } });
    h.block({ u: [-19, 26], v: [-11, -7.1], roof: [[-11, 4.35], [-7.1, 6.4]], wall: STONE, skip: ["+u", "-u", "+v", "-v"], eave: 0.4, verge: 0.3 });
    for (let u = -18.6; u < 26; u += 4.4) { h.box(u, -10.6, -1, 0.75, 2.9, 0.75, STONE, ""); h.box(u, -10.6, 1.9, 0.28, 2.5, 0.28, TIMBER, ""); }
    h.box(3.5, -10.6, 4.1, 45, 0.28, 0.24, TIMBER, "");
    h.chimney(-21.5, 2.2, 10, 13.6, 1.6, 1, STONE);

    // the stone hall, its gable and balcony toward the entrance
    const g = p.turn(...at(457, 2184.1), -33.3), up = (u: number): Hole => ({ at: u, y: 6.9, w: 1.05, h: 1.7 });
    g.block({ u: [-34.8, 35.4], v: [-7.2, 7.1], roof: [[-7.2, 10.2], [0, 14.2], [7.1, 10.3]], wall: STONE, from: -5, eave: 0.55, verge: 0.5, open: {
      "+u": [{ at: 0, y: 11, w: 0.75, h: 1.3 }, { at: -4, y: 7.2, w: 0.95, h: 1.6 }, { at: 0.6, y: 6.3, w: 1.5, h: 2.4, kind: "door" }, { at: -4.6, y: 1.35, w: 3, h: 3, kind: "gap" }, { at: 0, y: 1.35, w: 3, h: 3, kind: "gap" }, { at: 4.6, y: 1.35, w: 3, h: 3, kind: "gap" }],
      "-u": [{ at: 0, y: 11, w: 0.75, h: 1.3 }, up(-3.6), up(3.6)], "+v": every(-31, 32, 6.3, up), "-v": [...every(8, 32, 6, up), glass(30, 3.4, 3), glass(24, 3.4, 3)] } });
    g.box(35.45, 0, 4.4, 0.16, 0.5, 14.2, BAND, ""); // the concrete band over the entrance piers
    g.box(36.2, 0.6, 6, 1.7, 0.45, 3.4, WHITE, ""); g.rail(37, -1.05, 37, 2.25, 6.45, 1.05, WHITE); for (const v of [-1.05, 2.25]) { g.rail(35.4, v, 37, v, 6.45, 1.05, WHITE); g.box(36, v, 5.1, 1.1, 0.22, 0.22, TIMBER, ""); }
    g.block({ u: [-33, 28], v: [7.1, 10.4], roof: [[7.1, 6.9], [10.4, 5.3]], wall: STONE, from: -5, skip: ["-v"], eave: 0.35, open: { "+v": every(-29, 25, 6, (u) => glass(u, 3.6, 2.6, 1.6)) } });
  }),
  parts: ([
    [Array.from({ length: 12 }, (_, i) => { const q = round(23.4, (i / 12) * Math.PI * 2); return [q[0] + C[0], q[1] + C[1]] as V2; }), 20],
    ...[[425, 2097.5, 399, 2115.6], [399, 2115.6, 388.1, 2137.5], [388.1, 2137.5, 389.5, 2162.4], [389.5, 2162.4, 407.7, 2189.2]].map(([a, b, c, d]) => {
      const k = (x: number, z: number): V2 => { const l = Math.hypot(x - C[0], z - C[1]); return [C[0] + ((x - C[0]) * 23) / l, C[1] + ((z - C[1]) * 23) / l]; };
      return [[[a, b], k(a, b), k(c, d), [c, d]], 5];
    }),
    [[[456.3, 2101.2], [470.5, 2100.8], [473.7, 2152.5], [459.2, 2153.3]], 10], [[[430.5, 2212], [424.5, 2196.8], [482.5, 2159.2], [490.2, 2171.8]], 11],
    [[[427.5, 2113.5], [457, 2113.5], [459.2, 2153], [476, 2153], [481, 2160], [427, 2195], [416.5, 2176], [419, 2165]], 7],
  ] as [V2[], number][]).map(([q, h]) => ({ p: q.flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)]), y: 20.6, g: 24.3, t: "flat" as const, e: 24.3 + h, r: 24.3 + h })),
};

/** The Refreshment Saloon: red boards over grey block. */
export const SALOON: Hero = redrawn(453.5, 2224, 86, 23.3, { ...LOOK, wall: RED }, METAL, [[-15, 17.6, -9, 12.6, 6]], (p) => {
  const big = (u: number) => glass(u, 2.6, 2.3, 2.5);
  p.block({ u: [-15.4, 17.8], v: [-9, 12.6], roof: [[-9, 6.7], [-3.2, 7.2], [3, 10.1], [12.6, 5.9]], wall: RED, base: [2.4, BLOCK], from: -5, upright: true, eave: 0.5, verge: 0.5, open: { "-v": every(-12, 14, 5.2, big), "+v": every(-12, 14, 5.2, big), "-u": [big(-5), big(0), big(5)], "+u": [big(-3), big(5)] } });
});
