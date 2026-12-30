import { finish, Mat, type Finish, type V2, type V3 } from "../render/mesh";
import type { Look, WallPen } from "./facade";
import { bandsOf, chimney, type Hero } from "./heroes";

/**
 * Chambersburg Street from the square to Washington Street, front by front, from KartaView street
 * sequences 1299583 and 1299872 (October 2018, CC BY-SA 4.0). Colours, materials, window counts, bays,
 * awnings and doors are read from the photos; overall sizes come from the lidar and names from the map.
 * Street trees hide the upper floors of numbers 365152 and 382706 in part, and those are filled in.
 */
type Rows = NonNullable<Parameters<typeof bandsOf>[0]["rows"]>;
const P = (hex: string) => finish(Mat.Plain, hex);
const B = (hex: string) => finish(Mat.Brick, hex);
const paint = (hex: string) => finish(Mat.PaintedBrick, hex);
const ring = (...v: number[]) => v.map((q) => Math.round(q * 100));
const box = (x0: number, z0: number, x1: number, z1: number, y: number, e: number, r = e): NonNullable<Hero["parts"]> =>
  [{ p: ring(x0, z0, x1, z0, x1, z1, x0, z1), y, t: r === e ? "flat" : "shed", ax: 0, e, r }];
const WHITE = P("#e8e5db"), CREAM = P("#d9cfb2"), RED = P("#8e2433"), TILE = finish(Mat.Slate, "#b5673f"), STONE = finish(Mat.Concrete, "#c4bdae"), IRON = P("#1f2022");
const ONE = { across: 1, up: 1, down: 1 }, TWO = { across: 2, up: 1, down: 1 }, SIX = { across: 3, up: 2, down: 2 }, SIX_ONE = { across: 3, up: 2, down: 1 };

/** Stacks window rows on one face of a bay, with its own trim. */
function face(p: WallPen, look: Look, g: number, y0: number, y1: number, rows: Rows): void {
  const part = { e: g + y1 } as never;
  const bands = bandsOf({ g, rows }, { part, len: p.len, normal: p.n, base: g + y0, top: g + y1, mid: [0, 0] });
  if (!bands.length) p.rect(0, g + y0, p.len, g + y1, look.wall);
  for (const b of bands) p.band(b, look);
}

/** A bay (three faces) or a bow (many), closed above and below. */
function bay(p: WallPen, plan: V2[], look: Look, g: number, y0: number, y1: number, rows: (i: number, len: number) => Rows, cap: Finish = look.trim): void {
  for (let i = 0; i < plan.length - 1; i++) {
    const f = p.facet(plan[i][0], plan[i][1], plan[i + 1][0], plan[i + 1][1], look);
    face(f, look, g, y0, y1, rows(i, f.len));
    f.block(-0.03, g + y1 - 0.12, f.len + 0.03, g + y1 + 0.1, 0, 0.12, cap, "");
    f.block(-0.02, g + y0 - 0.1, f.len + 0.02, g + y0 + 0.12, 0, 0.07, cap, "");
  }
  const at = (v: V2, y: number, k = 1): V3 => p.p(v[0], g + y, v[1] * k);
  for (let i = 1; i < plan.length - 1; i++) {
    p.m.tri(at(plan[0], y1 + 0.1), at(plan[i], y1 + 0.1), at(plan[i + 1], y1 + 0.1), cap);
    p.m.tri(at(plan[0], y0 - 0.1), at(plan[i + 1], y0 - 0.1), at(plan[i], y0 - 0.1), cap);
  }
}
const canted = (c: number, w: number, out: number, cheek = out * 0.8): V2[] => [[c - w / 2, 0], [c - w / 2 + cheek, out], [c + w / 2 - cheek, out], [c + w / 2, 0]];
const bowed = (c: number, w: number, out: number, n = 7): V2[] => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n); return [c + (Math.cos(a) * w) / 2, Math.sin(a) * out] as V2; });

const beam = (p: WallPen, x0: number, y0: number, x1: number, y1: number, w: number, f: Finish) => {
  const L = Math.hypot(x1 - x0, y1 - y0), a = ((y1 - y0) / L) * w / 2, b = ((x1 - x0) / L) * w / 2;
  p.m.quad(p.p(x0 + a, y0 - b, 0.045), p.p(x1 + a, y1 - b, 0.045), p.p(x1 - a, y1 + b, 0.045), p.p(x0 - a, y0 + b, 0.045), f);
};
const steps = (p: WallPen, at: number, w: number, g: number, h: number) => { const n = Math.ceil(h / 0.17); for (let i = 0; i < n; i++) p.block(at - w / 2, g - 0.3, at + w / 2, g + h - i * 0.17, 0, 0.9 + i * 0.28, STONE); };
const rail = (p: WallPen, x0: number, x1: number, y: number, z: number) => {
  p.block(x0, y + 0.95, x1, y + 1, z - 0.02, z + 0.02, IRON, "");
  for (let x = x0; x <= x1; x += 0.28) p.block(x - 0.012, y, x + 0.012, y + 0.95, z - 0.012, z + 0.012, IRON, "ut");
};

/** The two halves of the dark brick building with tiled eaves: a triple window on each floor, shutters outside. */
function tiled(x0: number, x1: number, back: number, name: string[], oval: boolean): Hero {
  const g = 31.4;
  return {
    parts: box(x0, back, x1, -10.5, g - 0.1, g + 10.0),
    look: { wall: B("#74392d"), trim: CREAM, door: P("#5f6e63"), lintel: "none", lintelFinish: B("#6b3429"), panes: SIX_ONE, cornice: 0 },
    parapet: 0.12,
    walls: {
      W: { rows: [] }, E: { rows: [] },
      S: { g, shop: { h: 3.05, f: CREAM, units: 1 }, rows: [4.55, 7.35].map((s) => ({ s, h: 1.6, w: 0.68, x: [-0.74, 0, 0.74].map((d) => (x1 - x0) / 2 + d) })),
        extra: (p, y) => {
          const c = p.len / 2, green = P("#8b9d95");
          for (const s of [4.55, 7.35]) { for (const d of [-1.4, 1.4]) p.block(c + d - 0.2, y + s, c + d + 0.2, y + s + 1.6, 0.01, 0.06, green); p.block(c - 1.1, y + s - 0.1, c + 1.1, y + s, 0, 0.1, CREAM); }
          p.block(0, y, p.len, y + 0.6, 0.0, 0.12, B("#8a4a3a"));
          for (let x = 0.5; x < p.len - 0.4; x += 0.42) p.block(x - 0.015, y + 0.65, x + 0.015, y + 2.0, 0, 0.03, CREAM); // small-paned shop windows
          for (const h of [1.1, 1.55]) p.block(0.4, y + h - 0.015, p.len - 0.4, y + h + 0.015, 0, 0.03, CREAM);
          p.awning(0, p.len, y + 4.2, 1.25, TILE, 1.0);
          p.awning(-0.05, p.len + 0.05, y + 10.5, 1.0, TILE, 1.1);
          for (let x = 0.4; x < p.len; x += 1.1) p.block(x - 0.06, y + 9.1, x + 0.06, y + 9.3, 0, 0.75, P("#8f8468"));
          p.sign(name, c, y + 2.5, oval ? 1.5 : 3.0, 0.5, oval ? "#c9b13c" : "#e6e0cf", oval ? "#3a2f1a" : "#7c2a2a", false, 0.16);
        } },
    },
  };
}

export const CHAMBERSBURG: Record<string, Hero> = {
  // ---- north side, west to east
  w1071333969: { // white clapboard house with its blank side to the car park
    look: { wall: finish(Mat.Clapboard, "#e9e7e0"), trim: WHITE, door: P("#6d7a6d"), shutter: undefined, lintel: "none", panes: TWO, cornice: 0 },
    walls: { W: { rows: [] }, S: { g: 31.5, shop: { h: 2.9, f: CREAM, units: 2, awning: P("#e2ddcd") }, rows: [{ s: 4.15, h: 1.55, w: 0.85, n: 3 }], extra: (p, g) => p.sign(["A&A Village Treasures"], p.len / 2, g + 2.75, 3.6, 0.36, "#d9cfb2", "#3d3a34", false, 0.14) } },
  },
  w1071356355: tiled(-147.5, -143.2, -29.6, ["Thai Elephant Walk"], false),
  w1071356356: tiled(-143.2, -139.0, -22.9, ["The Glass", "Slipper"], true),
  w1071356357: { // orange brick with a bowed brownstone-trimmed front
    parts: box(-137.8, -23, -129.5, -10.6, 31.3, 41.6),
    look: { wall: B("#b0523a"), trim: P("#7d5145"), door: P("#3d2620"), lintel: "stone", lintelFinish: finish(Mat.Concrete, "#8a5546"), panes: ONE, cornice: 0.95, corniceFinish: P("#7a4a3e") },
    walls: {
      W: { rows: [] },
      S: { g: 31.4, shop: { h: 3.5, f: P("#2b2927"), units: 2 }, rows: [4.6, 7.3].map((s) => ({ s, h: 1.8, w: 0.8, x: [5.6, 7.1] })),
        extra: (p, g) => {
          const look = { ...p.look, lintel: "none" as const };
          bay(p, bowed(2.6, 4.0, 1.0), look, g, 3.9, 10.55, (i) => (i > 0 && i < 6 && i % 2 ? [4.6, 7.3].map((s) => ({ s, h: 1.8, w: 0.62, n: 1 })) : []), P("#7a4a3e"));
          const plan = bowed(2.6, 4.06, 1.04);
          for (let i = 0; i < 7; i++) { const f = p.facet(plan[i][0], plan[i][1], plan[i + 1][0], plan[i + 1][1]); f.block(0, g + 9.35, f.len, g + 10.1, 0, 0.05, P("#8f5a4b")); f.block(0, g + 6.5, f.len, g + 6.75, 0, 0.05, P("#8f5a4b")); f.block(-0.05, g + 10.3, f.len + 0.05, g + 10.7, 0, 0.3, P("#6f4438"), ""); }
          p.block(4.8, g + 9.35, p.len, g + 9.6, 0, 0.06, P("#8f5a4b"));
          p.awning(4.6, p.len - 0.3, g + 3.3, 1.1, P("#77776f"), 0.6);
          p.sign(["22(9) Vintage Wares"], 2.6, g + 3.12, 2.8, 0.4, "#2b2927", "#d8d0bd", false, 0.2);
        } },
    },
  },
  w1071356353: { // cream painted brick with sky-blue trim over a navy shopfront
    look: { wall: paint("#ebe5cf"), trim: P("#7da2c2"), door: P("#2d2f63"), lintel: "arch", lintelFinish: P("#7da2c2"), panes: ONE, cornice: 1.0, corniceFinish: P("#86abc9") },
    walls: { S: { g: 31.45, shop: { h: 3.65, f: P("#2c2e62"), units: 1 }, rows: [{ s: 4.45, h: 1.9, w: 0.95, n: 3 }, { s: 7.25, h: 1.65, w: 0.95, n: 3 }],
      extra: (p, g) => { p.block(0, g + 3.55, p.len, g + 3.75, 0, 0.35, P("#26284f")); p.sign(["WildRoot"], p.len / 2, g + 3.3, 2.6, 0.4, "#2c2e62", "#e5dfc8", false, 0.2); } } },
  },
  w1071333967: { // half-timbered pub with a tiled roof
    look: { wall: finish(Mat.Plaster, "#e9e2bf"), trim: P("#2f7d4c"), door: P("#2f7d4c"), lintel: "none", panes: { across: 3, up: 3, down: 3 }, cornice: 0 },
    roof: TILE,
    walls: { S: (w) => (w.mid[1] < -12 ? undefined : { g: 31.5, shop: { h: 3.3, f: P("#2a6b42"), units: 2 }, rows: [{ s: 4.25, h: 1.45, w: 0.75, x: [1.2, 3.1, 6.1, 8.0] }, { s: 6.65, h: 1.35, w: 0.75, x: [1.2, 3.1, 6.1, 8.0] }],
      extra: (p, g) => {
        const t = P("#2f7d4c"), L = p.len;
        for (const y of [3.75, 6.25, 8.5]) p.block(0, g + y, L, g + y + 0.2, 0, 0.06, t);
        for (const x of [0.05, 2.15, 4.6, 7.05, L - 0.2]) p.block(x, g + 3.75, x + 0.16, g + 8.6, 0, 0.06, t);
        for (const [y0, y1] of [[3.95, 6.25], [6.45, 8.5]]) for (const [a, b] of [[4.55, 3.7], [4.75, 5.6]]) beam(p, a, g + y0, b, g + y1, 0.14, t);
        p.awning(3.9, L + 0.1, g + 3.75, 1.3, finish(Mat.Slate, "#c98544"), 0.75);
        p.sign(["The Gettysburger Co."], 6.5, g + 2.85, 3.4, 0.4, "#1f4a30", "#eee3b8", false, 0.2);
      } }) },
  },
  w1071333968: { // James Gettys Hotel: white stucco, a dark red awning over every window
    parts: [...box(-109.2, -24.9, -96.1, -10.7, 31.4, 44.2), ...box(-109.2, -36.1, -96.1, -24.9, 31.2, 38.5)],
    look: { wall: finish(Mat.Plaster, "#e4e2db"), trim: P("#33343a"), door: P("#2c2422"), lintel: "none", lintelFinish: B("#8a5442"), panes: ONE, cornice: 0.95, corniceFinish: P("#5d7288") },
    walls: {
      W: { rows: [], wall: B("#7a4033") }, E: { rows: [], wall: B("#7a4033") },
      S: (w) => (w.mid[1] < -12 ? undefined : { g: 31.6, shop: { h: 3.7, f: P("#3a302c"), units: 3 }, rows: [4.65, 7.1, 9.55].map((s) => ({ s, h: 1.45, w: 0.95, n: 5, awning: RED })),
        extra: (p, g) => {
          const gold = P("#b08f45"), L = p.len;
          p.block(0, g, L, g + 0.75, 0.02, 0.14, B("#b5674f"));
          p.block(0, g + 3.75, L, g + 3.98, 0, 0.2, P("#2f3e57"));
          p.awning(0.2, 4.9, g + 3.75, 1.5, RED, 1.15); p.awning(L - 4.9, L - 0.2, g + 3.75, 1.5, RED, 1.15);
          p.block(5.1, g + 3.1, L - 5.1, g + 3.55, 0, 1.9, gold, "");
          p.sign(["JAMES GETTYS HOTEL"], L - 2.6, g + 2.72, 3.6, 0.36, "#8e2433", "#f1ece0", false, 1.53);
          for (const x of [5.0, L - 5.0]) p.m.lathe(p.p(x, g + 3.98, 0.25), [[0.1, 0], [0.17, 0.25], [0.12, 0.6], [0.05, 0.7], [0, 0.85]], gold, 8);
        } }),
    },
  },
  w1071356360: { // two black timbered oriels with white panels between brick piers
    parts: [{ p: ring(-96, -21.4, -88.1, -21.4, -88.1, -10.75, -96, -10.75), y: 31.6, t: "gable", ax: 0, m: 0.5, e: 41.1, r: 44.0 }],
    look: { wall: B("#7b3d30"), trim: P("#2b2d31"), door: P("#23211f"), lintel: "none", panes: SIX, cornice: 0 },
    roof: TILE,
    walls: { E: { rows: [] }, S: { g: 31.8, shop: { h: 3.4, f: P("#22282a"), units: 1 }, rows: [],
      extra: (p, g) => {
        const black = P("#2b2d31"), panel = P("#e9e7e0"), look: Look = { ...p.look, wall: black, trim: black };
        for (const c of [2.15, p.len - 2.15]) {
          const plan = canted(c, 3.2, 0.8, 0.75);
          bay(p, plan, look, g, 3.95, 9.0, (i) => [5.05, 7.4].map((s) => ({ s, h: 1.35, w: 0.72, n: i === 1 ? 2 : 1 })).map((r) => (i === 1 ? { ...r, x: [0.45, 1.25] } : r)), P("#7e2b2e"));
          for (let i = 0; i < 3; i++) {
            const f = p.facet(plan[i][0], plan[i][1], plan[i + 1][0], plan[i + 1][1]);
            f.rect(0.12, g + 6.55, f.len - 0.12, g + 7.2, panel, 0.02);
            const n = i === 1 ? 5 : 3;
            for (let k = 0; k < n; k++) f.rect(0.14 + ((f.len - 0.2) * k) / n, g + 4.25, 0.14 + ((f.len - 0.2) * (k + 0.68)) / n, g + 4.8, panel, 0.02);
          }
        }
        p.block(0, g + 9.0, p.len, g + 9.3, 0, 0.9, black, "");
        p.awning(0.2, p.len - 0.2, g + 3.6, 1.4, RED, 1.05);
        p.sign(["Adams County Winery"], p.len / 2, g + 2.72, 3.0, 0.32, "#8e2433", "#e6c86a", false, 1.43);
      } } },
  },
  w1071356359: { // narrow white front with purple windows and a blue awning
    look: { wall: paint("#e9e8e4"), trim: P("#57488a"), door: P("#57488a"), lintel: "stone", lintelFinish: P("#57488a"), panes: ONE, cornice: 0.7, corniceFinish: WHITE },
    walls: { S: { g: 31.95, shop: { h: 3.2, f: P("#d9d8d2"), units: 1, awning: P("#2c4c96") }, rows: [{ s: 3.9, h: 1.9, w: 0.95, n: 2 }, { s: 6.55, h: 1.7, w: 0.95, n: 2 }],
      extra: (p, g) => p.sign(["Army Surplus - All Wars"], p.len / 2, g + 3.0, 3.4, 0.34, "#2c4c96", "#eceae0", false, 0.2) } },
  },
  w1071356361: { // red brick with cream window hoods
    look: { wall: B("#97473a"), trim: P("#d8cbac"), door: P("#3a2622"), lintel: "hood", lintelFinish: P("#d8cbac"), panes: ONE, cornice: 0.95, corniceFinish: P("#a5806a") },
    walls: { S: { g: 32.15, shop: { h: 3.5, f: P("#d6cdb6"), units: 3 }, rows: [{ s: 4.2, h: 1.7, w: 0.85, n: 4 }, { s: 6.55, h: 1.2, w: 0.85, n: 4 }],
      extra: (p, g) => { p.awning(p.len - 3, p.len - 0.3, g + 3.2, 1.0, P("#9c2f33"), 0.65); p.sign(["Lord Nelson's Gallery"], p.len / 2, g + 3.28, 3.8, 0.36, "#d6cdb6", "#4a2a24", false, 0.2); } } },
  },

  // ---- south side, west to east (openings are listed from the left as you face them, so from the east)
  w1071382707: { // corner of Washington Street: orange brick, teal shop window
    look: { wall: B("#b06c40"), trim: P("#d9dfe0"), door: P("#4f9aa2"), lintel: "stone", lintelFinish: P("#9aa3a0"), panes: ONE, cornice: 0.8, corniceFinish: P("#3f5a5e") },
    walls: {
      N: { g: 31.5, rows: [{ s: 0.75, h: 2.0, w: 0.9, x: [1.2] }, { s: 0.35, h: 2.3, w: 1.0, x: [2.9], kind: "door" }, { s: 4.0, h: 1.75, w: 0.9, x: [1.2, 3.3, 5.3, 7.1] }, { s: 7.15, h: 1.75, w: 0.9, x: [1.2, 3.3, 5.3, 7.1] }],
        extra: (p, g) => {
          const teal = P("#4f9aa2"), look: Look = { ...p.look, wall: teal, trim: teal, shop: teal, lintel: "none" };
          bay(p, [[4.4, 0], [4.4, 0.7], [7.6, 0.7], [7.6, 0]], look, g, 0.05, 2.95, (i) => [{ s: 0.85, h: 1.85, w: i === 1 ? 1.4 : 0.5, n: i === 1 ? 2 : 1, kind: "shop" }], teal);
          p.awning(4.0, 8.1, g + 3.95, 1.35, finish(Mat.Slate, "#6e6a62"), 0.85);
          for (const x of [4.15, 7.95]) beam(p, x, g + 2.4, x, g + 3.2, 0.2, teal);
          for (const x of [4.15, 7.95]) p.block(x - 0.07, g + 2.95, x + 0.07, g + 3.12, 0, 1.25, teal, "");
          p.sign(["Calimore Creations"], 6, g + 3.12, 2.6, 0.3, "#4f9aa2", "#f0eee2", false, 0.75);
        } },
      W: { g: 31.5, rows: [0.95, 4.0, 7.15].map((s, i) => ({ s, h: 1.65, w: 0.95, x: i ? [2.2, 6.0, 10] : [2.2, 6.6] })),
        extra: (p, g) => { p.block(0, g - 0.6, p.len, g + 0.35, 0, 0.06, finish(Mat.Ashlar, "#8d857a")); } },
    },
  },
  w1071382706: { // Ernie's Texas Lunch: dark red brick under an ornate cream cornice
    look: { wall: B("#8b4738"), trim: P("#cdbd98"), door: P("#4b3324"), lintel: "hood", lintelFinish: P("#cdbd98"), panes: ONE, cornice: 1.35, corniceFinish: P("#c9b98f") },
    walls: { N: { g: 31.45, shop: { h: 3.6, f: P("#c4b48e"), units: 3 }, rows: [{ s: 4.3, h: 1.75, w: 0.9, n: 5 }, { s: 7.0, h: 1.3, w: 0.9, n: 5 }],
      extra: (p, g) => {
        p.block(0.3, g + 0.1, p.len - 0.3, g + 0.75, 0.02, 0.1, P("#7e2f2c"));
        for (let i = 0; i <= 6; i++) p.block((p.len - 0.24) * i / 6, g, (p.len - 0.24) * i / 6 + 0.24, g + 3.5, 0, 0.16, P("#cdbd98"));
        for (const x of [0.3, p.len / 2, p.len - 0.3]) p.block(x - 0.35, g + 9.4, x + 0.35, g + 10.15, -0.2, 0.35, P("#c9b98f"), "");
        p.sign(["Ernie's Texas Lunch"], p.len / 2, g + 3.3, 3.6, 0.42, "#8a2f2a", "#f0e6cc", false, 0.2);
      } } },
  },
  w1071382705: { // white front, dark shop with a green awning and a railed terrace
    look: { wall: paint("#dfded7"), trim: P("#ecebe4"), door: P("#24262a"), lintel: "stone", lintelFinish: P("#e6e4dc"), panes: TWO, cornice: 0.7, corniceFinish: P("#5a5752") },
    walls: { N: { g: 31.5, shop: { h: 3.4, f: P("#25272b"), units: 1, awning: P("#23503c") }, rows: [{ s: 4.1, h: 1.6, w: 0.9, n: 3 }, { s: 6.75, h: 1.4, w: 0.9, n: 3 }], extra: (p, g) => { p.block(0.3, g - 0.2, p.len - 0.3, g + 0.18, 0, 1.6, STONE); rail(p, 0.3, p.len - 0.3, g + 0.18, 1.55); } } },
  },
  w1071382704: greyHouse(), w1071382703: greyHouse(),
  w1071382701: { // red brick, white shutters beside the ground-floor windows, white door up a few steps
    look: { wall: B("#9a533d"), trim: WHITE, door: P("#e8e6de"), shutter: WHITE, lintel: "none", panes: SIX, cornice: 0.35, corniceFinish: WHITE },
    walls: { N: { g: 31.5, rows: [{ s: 0.75, h: 2.25, w: 1.0, x: [7.3], kind: "door" }, { s: 1.1, h: 1.75, w: 0.95, x: [1.5, 3.7], shutters: true }, { s: 4.05, h: 1.6, w: 0.95, x: [1.5, 3.7, 5.6, 7.4] }, { s: 6.95, h: 1.4, w: 0.95, x: [1.5, 3.7, 5.6, 7.4] }],
      extra: (p, g) => { p.block(0, g - 0.4, p.len, g + 0.4, 0, 0.05, finish(Mat.Ashlar, "#77706a")); steps(p, 7.3, 1.7, g, 0.7); rail(p, 6.5, 8.1, g + 0.7, 0.86); p.block(0.08, g, 0.2, g + 9.3, 0, 0.1, WHITE); } } },
  },
  w1071365153: { // white painted brick, black arch-headed windows, and its cream neighbour under the same dark cornice
    parts: box(-109, 9.5, -101, 24, 31.7, 41.0),
    look: { sash: P("#26282a"), wall: paint("#dcd9cc"), trim: P("#25262a"), door: P("#25262a"), lintel: "arch", lintelFinish: paint("#cfccbe"), panes: ONE, cornice: 0.75, corniceFinish: P("#3b312c") },
    walls: {
      W: { g: 31.7, rows: [{ s: 0.8, h: 2.0, w: 1.0, x: [6, 11.8] }, { s: 3.95, h: 1.7, w: 1.05, x: [6, 11.8] }, { s: 6.85, h: 1.6, w: 1.05, x: [6, 11.8] }] },
      N: { g: 31.9, rows: [{ s: 0.6, h: 2.2, w: 1.15, x: [1.7, 5.3, 7.0] }, { s: 3.9, h: 1.75, w: 0.8, x: [1.1, 2.8, 4.7, 5.9, 7.1] }, { s: 6.75, h: 1.55, w: 0.8, x: [1.1, 2.8, 4.7, 5.9, 7.1] }],
        extra: (p, g) => { const cream = paint("#e3d9b4"); for (const [a, b, c, d] of [[0, 3.3, 3.9, 3.85], [0, 5.7, 3.9, 6.7], [0, 8.35, 3.9, 8.5]] as const) p.rect(a, g + b, c, g + d, cream, 0.02);
          for (const [a, b] of [[0, 0.65], [1.55, 2.35], [3.25, 3.9]]) p.rect(a, g + 3.3, b, g + 8.5, cream, 0.02);
          p.sign(["Fresh", "Boutique"], 4.2, g + 3.1, 1.1, 0.6, "#e6e0cc", "#2c2a28", false, 0.3); } },
    },
  },
  w1071365152: { // brick shop piers and a brown cornice; the upper floors are mostly behind a tree
    look: { wall: B("#7d4c3d"), trim: P("#4c3a30"), door: P("#3a2a22"), lintel: "stone", lintelFinish: P("#5a463a"), panes: ONE, cornice: 0.85, corniceFinish: P("#5a4436") },
    walls: { N: { g: 32.0, shop: { h: 3.3, f: B("#8a4b3a"), units: 2, awning: P("#8d8873") }, rows: [{ s: 4.05, h: 1.75, w: 0.9, n: 4 }, { s: 6.95, h: 1.55, w: 0.9, n: 4 }] } },
  },
  w900475996: { // olive front with a round brownstone bow under its own little cornice
    look: { wall: paint("#8c9182"), trim: P("#6b4f45"), door: P("#50463a"), lintel: "stone", lintelFinish: P("#6b4f45"), panes: ONE, cornice: 0.8, corniceFinish: P("#5d4a3e") },
    walls: { N: { g: 32.1, shop: { h: 3.4, f: P("#6f7a5e"), units: 2 }, rows: [4.2, 7.0].map((s) => ({ s, h: 1.7, w: 0.85, x: [1.0, 2.3] })),
      extra: (p, g) => {
        const look: Look = { ...p.look, wall: P("#7a564b"), trim: P("#8b6a5c"), lintel: "none" }, plan = bowed(5.7, 3.8, 1.05);
        bay(p, plan, look, g, 3.85, 9.5, (i) => (i > 0 && i < 6 && i % 2 ? [4.6, 7.2].map((s) => ({ s, h: 1.6, w: 0.62, n: 1 })) : []), P("#4e3c33"));
        for (let i = 0; i < 7; i++) p.facet(plan[i][0], plan[i][1], plan[i + 1][0], plan[i + 1][1]).block(-0.06, g + 9.2, 0.7, g + 9.6, 0, 0.35, P("#5d4a3e"), "");
      } } },
  },
  w1071365151: { // tall white house with arched, hooded windows and olive shutters
    look: { wall: paint("#e3dfd1"), trim: P("#8f8560"), door: P("#c6ab62"), shutter: P("#a3946a"), lintel: "arch", lintelFinish: P("#57453a"), panes: TWO, cornice: 1.2, corniceFinish: P("#4f3f35") },
    walls: { W: { rows: [] }, N: { g: 32.3, rows: [{ s: 0.6, h: 2.5, w: 1.1, x: [6.4], kind: "door" }, { s: 1.0, h: 2.0, w: 1.0, x: [1.6, 3.9], shutters: true }, { s: 0.25, h: 2.4, w: 1.0, x: [9.1], kind: "door" }, { s: 4.6, h: 2.0, w: 0.9, x: [1.6, 3.9, 6.4, 8.8], shutters: true }, { s: 8.0, h: 1.75, w: 0.9, x: [1.6, 3.9, 6.4, 8.8], shutters: true }],
      extra: (p, g) => { p.block(0, g - 0.3, p.len, g + 0.55, 0, 0.08, finish(Mat.Ashlar, "#8f897d")); steps(p, 6.4, 1.8, g, 0.5); rail(p, 5.5, 7.3, g + 0.5, 0.86); } } },
    build: (m) => { for (const z of [12, 16.5]) chimney(m, -83, z, 43, 47.6, 0.8, 1.3, paint("#dcd9d0")); },
  },
};

/** Grey-painted pair with dark shutters over a shop faced in fieldstone. */
function greyHouse(): Hero {
  return {
    look: { wall: paint("#8f8a80"), trim: P("#d9d5c8"), door: P("#3c2c28"), shutter: P("#4b2d2b"), lintel: "none", panes: SIX, cornice: 0.3, corniceFinish: P("#d5d1c5") },
    walls: { N: { g: 31.5, shop: { h: 3.0, f: finish(Mat.Ashlar, "#8f8678"), units: 1 }, rows: [{ s: 4.2, h: 1.55, w: 0.8, n: 2, shutters: true }, { s: 6.75, h: 1.4, w: 0.8, n: 2, shutters: true }],
      extra: (p, g) => p.awning(0, p.len, g + 3.85, 1.2, finish(Mat.Slate, "#6b5a4e"), 0.8) } },
  };
}
