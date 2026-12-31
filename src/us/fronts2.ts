import { limb, skin, type Put } from "./carve";
import type { Front } from "./fronts";
import { beam, linear, turned, type V } from "./sculpt";

/** More carved fronts and whole monuments. Overall sizes are published; how each front is divided follows photographs by eye. */
type Draw = (f: Front) => void;
export const row = (f: Front, us: number[], w: number, y0: number, y1: number, r: number, c: string, n = 12) => { for (const u of us) f.column(u, w, y0, y1, r, c, n); };
export const span = (n: number, half: number): number[] => Array.from({ length: n }, (_, i) => -half + (2 * half * i) / (n - 1));
/** A temple front: steps or a plinth, columns, a beam and a pediment with its shadowed field. `d` is how far it stands out. */
export function portico(f: Front, us: number[], y0: number, y1: number, r: number, d: number, rise: number, c: string, dark: string): void {
  const h = Math.max(...us.map(Math.abs)) + r * 1.6, b = (y1 - y0) * 0.17;
  row(f, us, d - r * 1.5, y0, y1, r, c); f.block(-h, h, y1, y1 + b * 0.62, 0, d, c); f.block(-h - r * 0.7, h + r * 0.7, y1 + b * 0.62, y1 + b, 0, d + r * 0.7, c);
  if (rise) { f.tri([[-h, y1 + b], [h, y1 + b], [0, y1 + b + rise * 0.92]], d - 0.3, dark); for (const s of [-1, 1]) { const q: [number, number][] = [[s * (h + r * 0.8), y1 + b], [s * (h - r * 1.6), y1 + b], [0, y1 + b + rise * 0.84], [0, y1 + b + rise]]; f.tri(q, d + r * 0.7, c); } f.gable(0, h * 2 + r * 1.6, y1 + b, rise, d + r * 0.65, c); }
}
const BUCK: Draw = (f) => {
  const s = "d9d3c4", l = "e8e2d5", d = "b9b2a3", k = "33383d";
  f.block(-9.6, 9.6, -1, 24, -2, 0.9, s);
  for (let y = 0.7; y < 5.6; y += 0.74) f.flat(-9.6, 9.6, y, y + 0.07, 0.92, "a39d8f");
  for (const u of [-6, 0, 6]) { f.hole(u, u ? 3 : 3.8, 0, u ? 4.7 : 5.1, 0.93, [l, k]); for (const o of [-0.9, -0.3, 0.3, 0.9]) f.flat(u + o - 0.03, u + o + 0.03, 0, 3.6, 0.99, "17191b"); }
  // The balcony where the family stands on great days, and the great order behind it.
  f.block(-9.8, 9.8, 5.6, 6.3, 0, 2.3, l); f.block(-9, 9, 7.2, 7.4, 1.9, 2.2, l); for (const u of span(34, 8.9)) f.block(u - 0.09, u + 0.09, 6.3, 7.2, 1.95, 2.12, l);
  for (const u of [-6, 0, 6]) { f.flat(u - 1.15, u + 1.15, 6.5, 11.6, 0.95, l); f.flat(u - 0.8, u + 0.8, 6.5, 11.2, 0.98, k); f.block(u - 1.4, u + 1.4, 11.8, 12.1, 0.9, 1.3, l); f.gable(u, 2.8, 12.1, 0.7, 1.3, l); f.flat(u - 0.95, u + 0.95, 13.3, 15.8, 0.95, l); f.flat(u - 0.68, u + 0.68, 13.5, 15.6, 0.98, k); }
  row(f, [-8.7, -3.6, -2.4, 2.4, 3.6, 8.7], 1.35, 6.3, 17, 0.52, l); f.block(-9.7, 9.7, 17, 18.1, 0, 2, l); f.block(-10, 10, 18.1, 18.7, 0, 2.5, l);
  f.tri([[-9.7, 18.7], [9.7, 18.7], [0, 23.4]], 1.7, d); for (const q of [-1, 1]) f.tri([[q * 10.2, 18.7], [q * 8.6, 18.7], [0, 22.9], [0, 23.9]], 2.4, l); f.gable(0, 20.2, 18.7, 5.2, 2.35, l);
  f.disc(0, 20.6, 1, 1.85, l, 14); for (const u of [-3.4, -1.9, 1.9, 3.4]) f.statue(u, 18.8, 1.75, 2.5 - Math.abs(u) * 0.22, l);
  f.block(-0.06, 0.06, 23.9, 31, 0.4, 0.52, "e9e6de");
};
/** The west front of St Mark's: five deep porches on two tiers of columns, the terrace with the four horses, and five round gables with pointed crests and mosaics. */
const MARCO: Draw = (f) => {
  const s = "cfc4b0", l = "e8e1d2", d = "8d8272", k = "2c2622", gold = "cfa040", blue = "5f7490", rosy = "b98d78";
  f.block(-23, 23, -1, 12.2, -3, -1.6, s);
  const at: [number, number, number][] = [[0, 8.6, 11], [-10.4, 7, 9.8], [10.4, 7, 9.8], [-19.2, 6.2, 9.4], [19.2, 6.2, 9.4]];
  for (const [u, w, h] of at) {
    f.hole(u, w + 1, 0, h + 0.5, -1.5, [l, d, s], 1, 0.06); f.hole(u, w - 0.8, 5.6, h - 0.5, -1.35, [gold], 1); for (const o of [-1.4, -0.5, 0.5, 1.4]) f.statue(u + o * (w / 7), 6, -1.25, 1.9, o > 0 ? "7c3f36" : blue);
    f.flat(u - w * 0.36, u + w * 0.36, 0, 5.4, -1.3, k); f.flat(u - w * 0.18, u + w * 0.18, 0, 4.2, -1.25, "5a3b26"); f.block(u - w * 0.42, u + w * 0.42, 5.3, 5.8, -1.4, -0.9, l);
  }
  // Coloured marble columns, two tiers of them, bunched between the porches.
  for (const u of [-22.4, -15.3, -5.4, 5.4, 15.3, 22.4]) for (const o of [-0.95, -0.32, 0.32, 0.95]) for (const w of [-0.9, -0.3]) { const c = (Math.abs(u) + o * 3) % 2 < 1 ? rosy : l; f.column(u + o, w, 0, 4.6, 0.2, c, 8); f.column(u + o, w, 5.1, 9, 0.18, l, 8); }
  for (const u of [-22.4, -15.3, -5.4, 5.4, 15.3, 22.4]) { f.block(u - 1.3, u + 1.3, 4.6, 5.1, -1.6, 0, l); f.block(u - 1.3, u + 1.3, 9, 9.6, -1.6, 0, l); }
  f.block(-23.3, 23.3, 11.8, 12.5, -3, 0.1, l); f.block(-23.2, 23.2, 13.4, 13.6, -0.2, 0, l); for (const u of span(92, 23)) f.block(u - 0.09, u + 0.09, 12.5, 13.4, -0.18, -0.04, l);
  // Upper tier, set back behind the terrace.
  f.block(-22.6, 22.6, 12, 18.4, -9, -5, s);
  for (const [u, w] of [[0, 9], [-9.6, 7], [9.6, 7], [-18, 6.6], [18, 6.6]]) {
    const r = w / 2, y = 17.6; f.hole(u, w + 0.9, 12.5, y + r + 0.45, -4.9, [l], 1); f.hole(u, w - 0.4, 12.5, y + r - 0.2, -4.8, [u ? gold : k], 1);
    if (u) { f.flat(u - r * 0.8, u + r * 0.8, 12.5, 16.6, -4.7, rosy); for (const o of [-1.5, -0.6, 0.4, 1.3]) f.statue(u + o * r * 0.4, 17.2, -4.6, 2.1, o > 0 ? blue : "8c4a3e"); } else for (const o of [-3, -1.8, -0.6, 0.6, 1.8, 3]) f.column(o, -4.6, 12.6, 18, 0.13, l, 7);
    // The gable sweeps up to a point, with leaves along it and a saint on top.
    const q: [number, number][] = []; for (let i = 0; i <= 10; i++) { const t = i / 10; q.push([(1 - t) * (r + 0.7) * (1 - 0.32 * Math.sin(t * Math.PI)), y + r * 0.55 + (r * 0.75 + 3) * t ** 1.5 + r * 0.55 * Math.sin(t * Math.PI * 0.5)]); }
    for (const e of [-1, 1]) for (let i = 0; i < 10; i++) { const [a, b] = [q[i], q[i + 1]]; f.tri([[u + e * a[0], a[1]], [u + e * b[0], b[1]], [u + e * b[0] * 0.8, b[1] - 0.55], [u + e * a[0] * 0.86, a[1] - 0.55]], -4.6, l); if (i % 2) f.body(u + e * a[0], -4.7, [[0.12, a[1]], [0.3, a[1] + 0.35], [0.05, a[1] + 0.9]], l, 5); }
    f.tri([[u - r * 0.72, y + r * 0.98], [u + r * 0.72, y + r * 0.98], [u + r * 0.3, y + r * 1.5], [u, y + r * 1.9], [u - r * 0.3, y + r * 1.5]], -4.75, u ? "3f5f8e" : "35588c");
    f.statue(u, q[10][1] - 0.1, -4.7, u ? 2.2 : 2.9, l); for (const e of [-1, 1]) if (u * e >= 0) { const x = u + e * (r + 0.7), a = Math.abs(u) > 12 && u * e > 0 ? 0 : 1; if (a || true) { f.block(x - 0.55, x + 0.55, 18, 21.6, -5.4, -4.4, l); f.hole(x, 0.7, 18.6, 21, -4.38, [k]); f.body(x, -4.9, [[0.75, 21.6], [0.55, 22.4], [0.1, 25.6], [0.25, 25.8], [0, 26.4]], l, 4); } }
  }
  // Lion of Saint Mark on stars, and the four horses of gilded bronze.
  f.block(-1.2, 1.2, 23.4, 24.3, -4.7, -4.3, gold);
  for (const u of [-3.4, -1.2, 1.2, 3.4]) horse(f, u, 13.3, -1.6, 1, "a9813c");
};
/** A standing horse, one foot raised; `k` = 1 is life size. */
function horse(f: Front, u: number, y: number, w: number, k: number, c: string, rider?: string): void {
  const m = f.sink, C = linear(c), put: Put = ([x, h, z]) => f.at(u + x * k, y + h * k, w + z * k);
  limb(m, put, [[0, 1.45, -0.85, 0.34], [0, 1.42, -0.3, 0.38], [0, 1.45, 0.35, 0.36], [0, 1.6, 0.7, 0.3]], C, 9); limb(m, put, [[0, 1.6, 0.6, 0.27], [0, 2.05, 0.95, 0.19], [0, 2.4, 1.15, 0.16], [0, 2.3, 1.45, 0.12], [0, 2.1, 1.65, 0.09]], C, 8);
  for (const [x, z, up] of [[-0.17, 0.6, 0], [0.17, 0.62, 1], [-0.18, -0.9, 0], [0.18, -0.95, 0]]) limb(m, put, up ? [[x, 1.35, z, 0.15], [x, 1.1, z + 0.45, 0.09], [x, 0.7, z + 0.35, 0.07]] : [[x, 1.3, z, 0.17], [x, 0.7, z + 0.05, 0.09], [x, 0.06, z, 0.09]], C, 6);
  limb(m, put, [[0, 1.6, -1.15, 0.09], [0, 1.2, -1.4, 0.12], [0, 0.6, -1.42, 0.05]], C, 5);
  if (rider) { const R = linear(rider); limb(m, put, [[0, 1.7, 0, 0.3], [0, 2.4, 0.02, 0.26], [0, 2.6, 0.02, 0.12]], R, 8); limb(m, put, [[0, 2.65, 0.03, 0.12], [0, 2.85, 0.05, 0.15], [0, 3.05, 0.03, 0.05]], R, 7); for (const x of [-1, 1]) { limb(m, put, [[x * 0.25, 1.75, 0.05, 0.17], [x * 0.48, 1.3, 0.3, 0.12], [x * 0.5, 0.75, 0.2, 0.08]], R, 6); limb(m, put, [[x * 0.3, 2.45, 0, 0.11], [x * 0.5, 2.2, 0.3, 0.08], [x * 0.35, 2.2 + (x > 0 ? 0.8 : 0), 0.6, 0.06]], R, 6); } if (rider === "6f8f7c") { limb(m, put, [[0.35, 2.9, 0.6, 0.03], [0.35, 3.9, 0.7, 0.02]], R, 4); } }
}
/** The bell tower of St Mark's, 98.6 m to the tip of its angel. */
const CAMPANILE: Draw = (f) => {
  const b = "a9583f", p = "b76a4e", l = "ebe5d8", k = "2a2421", g = "7fa08e", gold = "d8ab45";
  f.block(-7, 7, -1, 0.7, -7, 7, "cfc8b9");
  for (let i = 0; i < 4; i++) {
    const q = f.side(i); q.block(-6, 6, 0, 50, 0, 5.7, b); for (const u of [-5.4, -1.9, 1.9, 5.4]) q.block(u - 0.6, u + 0.6, 0.7, 48.2, 5.7, 6.05, p);
    for (const u of [-3.65, 0, 3.65]) { q.hole(u, 2.3, 44.5, 49.4, 5.74, [p, b]); if (i % 2) for (let y = 6; y < 44; y += 7.2) q.flat(u - 0.16, u + 0.16, y, y + 1, 5.73, k); }
    q.block(-6.4, 6.4, 49.6, 50.6, 0, 6.4, l); q.block(-6.1, 6.1, 50.6, 51.6, 0, 6.05, l); q.block(-5.6, 5.6, 51.6, 59.6, 0, 5.4, "d9d2c4");
    for (const u of [-3.9, -1.3, 1.3, 3.9]) { q.hole(u, 2, 51.8, 58, 5.45, [l, k]); } for (const u of [-5.3, -2.6, 0, 2.6, 5.3]) q.column(u, 5.65, 51.6, 57.2, 0.27, l, 8);
    q.block(-6.3, 6.3, 59.4, 60.6, 0, 6.3, l); for (const u of span(20, 6)) q.block(u - 0.1, u + 0.1, 60.6, 61.6, 6, 6.2, l); q.block(-6.3, 6.3, 61.6, 61.9, 5.9, 6.3, l);
    q.block(-5.1, 5.1, 60.6, 69.6, 0, 5, b); q.block(-5.4, 5.4, 69.6, 70.4, 0, 5.4, l); q.block(-4.4, 4.4, 62, 63, 5, 5.2, l);
    if (i % 2) { q.block(-2.6, 2, 64.6, 66.6, 5, 5.3, l); q.block(1.4, 3, 65.8, 68, 5, 5.35, l); q.tri([[-1.6, 66.4], [1.2, 66.4], [-2.4, 69]], 5.25, l); for (const u of [-2.3, -1, 0.6, 1.7]) q.block(u - 0.2, u + 0.2, 63.4, 64.8, 5, 5.28, l); } else { q.statue(0, 63.2, 5.2, 5.4, l); for (const u of [-1.7, 1.7]) q.block(u - 0.6, u + 0.6, 63.2, 64.6, 5, 5.4, l); }
  }
  spire(f, 5.2, 70.4, 92.6, g); f.statue(0, 93.2, 0, 4.9, gold); f.body(0, 0, [[0.5, 92.4], [0.5, 93.3], [0, 93.4]], gold, 8); f.flat(-1.4, -0.2, 95.4, 97.6, 0.1, gold); f.flat(0.2, 1.4, 95.4, 97.6, 0.1, gold);
};
/** A four-sided spire square to the front. */
function spire(f: Front, h: number, y0: number, y1: number, c: string): void { for (let i = 0; i < 4; i++) { const q = f.side(i), k = linear(c), l = Math.hypot(h, y1 - y0), n: V = [q.N[0] * ((y1 - y0) / l), h / l, q.N[2] * ((y1 - y0) / l)], v = [q.at(-h, y0, h), q.at(h, y0, h), q.at(0, y1, 0)].map((p) => f.sink.v(p[0], p[1], p[2], n, 2, k[0], k[1], k[2])); f.sink.idx.push(v[0], v[1], v[2]); } }
/** St Paul's from Ludgate Hill: twelve paired columns below, eight above, the conversion of Paul in the pediment. */
const PAUL: Draw = (f) => {
  const l = "e4e1d8", d = "8f8c84", k = "33373c";
  const lower = [-15.4, -13.2, -9.6, -7.4, -3.6, -1.6].flatMap((u) => [u, -u]), upper = [-10.4, -8.4, -3.9, -1.9].flatMap((u) => [u, -u]);
  row(f, lower, -1.3, 2.5, 15, 0.62, l, 14); row(f, upper, -1.5, 19, 30.4, 0.54, l, 14);
  for (let i = 0; i < 9; i++) f.block(-19 - i * 0.2, 19 + i * 0.2, i === 0 ? -1 : 0, 2.5 - i * 0.28, 0, 0.5 + i * 0.75, "cfccc3");
  f.block(-17.4, 17.4, 17.6, 18.2, -1, 0.5, l); f.block(-17.2, 17.2, 18.2, 19, -1, 0.1, l); f.block(-12, 12, 30.4, 32, -4, 0.2, l);
  f.tri([[-10.6, 32], [10.6, 32], [0, 37.2]], 0.1, d); for (const q of [-1, 1]) f.tri([[q * 12.6, 32], [q * 11, 32], [0, 37.2], [0, 38.3]], 0.7, l); f.gable(0, 25, 32, 6.2, 0.65, l);
  horse(f, 0, 32.2, 0.3, 0.9, l, l); for (const [u, h] of [[-3, 3], [-4.8, 2.3], [3, 3], [4.8, 2.3], [-6.6, 1.5], [6.6, 1.5]]) f.statue(u, 32.1, 0.3, h, l); f.statue(0, 38.2, -0.2, 3.6, l); for (const u of [-11.6, 11.6]) f.statue(u, 32.2, -0.6, 3.4, l);
  f.flat(-2.3, 2.3, 2.5, 12, -6.2, k); for (const u of [-9, 9]) f.flat(u - 1.6, u + 1.6, 2.5, 9, -6.2, k);
  // Faces of the towers: a round-headed window, a niche, the clock on the south one, open belfries.
  for (const s of [-1, 1]) { const c = s * 21.6; f.hole(c, 3, 4.5, 11.6, 0.9, [l, k]); f.hole(c, 2.8, 20.4, 26.6, 0.9, [l, k]); f.block(c - 2.4, c + 2.4, 27.2, 27.6, 0.4, 1.3, l); f.disc(c, 36.2, 2.4, 0.85, l, 24); f.disc(c, 36.2, 2, 0.9, s > 0 ? "23262b" : d, 24); if (s > 0) { f.block(c - 0.1, c + 0.1, 36.2, 37.9, 0.9, 0.98, "e0b758"); f.block(c, c + 1.2, 36.1, 36.3, 0.9, 0.98, "e0b758"); } }
};
const PAUL_DOME: Draw = (f) => {
  const l = "e1ded5", s = "d3d0c6", k = "3a3e43", lead = "8f999d", gold = "d9ac46";
  // Thirty-two columns round the drum, every fourth bay a solid niche; the stone gallery, the attic, the ribbed lead dome, lantern, ball and cross at 111 m.
  f.body(0, 0, [[17.6, 41], [17.6, 43.6], [15.4, 43.7], [15.4, 57], [17.6, 57.1], [17.9, 57.6], [17.9, 58.4], [16.9, 58.5], [16.9, 59.6]], s, 48);
  for (let i = 0; i < 32; i++) { const a = ((i + 0.5) / 32) * 360, q = f.side(a / 90); q.column(0, 16.7, 43.6, 57, 0.6, l, 9); const p = f.side((a + 5.625) / 90); if (i % 4 === 3) { p.block(-1.2, 1.2, 43.6, 57, 14.6, 16.8, s); p.hole(0, 1.3, 45, 50, 16.82, [k]); } else { p.hole(0, 1.7, 44.6, 52, 15.45, [l, k]); } }
  for (let i = 0; i < 96; i++) f.side(i / 24).block(-0.13, 0.13, 58.4, 59.5, 17.2, 17.5, l); f.body(0, 0, [[17.2, 59.5], [17.7, 59.55], [17.7, 59.9], [15.2, 60], [15.2, 66], [15.9, 66.1], [15.9, 66.7]], s, 48);
  for (let i = 0; i < 32; i++) { const q = f.side(i / 8); q.block(-0.35, 0.35, 60, 66, 15, 15.45, l); f.side((i + 0.5) / 8).flat(-0.7, 0.7, 61.8, 64, 15.25, k); }
  const dome = Array.from({ length: 14 }, (_, i) => { const t = (i / 13) * 1.36; return [15.6 * Math.cos(t) + 0.0, 66.7 + 20 * Math.sin(t)] as [number, number]; }); f.body(0, 0, dome, lead, 48);
  for (let i = 0; i < 32; i++) { const q = f.side(i / 8), n = dome.length; for (let j = 0; j + 1 < n; j++) beam(f.sink, q.at(0, dome[j][1], dome[j][0] - 0.05), q.at(0, dome[j + 1][1], dome[j + 1][0] - 0.05), 0.42 - 0.016 * j, linear("a3adb0")); }
  f.body(0, 0, [[4.2, 86], [4.2, 87.4], [2.6, 87.5], [2.6, 95], [3.4, 95.1], [3.4, 95.7], [2.2, 95.8], [2.1, 99], [2.4, 99.3], [1.7, 102], [0.7, 103.8], [0.5, 105]], l, 20); for (let i = 0; i < 8; i++) { const q = f.side(i / 2 + 0.25); q.column(0, 3.1, 87.5, 95, 0.32, l, 7); f.side(i / 2).hole(0, 1.1, 88.4, 94, 2.65, [k]); }
  f.body(0, 0, [[0, 104.8], [0.9, 105.2], [1.15, 106], [0.9, 106.8], [0.1, 107.2]], gold, 14); f.block(-0.16, 0.16, 107, 111.2, -0.16, 0.16, gold); f.block(-1.2, 1.2, 109.3, 109.6, -0.16, 0.16, gold);
};
/** The front of Milan Cathedral: six ranks of buttresses with statues and spires, five doors under broken pediments, Baroque windows below and Gothic ones above. */
const DUOMO: Draw = (f) => {
  const s = "ddd8cf", l = "efebe3", d = "b3ada2", k = "3c4048", bronze = "5a4a38";
  const edge = (u: number) => 25 + (56 - 25) * Math.max(0, 1 - Math.abs(u) / 31);
  for (const e of [-1, 1]) for (const [a, b] of [[0, 9.4], [9.4, 20.4], [20.4, 32.6]]) f.tri([[e * a, 0], [e * b, 0], [e * b, edge(b)], [e * a, edge(a)]], 0.35, s);
  for (const u of [-32, -20.4, -9.4, 9.4, 20.4, 32]) { const h = edge(u) + 1.5; for (const o of [-1.15, 1.15]) { f.block(u + o - 0.75, u + o + 0.75, 0, h, 0.3, 1.9, l); for (let y = 8; y < h - 3; y += 6.4) { f.block(u + o - 0.8, u + o + 0.8, y - 0.35, y, 1.9, 2.5, l); f.statue(u + o, y, 2.15, 2.5, l); f.body(u + o, 2.15, [[0.45, y + 2.9], [0.4, y + 3.3], [0.04, y + 4.8]], l, 6); } pinnacle(f, u + o, h, 1.1, 0.75, 11, l); } f.block(u - 2.2, u + 2.2, 0, 1.6, 0.3, 2.3, l); }
  for (const [u, w, h] of [[0, 4.6, 10.6], [-14.9, 3.6, 8.4], [14.9, 3.6, 8.4], [-26.2, 3.4, 7.8], [26.2, 3.4, 7.8]]) {
    f.flat(u - w / 2 - 1, u + w / 2 + 1, 0, h + 0.9, 0.42, l); f.flat(u - w / 2, u + w / 2, 0, h - 1.4, 0.5, bronze); for (let y = 0.8; y < h - 2.4; y += 1.5) for (const o of [-1, 1]) f.flat(u + o * w * 0.25 - w * 0.17, u + o * w * 0.25 + w * 0.17, y, y + 1.1, 0.54, "77624a"); f.flat(u - w / 2, u + w / 2, h - 1.2, h, 0.5, d);
    row(f, [u - w / 2 - 0.75, u + w / 2 + 0.75], 0.95, 0, h, 0.36, l); f.block(u - w / 2 - 1.4, u + w / 2 + 1.4, h, h + 0.8, 0.3, 1.5, l); f.gable(u, w + 2.8, h + 0.8, 1.5, 1.45, l);
    f.flat(u - w / 2 - 0.4, u + w / 2 + 0.4, h + 3.4, h + 9.2, 0.42, l); f.flat(u - w / 2 + 0.2, u + w / 2 - 0.2, h + 3.8, h + 8.8, 0.5, k); f.block(u - w / 2 - 0.8, u + w / 2 + 0.8, h + 9.4, h + 9.9, 0.3, 1.1, l); f.gable(u, w + 1.8, h + 9.9, 1.1, 1.05, l);
    const y = h + 12.4, top = Math.min(edge(Math.abs(u) + w / 2) - 2, y + (u ? 11 : 18)); if (top > y + 3) { f.hole(u, w + 1.2, y, top + 0.6, 0.42, [l], 1.4); f.hole(u, w + 0.2, y + 0.4, top, 0.48, [k], 1.4); for (const o of [-0.25, 0, 0.25]) f.block(u + o * w - 0.09, u + o * w + 0.09, y + 0.4, top - w * 0.55, 0.48, 0.7, l); f.disc(u, top - w * 0.52, w * 0.24, 0.56, l, 12); f.disc(u, top - w * 0.52, w * 0.15, 0.6, k, 12); }
  }
  // The sloping crest of open tracery.
  for (const e of [-1, 1]) for (let u = 0.8; u < 31; u += 1.15) { const y = edge(u); f.block(e * u - 0.11, e * u + 0.11, y - 0.4, y + 2.3, 0, 0.35, l); f.body(e * u, 0.17, [[0.22, y + 2.3], [0.03, y + 3.3]], l, 4); } for (const e of [-1, 1]) for (const o of [0, 1.9]) { const q: [number, number][] = [[e * 0, edge(0) + o], [e * 31, edge(31) + o], [e * 31, edge(31) + o + 0.35], [e * 0, edge(0) + o + 0.35]]; f.tri(q, 0.4, l); }
  pinnacle(f, 0, 56, 0.6, 0.9, 9, l);
};
function pinnacle(f: Front, u: number, y: number, w: number, r: number, h: number, c: string): void { f.body(u, w, [[r, y], [r, y + h * 0.3], [r * 1.35, y + h * 0.32], [r * 0.8, y + h * 0.4], [r * 0.12, y + h * 0.84], [r * 0.45, y + h * 0.85]], c, 6); f.statue(u, y + h * 0.85, w, h * 0.17, c); }
/** The main spire of Milan Cathedral, with the gilded Madonnina 108.5 m up. */
const MADONNINA: Draw = (f) => { const l = "ece8df"; f.body(0, 0, [[5.4, 50], [5.4, 64], [6.2, 64.4], [6.2, 65.4], [3.4, 66], [3.1, 78], [3.8, 78.4], [2.2, 80], [1.7, 92], [2.3, 92.4], [2.3, 93.4], [1.1, 94], [0.7, 103.6], [1, 104], [0.9, 104.4]], l, 8); for (let i = 0; i < 8; i++) { const q = f.side(i / 2); for (const [w, y, h, r] of [[5.6, 60, 13, 0.55], [3.5, 74, 11, 0.4], [2, 88, 8, 0.3]]) pinnacle(q, 0, y, w, r, h, l); q.hole(0, 1.6, 52, 62, 5.05, ["454a54"], 1.4); q.hole(0, 1.1, 67, 76, 3.05, ["454a54"], 1.4); } f.statue(0, 104.4, 0, 4.2, "e2b447"); };
/** The porch of Sacré-Coeur, with Joan of Arc and Saint Louis on horseback above it and Christ in the gable. */
const COEUR: Draw = (f) => {
  const s = "efece4", l = "f8f6f0", d = "c4beb2", k = "34363a", g = "6f8f7c";
  f.block(-9.4, 9.4, -0.5, 11, 0, 2.6, s); for (const u of [-6, 0, 6]) { f.hole(u, 4.2, 0, 8, 2.63, [l, d, k], 1, 0.1); f.flat(u - 0.9, u + 0.9, 0, 4.4, 2.72, "4d3a2a"); } row(f, [-8.7, -3.3, -2.7, 2.7, 3.3, 8.7], 3, 0, 5.6, 0.32, l, 9); for (const u of [-8.7, -3, 3, 8.7]) f.block(u - 0.9, u + 0.9, 5.6, 6.2, 2.5, 3.5, l);
  f.block(-9.8, 9.8, 9.8, 10.4, 0, 3.1, l); for (const u of span(26, 9)) f.block(u - 0.16, u + 0.16, 9.2, 9.8, 2.6, 3, l); f.block(-9.6, 9.6, 10.4, 11.6, 2.3, 2.9, l); for (let i = 0; i < 10; i++) f.block(-10.5 - i * 0.25, 10.5 + i * 0.25, -3, -i * 0.17, 2.6, 3 + i * 0.5, "ddd8cd");
  for (const e of [-1, 1]) { f.block(e * 6.4 - 1.1, e * 6.4 + 1.1, 11, 13.2, 0, 2.8, l); horse(f, e * 6.4, 13.2, 1.3, 1.55, g, g); }
  // Three round windows, then the niche with Christ under a steep gable, set back above the porch.
  f.block(-8.6, 8.6, 10, 22, -8, -3.6, s); f.block(-9, 9, 21.4, 22.2, -8, -3.1, l); for (const u of [-4.8, 0, 4.8]) f.hole(u, 2.8, 12.6, 20, -3.57, [l, k]); f.block(-4, 4, 22, 33.5, -8, -3.7, s); for (const u of [-3.6, 3.6]) f.column(u, -3.4, 22.4, 32.6, 0.3, l, 8); f.block(-4.4, 4.4, 32.6, 33.5, -8, -2.9, l); f.tri([[-4.4, 33.5], [4.4, 33.5], [0, 39]], -3.1, s); f.gable(0, 9.2, 33.5, 5.7, -2.8, l); f.hole(0, 4, 23, 31.6, -3.67, [l, d]); f.statue(0, 23.4, -3.4, 5.4, l);
};
/** The leaning tower: a blind arcade, six open galleries of thirty columns and the bell chamber, tilted 3.97 degrees to the south. */
const PISA: Draw = (f0) => {
  const l = "f0ece3", s = "e4dfd4", d = "b9b2a5", k = "4a463f", lean = Math.tan((3.97 * Math.PI) / 180), y00 = f0.at(0, 0, 0)[1];
  const m = f0.sink, f = f0.on({ v: (x, y, z, n, a, b, c, e) => m.v(x - 0.12 * lean * (y - y00), y, z + lean * (y - y00), n, a, b, c, e), idx: m.idx });
  f.body(0, 0, [[8.4, -2], [8.4, 0.4], [8.1, 0.5], [7.75, 0.6], [7.75, 10.6], [8.2, 10.8], [8.2, 11.3], [7.6, 11.4]], s, 60);
  for (let i = 0; i < 15; i++) { const q = f.side((i / 15) * 4); q.column(0, 7.95, 0.6, 7.4, 0.36, l, 8); const p = f.side(((i + 0.5) / 15) * 4); p.hole(0, 2.9, 0.6, 9.4, 7.72, [l, s]); p.disc(0, 7.4, 0.55, 7.8, d, 4); if (i === 11) p.flat(-0.8, 0.8, 0.6, 3.6, 7.82, k); }
  for (let j = 0; j < 6; j++) {
    const y = 11.3 + j * 6; f.body(0, 0, [[6.25, y], [6.25, y + 5.4]], d, 40); f.body(0, 0, [[7.55, y - 0.05], [7.75, y], [7.75, y + 0.35], [6.2, y + 0.4]], l, 60); f.body(0, 0, [[6.2, y + 4.7], [7.35, y + 4.75], [7.45, y + 5.2], [7.8, y + 5.6], [7.8, y + 6], [6, y + 6.02]], l, 60);
    for (let i = 0; i < 30; i++) { f.side((i / 30) * 4).column(0, 7.25, y + 0.35, y + 3.95, 0.17, l, 7); f.side(((i + 0.5) / 30) * 4).hole(0, 1.2, y + 0.4, y + 4.62, 6.3, [k]); arch(f.side(((i + 0.5) / 30) * 4), 0.78, 0.6, y + 3.95, y + 4.8, 7.35, l); }
  }
  f.body(0, 0, [[5.3, 47], [5.3, 53.4], [5.7, 53.7], [5.7, 54.4], [5, 54.5], [5, 55.8], [5.3, 55.9]], s, 48); for (let i = 0; i < 12; i++) { const q = f.side(i / 3); q.hole(0, 1.7, 47.6, 52.8, 5.34, [l, k]); f.side((i + 0.5) / 3).column(0, 5.45, 47.4, 52.4, 0.2, l, 7); }
};
/** The stone between two arches: a panel with a round bite taken out of it. */
function arch(f: Front, half: number, r: number, y0: number, y1: number, w: number, c: string): void { const n = 6; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI, p: [number, number] = [Math.cos(a) * r, y0 + Math.sin(a) * r], q: [number, number] = [Math.cos(b) * r, y0 + Math.sin(b) * r]; f.tri([[i === 0 ? half : p[0], i === 0 ? y0 : p[1]], [i === 0 ? half : p[0], y1], [i === n - 1 ? -half : q[0], y1], [i === n - 1 ? -half : q[0], i === n - 1 ? y0 : q[1]]], w, c); } }
/** The main hall of Senso-ji, rebuilt in 1958: a red hall on a stone base under a huge grey roof, its gables to the sides. */
const SENSO: Draw = (f) => {
  const r = "b5382b", w = "ece6da", t = "5b6268", e = "7b8389", st = "c9c4b9", gold = "c9a04a", k = "2b2522", green = "4f7a68";
  f.block(-20, 20, -1, 3, -19, 19, st); f.block(-20.4, 20.4, 2.7, 3, -19.4, 19.4, "dcd7cc"); for (let i = 0; i < 12; i++) f.block(-11, 11, 0, 3 - i * 0.25, 19, 19.4 + i * 0.36, st); for (const u of [-11.4, 11.4]) f.block(u - 0.3, u + 0.3, 0, 3.4, 19, 23.6, r);
  f.block(-15.6, 15.6, 3, 13, -14.4, 13, w);
  for (let i = 0; i < 4; i++) { const q = f.side(i), h = i % 2 ? 15 : 17.2, o = i % 2 ? 17.2 : 15.6; for (const u of span(8, h)) q.column(u, o, 3, 12.4, 0.42, r, 10); q.block(-h - 1, h + 1, 11.2, 12, o - 0.3, o + 0.3, r); q.block(-h - 1.4, h + 1.4, 12.4, 13.2, o - 0.6, o + 0.7, green); for (const u of span(15, h)) q.block(u - 0.35, u + 0.35, 12.2, 13.6, o - 0.4, o + 1.3, i % 2 ? r : gold); for (const u of span(28, h + 0.6)) q.block(u - 0.07, u + 0.07, 3, 4.1, o + 1.1, o + 1.22, r); q.block(-h - 1.4, h + 1.4, 4.1, 4.3, o + 1, o + 1.3, r); }
  f.flat(-8.6, 8.6, 3, 10.6, 13.1, k); for (const u of span(7, 14.6)) f.block(u - 0.3, u + 0.3, 3, 12, 12.9, 13.3, r); for (const u of [-12.2, 12.2]) { f.flat(u - 1.9, u + 1.9, 3.4, 10, 13.1, green); for (const o of span(9, 1.7)) f.flat(u + o - 0.06, u + o + 0.06, 3.4, 10, 13.14, r); }
  // The big red lantern under the porch.
  f.body(0, 17.4, [[1.2, 5.3], [1.35, 5.4], [1.35, 5.8], [1.75, 6.4], [1.85, 7.8], [1.75, 9.2], [1.35, 9.8], [1.35, 10.2], [1.2, 10.3]], "c23a2c", 20); for (const y of [5.4, 9.8]) f.body(0, 17.4, [[1.4, y], [1.45, y + 0.2], [1.4, y + 0.4]], k, 20); f.flat(-0.5, 0.5, 6.6, 9.1, 19.28, k);
  // The roof: wide curving eaves below, steep gables above. Each course is a ring drawn in as it climbs.
  const R: [number, number, number][] = Array.from({ length: 11 }, (_, i) => { const a = i / 10, h = 13.2 + 8.6 * (0.55 * a + 0.45 * a * a); return [24.2 - 8.4 * a, 23.6 - 11 * a, h]; });
  const sheet = (P: [number, number, number][], c: string) => { for (let i = 0; i + 1 < P.length; i++) for (let j = 0; j < 4; j++) { const q = f.side(j), [a, b, y] = P[i], [c1, d, y1] = P[i + 1], [w0, o0, w1, o1] = j % 2 ? [b, a, d, c1] : [a, b, c1, d], N = 8; for (let n = 0; n < N; n++) { const t0 = (n / N) * 2 - 1, t1 = ((n + 1) / N) * 2 - 1, up = (t2: number, k2: number) => k2 * Math.abs(t2) ** 5 * 1.7, z = 1 - i / P.length, z1 = 1 - (i + 1) / P.length; quad(f, q.at(w0 * t0, y + up(t0, z), o0), q.at(w0 * t1, y + up(t1, z), o0), q.at(w1 * t1, y1 + up(t1, z1), o1), q.at(w1 * t0, y1 + up(t0, z1), o1), c); } } };
  sheet(R, t); f.block(-23.6, 23.6, 12.7, 13.2, -23, 23, e);
  for (const u of span(41, 23.4)) for (const j of [0, 2]) { const q = f.side(j); for (let i = 0; i < 10; i += 2) { const [a, b, y] = R[i], [a1, b1, y1] = R[Math.min(10, i + 2)]; if (Math.abs(u) < Math.min(a, a1)) beam(f.sink, q.at(u, y + 0.12, b), q.at(u, y1 + 0.12, b1), 0.16, linear(e)); } }
  // Upper roof between the two gables.
  const G = (a: number): [number, number] => [12.8 * (1 - a), 21.6 + 7.4 * (0.62 * a + 0.38 * a * a)]; for (const j of [0, 2]) { const q = f.side(j); for (let i = 0; i < 8; i++) { const [o0, y0] = G(i / 8), [o1, y1] = G((i + 1) / 8); quad(f, q.at(-17.4, y0, o0), q.at(17.4, y0, o0), q.at(17.4, y1, o1), q.at(-17.4, y1, o1), t); for (const u of span(30, 17)) beam(f.sink, q.at(u, y0 + 0.12, o0), q.at(u, y1 + 0.12, o1), 0.16, linear(e)); } }
  for (const j of [1, 3]) { const q = f.side(j); for (let i = 0; i < 8; i++) { const [o0, y0] = G(i / 8), [o1, y1] = G((i + 1) / 8); q.tri([[-o0, y0], [o0, y0], [o1, y1], [-o1, y1]], 16.2, w); for (const e2 of [-1, 1]) q.tri([[e2 * o0, y0 + 0.1], [e2 * o1, y1 + 0.1], [e2 * Math.max(0, o1 - 1.1), y1 - 0.5], [e2 * Math.max(0, o0 - 1.1), y0 - 0.5]], 17.5, r); } q.tri([[-0.8, 28.2], [0.8, 28.2], [0, 26]], 17.6, gold); q.block(-9, 9, 21.6, 22.4, 16.2, 16.6, r); }
  f.block(-18, 18, 28.7, 30.1, -0.7, 0.7, t); f.block(-18.2, 18.2, 30.1, 30.5, -0.9, 0.9, e); for (const u of [-18, 18]) f.block(u - 0.5, u + 0.5, 28.4, 31.8, -0.9, 0.9, t);
};
function quad(f: Front, a: V, b: V, c: V, d: V, col: string): void { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n: V = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(...n) || 1, k: V = [n[0] / l, n[1] / l, n[2] / l], q = linear(col), v = [a, b, c, d].map((p) => f.sink.v(p[0], p[1], p[2], k, 2, q[0], q[1], q[2])); f.sink.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); }
/** Christ the Redeemer: thirty metres of soapstone mosaic on an eight-metre base, arms spread twenty-eight metres. */
const CHRIST: Draw = (f) => {
  const c = linear("cfcabb"), m = f.sink, put: Put = ([x, y, z]) => f.at(x, y + 8, z), G = (x: number, s: number) => Math.exp(-((x / s) ** 2));
  f.block(-4.6, 4.6, -3, 7.6, -4.6, 4.6, "4b4a48"); f.block(-4.9, 4.9, 7.2, 8, -4.9, 4.9, "5a5855"); f.hole(0, 2, -0.6, 3.6, 4.63, ["6a6762", "26241f"]);
  // The robe: straight below, in at the belt, broad at the chest; long folds run down it, and the mantle crosses to the left hip.
  const S = [[0, 3.5, 2.9], [3, 3.2, 2.7], [8, 2.95, 2.45], [13, 2.85, 2.3], [16.5, 2.75, 2.15], [19, 3.1, 2.2], [21.4, 3.6, 2.2], [23, 3.3, 1.9], [24.4, 1.6, 1.3], [25.2, 1.1, 1.05]], rows: V[][] = [], fold: number[][] = [], N = 48;
  for (let i = 0; i <= 50; i++) { const y = (i / 50) * 25.2; let j = 0; while (j < S.length - 2 && y > S[j + 1][0]) j++; const t = Math.min(1, (y - S[j][0]) / (S[j + 1][0] - S[j][0])), e = t * t * (3 - 2 * t), rx = S[j][1] + (S[j + 1][1] - S[j][1]) * e, rz = S[j][2] + (S[j + 1][2] - S[j][2]) * e, r: V[] = [], q: number[] = []; for (let n = 0; n < N; n++) { const a = (n / N) * Math.PI * 2, X = Math.cos(a), Z = Math.sin(a), low = 1 / (1 + Math.exp((y - 17) * 1.2)), k = low * 0.17 * Math.sin(a * 13 + Math.sin(y * 0.2)) + (1 - low) * 0.12 * Math.sin(a * 6 + y * 0.9) * G(y - 20, 4) + (Z > 0 ? 0.35 * G(X * 3 + (y - 11) * 0.42, 0.5) * low : 0) - 0.14 * G(y - 17, 0.5); r.push([X * (rx + k), y, Z * (rz + k)]); q.push(k); } rows.push(r); fold.push(q); }
  skin(m, put, rows, c, (i, n) => Math.max(0.72, Math.min(1.1, 1 + fold[i][n] * 1.1)));
  // Arms with wide sleeves that hang in folds, and open hands.
  for (const s of [-1, 1]) { const A: V[][] = [], n = 14, L = 20; for (let i = 0; i <= L; i++) { const t = i / L, x = 1.6 + t * 9.6, top = 23.2 - 0.25 * t, drop = 2.2 + 0.7 * Math.sin(t * Math.PI) + 1.5 * t ** 3 + 0.16 * Math.sin(t * 34), thick = 1.55 - 0.65 * t; A.push(Array.from({ length: n }, (_, j) => { const a = (j / n) * Math.PI * 2; return [s * x, top - drop / 2 + (Math.sin(a) * drop) / 2, Math.cos(a) * thick * (1 + 0.1 * Math.sin(t * 30 + a))] as V; })); } skin(m, put, s > 0 ? A : A.map((r) => [...r].reverse()), c, (i) => 0.94 + 0.08 * Math.sin(i * 1.7)); quad(f, ...([[s * 11.2, 22.9, 0.9], [s * 11.2, 22.9, -0.9], [s * 11.2, 19.4, -0.7], [s * 11.2, 19.4, 0.7]].map((p) => put(p as V)) as [V, V, V, V]), "8f8b80"); limb(m, put, [[s * 10.6, 22.1, 0, 0.62], [s * 12, 22.1, 0, 0.5], [s * 12.6, 22.1, 0.05, 0.62], [s * 13.3, 22.15, 0.1, 0.5], [s * 14, 22.2, 0.12, 0.2]], c, 8); limb(m, put, [[s * 12.3, 22.4, 0.1, 0.2], [s * 12.9, 22.95, 0.2, 0.16], [s * 13.1, 23.2, 0.2, 0.08]], c, 5); }
  // Head bent a little forward: hair to the shoulders, beard, brow and nose.
  limb(m, put, [[0, 24.4, 0, 1], [0, 25.6, 0.1, 0.85]], c, 12); const H: V[][] = []; for (let i = 0; i <= 16; i++) { const v = (i / 16) * Math.PI, y = 27.6 - Math.cos(v) * 2, r = Math.sin(v); H.push(Array.from({ length: 28 }, (_, j) => { const a = (j / 28) * Math.PI * 2, X = Math.cos(a), Z = Math.sin(a), q = y - 27.6, front = Z > 0 ? Z : 0; let k = 1.35 * r ** 0.75; k += front ** 6 * (0.32 * G(q - 0.05, 0.45) * G(X, 0.16) + 0.12 * G(q - 0.6, 0.18) + 0.3 * G(q + 1.25, 0.6)) - front ** 4 * 0.14 * G(q - 0.38, 0.16) * (1 - G(X, 0.14)); if (Z < 0.35 && q < 0.6) k += 0.28 * (1 - Math.max(0, Z)); return [X * k * 0.92, y, Z * k * 1.05 + 0.25] as V; })); } skin(m, put, H, c);
  for (const s of [-1, 1]) limb(m, put, [[s * 1.05, 27.8, 0, 0.5], [s * 1.2, 26.2, -0.1, 0.5], [s * 1, 24.8, -0.1, 0.4]], c, 7);
};
/** Tower Bridge between its towers: the two high walkways, the roadway that opens, and the chains to the shore. The towers' own turrets and windows are added to the map's plain shafts. */
const TOWERBRIDGE: Draw = (f) => {
  const st = "cfc7b4", l = "e2dccc", k = "3a3f46", b = "5f93b8", w = "e8ecee", slate = "6d7880", gold = "d2a63f", H = 41.4;
  for (const s of [-1, 1]) {
    const T = f.shift(s * H), W = 5.6, D = 10.4;
    T.block(-W + 0.4, W - 0.4, 9, 45, -D + 0.4, D - 0.4, st);
    for (let i = 0; i < 4; i++) { const q = T.side(i), h = i % 2 ? D : W, o = i % 2 ? W : D; for (const y of [18.5, 27, 35.5, 44]) q.block(-h, h, y, y + 0.7, o - 0.5, o + 0.15, l); if (i % 2) q.hole(0, 9, 9, 20.4, o - 0.35, [l, "2c2f33"], 1.2); for (const [y0, y1] of [[20.6, 25.4], [29, 34], [37.2, 42.4]]) for (const u of i % 2 ? [-3.6, 0, 3.6] : [-2, 2]) { q.hole(u, 2.4, y0, y1, o - 0.38, [l], 1.2); q.hole(u, 1.8, y0 + 0.3, y1 - 0.4, o - 0.34, [k], 1.2); q.block(u - 0.08, u + 0.08, y0 + 0.3, y1 - 1.4, o - 0.36, o - 0.24, l); } q.tri([[-3.4, 45], [3.4, 45], [3.4, 48], [0, 54], [-3.4, 48]], o - 0.3, st); q.hole(0, 2.4, 46, 50.6, o - 0.25, [l, k], 1.3); q.gable(0, 7, 48, 6, o - 0.2, l); }
    for (const [u, v] of [[-W, -D], [W, -D], [W, D], [-W, D]]) { const c = T.at(u, 0, v); turned(f.sink, c[0], f.foot, c[2], [[1.7, 7], [1.7, 46], [2.1, 46.5], [2.1, 47.4], [1.5, 47.5], [1.5, 50.4], [1.8, 50.6]], linear(st), 8); turned(f.sink, c[0], f.foot, c[2], [[1.7, 50.6], [0.1, 57.6], [0.12, 59], [0, 59.2]], linear(slate), 8); }
    spire2(T, W - 1.2, D - 1.2, 45, 62, slate); T.body(0, 0, [[0.5, 61], [0.5, 62.4], [0.1, 62.6], [0.1, 65]], gold, 6);
  }
  for (const v of [-5.6, 5.6]) { f.block(-H + 7, H - 7, 42.4, 42.9, v - 1.6, v + 1.6, b); f.block(-H + 7, H - 7, 46, 46.5, v - 1.8, v + 1.8, b); for (const o of [-1.6, 1.6]) for (let u = -H + 7; u < H - 7.1; u += 3.51) { beam(f.sink, f.at(u, 42.9, v + o), f.at(u + 3.51, 46, v + o), 0.2, linear(w)); beam(f.sink, f.at(u, 46, v + o), f.at(u + 3.51, 42.9, v + o), 0.2, linear(w)); } f.block(-H + 7, H - 7, 42.9, 46, v - 1.3, v + 1.3, "7f97a5"); }
  for (const s of [-1, 1]) for (const v of [-8.4, 8.4]) { // chains, in two leaves that meet low over the road, and their hangers
    const U = (t: number) => s * (H + 8 + t * 82), up = (t: number) => (t < 0.72 ? 38 - 27.5 * (t / 0.72) ** 0.8 + 3.4 * (t / 0.72) * (1 - t / 0.72) * -4 * 0.5 : 10.5 + 9.5 * ((t - 0.72) / 0.28) ** 1.3), dn = (t: number) => up(t) - 3.6 * Math.sin(Math.min(1, t < 0.72 ? t / 0.72 : (t - 0.72) / 0.28) * Math.PI);
    for (let i = 0; i < 25; i++) { const t = i / 25, t1 = (i + 1) / 25; beam(f.sink, f.at(U(t), up(t), v), f.at(U(t1), up(t1), v), 0.55, linear(b)); beam(f.sink, f.at(U(t), dn(t), v), f.at(U(t1), dn(t1), v), 0.45, linear(b)); beam(f.sink, f.at(U(t), up(t), v), f.at(U(t1), dn(t1), v), 0.16, linear(w)); if (i % 2) beam(f.sink, f.at(U(t), dn(t), v), f.at(U(t), 9.5, v), 0.14, linear(w)); }
  }
};
function spire2(f: Front, w: number, d: number, y0: number, y1: number, c: string): void { for (let i = 0; i < 4; i++) { const q = f.side(i), h = i % 2 ? d : w, o = i % 2 ? w : d, r = 1.2; quad(f, q.at(-h, y0, o), q.at(h, y0, o), q.at(r, y1, r), q.at(-r, y1, r), c); } }
/** The White House from the south: a bowed porch of six tall columns, two stairs, the Truman balcony. */
const WH_SOUTH: Draw = (f) => {
  const w = "faf8f3", k = "33393f"; const P = Array.from({ length: 6 }, (_, i) => -72 + 28.8 * i); for (const a of P) { const q = f.side(a / 90); q.column(0, 7.9, 4.2, 15.6, 0.58, w, 12); } f.body(0, 0, [[8.8, 3.6], [8.8, 4.2], [0, 4.21]], w, 40); f.body(0, 0, [[8.6, 15.6], [8.6, 16.8], [9.2, 17], [9.2, 17.5], [0, 17.6]], w, 40); f.body(0, 0, [[8, 9.6], [8.1, 9.9], [0, 9.95]], w, 40);
  for (const a of span(30, 80)) { const q = f.side(a / 90); q.block(-0.06, 0.06, 9.9, 10.9, 7.9, 8, w); q.block(-0.12, 0.12, 17.5, 18.5, 8.6, 8.8, w); } f.body(0, 0, [[8.05, 10.8], [8.05, 11]], w, 40); f.body(0, 0, [[8.9, 18.5], [8.9, 18.8], [8.4, 18.8]], w, 40);
  f.body(0, 0, [[5.6, 0], [5.6, 17]], w, 36); for (const a of [-52, -26, 0, 26, 52]) { const q = f.side(a / 90); q.flat(-0.8, 0.8, 4.6, 8.4, 5.68, k); q.flat(-0.7, 0.7, 10.4, 13.4, 5.68, k); q.hole(0, 1.7, 0.2, 3, 5.68, [w, k]); }
};
const WH_NORTH: Draw = (f) => { const w = "faf8f3", k = "33393f"; f.block(-9, 9, 0, 1.6, 0, 11.6, w); portico(f, [-7.8, -2.9, 2.9, 7.8], 1.6, 13.4, 0.62, 11.5, 3.6, w, "e6e3da"); row(f, [-7.8, 7.8], 4.4, 1.6, 13.4, 0.62, w); f.block(-9, 9, 13.3, 13.5, 0, 11, w); f.flat(-1.2, 1.2, 1.6, 5.4, 0.2, w); f.flat(-0.8, 0.8, 1.6, 4.4, 0.24, "8d8f90"); f.disc(0, 5, 0.9, 0.24, k, 16); f.body(0, 5.6, [[0.4, 8], [0.7, 8.4], [0.7, 9.6], [0.1, 10.2], [0.04, 13.4]], "3a3426", 8); };
/** The Capitol's dome: columned ring, windowed drum, ribbed iron shell, tholos and the Statue of Freedom, 88 m above the east front. */
const CAPITOL_DOME: Draw = (f) => {
  const l = "f6f3ec", s = "ebe7dd", k = "464c52", g = "5d6f63";
  f.body(0, 0, [[21, 21], [21, 27], [19.6, 27.2], [19.6, 28.6], [16.4, 28.8], [16.4, 38.6], [18.6, 38.7], [19, 39.3], [19, 40.2], [16.4, 40.3]], s, 48);
  for (let i = 0; i < 36; i++) { f.side(i / 9).column(0, 17.9, 28.8, 38.6, 0.5, l, 9); const q = f.side((i + 0.5) / 9); q.hole(0, 1.5, 30, 36.6, 16.45, [l, k]); q.block(-0.2, 0.2, 40.2, 41.4, 18.2, 18.5, l); q.block(-0.9, -0.7, 40.2, 41.4, 18.2, 18.4, l); q.block(0.7, 0.9, 40.2, 41.4, 18.2, 18.4, l); }
  f.body(0, 0, [[18.4, 41.3], [18.8, 41.4], [18.8, 41.7], [15.6, 41.8], [15.6, 48.6], [16.6, 48.9], [16.8, 49.6], [15.4, 50], [15.2, 52.4], [14.8, 52.8]], s, 48);
  for (let i = 0; i < 36; i++) { f.side(i / 9).block(-0.4, 0.4, 41.8, 48.6, 15.4, 15.95, l); f.side((i + 0.5) / 9).hole(0, 1.3, 42.8, 47.4, 15.65, [l, k]); }
  const dome = Array.from({ length: 12 }, (_, i) => { const t = (i / 11) * 1.22; return [14.6 * Math.cos(t), 52.8 + 15 * Math.sin(t)] as [number, number]; }); f.body(0, 0, dome, s, 48); for (let i = 0; i < 36; i++) { const q = f.side(i / 9); for (let j = 0; j + 1 < dome.length; j++) beam(f.sink, q.at(0, dome[j][1], dome[j][0]), q.at(0, dome[j + 1][1], dome[j + 1][0]), 0.6 - j * 0.03, linear(l)); if (i % 1 === 0) { const p = f.side((i + 0.5) / 9); p.disc(0, 55.2, 0.5, 14.35, k, 8); } }
  f.body(0, 0, [[5.4, 66.6], [5.6, 67.4], [5.6, 68.4], [3.2, 68.5], [3.2, 75], [4.4, 75.2], [4.4, 75.8], [3.4, 76.4], [2.2, 79], [1.6, 80.8], [1.6, 82]], l, 24); for (let i = 0; i < 12; i++) f.side(i / 3).column(0, 3.9, 68.4, 75.2, 0.26, l, 7); for (let i = 0; i < 12; i++) f.side((i + 0.5) / 3).hole(0, 0.9, 69, 74, 3.24, [k]);
  f.statue(0, 82, 0, 6, g);
};
/** A temple front described in its name: PORT:columns:half width:foot:head:radius:depth:rise of the gable:colour. */
export const port = (k: string): Draw => (f) => { const [, n, half, y0, y1, r, d, rise, c] = k.split(":"), dark = "a59d8c"; f.block(-half - +r * 2, +half + +r * 2, 0, +y0, 0, +d + 0.4, c); for (let i = 0; i < 8; i++) f.block(-half, +half, 0, +y0 * (1 - i / 8), +d, +d + 0.4 + i * 0.42, c); f.flat(-half - +r, +half + +r, +y0, +y1, 0.05, "6f6a60"); portico(f, span(+n, +half), +y0, +y1, +r, +d, +rise, c, dark); };
export const MORE: Record<string, Draw> = { BUCK, MARCO, CAMPANILE, PAUL, PAUL_DOME, DUOMO, MADONNINA, COEUR, PISA, SENSO, CHRIST, TOWERBRIDGE, WH_SOUTH, WH_NORTH, CAPITOL_DOME };
