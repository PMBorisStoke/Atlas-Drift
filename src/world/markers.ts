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
const IRON = finish(Mat.Plain, "#2c322e"), STEEL = finish(Mat.Plain, "#2e2f30"), GREY = finish(Mat.Plain, "#a9a69d"), PINK = finish(Mat.Plain, "#a98578"), PAVED = finish(Mat.Concrete, "#c3bdb0");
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

/** A bronze general on a granite pedestal of the measured height. */
const general = (pose: Pose = { hat: "slouch", beard: true }) => (s: Site, name: string, h: number, w: number, d: number): void => {
  const m = new MeshBuilder(), k = Math.min(1.45, Math.max(1.1, h * 0.34)), y = Math.max(0.7, h - 1.85 * k), b = Math.min(Math.max(w, d), 2.4) / 2, g = finish(Mat.Ashlar, "#b9b4a8");
  tiers(m, square, [[b, -0.3], [b, y * 0.18], [b * 0.84, y * 0.18], [b * 0.8, y * 0.34], [b * 0.64, y * 0.36], [b * 0.6, y * 0.9], [b * 0.7, y * 0.93], [b * 0.7, y]], g);
  m.add(man(BRONZE, pose), [0, y, 0], 0, k);
  s.put(m); s.words([name.toUpperCase()], 0, y * 0.6, b * 0.63 + 0.03, b, Math.min(0.4, y * 0.2), "#aaa598", FORE); s.block(square(b), -1, h);
};

const horseman = (gait: Gait, pose: Pose) => (s: Site, name: string, h: number): void => {
  const m = new MeshBuilder(), k = Math.min(1.75, h * 0.24 + 0.05), y = Math.max(0.5, h - 2.62 * k), w = 1.0 * k, d = 1.7 * k, g = finish(Mat.Ashlar, "#b4aea1"), box = (e: number): V2[] => rect(-w * 0.62 - e, -d * 0.72 - e, w * 0.62 + e, d * 0.72 + e);
  tiers(m, box, [[0.55, -0.4], [0.55, y * 0.1], [0.36, y * 0.1], [0.36, y * 0.2], [0.14, y * 0.24], [0, y * 0.3], [0, y * 0.88], [0.12, y * 0.92], [0.12, y]], g);
  m.add(mounted(BRONZE, pose, gait), [0, y, -0.1], 0, k);
  s.put(m); s.words([name.toUpperCase()], 0, y * 0.58, d * 0.72 + 0.03, w, Math.min(0.42, y * 0.2), "#aaa598", FORE); s.block(box(0.5), -1, h);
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
    tiers(m, (e) => rect(-1.15 - e, -0.7 - e, 1.15 + e, 0.7 + e), [[0.15, 0.4], [0.1, 0.8], [0, 0.85], [0, 1.6]], g);
    for (const x of [-1, 1]) { const o = new MeshBuilder(); o.box([0, 0, 0], R, F, 0.98, 1.3, 0.16, BRONZE); m.add(o, [x * 0.5, 1.6, 0.05], x * 0.16); }
    for (const x of [-1, 1]) for (let l = 0; l < 3; l++) for (let i = 0; i < 3 - l; i++) for (let j = 0; j < 3 - l; j++) ball(m, [x * 2.2 + (i - (2 - l) / 2) * 0.22, 0.52 + l * 0.17, 1.2 + (j - (2 - l) / 2) * 0.22], 0.11, 0.11, 0.11, STEEL, 6, 4);
    s.put(m); for (const x of [-1, 1]) { s.put(cannon(IRON, STEEL), [x * 4.4, 0, 0.2]); s.block(rect(x * 4.4 - 0.95, -0.8, x * 4.4 + 0.95, 1.2), -1, 1.4); }
    s.words(["HIGH WATER MARK", "OF THE REBELLION"], 0, 1.2, 0.73, 2, 0.5, "#a9a497", FORE); s.block(rect(-1.3, -0.9, 1.3, 0.9), -1, 3); s.floor(rect(-3.2, -2.1, 3.2, 2.1), 0.4);
  },
  // 1893: a 28 m column in the National Cemetery, with a figure for the mourning state.
  newyork(s) {
    const m = new MeshBuilder(), g = finish(Mat.Ashlar, "#c2bcae");
    tiers(m, (r) => ngon(r, 24), [[5.4, -0.3], [5.4, 0.4], [4.9, 0.4], [4.9, 0.8], [3.6, 0.8], [3.6, 1.2], [2.9, 1.2], [2.8, 5.2], [3.1, 5.5], [3.1, 6], [2.0, 6], [1.9, 9.6], [2.1, 9.9], [1.5, 10], [1.3, 10.4], [1.15, 21.8], [1.3, 22], [1.75, 22.9], [1.75, 23.3]], g);
    loft(m, [[0, 5.45, 0, 2.95], [0, 5.45, 0, 3.0]], BRONZE, 24);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; m.add(man(BRONZE, { hat: i % 3 ? "slouch" : "kepi" }), [Math.sin(a) * 2.75, 1.9, Math.cos(a) * 2.75], a, 1.3); }
    m.add(robed(BRONZE, { right: [[-0.3, 1.2, 0.05], [-0.42, 1.5, 0.2]] }), [0, 23.3, 0], 0, 2.5);
    s.put(m); s.words(["NEW YORK"], 0, 0.6, 4.95, 2.2, 0.3, "#b0aa9c", FORE); s.block(ngon(4.9, 12), -1, 28);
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
  arkansas: slab("ARKANSAS", "#a9a8a4", 7.2, 3.6), tennessee: shafts("TENNESSEE", 3, 4.9), scarolina: wings2("SOUTH CAROLINA"), georgia: stele("GEORGIA", 4.6), florida: stele("FLORIDA", 3.8), texas: stele("TEXAS", 2.6, PINK), delaware: slab("DELAWARE", "#b8b2a6", 3.4, 2.4), indiana: shafts("INDIANA", 2, 4),
  // 1888: a Celtic cross 5.9 m tall (19 ft 6 in, published) with an Irish wolfhound at its foot.
  irish(s) {
    const m = new MeshBuilder(), g = finish(Mat.Ashlar, "#b6b0a4"), dark = finish(Mat.Plain, "#4a5a48");
    tiers(m, oblong(2.7, 1.9), [[0, -0.3], [0, 0.45], [-0.2, 0.45], [-0.35, 1.5]], g);
    tiers(m, oblong(0.95, 0.5), [[0.06, 1.5], [0, 1.7], [-0.09, 5.9]], dark); m.box([0, 4.45, 0], R, F, 2.1, 0.6, 0.38, dark);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, b = ((i + 1) / 20) * Math.PI * 2; rod(m, [Math.cos(a) * 0.78, 4.75 + Math.sin(a) * 0.78, 0], [Math.cos(b) * 0.78, 4.75 + Math.sin(b) * 0.78, 0], 0.09, 0.09, dark, 5); }
    loft(m, [[-0.75, 0.62, 1.15, 0.05], [-0.6, 0.66, 1.15, 0.16], [0, 0.66, 1.15, 0.17], [0.5, 0.68, 1.15, 0.16], [0.75, 0.66, 1.2, 0.1], [0.98, 0.58, 1.3, 0.05]], dark, 8);
    s.put(m); s.words(["IRISH BRIGADE"], 0, 1.0, 0.79, 1.7, 0.3, "#a8a296", FORE); s.block(oblong(2.7, 1.9)(0), -1, 5);
  },
  // 1933: a woman urging two soldiers on.
  alabama: group("ALABAMA", 0.9, (m) => { m.add(robed(BRONZE, { right: [[-0.34, 1.35, 0.1], [-0.6, 1.5, 0.3]] }), [0, 0, -0.1], 0, 1.5); m.add(tilt(soldier(BRONZE, (o, f) => rifle(o, f)), 0.2), [0.95, 0, 0.1], 0.5, 1.3); m.add(tilt(soldier(BRONZE), 0.6), [-0.95, 0, 0], -0.4, 1.2); }),
  // 1971, Donald De Lue: the Spirit Triumphant over a fallen gunner.
  louisiana: group("LOUISIANA", 1, (m) => { m.add(tilt(man(BRONZE), -1.5), [0, 0.25, 1.1], Math.PI / 2, 1.15); const o = robed(BRONZE, { right: [[-0.3, 1.5, 0.15], [-0.42, 1.85, 0.4]] }); m.add(tilt(o, 0.85), [0.15, 0.55, -0.75], Math.PI / 2, 1.35); }),
  mississippi: group("MISSISSIPPI", 1.3, (m) => { m.add(tilt(soldier(BRONZE, (o, f) => rifle(o, f, [-0.1, 1.5, -0.2], [0.3, 2.2, -0.6]), { right: [[-0.3, 1.6, 0], [-0.05, 1.75, -0.1]], left: [[0.32, 1.65, 0], [0.12, 1.95, -0.25]] }), 0.12), [0, 0.2, 0], 0, 1.4); m.add(tilt(soldier(BRONZE), -1.45), [0.6, 0.15, 0.9], 1.4, 1.2); }),
  soldiers_csa: group("CONFEDERACY", 2.2, (m) => { m.add(tilt(soldier(BRONZE, (o, f) => flag(o, f, 0.2, 0.1, 0.3, 2.4), { right: [[-0.36, 1.5, 0.2], [-0.5, 1.75, 0.4]] }), 0.15), [0, 0, 0], 0, 1.3); }),
  maryland: group("MARYLAND", 0.9, (m) => { m.add(tilt(man(BRONZE, { hat: "kepi", left: [[0.35, 1.3, 0.1], [0.5, 1.15, 0.05]] }), 0.1), [-0.32, 0, 0], 0.15, 1.45); m.add(tilt(soldier(BRONZE, undefined, { right: [[-0.35, 1.3, 0.1], [-0.5, 1.2, 0.05]] }), 0.18), [0.42, 0, 0.05], -0.2, 1.42); }),
  friend: group("FRIEND TO FRIEND", 1, (m) => { m.add(tilt(man(BRONZE, { hat: "slouch" }), 0.45), [-0.5, 0, 0], Math.PI / 2, 1.15); m.add(tilt(man(BRONZE, { beard: true }), -1.0), [0.9, 0, 0.1], -Math.PI / 2, 1.2); }),
  meade: horseman("stand", { beard: true, right: [[-0.33, 1.1, -0.02], [-0.33, 0.95, 0.2]] }), hancock: horseman("walk", { hat: "slouch", beard: true, right: [[-0.35, 1.35, 0.2], [-0.42, 1.4, 0.5]] }), howard: horseman("stand", { hat: "slouch", beard: true }),
  slocum: horseman("walk", { beard: true, right: [[-0.3, 1.1, 0], [-0.3, 0.9, 0.2]] }), sedgwick: horseman("stand", { hat: "slouch", beard: true }), reynolds: horseman("rear", { hat: "slouch", beard: true }),
  // Longstreet stands on the ground itself, reining in under the trees of Pitzer Woods (1998).
  longstreet(s) { const m = new MeshBuilder(); m.add(mounted(BRONZE, { hat: "slouch", beard: true }, "walk"), [0, 0, 0], 0, 1.12); s.put(m); s.block(rect(-0.8, -1.6, 0.8, 1.7), -1, 3); },
  wells: general({ hat: "none" }), corby: general({ beard: true, right: [[-0.32, 1.45, 0.15], [-0.35, 1.75, 0.3]] }), burns: general({ hat: "none", left: [[0.3, 1.1, 0.05], [0.12, 1.0, 0.2]], extra: (m, f) => rifle(m, f, [-0.3, 0.7, 0.1], [0.3, 1.3, 0.3]) }),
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

function plinth(m: MeshBuilder, w: number, d: number, h: number, f: Finish = finish(Mat.Ashlar, "#b3ada1")): void { tiers(m, oblong(w, d), [[0.3, -0.3], [0.3, 0.2], [0, 0.2], [0, h]], f); }
function group(name: string, y: number, build: (m: MeshBuilder) => void) {
  return (s: Site): void => { const m = new MeshBuilder(), o = new MeshBuilder(); plinth(m, 2.8, 2.4, y); build(o); m.add(o, [0, y, 0]); s.put(m); s.words([name], 0, y * 0.6, 1.23, 2.1, Math.min(0.42, y * 0.5), "#a6a194", FORE); s.block(oblong(2.8, 2.4)(0.2), -1, y + 2.4); };
}
function slab(name: string, tone: string, w: number, h: number) {
  return (s: Site): void => { const m = new MeshBuilder(); plinth(m, w + 0.8, 1.5, 0.5); tiers(m, oblong(w, 0.7), [[0, 0.5], [0, h], [-0.1, h + 0.08]], finish(Mat.Plain, tone)); s.put(m); s.words([name], 0, h * 0.68, 0.372, w * 0.6, h * 0.2, tone, "#34322d"); s.block(oblong(w + 0.8, 1.5)(0), -1, h); };
}
function shafts(name: string, n: number, h: number) {
  return (s: Site): void => { const m = new MeshBuilder(); plinth(m, 5, 2, 0.45); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (4 / n), t = h - (n === 3 && i !== 1 ? 0.7 : 0), o = new MeshBuilder(); tiers(o, oblong(n === 3 ? 1.05 : 0.7, 0.6), [[0, 0.45], [-0.04, t], [-0.16, t + 0.1]], GREY); m.add(o, [x, 0, 0]); } if (n === 2) m.box([0, 0.45, 0], R, F, 1.4, 1.1, 0.5, GREY); s.put(m); s.words([name], 0, n === 3 ? 2.6 : 1.1, n === 3 ? 0.31 : 0.265, n === 3 ? 0.9 : 1.2, 0.26, "#a19e95", FORE); s.block(oblong(5, 2)(0), -1, h); };
}
function wings2(name: string) {
  return (s: Site): void => { const m = new MeshBuilder(); plinth(m, 5.8, 1.6, 0.4); tiers(m, oblong(1.9, 0.75), [[0, 0.4], [0, 4.2], [-0.15, 4.5]], PINK); for (const x of [-1, 1]) m.box([x * 1.95, 0.4, 0], R, F, 1.9, 1.5, 0.6, PINK); s.put(m); s.words([name], 0, 2.9, 0.395, 1.6, 0.36, "#a07e72", "#2d2723"); s.block(oblong(5.8, 1.6)(0), -1, 4.5); };
}
function stele(name: string, h: number, f: Finish = GREY) {
  return (s: Site): void => { const m = new MeshBuilder(); plinth(m, 1.9, 1.3, 0.35, f); tiers(m, oblong(1.25, 0.6), [[0, 0.35], [-0.05, h - 0.12], [-0.15, h]], f); s.put(m); s.words([name], 0, h * 0.7, 0.29, 0.98, 0.24, f === PINK ? "#a07e72" : "#a19e95", FORE); s.block(oblong(1.9, 1.3)(0), -1, h); };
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
        (LANDMARKS[id] ?? (id ? general() : stone))(s, name, h, wide, deep);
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
