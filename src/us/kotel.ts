import type { Front } from "./fronts";

/** The Western Wall above its plaza: 57 m long and 19 m high. Seven courses of Herod's great stones with their dressed margins, four of the early caliphs, then small ones to the top, the last set about 1920.
 *  Course counts and overall size are published; the length, shade and wear of each stone are by eye. */
const noise = (a: number, b: number): number => { const s = Math.sin(a * 91.7 + b * 247.3) * 9571.31; return s - Math.floor(s); };
const mix = (hex: string, k: number, warm = 0): string => { const n = parseInt(hex, 16); return [16, 8, 0].map((s, i) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * k + (i === 0 ? warm : i === 2 ? -warm : 0)))).toString(16).padStart(2, "0")).join(""); };
const HALF = 29.9;
export function kotel(f: Front): void {
  const JOINT = "8b7d62";
  f.block(-HALF, HALF, -3, 19, -3, 0, JOINT);
  const rows: [number, number, number, string][] = []; // height, least and greatest length, colour
  for (let i = 0; i < 7; i++) rows.push([i === 1 ? 1.18 : 1.05, 1.6, i === 1 ? 6.2 : 4.2, "cdb98f"]);
  for (let i = 0; i < 4; i++) rows.push([0.78, 0.9, 1.9, "c8b48c"]);
  for (let i = 0; i < 14; i++) rows.push([0.5, 0.45, 1, "cfbd97"]);
  for (let i = 0; i < 3; i++) rows.push([0.36, 0.4, 0.75, "d8c9a6"]);
  let y = -1.05; const scale = (19 - 7.48 - 3.12) / (14 * 0.5 + 3 * 0.36);
  rows.unshift([1.05, 1.6, 4, "c6b188"]);
  rows.forEach(([h0, a, b, c], i) => {
    const h = i > 11 ? h0 * scale : h0, big = i < 8, w = 0.34 - Math.min(i, 11) * 0.02; let u = -HALF;
    for (let j = 0; u < HALF; j++) {
      const l = a + (b - a) * noise(i, j) ** 1.5, v = Math.min(HALF, u + l > HALF - a * 0.5 ? HALF : u + l), t = 0.9 + 0.2 * noise(j, i + 20), warm = (noise(i + 3, j) - 0.5) * 14, g = big ? 0.018 : 0.022, m = mix(c, t * 0.95, warm), face = mix(c, t * 1.05, warm);
      f.flat(u + g, v - g, y + g, y + h - g, w, m);
      // The raised middle of a great stone within its smooth margin, and the worn hollows of some.
      if (big) { f.block(u + 0.11, v - 0.11, y + 0.11, y + h - 0.11, w - 0.02, w + 0.035, face); if (noise(j, i) > 0.72) { const p = u + l * (0.25 + noise(i, j + 9) * 0.4); f.disc(Math.min(v - 0.4, p), y + h * 0.5, 0.06 + noise(j + 2, i) * 0.1, w + 0.042, mix(c, 0.84, warm), 9); } }
      else if (i < 12) f.flat(u + 0.07, v - 0.07, y + 0.07, y + h - 0.07, w + 0.012, face);
      // Notes that visitors fold into the joints within reach.
      if (big && i && y < 2.4) for (let k = 0; k < 3; k++) { const p = u + noise(i * 7 + k, j) * (v - u), s = 0.018 + noise(k, j) * 0.025; f.flat(p - s, p + s, y - 0.012, y + 0.02, w + 0.05, k % 4 ? "f2efe6" : "e7e2cf"); }
      u = v;
    }
    y += h;
  });
  f.block(-HALF, HALF, 18.9, 19.15, -3, 0.16, "d3c4a0");
  // Caper and henbane that root between the stones.
  const leaf = ["6f7f43", "5d6e3a", "84904f"];
  [[-22, 9.9, 1.1], [-13.5, 12.4, 0.8], [-5.2, 9.1, 1.3], [3.4, 11.5, 0.9], [9.6, 8.3, 1], [15.2, 13.1, 0.8], [22.6, 10.2, 1.2], [26.1, 14.6, 0.7]].forEach(([u, v, s], q) => { for (let k = 0; k < 34; k++) { const a = noise(k, q) * Math.PI * 2, r = s * Math.sqrt(noise(q, k)) * 0.8, x = u + Math.cos(a) * r, z = v - r * 0.35 + Math.sin(a) * r * 0.8, o = 0.2 + (s - r) * 0.55 * noise(k, q + 5), t = 0.13; f.tri([[x - t, z - t], [x + t, z - t * 0.3], [x, z + t]], o, leaf[k % 3]); } });
}
