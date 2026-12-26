import * as THREE from "three";
import { hash } from "../geo";
import { surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder, type Finish, type V2, type V3 } from "../render/mesh";
import { ball, cannon, loft, man, mounted, robed, rod, type Gait, type Pose } from "./figures";
import { ngon, rect, Site, skin, square, tiers } from "./monuments";
import { signMesh } from "./signs";
import type { Solids } from "./solids";

/** Name, landmark id, position, height, width, depth, compass bearing of the front. From tools/markers.py. */
export type Marker = [name: string, id: string, x: number, z: number, h: number, w: number, d: number, face: number, seen: number];

const R: V3 = [1, 0, 0], F: V3 = [0, 0, 1];
const STONES = ["#bcb7ab", "#c7c2b5", "#a9a59b", "#b3a896", "#9d9a93"];
const BRONZE = finish(Mat.Plain, "#3d392e"), PALE = finish(Mat.Plain, "#d6d1c5"), LIGHT = finish(Mat.Ashlar, "#d3cbb8");
const IRON = finish(Mat.Plain, "#2c322e"), STEEL = finish(Mat.Plain, "#2e2f30"), GREY = finish(Mat.Plain, "#a9a69d"), PAVED = finish(Mat.Concrete, "#c3bdb0");
const BACK = "#b5b0a3", FORE = "#4b473e";

const oblong = (w: number, d: number) => (k: number): V2[] => rect(-w / 2 - k, -d / 2 - k, w / 2 + k, d / 2 + k);
const cap = (m: MeshBuilder, w: number, d: number, y: number, h: number, f: Finish) => { // a gabled top
  const a: V3[] = [[-w / 2, y, d / 2], [w / 2, y, d / 2], [w / 2, y, -d / 2], [-w / 2, y, -d / 2]], l: V3 = [-w / 2, y + h, 0], r: V3 = [w / 2, y + h, 0];
  m.quad(a[0], a[1], r, l, f); m.quad(a[2], a[3], l, r, f); m.tri(a[1], a[2], r, f); m.tri(a[3], a[0], l, f);
};

/** A regiment's stone. The outline is invented; its place, height, footprint and name are not. */
function stone(s: Site, name: string, h: number, w: number, d: number): void {
  const m = new MeshBuilder(), q = (k: number) => hash(Math.round(s.x * 10), Math.round(s.z * 10), k);
  const tone = finish(q(1) < 0.3 ? Mat.Ashlar : Mat.Plain, STONES[Math.floor(q(2) * STONES.length)]);
  const words = name.replace(/ (Infantry|Cavalry|Light Artillery|Artillery|Battery|Independent Battery|Reserves)$/, "|$1").replace(/^(Battery \w), /, "$1|").toUpperCase().split("|");
  let face = 0, out = d / 2, wide = w;
  if (h < 1.7) { // a low block with a sloping or rounded back
    tiers(m, oblong(w * 0.84, d * 0.84), [[w * 0.08, -0.3], [w * 0.08, h * 0.3], [0, h * 0.34], [0, h * 0.8], [-Math.min(w, d) * 0.12, h]], tone);
    face = h * 0.56; out = d * 0.42; wide = w * 0.84;
  } else {
    const base = Math.min(0.9, h * 0.2), a = Math.max(0.55, w * 0.7), b = Math.max(0.45, d * 0.7);
    tiers(m, oblong(w, d), [[0.08, -0.3], [0.08, base * 0.55], [-w * 0.06, base * 0.55], [-w * 0.06, base]], tone);
    const top = h > 3.6 ? Math.min(h * 0.55, base + 2.2) : h * 0.9, die = oblong(a, b);
    tiers(m, die, [[0.02, base], [0, base + 0.12], [0, top], [0.07, top + 0.06], [0.07, top + 0.16]], tone);
    face = base + (top - base) * 0.42; out = b / 2; wide = a;
    if (h > 3.6) {
      const y = top + 0.16, up = h - y;
      if (up > 1.5 && q(3) < 0.5) { // a soldier at rest on top
        const k = Math.min(1.25, up / 1.85), g = q(4) < 0.5 ? BRONZE : tone;
        m.box([0, y, 0], R, F, 0.62 * k, up - 1.83 * k, 0.62 * k, tone);
        m.add(man(g, { hat: "kepi", right: [[-0.27, 1.12, 0.06], [-0.06, 1.18, 0.2]], left: [[0.27, 1.1, 0.06], [0.04, 1.02, 0.22]], extra: (o, f) => rod(o, [0, 0.03, 0.24], [-0.02, 1.35, 0.22], 0.022, 0.014, f, 5) }), [0, h - 1.83 * k, 0], 0, k);
      } else { // a shaft
        const r = Math.min(a, b) * 0.36;
        tiers(m, square, [[r * 1.25, y], [r * 1.2, y + 0.18], [r, y + 0.24], [r * 0.72, h - r * 1.1], [0.02, h]], tone);
      }
    } else if (q(3) < 0.4) cap(m, a + 0.14, b + 0.14, top + 0.16, h - top - 0.16, tone);
    else if (q(3) < 0.7) loft(m, [[-a / 2, top + 0.16, 0, 0.02, b / 2], [-a / 2, top + 0.16, 0, h - top - 0.16, b / 2], [a / 2, top + 0.16, 0, h - top - 0.16, b / 2], [a / 2, top + 0.16, 0, 0.02]], tone, 10);
    else tiers(m, oblong(a * 0.8, b * 0.8), [[0, top + 0.16], [-Math.min(a, b) * 0.2, h]], tone);
  }
  s.put(m);
  s.words(words, 0, face, out + 0.022, wide * 0.8, Math.min(wide * 0.36, h * 0.4), BACK, FORE);
  s.block(oblong(w, d)(0), -1, h);
  if (/Battery|Artillery/.test(name)) for (const x of [-1, 1]) {
    s.put(cannon(IRON, STEEL), [x * (w / 2 + 2.6), 0, 0.3], Math.PI);
    s.block(rect(x * (w / 2 + 2.6) - 0.95, -0.7, x * (w / 2 + 2.6) + 0.95, 1.2), -1, 1.4);
  }
}

interface Stand {
  /** Top of the pedestal (the flat the lidar sees), half-width of its shaft, scale of a 1.8 m man, stone. */ y: number; b: number; k: number; tone: string; pose: Pose;
  rough?: boolean; steps?: number; spread?: number; top?: "pediment" | "round" | "teeth" | "plain"; plaque?: number;
}
/** A bronze general on a stand drawn from photographs. */
const officer = (o: Stand) => (s: Site): void => {
  const { y, b, k, steps = 1, spread = 0.4, plaque = 0.6 } = o, m = new MeshBuilder(), g = finish(o.rough ? Mat.Rock : Mat.Plain, o.tone), rise = Math.min(0.26, y * 0.1), foot = steps * rise, cap = y - (o.top === "pediment" || o.top === "round" ? 0.42 : 0.2);
  for (let i = 0; i < steps; i++) m.box([0, i ? i * rise : -0.4, 0], R, F, 2 * (b + 0.22 + (steps - i) * spread), i ? rise : rise + 0.4, 2 * (b + 0.22 + (steps - i) * spread), g);
  tiers(m, square, [[b + 0.22, foot], [b + 0.2, foot + y * 0.14], [b + 0.06, foot + y * 0.18], [o.rough ? b * 0.88 : b * 0.96, cap - 0.12], [b + 0.1, cap], [b + 0.1, cap + 0.12]], g);
  if (o.top === "pediment" || o.top === "round") for (const t of [0, 1]) { // a gable or a curve over each face
    const q = new MeshBuilder(), w = b + 0.12; upright(q, o.top === "round" ? arc(0, cap + 0.12, w * 0.8, 0.3, 0, Math.PI, 10) : [[-w, cap + 0.12], [w, cap + 0.12], [0, y]], -w, w, g); m.add(q, [0, 0, 0], t * Math.PI / 2);
  } else if (o.top === "teeth") for (let i = 0; i < 4; i++) for (const t of [0, 1, 2, 3]) { const q = new MeshBuilder(); q.box([(i - 1.5) * (b * 0.6), cap, b - 0.02], R, F, b * 0.36, 0.22, 0.24, g); m.add(q, [0, 0, 0], t * Math.PI / 2); }
  m.box([0, cap, 0], R, F, 1.5 * b, y - cap, 1.5 * b, g);
  m.box([0, foot + y * 0.23, b * 0.98], R, F, 2 * b * plaque, (cap - foot - y * 0.23) * 0.82, 0.16, BRONZE);
  m.box([0, y, 0], R, F, 0.62 * k, 0.07, 0.6 * k, BRONZE); m.add(man(BRONZE, o.pose), [0, y + 0.07, 0], 0, k);
  s.put(m); s.block(square(b + 0.22 + steps * spread * 0.6), -1, y + 1.8 * k);
};
const sword = (m: MeshBuilder, f: Finish): void => rod(m, [0.27, 0.95, 0.05], [0.4, 0.28, -0.3], 0.02, 0.012, f, 5);
const RESTING: Pose = { left: [[0.32, 1.14, -0.02], [0.27, 0.92, 0.16]], right: [[-0.3, 1.13, -0.03], [-0.28, 0.86, 0.08]], extra: sword };
/** General Reynolds in the National Cemetery; no photograph was at hand, so the stand is typical. */
const general = (pose: Pose = { hat: "slouch", beard: true }) => (s: Site, name: string, h: number, w: number, d: number): void => {
  const m = new MeshBuilder(), k = Math.min(1.45, Math.max(1.1, h * 0.34)), y = Math.max(0.7, h - 1.85 * k), b = Math.min(Math.max(w, d), 2.4) / 2, g = finish(Mat.Ashlar, "#b9b4a8");
  tiers(m, square, [[b, -0.3], [b, y * 0.18], [b * 0.84, y * 0.18], [b * 0.8, y * 0.34], [b * 0.64, y * 0.36], [b * 0.6, y * 0.9], [b * 0.7, y * 0.93], [b * 0.7, y]], g);
  m.add(man(BRONZE, pose), [0, y, 0], 0, k);
  s.put(m); s.words([name.toUpperCase()], 0, y * 0.6, b * 0.63 + 0.03, b, Math.min(0.4, y * 0.2), "#aaa598", FORE); s.block(square(b), -1, h);
};

/** What a rider stands on: height of the pedestal, size of the bronze (2.65 m at 1), stone, and rough or dressed. */
type Base = { y: number; k: number; tone: string; rough?: boolean; steps?: number };
const horseman = (gait: Gait, pose: Pose, b: Base) => (s: Site, name: string): void => {
  const { y, k, steps = 1 } = b, m = new MeshBuilder(), w = 0.62 * k, d = 1.22 * k, g = finish(b.rough ? Mat.Rock : Mat.Plain, b.tone), box = (e: number): V2[] => rect(-w - e, -d - e, w + e, d + e), foot = steps * 0.28;
  const row: [number, number][] = [];
  for (let i = steps; i > 0; i--) row.push([0.12 + i * 0.3, i === steps ? -0.4 : (steps - i) * 0.28], [0.12 + i * 0.3, (steps - i + 1) * 0.28]);
  if (b.rough) row.push([0.2, foot], [0.04, y - 0.12], [0.1, y - 0.12], [0.1, y]);
  else row.push([0.22, foot], [0.2, foot + 0.3], [0.08, foot + 0.36], [0, y - 0.4], [0.14, y - 0.26], [0.14, y]);
  tiers(m, box, row, g);
  m.box([0, y, 0], R, F, 1.15 * k, 0.08, 2.1 * k, BRONZE);
  m.add(mounted(BRONZE, pose, gait), [0, y + 0.08, -0.1], 0, k);
  for (const x of [-1, 1]) m.box([x * (w + 0.1), y * 0.42, 0], R, F, 0.12, y * 0.24, d * 1.1, BRONZE);
  s.put(m); s.words([name.toUpperCase()], 0, y * 0.58, d + 0.14, w * 1.5, Math.min(0.36, y * 0.16), b.tone, FORE); s.block(box(0.12 + steps * 0.3), -1, y + 2.6 * k);
};

const soldier = (f: Finish, extra?: Pose["extra"], p: Pose = {}) => man(f, { hat: "slouch", coat: "short", ...p, extra });
const rifle = (m: MeshBuilder, f: Finish, a: V3 = [-0.24, 0.95, 0.02], b: V3 = [0.1, 1.35, 0.75]) => rod(m, a, b, 0.024, 0.014, f, 5);
const flag = (m: MeshBuilder, f: Finish, x = -0.2, z = 0.2, lean = 0.25, h = 2.7) => {
  rod(m, [x, 0.6, z], [x, h, z + lean], 0.022, 0.018, f, 5);
  const p = (u: number, v: number): V3 => [x + 0.02 + 0.07 * Math.sin(u * 5 + v * 2), h - 0.05 - v * 0.85 - u * 0.18, z + lean - 0.05 - u * 0.95];
  for (let i = 0; i < 5; i++) for (const [a, b] of [[i, i + 1], [i + 1, i]]) m.quad(p(a / 5, 1), p(b / 5, 1), p(b / 5, 0), p(a / 5, 0), f);
};
/** A leaning copy, for men running or falling. */
const tilt = (o: MeshBuilder, a: number): MeshBuilder => {
  const c = Math.cos(a), s = Math.sin(a);
  for (const v of [o.pos, o.nor]) for (let i = 0; i < v.length; i += 3) { const y = v[i + 1], z = v[i + 2]; v[i + 1] = y * c - z * s; v[i + 2] = y * s + z * c; }
  return o;
};

/** A bronze on a natural boulder. */
const boulder = (y: number, r: number, k: number, pose: Pose) => (s: Site): void => {
  const m = new MeshBuilder(), g = finish(Mat.Rock, "#948770"), ring = (e: number): V2[] => ngon(1, 13).map(([x, z], i) => [(x * r + x * e) * (0.88 + 0.24 * hash(i, 3, 5)), (z * r + z * e) * (0.72 + 0.2 * hash(i, 7, 2))]);
  tiers(m, ring, [[0.15, -0.5], [0.1, y * 0.3], [-r * 0.06, y * 0.66], [-r * 0.2, y * 0.88], [-r * 0.48, y - 0.04], [-r * 0.8, y + 0.02]], g);
  m.box([0, y - 0.12, 0], R, F, 0.62 * k, 0.16, 0.6 * k, BRONZE); m.add(man(BRONZE, pose), [0, y + 0.04, 0], 0, k); s.put(m); s.block(ring(0), -1, y + 1.8 * k);
};

const LANDMARKS: Record<string, (s: Site, name: string, h: number, w: number, d: number) => void> = {
  tower,
  // 1917, F. William Sievers: Lee on Traveller above seven Virginians.
  virginia(s) {
    const m = new MeshBuilder(), g = finish(Mat.Ashlar, "#b8b3a6"), box = (e: number): V2[] => rect(-2.2 - e, -3.6 - e, 2.2 + e, 3.4 + e), p = (e: number): V2[] => rect(-1.35 - e, -2.6 - e, 1.35 + e, 0.9 + e);
    tiers(m, box, [[0.75, -0.4], [0.75, 0.25], [0.35, 0.25], [0.35, 0.55], [0, 0.55], [0, 1.5]], g);
    tiers(m, p, [[0.35, 1.5], [0.3, 2.1], [0.12, 2.3], [0, 2.5], [-0.12, 7.4], [0.14, 7.7], [0.14, 8.05], [-0.05, 8.2]], g);
    m.add(mounted(BRONZE, { beard: true }, "stand"), [0, 8.2, -0.95], 0, 1.62);
    m.add(mounted(BRONZE, { hat: "slouch", extra: (o, f) => flag(o, f, -0.18, 0.2, 0.05, 2.6) }, "stand"), [0.1, 1.5, 1.5], 0.25, 1.05);
    for (const [x, z, t, a] of [[-1.55, 2.2, -0.35, 0.1], [-0.95, 2.95, -0.15, 0.2], [1.2, 2.8, 0.3, 0.12], [1.75, 1.9, 0.7, 0], [-1.85, 1.0, -0.9, 0], [0.35, 3.0, 0.1, 0.35]]) m.add(tilt(soldier(BRONZE, (o, f) => rifle(o, f), { right: [[-0.3, 1.12, 0], [-0.16, 1.02, 0.24]], left: [[0.26, 1.16, 0.12], [0.06, 1.25, 0.42]] }), a), [x, 1.5, z], t, 1.05);
    s.put(m); s.words(["VIRGINIA TO HER SONS", "AT GETTYSBURG"], 0, 1.02, 3.44, 3.4, 0.6, "#aea99c", FORE); s.block(box(0.5), -1, 9);
  },
  // 1929, Gutzon Borglum: five men at the start of the charge.
  ncarolina(s) {
    const m = new MeshBuilder(), lift: Pose = { right: [[-0.3, 1.14, 0.02], [-0.14, 1.06, 0.26]], left: [[0.27, 1.18, 0.12], [0.08, 1.26, 0.44]] };
    tiers(m, (e) => rect(-1.6 - e, -2 - e, 1.6 + e, 2 + e), [[0.5, -0.4], [0.5, 0.25], [0.1, 0.25], [0, 0.85]], finish(Mat.Rock, "#a39d90"));
    m.add(tilt(soldier(BRONZE, (o, f) => rifle(o, f), lift), 0.28), [-0.55, 0.85, 0.35], 0.05, 1.5); m.add(tilt(soldier(BRONZE, (o, f) => rifle(o, f), lift), 0.22), [0.5, 0.85, 0.1], -0.1, 1.55);
    m.add(tilt(soldier(BRONZE, undefined, { right: [[-0.3, 1.2, 0.1], [-0.1, 1.45, 0.3]] }), 0.18), [0, 0.85, -0.75], 0.1, 1.5); m.add(tilt(soldier(BRONZE, (o, f) => flag(o, f, 0.05, 0.12, 0.5, 2.5)), 0.12), [-0.3, 0.85, -1.4], 0, 1.5);
    m.add(tilt(soldier(BRONZE, undefined, { left: [[0.3, 1.35, 0.25], [0.2, 1.5, 0.6]], beard: true }), -0.12), [0.85, 0.35, 1.15], 0.5, 1.3);
    s.put(m); s.words(["NORTH CAROLINA"], 0, 0.5, 2.09, 2.4, 0.36, "#9b9588", FORE); s.block(rect(-2.1, -2.5, 2.1, 2.5), -1, 4.6);
  },
  // 1938: a limestone shaft on a granite terrace, with a gas flame that has burned since Roosevelt lit it.
  peace(s) {
    const m = new MeshBuilder(), base = finish(Mat.Ashlar, "#b2aca0");
    const deck: V2[] = rect(-12, -9, 12, 6.2);
    m.poly(deck, [], () => 1.5, PAVED); skin(m, deck, -1.2, deck, 1.5, base);
    skin(m, rect(-12.1, 5.9, 12.1, 6.3), 1.4, rect(-12.1, 5.9, 12.1, 6.3), 2.1, base); m.poly(rect(-12.1, 5.9, 12.1, 6.3), [], () => 2.1, PALE);
    for (const x of [-1, 1]) { const w = rect(x * 12.1 - 0.2, -3, x * 12.1 + 0.2, 6); skin(m, w, 1.4, w, 2.1, base); m.poly(w, [], () => 2.1, PALE); }
    const n = 8, run = 0.42;
    for (const x of [-1, 1]) for (let i = 0; i < n; i++) m.box([x * 13.4 + x * 0, -0.2, 1.5 - n * run / 2 + i * run], R, F, 2.4, 0.2 + ((i + 1) * 1.5) / n, run + 0.01, PALE, "u");
    tiers(m, (e) => rect(-2.6 - e, -2.1 - e, 2.6 + e, 2.1 + e), [[0.7, 1.5], [0.7, 1.9], [0.3, 1.9], [0.3, 2.3], [0, 2.3], [0, 3.1], [-0.6, 3.1], [-0.6, 3.3]], LIGHT);
    tiers(m, (e) => rect(-1.75 + e, -1.35 + e * 0.8, 1.75 - e, 1.35 - e * 0.8), [[0, 3.3], [0.32, 12.7], [0.2, 12.8], [0.2, 13.1], [0.42, 13.1], [0.42, 13.4]], LIGHT);
    loft(m, [[0, 13.4, 0, 0.35], [0, 13.55, 0, 0.3], [0, 13.8, 0, 0.75], [0, 14.05, 0, 0.9], [0, 14.05, 0, 0.6], [0, 13.95, 0, 0.02]], BRONZE, 14);
    loft(m, [[0, 13.95, 0, 0.3], [0.04, 14.25, 0, 0.26], [-0.03, 14.6, 0.02, 0.12], [0.02, 14.95, 0, 0.01]], finish(Mat.Plain, "#ffb347"), 8);
    for (const x of [-1, 1]) m.add(robed(PALE, { [x < 0 ? "left" : "right"]: [[-x * 0.3, 1.3, 0.05], [-x * 0.42, 1.5, 0.1]] }), [x * 0.42, 3.9, 1.12], -x * 0.35, 1.45);
    m.box([0, 3.3, 1.3], R, F, 2, 0.6, 0.5, LIGHT);
    s.put(m); s.words(["PEACE ETERNAL IN A", "NATION UNITED"], 0, 2.7, 2.13, 3.9, 0.6, "#cbc3b0", FORE);
    s.floor(deck, 1.5); s.block(rect(-3, -2.5, 3, 2.5), 0, 14);
    for (const x of [-1, 1]) { s.ramp(x * 13.4 - 1.2, x * 13.4 + 1.2, 1.5 - n * run / 2, 1.5 + n * run / 2, 0, 1.5); s.floor(rect(x * 13.4 - 1.4, 1.5 + n * run / 2 - 0.2, x * 13.4 + 1.4, 4.4), 1.5); m.box([x * 13.4, 0, 3.8], R, F, 2.6, 1.5, 1.3, PALE); }
    s.block(rect(-12.2, 5.9, 12.2, 6.3), -2, 2.3);
  },
  // 1892: an open bronze book listing the commands of the charge, between two guns.
  highwater(s) {
    const m = new MeshBuilder(), g = finish(Mat.Ashlar, "#b7b1a5");
    tiers(m, (e) => rect(-3 - e, -1.9 - e, 3 + e, 1.9 + e), [[0.2, -0.3], [0.2, 0.18], [0, 0.18], [0, 0.4]], g);
    const dark = finish(Mat.Rock, "#77766f");
    tiers(m, (e) => rect(-1.9 - e, -1.2 - e, 1.9 + e, 1.2 + e), [[0, 0.4], [0, 0.95]], dark); tiers(m, (e) => rect(-1.25 - e, -0.8 - e, 1.25 + e, 0.8 + e), [[0.15, 0.95], [0.12, 1.15], [-0.15, 1.75], [-0.12, 1.85]], PALE);
    for (const x of [-1, 1]) { // the two leaves, swelling from the spine, tilted back on the pedestal
      const o = new MeshBuilder(), n = 5, q = (i: number, y: number, z = 0): V3 => { const u = i / n; return [x * u * 1.0, y, 0.1 + 0.13 * Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.55) - u * 0.05 - z]; };
      for (let i = 0; i < n; i++) { const [a, b] = x > 0 ? [i, i + 1] : [i + 1, i]; o.quad(q(a, 0), q(b, 0), q(b, 1.25), q(a, 1.25), BRONZE); o.quad(q(a, 1.25), q(b, 1.25), q(b, 1.25, 0.2), q(a, 1.25, 0.2), BRONZE); }
      o.box([x * 0.52, -0.03, -0.02], R, F, 1.06, 1.31, 0.16, BRONZE); m.add(tilt(o, -0.5), [0, 1.85, 0.35]);
    }
    for (const x of [-1, 1]) for (let l = 0; l < 3; l++) for (let i = 0; i < 3 - l; i++) for (let j = 0; j < 3 - l; j++) ball(m, [x * 2.2 + (i - (2 - l) / 2) * 0.22, 0.52 + l * 0.17, 1.2 + (j - (2 - l) / 2) * 0.22], 0.11, 0.11, 0.11, STEEL, 6, 4);
    s.put(m); for (const x of [-1, 1]) { s.put(cannon(IRON, STEEL), [x * 4.4, 0, 0.2]); s.block(rect(x * 4.4 - 0.95, -0.8, x * 4.4 + 0.95, 1.2), -1, 1.4); }
    s.words(["HIGH WATER MARK OF THE REBELLION"], 0, 0.67, 1.225, 3, 0.2, "#77766f", "#dad8d0"); s.block(rect(-1.9, -1.2, 1.9, 1.2), -1, 3); s.floor(rect(-3.2, -2.1, 3.2, 2.1), 0.4);
  },
  // 1893: 94 ft high (published): a square base with fluted pilasters, a drum with a bronze relief, and a column carrying the mourning state.
  newyork(s) {
    const m = new MeshBuilder(), g = finish(Mat.Plain, "#d8d4ca"), GREEN = finish(Mat.Plain, "#3f4a44");
    tiers(m, square, [[5.8, -0.5], [5.8, 0.8], [4.6, 0.8], [4.6, 1.7], [3.9, 1.7], [3.9, 2.3], [3.05, 2.3], [2.95, 5.6], [3.2, 5.75], [3.2, 6.3], [3.35, 6.4], [3.35, 6.6], [2.5, 6.7], [2.45, 7.9], [2.6, 8.05], [2.6, 8.25], [1.9, 8.5]], g);
    for (let t = 0; t < 4; t++) { const q = new MeshBuilder(); for (const x of [-1, 1]) for (const d of [0, 1]) { q.box([x * (1.55 + d * 0.95), 2.3, 3.02], R, F, 0.62, 3.35, 0.3, g); for (let i = 0; i < 4; i++) q.box([x * (1.55 + d * 0.95) + (i - 1.5) * 0.13, 2.6, 3.16], R, F, 0.05, 2.7, 0.03, finish(Mat.Plain, "#aaa79f")); } q.box([0, 2.7, 2.98], R, F, 1.9, 2.6, 0.12, GREEN); m.add(q, [0, 0, 0], (t * Math.PI) / 2); }
    m.lathe([0, 0, 0], [[2.2, 8.25], [1.75, 9.2], [1.6, 9.3], [1.6, 11.3], [1.85, 11.5], [1.85, 11.8], [1.15, 12.1], [0.98, 12.5], [0.84, 13], [0.7, 22.8], [0.8, 22.9], [0.72, 23.1]], g, 28);
    m.lathe([0, 0, 0], [[1.66, 9.4], [1.7, 9.5], [1.7, 11.1], [1.66, 11.2]], GREEN, 28); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; m.add(man(GREEN, { hat: i % 3 ? "slouch" : "kepi" }), [Math.sin(a) * 1.62, 9.42, Math.cos(a) * 1.62], a, 0.9); }
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; const q = new MeshBuilder(); for (const l of [-0.35, -0.12, 0.12, 0.35]) rod(q, [l * 0.6, 12.2, 1.0], [l * 2, 14.6 - Math.abs(l), 0.95], 0.05, 0.03, GREEN, 5); q.box([0, 12.3, 1.0], R, F, 0.7, 0.9, 0.2, GREEN); m.add(q, [0, 0, 0], a); }
    m.lathe([0, 0, 0], [[0.72, 23.1], [0.78, 23.6], [1.0, 24.2], [0.85, 24.25], [1.15, 24.9], [0.9, 25]], g, 16); m.box([0, 24.9, 0], R, F, 2.0, 0.3, 2.0, g); m.box([0, 25.2, 0], R, F, 1.1, 0.4, 1.1, g);
    m.add(robed(GREEN, { right: [[-0.32, 1.6, 0.1], [-0.42, 1.95, 0.2]], left: [[0.3, 1.2, 0.1], [0.36, 1.3, 0.35]] }), [0, 25.6, 0], 0, 1.62);
    s.put(m); s.words(["NEW YORK"], 0, 7.3, 2.5, 2.9, 0.6, "#cfcbc1", "#6d6a62"); s.block(square(4.6), -1, 28);
  },
  // Vermont's column, with General Stannard on top.
  stannard(s, _n, h) {
    const m = new MeshBuilder(), g = finish(Mat.Ashlar, "#bdb8ac"), y = h - 3.4;
    tiers(m, square, [[2.3, -0.4], [2.3, 0.4], [1.9, 0.4], [1.9, 0.8], [1.45, 0.9], [1.35, 3.1], [1.6, 3.4], [1.1, 3.6]], g);
    loft(m, [[0, 3.6, 0, 0.98], [0, 3.95, 0, 0.8], [0, y - 1, 0, 0.66], [0, y - 0.9, 0, 0.74], [0, y - 0.35, 0, 1.0]], g, 20, 0.03, 10); m.box([0, y - 0.4, 0], R, F, 2.1, 0.4, 2.1, g);
    m.add(man(BRONZE, { hat: "slouch", beard: true }), [0, y, 0], 0, 1.85);
    s.put(m); s.words(["VERMONT"], 0, 2, 1.42, 1.8, 0.4, "#aea99d", FORE); s.block(square(1.95), -1, h);
  },
  regulars(s, _n, h) {
    const m = new MeshBuilder(), g = finish(Mat.Ashlar, "#cdc7ba"), T = Math.max(h, 25.9);
    tiers(m, square, [[7, -0.5], [7, 0.55], [6.6, 0.55]], g); tiers(m, square, [[2.6, 0.55], [2.6, 1.1], [2.1, 1.2], [2.0, 4.2], [2.2, 4.5], [1.45, 4.7], [0.95, T - 1.6], [0.02, T]], g);
    s.put(m); s.words(["UNITED STATES", "REGULARS"], 0, 2.7, 2.1, 2.8, 0.9, "#beb8aa", FORE); s.floor(square(7), 0.55); s.block(square(2.6), 0, 20);
  },
  // A low wall of white granite 20 ft wide and 8 ft high (published), its front carved with figures, on wide steps with cubes at the ends.
  arkansas(s) {
    const m = new MeshBuilder(), f = finish(Mat.Plain, "#dcdad4"), cut = finish(Mat.Plain, "#cdcbc4");
    tiers(m, oblong(6.1, 1.2), [[1.1, -0.4], [1.1, 0.16], [0.75, 0.16], [0.75, 0.34], [0.4, 0.34], [0.4, 0.54], [-0.28, 0.54]], f);
    m.box([0, 0.54, -0.1], R, F, 5.3, 1.72, 0.7, f); m.box([0, 2.26, -0.1], R, F, 1.5, 0.2, 0.7, f);
    for (const x of [-1, 1]) { m.box([x * 3.05, 0.34, 0.35], R, F, 0.75, 0.72, 0.75, f); m.box([x * 2.5, 0.54, 0.38], R, F, 0.5, 0.3, 0.5, f); }
    for (let i = 0; i < 9; i++) m.add(tilt(soldier(cut, i % 3 ? undefined : (o, q) => rifle(o, q)), 0.12 + 0.1 * hash(i, 3, 7)), [-2.2 + i * 0.55, 0.62, 0.17], (hash(i, 5, 1) - 0.5) * 1.4, 0.72 + 0.12 * hash(i, 1, 9));
    s.put(m); s.words(["ARKANSAS"], 0, 2.28, 0.262, 1.2, 0.2, "#d3d1ca", FORE); s.block(oblong(6.1, 1.2)(0.75), -1, 2.5);
  },
  // One slab of polished brown granite with soldiers etched in gold and three stars on top; the base is 16 ft long, for the 16th state.
  tennessee(s) {
    const m = new MeshBuilder(), brown = finish(Mat.Plain, "#4b3a35"), gold = finish(Mat.Plain, "#c39a3c");
    tiers(m, oblong(4.9, 1.7), [[0.04, -0.4], [0.04, 0.18], [0, 0.18], [0, 0.4]], GREY);
    m.box([0, 0.4, 0], R, F, 2.8, 2.25, 0.42, brown);
    for (const x of [-0.7, 0, 0.7]) upright(m, star(x, 2.78, 0.15), -0.04, 0.04, GREY);
    const flat = new MeshBuilder();
    for (const [x, t, k] of [[-0.75, 0.9, 0.72], [-0.42, 0.7, 0.78], [-0.12, 1.1, 0.7]]) flat.add(tilt(soldier(gold, (o, f) => (x < -0.7 ? flag(o, f, 0.1, 0.1, -0.3, 2.5) : rifle(o, f)), { right: [[-0.32, 1.2, 0.15], [-0.1, 1.3, 0.4]] }), 0.2), [x, 0, 0], t, k);
    for (let i = 2; i < flat.pos.length; i += 3) flat.pos[i] *= 0.02;
    m.add(flat, [0, 0.5, 0.225]);
    s.put(m); s.words(["TENNESSEE"], 0.8, 2.36, 0.222, 1.0, 0.2, "#4b3a35", "#d0a848"); s.words(["VALOR AND COURAGE WERE", "VIRTUES OF THE THREE", "TENNESSEE REGIMENTS"], 0.85, 1.92, 0.222, 0.9, 0.36, "#4b3a35", "#d0a848");
    s.words(["THE VOLUNTEER STATE"], 0, 2.36, 0.222, 1.9, 0.2, "#4b3a35", "#d0a848", Math.PI);
    s.block(oblong(4.9, 1.7)(0), -1, 0.6); s.block(oblong(2.8, 0.42)(0.1), 0, 3);
  },
  // Pale grey granite: a tall centre stone with the outline of the state, between two low walls listing the regiments.
  scarolina(s) {
    const m = new MeshBuilder(), f = finish(Mat.Plain, "#c6c4be"), cut = finish(Mat.Plain, "#9b9a95");
    m.box([0, -0.3, 0.9], R, F, 8, 0.36, 3.6, PAVED);
    tiers(m, oblong(5.6, 0.8), [[0.18, 0.06], [0.18, 0.4], [0, 0.4]], f);
    m.box([0, 0.4, 0], R, F, 1.45, 3.4, 0.7, f); m.box([0, 3.8, 0], R, F, 1.25, 0.32, 0.6, f);
    for (const x of [-1, 1]) { m.box([x * 1.75, 0.4, 0], R, F, 2.05, 1.05, 0.6, f); disc(m, x * 2.45, 1.05, 0.33, 0.2, cut); }
    upright(m, [[-0.5, 3.32], [-0.38, 3.08], [-0.16, 2.92], [0.06, 2.62], [0.22, 2.66], [0.5, 3.12], [0.24, 3.32], [0.02, 3.42], [-0.32, 3.44]], 0.3, 0.365, cut); disc(m, 0.02, 3.14, 0.39, 0.15, f);
    s.put(m); s.words(["SOUTH CAROLINA"], 0, 3.96, 0.31, 1.15, 0.2, "#bdbbb5", FORE);
    s.words(["THAT MEN OF HONOR", "MIGHT FOREVER KNOW", "THE RESPONSIBILITIES", "OF FREEDOM"], 0, 2.05, 0.36, 1.1, 0.7, "#bdbbb5", FORE); s.block(oblong(5.6, 0.8)(0.18), -1, 4);
  },
  // 15 ft 6 in of blue-grey Georgia granite (published), a sunk panel up the front and the seal near the top.
  georgia(s) {
    const m = new MeshBuilder(), f = finish(Mat.Plain, "#8d9091"), pale = finish(Mat.Plain, "#a9abaa");
    m.box([0, -0.3, 0], R, F, 2.35, 0.42, 1.9, GREY); tiers(m, oblong(1.3, 0.9), [[0, 0.12], [0, 0.95], [-0.05, 1.0], [-0.05, 1.12]], f); tiers(m, oblong(1.05, 0.7), [[0, 1.12], [-0.07, 4.5]], f); m.box([0, 4.5, 0], R, F, 0.94, 0.22, 0.6, f);
    m.box([0, 2.15, 0.31], R, F, 0.26, 1.7, 0.03, pale); disc(m, 0, 4.02, 0.36, 0.17, pale); for (const x of [-0.08, 0.08]) m.box([x, 0.2, 0.44], R, F, 0.05, 0.66, 0.03, pale);
    s.put(m); s.words(["GEORGIA"], 0, 4.61, 0.31, 0.8, 0.16, "#8d9091", "#2f3132"); s.words(["WE SLEEP HERE IN OBEDIENCE", "TO LAW; WHEN DUTY CALLED,", "WE CAME, WHEN COUNTRY", "CALLED, WE DIED"], 0, 1.75, 0.35, 0.86, 0.42, "#8d9091", "#2f3132"); s.block(oblong(1.3, 0.9)(0), -1, 4.7);
  },
  // A tall stone with the state seal behind two lower ones, the right-hand one in front.
  florida(s) {
    const m = new MeshBuilder(), f = finish(Mat.Plain, "#a5a297"), tan = finish(Mat.Plain, "#b4ab98"), cut = finish(Mat.Plain, "#85827a");
    tiers(m, oblong(3, 1.3), [[0.1, -0.4], [0.1, 0.2], [-0.08, 0.2], [-0.08, 0.4]], f);
    m.box([-0.15, 0.4, -0.1], R, F, 1.15, 3.6, 0.5, f); m.box([0.85, 0.4, 0.18], R, F, 1.1, 1.65, 0.45, tan); m.box([-0.95, 0.4, -0.22], R, F, 0.5, 1.75, 0.4, f);
    disc(m, -0.15, 3.3, 0.17, 0.3, cut);
    s.put(m); s.words(["FLORIDA"], -0.15, 3.78, 0.16, 0.9, 0.22, "#a5a297", FORE);
    s.words(["FLORIDIANS OF PERRY'S", "BRIGADE", "2ND 5TH AND 8TH", "FLORIDA INFANTRY"], 0.85, 1.4, 0.41, 0.95, 0.75, "#b4ab98", FORE); s.block(oblong(3, 1.3)(0.1), -1, 4);
  },
  // Red granite with a cut-back top and a wreathed star, the pattern Texas uses on all its battlefields.
  texas(s) {
    const m = new MeshBuilder(), f = finish(Mat.Plain, "#b98f78"), cut = finish(Mat.Plain, "#7d6052");
    m.box([0, -0.3, 0], R, F, 1.35, 0.6, 0.8, f); upright(m, mirrored([[0.46, 0.3], [0.46, 2.36], [0.36, 2.42], [0.3, 2.54], [0, 2.6]]), -0.2, 0.2, f);
    upright(m, star(0, 2.24, 0.1), 0.18, 0.23, cut); for (let i = 1; i < 12; i++) { const a = Math.PI / 2 + (i * Math.PI) / 6; disc(m, Math.cos(a) * 0.16, 2.24 + Math.sin(a) * 0.16, 0.22, 0.03, cut); }
    s.put(m); s.words(["TEXAS"], 0, 1.94, 0.215, 0.5, 0.13, "#b98f78", FORE); s.words(["TEXAS TROOPS AT", "GETTYSBURG WERE", "1ST TEXAS INF", "4TH TEXAS INF", "5TH TEXAS INF"], 0, 1.4, 0.215, 0.76, 0.8, "#b98f78", FORE); s.block(oblong(1.35, 0.8)(0), -1, 2.6);
  },
  // An arched granite frame round a 5 by 6 ft bronze relief of the charge.
  delaware(s) {
    const m = new MeshBuilder(), f = finish(Mat.Plain, "#c3c0b9"), wall = finish(Mat.Fieldstone, "#b0a58f");
    m.box([0, -0.3, 0], R, F, 2.6, 1.32, 1.0, f); m.box([0, 1.02, 0], R, F, 2.7, 0.08, 1.1, f);
    upright(m, mirrored([[1.22, 1.1], [1.22, 2.95], ...arc(0, 2.95, 1.22, 0.42, 0.26, Math.PI / 2, 6)]), -0.4, 0.4, f);
    const rim = [...arc(0, 2.86, 1.45, 0.62, 0, Math.PI, 14)], low = [...arc(0, 2.7, 1.45, 0.62, 0, Math.PI, 14)];
    for (let i = 0; i < 14; i++) upright(m, [low[i], rim[i], rim[i + 1], low[i + 1]], -0.52, 0.52, f);
    upright(m, mirrored([[0.92, 1.35], [0.92, 2.62], ...arc(0, 2.62, 0.92, 0.26, 0.26, Math.PI / 2, 5)]), 0.36, 0.42, BRONZE);
    const lift: Pose = { right: [[-0.32, 1.2, 0.15], [-0.1, 1.3, 0.4]] };
    for (let i = 0; i < 10; i++) m.add(tilt(soldier(BRONZE, i % 2 ? (o, q) => rifle(o, q) : i === 4 ? (o, q) => flag(o, q, -0.1, 0, 0.1, 2.3) : undefined, lift), 0.25), [-0.72 + (i % 5) * 0.34, i < 5 ? 1.95 : 1.42, 0.37], i % 2 ? 1.2 : 0.8, i < 5 ? 0.34 : 0.42);
    for (const x of [-1, 1]) m.box([x * 3.1, -0.4, -0.2], R, F, 3.6, 1.15, 0.5, wall);
    s.put(m); s.words(["DELAWARE"], 0, 0.66, 0.52, 2.1, 0.3, "#c3c0b9", FORE); s.block(oblong(2.7, 1.1)(0), -1, 3.4); for (const x of [-1, 1]) s.block(rect(x * 3.1 - 1.8, -0.45, x * 3.1 + 1.8, 0.05), -1, 0.8);
  },
  // Two square pillars of Indiana limestone with slanted tops and a small stone with the state seal between them.
  indiana(s) {
    const m = new MeshBuilder(), f = finish(Mat.Plain, "#bebcb4"), cut = finish(Mat.Plain, "#97958e");
    tiers(m, oblong(2.2, 1.0), [[0.75, -0.4], [0.75, 0.14], [0.5, 0.14], [0.5, 0.28], [0.25, 0.28], [0.25, 0.44], [-0.1, 0.44]], f);
    for (const x of [-1, 1]) { upright(m, x > 0 ? [[0.18, 0.44], [0.78, 0.44], [0.75, 3.98], [0.18, 4.12]] : [[-0.78, 0.44], [-0.18, 0.44], [-0.18, 3.98], [-0.75, 4.12]], -0.3, 0.3, f); m.box([x * 0.65, 0.44, 0], R, F, 0.7, 0.75, 0.75, f); }
    m.box([0, 0.44, 0.06], R, F, 0.62, 0.95, 0.75, f); disc(m, 0, 1.12, 0.47, 0.21, cut);
    s.put(m); s.words(["INDIANA"], 0, 0.36, 0.76, 0.8, 0.13, "#bebcb4", FORE); s.block(oblong(2.2, 1)(0.5), -1, 4);
  },
  // 1888: a Celtic cross 5.9 m tall (19 ft 6 in, published), the front cased in bronze, with an Irish wolfhound at its foot.
  irish(s) {
    const m = new MeshBuilder(), g = finish(Mat.Rock, "#a58a7e"), red = finish(Mat.Plain, "#a3705c"), dark = finish(Mat.Plain, "#6b4434");
    tiers(m, oblong(2.4, 2.1), [[0.35, -0.4], [0.35, 0.35], [0.12, 0.35], [0, 1.4], [0.14, 1.45], [0.14, 1.65], [-0.1, 1.75]], g);
    tiers(m, oblong(0.9, 0.62), [[0.1, 1.75], [0.04, 2.0], [-0.13, 5.94]], red);
    m.box([0, 4.75, 0], R, F, 1.7, 0.52, 0.42, red);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, b = ((i + 1) / 24) * Math.PI * 2, q = (t: number, r: number): V2 => [Math.cos(t) * r, 5.01 + Math.sin(t) * r]; upright(m, [q(a, 0.5), q(a, 0.7), q(b, 0.7), q(b, 0.5)], -0.15, 0.15, red); }
    m.box([0, 2.05, 0.3], R, F, 0.6, 2.5, 0.05, dark); for (const y of [2.5, 3.1, 3.7, 4.25]) disc(m, 0, y, 0.36, 0.2, dark); disc(m, 0, 5.01, 0.26, 0.22, dark);
    loft(m, [[-0.95, 1.82, 0.72, 0.05], [-0.7, 1.9, 0.72, 0.17], [-0.1, 1.9, 0.72, 0.19], [0.45, 1.93, 0.72, 0.18], [0.75, 1.87, 0.78, 0.11], [1.05, 1.8, 0.86, 0.05]], dark, 8);
    s.put(m); s.words(["IRISH BRIGADE"], 0, 0.95, 1.12, 1.7, 0.26, "#a58a7e", FORE); s.block(oblong(2.4, 2.1)(0.35), -1, 5);
  },
  // 1933: a woman pointing two soldiers onward, before a white marble slab, on three curved steps.
  alabama(s) {
    const m = new MeshBuilder(), f = finish(Mat.Plain, "#dcdad3"), step = finish(Mat.Ashlar, "#bdb8ad");
    const round = (e: number): V2[] => arc(0, -0.6, 2.7 + e, 2.4 + e, -0.12, Math.PI + 0.12, 18);
    tiers(m, round, [[0.7, -0.4], [0.7, 0.18], [0.35, 0.18], [0.35, 0.36], [0, 0.36], [0, 0.54]], step);
    m.box([0, 0.54, -0.1], R, F, 3.1, 0.42, 1.7, f);
    upright(m, mirrored([[1.25, 0.96], [1.12, 2.7], [0.98, 2.95], [0.86, 3.1], [0.82, 3.6], [0.72, 3.82], [0, 3.86]]), -0.75, -0.35, f);
    m.box([0, 0.96, 0.05], R, F, 2.1, 0.2, 0.9, BRONZE);
    m.add(robed(BRONZE, { left: [[0.42, 1.48, 0.1], [0.72, 1.55, 0.16]], right: [[-0.3, 1.2, 0.1], [-0.42, 1.0, 0.25]] }), [0, 1.16, -0.05], 0, 1.12);
    m.add(tilt(soldier(BRONZE, (o, q) => rifle(o, q, [-0.05, 0.75, 0.3], [0.5, 1.2, 0.5])), 0.2), [0.68, 0.75, 0.15], 0.35, 1.02); m.add(tilt(man(BRONZE, { hat: "none", coat: "short", right: [[-0.3, 1.2, 0.15], [0.05, 1.3, 0.3]] }), 0.15), [-0.68, 0.75, 0.15], 0.5, 1.02);
    for (let i = 0; i < 9; i++) ball(m, [-1.0 + i * 0.25, 1.25 + 0.5 * hash(i, 2, 2), -0.2], 0.2, 0.32, 0.12, BRONZE, 6, 4);
    s.put(m); s.words(["ALABAMIANS!"], 0, 3.42, -0.33, 1.35, 0.24, "#dcdad3", FORE); s.words(["YOUR NAMES ARE INSCRIBED ON", "FAME'S IMMORTAL SCROLL"], 0, 0.76, 0.77, 2.7, 0.32, "#dcdad3", FORE);
    s.floor(round(0), 0.54); s.block(oblong(3.1, 1.7)(0), -1, 3.8);
  },
  // 1971, Donald De Lue: a spirit sounding a trumpet over a fallen gunner.
  louisiana(s) {
    const m = new MeshBuilder(), f = finish(Mat.Plain, "#aaa08a"), up: Pose = { hat: "none", left: [[0.24, 1.7, 0.02], [0.2, 2.02, 0.04]], right: [[-0.26, 1.42, 0.3], [-0.06, 1.62, 0.5]], extra: (o, q) => { rod(o, [0, 1.62, 0.14], [0, 1.66, 0.85], 0.014, 0.018, q, 6); rod(o, [0, 1.66, 0.85], [0, 1.67, 1.02], 0.02, 0.085, q, 8); } };
    tiers(m, oblong(2.4, 1.5), [[0.25, -0.4], [0.25, 0.14], [0, 0.14], [0, 0.95]], f);
    m.add(tilt(man(BRONZE, { hat: "none", coat: "short" }), -1.45), [0.95, 1.1, 0.42], Math.PI / 2, 1.05);
    m.box([0.05, 0.95, -0.2], R, F, 0.7, 0.45, 0.55, BRONZE);
    m.add(tilt(robed(BRONZE, up), 0.22), [0.15, 1.35, -0.2], -Math.PI / 2, 1.4);
    loft(m, [[0.1, 2.5, -0.2, 0.2, 0.3], [0.5, 2.2, -0.2, 0.13, 0.3], [0.95, 2.0, -0.15, 0.07, 0.26], [1.35, 1.95, -0.1, 0.02, 0.1]], BRONZE, 12, 0.08, 6);
    s.put(m); s.words(["LOUISIANA"], 0, 0.55, 0.77, 1.5, 0.26, "#aaa08a", FORE); s.block(oblong(2.4, 1.5)(0.25), -1, 3.5);
  },
  mississippi: group("MISSISSIPPI", 1.45, 2.1, 1.7, finish(Mat.Plain, "#a07a6c"), "#a07a6c", (m) => {
    m.box([0, 0, 0], R, F, 2.0, 0.16, 1.4, BRONZE);
    m.add(tilt(soldier(BRONZE, (o, f) => { rod(o, [-0.12, 1.62, 0.18], [0.62, 1.72, -0.28], 0.024, 0.016, f, 5); o.box([0.68, 1.62, -0.32], R, F, 0.24, 0.16, 0.05, f); }, { right: [[-0.34, 1.35, 0.2], [-0.12, 1.6, 0.2]], left: [[0.38, 1.4, -0.05], [0.3, 1.68, -0.08]] }), 0.14), [0.3, 0.16, 0], -0.7, 1.42);
    m.add(tilt(soldier(BRONZE), -1.3), [0.75, 0.3, 0.42], Math.PI / 2 - 0.1, 1.1);
    rod(m, [0.5, 0.3, -0.3], [-1.3, 1.0, -0.1], 0.025, 0.02, BRONZE, 5);
    loft(m, [[-0.1, 0.55, -0.2, 0.05, 0.1], [-0.6, 0.72, -0.15, 0.2, 0.08], [-1.1, 0.8, -0.1, 0.26, 0.05], [-1.35, 0.9, -0.05, 0.05, 0.03]], BRONZE, 10, 0.12, 5);
  }),
  // 1965, Donald De Lue: a colour bearer springing forward, 19 ft high in all (published).
  soldiers_csa(s) {
    const m = new MeshBuilder(), o = new MeshBuilder(), f = finish(Mat.Plain, "#4a5148");
    tiers(m, (e) => ngon(1.35 + e, 20), [[0.3, -0.4], [0.3, 0.25], [0, 0.25], [0, 1.0]], GREY); m.box([0, 1.0, 0], R, F, 1.5, 0.12, 1.1, f);
    loft(o, [[0, 0.92, 0, 0.1, 0.11], [0.02, 0.62, 0.3, 0.085], [0.02, 0.58, 0.36, 0.08], [0.02, 0.42, 0.32, 0.06], [0.02, 0.36, 0.3, 0.05]], f, 8); // the raised knee
    loft(o, [[0.12, 0.36, 0.24, 0.04], [0.12, 0.35, 0.44, 0.03]], f, 6); loft(o, [[0.05, 0, 0.32, 0.16], [0.05, 0.2, 0.32, 0.17], [0.05, 0.32, 0.32, 0.1]], f, 8);
    const body = man(f, { hat: "none", coat: "short", right: [[-0.42, 1.62, 0.1], [-0.68, 1.86, 0.2]], left: [[0.36, 1.62, 0.12], [0.4, 1.95, 0.2]], extra: (q, g) => { rod(q, [0.3, 1.55, 0.12], [0.75, 2.75, 0.3], 0.024, 0.018, g, 6); sword(q, g); } });
    m.add(tilt(body, 0.24), [0, 1.12, -0.3], 0, 1.62); m.add(o, [0.05, 1.12, 0], 0, 1.62);
    const p = (u: number, v: number): V3 => [1.15 - u * 1.9, 5.4 - v * 0.85 - u * 0.85 + 0.14 * Math.sin(u * 6 + v), 0.55 - u * 0.5 + 0.12 * Math.sin(u * 7)];
    for (let i = 0; i < 6; i++) for (const [a, b] of [[i, i + 1], [i + 1, i]]) m.quad(p(a / 6, 1), p(b / 6, 1), p(b / 6, 0), p(a / 6, 0), f);
    s.put(m); s.words(["HEROIC DEFENDERS OF THEIR COUNTRY"], 0, 0.62, 1.36, 1.7, 0.2, "#a9a69d", FORE); s.block(ngon(1.5, 10), -1, 5);
  },
  // Two wounded Marylanders, one from each army, helping each other off the field.
  maryland(s) {
    const m = new MeshBuilder(), f = finish(Mat.Plain, "#bab8b1");
    tiers(m, oblong(2.2, 1.7), [[0.35, -0.4], [0.35, 0.16], [0.08, 0.16], [0, 1.15], [0.1, 1.24], [0.1, 1.34]], f); m.box([0, 1.34, 0], R, F, 1.4, 0.12, 0.9, BRONZE); disc(m, 0, 0.55, 0.93, 0.24, BRONZE);
    m.add(tilt(man(BRONZE, { hat: "kepi", coat: "short", left: [[0.35, 1.3, 0.1], [0.5, 1.15, 0.05]] }), 0.1), [-0.32, 1.46, 0], 0.15, 1.2); m.add(tilt(soldier(BRONZE, undefined, { hat: "none", right: [[-0.35, 1.3, 0.1], [-0.5, 1.2, 0.05]] }), 0.18), [0.34, 1.46, 0.05], -0.2, 1.18);
    s.put(m); s.words(["MARYLAND"], 0, 0.98, 0.9, 1.7, 0.24, "#bab8b1", FORE); s.block(oblong(2.2, 1.7)(0.35), -1, 3.6);
  },
  // Captain Bingham holding the dying General Armistead, on grey granite before a curved white wall of names.
  friend(s) {
    const m = new MeshBuilder(), g = finish(Mat.Plain, "#8f8f8d"), pale = finish(Mat.Plain, "#d8d7d3");
    tiers(m, oblong(2.5, 1.2), [[0.4, -0.4], [0.4, 0.14], [0.06, 0.14], [0, 1.2], [0.08, 1.2], [0.08, 1.34]], g); m.box([0, 1.34, 0], R, F, 1.9, 0.1, 0.7, BRONZE);
    m.add(tilt(man(BRONZE, { hat: "kepi", beard: true, right: [[-0.3, 1.2, 0.2], [-0.1, 1.05, 0.4]], left: [[0.3, 1.2, 0.2], [0.1, 1.05, 0.4]] }), 0.35), [-0.4, 0.85, -0.25], 0.35, 0.95);
    m.add(tilt(man(BRONZE, { hat: "none", beard: true, right: [[-0.32, 1.25, 0.2], [-0.2, 1.3, 0.45]] }), -1.2), [1.0, 1.52, 0.14], Math.PI / 2, 1.05);
    for (let i = 0; i < 16; i++) { // the wall's height and reach are judged from the photograph
      const q = (t: number, r: number): V2 => [Math.cos(t) * r, 1.6 - Math.sin(t) * r], a = 0.15 + i * 0.178, b = a + 0.178, run = [q(a, 5), q(a, 5.35), q(b, 5.35), q(b, 5)];
      skin(m, run, -0.5, run, 1.15, pale); m.poly(run, [], () => 1.15, pale); s.block(run, -1, 1.2);
    }
    s.put(m); s.words(["FRIEND TO FRIEND", "A BROTHERHOOD UNDIVIDED"], 0, 0.72, 0.625, 1.9, 0.5, "#8f8f8d", "#d2b56c"); s.block(oblong(2.5, 1.2)(0.4), -1, 2.4);
  },
  meade: horseman("stand", { hat: "none", beard: true, right: [[-0.31, 1.12, 0.02], [-0.3, 0.9, 0.2]] }, { y: 3.1, k: 1.42, tone: "#bda889", rough: true }),
  hancock: horseman("walk", { hat: "slouch", beard: true, right: [[-0.32, 1.22, 0.16], [-0.2, 1.3, 0.42]] }, { y: 2.9, k: 1.38, tone: "#b0a285", steps: 2 }),
  howard: horseman("stand", { hat: "slouch", beard: true }, { y: 3.0, k: 1.32, tone: "#cdc6bd", steps: 2 }),
  slocum: horseman("stand", { hat: "none", right: [[-0.3, 1.1, 0], [-0.3, 0.88, 0.16]] }, { y: 4.9, k: 1.72, tone: "#c4bfb0", steps: 3 }),
  sedgwick: horseman("stand", { hat: "slouch" }, { y: 2.4, k: 1.5, tone: "#cbb296", steps: 1 }),
  reynolds: horseman("walk", { hat: "slouch", beard: true }, { y: 4.0, k: 1.52, tone: "#cdb3a4", steps: 3 }),
  // Buford: a nine-foot bronze on 6 ft 6 in of rough granite (published), with four gun barrels of his batteries at the foot.
  buford(s) {
    const m = new MeshBuilder(), g = finish(Mat.Rock, "#a8a294");
    tiers(m, square, [[0.95, -0.4], [0.92, 0.35], [0.72, 0.4], [0.52, 1.85], [0.46, 1.98]], g); m.box([0, 1.0, 0.6], R, F, 0.5, 0.6, 0.12, BRONZE);
    m.add(man(BRONZE, { hat: "slouch", right: [[-0.32, 1.15, 0.02], [-0.14, 1.02, 0.22]], extra: (o, f) => rod(o, [0.3, 0.92, 0.12], [0.34, 0.04, 0.16], 0.016, 0.01, f, 5) }), [0, 1.98, 0], 0, 1.5);
    for (const a of [0.5, 1.5, 2.5, 3.5]) {
      const o = new MeshBuilder(); o.box([0, -0.3, 1.9], R, F, 0.55, 0.75, 0.75, g); loft(o, [[0, 0.52, 1.25, 0.03], [0, 0.54, 1.32, 0.13], [0, 0.55, 1.9, 0.13], [0, 0.57, 2.95, 0.085], [0, 0.57, 3.0, 0.1], [0, 0.57, 3.0, 0.02]], STEEL, 10);
      m.add(o, [0, 0, 0], a * Math.PI * 0.5); s.block([[-0.3, 1.3], [0.3, 1.3], [0.3, 2.9], [-0.3, 2.9]].map(([x, z]): V2 => [x * Math.cos(a * Math.PI * 0.5) + z * Math.sin(a * Math.PI * 0.5), z * Math.cos(a * Math.PI * 0.5) - x * Math.sin(a * Math.PI * 0.5)]), -1, 0.7);
    }
    s.put(m); s.words(["BUFORD"], 0, 1.62, 0.6, 0.6, 0.16, "#a8a294", FORE); s.block(square(0.92), -1, 4.5);
  },
  // Longstreet stands on the ground itself, reining in under the trees of Pitzer Woods (1998).
  longstreet(s) { const m = new MeshBuilder(); m.add(mounted(BRONZE, { hat: "slouch", beard: true }, "walk"), [0, 0, 0], 0, 1.12); s.put(m); s.block(rect(-0.8, -1.6, 0.8, 1.7), -1, 3); },
  doubleday: officer({ y: 3.35, b: 0.62, k: 1.5, tone: "#cfcabd", steps: 2, spread: 0.42, top: "pediment", pose: { hat: "kepi", ...RESTING } }),
  // A round drum banded in bronze on square steps, the general pointing his men forward.
  wadsworth(s) {
    const m = new MeshBuilder(), g = finish(Mat.Plain, "#d6d2c6"); tiers(m, square, [[1.85, -0.4], [1.85, 0.3], [1.25, 0.3], [1.25, 0.6], [0.95, 0.75], [0.95, 1.05]], g);
    m.lathe([0, 0, 0], [[0.92, 1.05], [0.78, 1.25], [0.72, 1.3], [0.72, 2.9], [0.86, 3.05], [0.86, 3.25], [0.7, 3.35], [0, 3.35]], g, 28); m.lathe([0, 0, 0], [[0.74, 1.55], [0.75, 1.55], [0.75, 2.75], [0.74, 2.75]], BRONZE, 28);
    m.add(man(BRONZE, { hat: "kepi", right: [[-0.44, 1.44, 0.14], [-0.74, 1.5, 0.3]], extra: sword }), [0, 3.35, 0], 0, 1.4); s.put(m); s.block(square(1.25), -1, 5.8);
  },
  robinson: officer({ y: 3.7, b: 0.6, k: 1.42, tone: "#d3cfc4", steps: 2, spread: 0.5, top: "round", pose: { hat: "slouch", beard: true, ...RESTING } }),
  barlow: officer({ y: 3.0, b: 0.52, k: 1.44, tone: "#aeb0aa", steps: 2, spread: 0.45, plaque: 0.8, pose: { ...RESTING, hat: "none", left: [[0.32, 1.2, 0.1], [0.08, 1.24, 0.24]] } }),
  greene: officer({ y: 2.6, b: 0.72, k: 1.38, tone: "#9b8c76", steps: 1, spread: 0.3, top: "teeth", plaque: 0.75, pose: { hat: "slouch", beard: true, extra: sword, right: [[-0.44, 1.44, 0.12], [-0.74, 1.5, 0.26]] } }),
  geary: officer({ y: 2.7, b: 0.62, k: 1.42, tone: "#c5c2b9", rough: true, steps: 1, spread: 0.3, plaque: 0.62, pose: { ...RESTING, hat: "none", beard: true } }),
  hays: officer({ y: 2.4, b: 0.62, k: 1.4, tone: "#d6d1c6", rough: true, steps: 1, spread: 0.15, plaque: 0.5, pose: { hat: "slouch", ...RESTING } }),
  webb: officer({ y: 2.74, b: 0.5, k: 1.2, tone: "#cbbf9f", steps: 3, spread: 0.32, plaque: 0.62, pose: { hat: "slouch", right: [[-0.42, 1.14, -0.06], [-0.2, 1.0, 0.1]], extra: sword } }),
  gibbon: officer({ y: 2.9, b: 0.5, k: 1.4, tone: "#cdb98f", steps: 1, spread: 0.12, plaque: 0.7, pose: { hat: "slouch", ...RESTING } }),
  humphreys: officer({ y: 2.55, b: 0.6, k: 1.38, tone: "#d3d1ca", rough: true, steps: 1, spread: 0.12, plaque: 0.5, pose: { hat: "kepi", ...RESTING } }),
  // Crawford grips the furled colours of his Pennsylvania Reserves, on a low block of rough white stone.
  crawford(s) {
    const m = new MeshBuilder(), g = finish(Mat.Rock, "#d2cdc0"); tiers(m, (e) => [[-0.85 - e, -0.6], [0.8 + e, -0.65], [0.9 + e, 0.6], [-0.75 - e, 0.65]], [[0.08, -0.4], [0.04, 0.5], [-0.06, 0.92]], g); m.box([0.1, 0.3, 0.62], R, F, 0.62, 0.34, 0.08, BRONZE);
    m.add(man(BRONZE, { hat: "slouch", right: [[-0.34, 1.16, 0.06], [-0.24, 1.24, 0.26]], left: [[0.3, 1.18, 0.12], [-0.05, 1.12, 0.3]], extra: (o, f) => { rod(o, [-0.24, 0.02, 0.3], [-0.36, 3.05, 0.16], 0.022, 0.016, f, 6); loft(o, [[-0.28, 1.05, 0.26, 0.05], [-0.3, 1.5, 0.24, 0.12], [-0.33, 2.2, 0.2, 0.1], [-0.36, 2.85, 0.17, 0.03]], f, 10, 0.16, 5); } }), [0, 0.92, 0], 0, 1.42); s.put(m); s.block(square(0.85), -1, 4);
  },
  wells: boulder(2.1, 1.35, 1.4, { hat: "slouch", ...RESTING }), corby: boulder(1.15, 1.9, 1.32, { hat: "none", beard: true, right: [[-0.32, 1.45, 0.12], [-0.34, 1.78, 0.2]], left: [[0.27, 1.2, 0.12], [0.05, 1.28, 0.2]] }),
  burns: boulder(1.15, 0.8, 1.02, { hat: "none", extra: (m, f) => rod(m, [-0.3, 0.85, -0.25], [-0.3, 0.75, 0.75], 0.024, 0.014, f, 5) }), "20thmaine"(s) {
    // A squat grey stone with a hipped cap and the Maltese cross of the Fifth Corps, up on a boulder.
    const m = new MeshBuilder(), f = finish(Mat.Plain, "#a5a5a1"), rock = finish(Mat.Rock, "#9a958a");
    tiers(m, (e) => [[-1.9 - e, -0.7], [-1.2, -1.5 - e], [0.9, -1.4 - e], [1.9 + e, -0.5], [1.7 + e, 0.8], [0.4, 1.4 + e], [-1.3, 1.2 + e]], [[0.35, -0.8], [0.3, 0.4], [0, 1.0], [-0.35, 1.2]], rock);
    tiers(m, oblong(1.0, 0.85), [[0.16, 1.15], [0.16, 1.36], [0.04, 1.42], [0, 2.4], [0.09, 2.44], [0.09, 2.58], [-0.4, 2.78]], f);
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, q = (t: number, r: number): V2 => [Math.cos(a + t) * r, 1.9 + Math.sin(a + t) * r]; upright(m, [q(0, 0.01), q(-0.42, 0.13), q(0, 0.1), q(0.42, 0.13)], 0.4, 0.445, finish(Mat.Plain, "#c9c8c4")); }
    s.put(m); s.words(["20TH MAINE", "REG'T"], 0, 2.2, 0.44, 0.8, 0.26, "#a5a5a1", FORE); s.block(rect(-1.9, -1.4, 1.9, 1.3), -1, 2.7);
  },
};

/** The steel towers the War Department put up in 1895, with stairs that can be climbed. */
function tower(s: Site, _name: string, h: number, w: number): void {
  const m = new MeshBuilder(), f = finish(Mat.Plain, "#3b4038"), tread = finish(Mat.Plain, "#6d6f68"), half = w / 2 - 0.2, roofed = h > 10, D = h - (roofed ? 3.5 : 1.1), n = Math.round(D / 2.9), L = D / n;
  const Z = 2.2, W = 1.25, bar = (a: V3, b: V3, r = 0.07) => rod(m, a, b, r, r, f, 4);
  const leg = (x: number, z: number, y: number): V3 => { const k = half * (1 - (y / h) * 0.12); return [x * k, y, z * k]; };
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    bar(leg(x, z, -0.4), leg(x, z, roofed ? h - 0.9 : D), 0.13); s.block(rect(x * half - 0.2, z * half - 0.2, x * half + 0.2, z * half + 0.2), -1, D - 0.5);
    m.box([x * half, -0.4, z * half], R, F, 0.9, 0.7, 0.9, GREY);
    const [u, v] = [-z, x]; // the next leg round
    for (let k = 0; k < n; k++) { bar(leg(x, z, k * L), leg(u, v, (k + 1) * L), 0.035); bar(leg(u, v, k * L), leg(x, z, (k + 1) * L), 0.035); bar(leg(x, z, (k + 1) * L), leg(u, v, (k + 1) * L), 0.07); }
    for (const y of [0.4, 0.75, 1.1]) bar([x * half, D + y, z * half], [u * half, D + y, v * half], 0.03);
  }
  for (let k = 0; k < n; k++) {
    const a = k % 2 ? 0.05 : -W, b = k % 2 ? W : -0.05, up = k % 2 ? -1 : 1, y = k * L, c = 15;
    s.ramp(a, b, -Z * up, Z * up, y, y + L);
    for (let i = 0; i < c; i++) m.box([(a + b) / 2, y + ((i + 1) * L) / c - 0.05, up * (-Z + ((i + 0.5) * 2 * Z) / c)], R, F, b - a, 0.05, (2 * Z) / c, tread);
    for (const x of [a, b]) { bar([x, y - 0.05, -Z * up], [x, y + L - 0.05, Z * up], 0.06); bar([x, y + 1, -Z * up], [x, y + L + 1, Z * up], 0.025); }
    if (k === n - 1) break;
    const l = rect(-W, up > 0 ? Z : -Z - 1.4, W, up > 0 ? Z + 1.4 : -Z);
    m.poly(l, [], () => y + L, tread); m.poly(l, [], () => y + L - 0.06, f, false); s.floor(l, y + L);
    for (const d of [0.5, 1]) { bar([-W, y + L + d, up * (Z + 1.4)], [W, y + L + d, up * (Z + 1.4)], 0.025); for (const x of [-W, W]) bar([x, y + L + d, up * Z], [x, y + L + d, up * (Z + 1.4)], 0.025); }
  }
  for (const x of [-W - 0.25, 0, W + 0.25]) s.block(rect(x - 0.03, x ? -Z - 1.7 : -Z, x + 0.03, x ? Z + 1.7 : Z), 2, D - 0.7);
  for (const z of [-Z - 1.7, Z + 1.7]) s.block(rect(-W - 0.3, z - 0.03, W + 0.3, z + 0.03), 2, D - 0.7);
  const odd = (n - 1) % 2, hole = rect(odd ? 0.05 : -W, -Z, odd ? W : -0.05, Z);
  m.poly(square(half), [hole], () => D, tread); m.poly(square(half), [hole], () => D - 0.12, f, false); skin(m, square(half), D - 0.2, square(half), D, f);
  for (const q of [rect(-half, -half, hole[0][0], half), rect(hole[1][0], -half, half, half), rect(hole[0][0], -half, hole[1][0], -Z), rect(hole[0][0], Z, hole[1][0], half)]) s.floor(q, D);
  for (const q of [rect(-half, -half, half, -half + 0.06), rect(-half, half - 0.06, half, half), rect(-half, -half, -half + 0.06, half), rect(half - 0.06, -half, half, half)]) s.block(q, D - 0.3, D + 1.1);
  if (roofed) { tiers(m, square, [[half + 0.5, h - 1.05], [half + 0.5, h - 0.9], [0.05, h]], finish(Mat.Seam, "#59605a")); m.poly(square(half + 0.5), [], () => h - 1.05, f, false); }
  s.put(m);
}

/** An upright shape, drawn as an outline in x and y round a point inside it, standing between two depths. */
function upright(m: MeshBuilder, p: V2[], back: number, front: number, f: Finish): void {
  const c: V2 = [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    m.tri([...c, front] as V3, [...a, front] as V3, [...b, front] as V3, f); m.tri([...c, back] as V3, [...b, back] as V3, [...a, back] as V3, f);
    m.quad([...a, front] as V3, [...a, back] as V3, [...b, back] as V3, [...b, front] as V3, f);
  });
}
/** Half an outline, from the foot up the right-hand side to the top, mirrored. */
const mirrored = (half: V2[]): V2[] => [...half, ...half.filter((q) => q[0] > 1e-3).reverse().map(([x, y]): V2 => [-x, y])];
const star = (x: number, y: number, r: number): V2[] => Array.from({ length: 10 }, (_, i): V2 => { const a = Math.PI / 2 + (i * Math.PI) / 5, l = i % 2 ? r * 0.42 : r; return [x + Math.cos(a) * l, y + Math.sin(a) * l]; });
const arc = (x: number, y: number, r: number, h: number, from: number, to: number, n: number): V2[] => Array.from({ length: n + 1 }, (_, i): V2 => { const a = from + ((to - from) * i) / n; return [x + Math.cos(a) * r, y + Math.sin(a) * h]; });
const disc = (m: MeshBuilder, x: number, y: number, z: number, r: number, f: Finish) => upright(m, arc(x, y, r, r, 0, Math.PI * 1.9, 19), z - 0.05, z, f);

/** A bronze group on a pedestal: its height, half-widths, stone, and how far it tapers. */
function group(name: string, y: number, w: number, d: number, f: Finish, back: string, build: (m: MeshBuilder) => void) {
  return (s: Site): void => {
    const m = new MeshBuilder(), o = new MeshBuilder();
    tiers(m, oblong(w, d), [[0.3, -0.4], [0.3, 0.16], [0.06, 0.16], [0, y - 0.1], [0.05, y - 0.1], [0.05, y]], f);
    build(o); m.add(o, [0, y, 0]); s.put(m);
    s.words([name], 0, y * 0.7, d / 2 + 0.07, w * 0.8, Math.min(0.3, y * 0.3), back, FORE); s.block(oblong(w, d)(0.3), -1, y + 2.4);
  };
}

const SEEN = matchMedia("(pointer: coarse)").matches ? 230 : 320, CELL = 96;

/** Regimental stones, statues and state memorials, built as they come into view. */
export class Markers {
  readonly group = new THREE.Group();
  private material = surfaceMaterial();
  private waiting: { x: number; z: number; far: number; list: Marker[] }[] = [];
  private drawn: { x: number; z: number; far: number; at: THREE.Group }[] = [];

  constructor(private solids: Solids, private ground: (x: number, z: number) => number) {}

  addTile(list: Marker[] | undefined): void {
    const bins = new Map<string, Marker[]>();
    for (const k of list ?? []) {
      if (k[4] > 8) { this.waiting.push({ x: k[2], z: k[3], far: 1600, list: [k] }); continue; }
      const c = `${Math.floor(k[2] / CELL)},${Math.floor(k[3] / CELL)}`;
      if (!bins.has(c)) bins.set(c, []);
      bins.get(c)!.push(k);
    }
    for (const q of bins.values()) this.waiting.push({ x: q.reduce((a, k) => a + k[2], 0) / q.length, z: q.reduce((a, k) => a + k[3], 0) / q.length, far: SEEN + 40, list: q });
  }

  update(x: number, z: number, budget = 1): void {
    for (const d of this.drawn) d.at.visible = Math.hypot(d.x - x, d.z - z) < d.far;
    for (let i = 0; i < this.waiting.length && budget > 0; i++) {
      const w = this.waiting[i];
      if (Math.hypot(w.x - x, w.z - z) > w.far) continue;
      this.waiting.splice(i--, 1);
      budget--;
      const all = new MeshBuilder(), at = new THREE.Group();
      for (const [name, id, px, pz, h, wide, deep, face] of w.list) {
        const s = new Site(px, this.ground(px, pz), pz, face, this.solids, all);
        (LANDMARKS[name === "20th Maine Infantry" ? "20thmaine" : id] ?? (id ? general() : stone))(s, name, h, wide, deep);
      }
      const mesh = new THREE.Mesh(all.geometry(), this.material);
      mesh.castShadow = mesh.receiveShadow = true;
      at.add(mesh);
      const words = signMesh(all);
      if (words) at.add(words);
      this.group.add(at);
      this.drawn.push({ x: w.x, z: w.z, far: w.far, at });
    }
  }
}
