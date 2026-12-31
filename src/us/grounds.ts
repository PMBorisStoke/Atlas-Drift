import { LUXOR } from "./luxor";

/** Levelled floors of ruins: a middle, a frame turned as the monument is (u right, w toward the visitor), corners in metres, the height above the sea, and whether the ground is bare earth. */
export const GROUNDS: { lat: number; lon: number; turn: number; /** none: only the soil is known */ y?: number; bare?: boolean; ring: number[] }[] = [
  // The hollow the quarrymen left around the Great Sphinx, and the ground of the two temples before it (east, south).
  { lat: 29.97526, lon: 31.13758, turn: 0, y: 20.6, ring: [-43, 15, -20, 21, 43, 25, 43, -26, -20, -27, -43, -18] }, { lat: 29.97526, lon: 31.13758, turn: 0, y: 19.2, ring: [43.5, 86, 94, 86, 94, -23, 43.5, -23] },
  LUXOR,
  // Edfu's temple was dug out of the town that had grown over it, down to the old floor; Philae's stands on ground levelled by engineers. No grass grows between either's walls.
  { lat: 24.977355, lon: 32.873484, turn: 1.95, y: 86.5, bare: true, ring: [-42, 22, 42, 22, 42, -14, 27.5, -14, 27.5, -145, -27.5, -145, -27.5, -14, -42, -14] },
  { lat: 24.0252, lon: 32.8843, turn: 0, y: 107.3, bare: true, ring: [-64, 88, -34, 88, -26, 50, -18, 8, -4, -12, 8, -66, -14, -80, -46, -62, -58, -20] }, { lat: 24.0252, lon: 32.8843, turn: 0, bare: true, ring: [-34, 70, -26, 50, -18, 8, 10, 4, 14, 24, 47, 24, 47, -4, 20, -10, 14, -66, 4, -70, -4, -12] },
  // Abu Simbel: the terrace before the two temples and, under the hill heaped over them, their floors.
  { lat: 22.336865, lon: 31.625478, turn: 284, y: 184.5, bare: true, ring: [-33, 2, -33, -33, -15, -36, -15, -60, 15, -60, 15, -36, 33, -33, 33, 2, 46, 2, 46, 34, -46, 34, -46, 2] }, { lat: 22.3375775, lon: 31.6267446, turn: 326.7, y: 184.4, bare: true, ring: [-22, 26, 22, 26, 22, -14, 16, -34, -16, -34, -22, -14] },
];
/** Their corners in metres from the north-west corner of a map square. */
export function oldFloors(x: number, y: number, size: number): { y?: number; bare?: boolean; ring: number[] }[] {
  const k = 2 ** 14, out: { y?: number; bare?: boolean; ring: number[] }[] = [];
  for (const g of GROUNDS) {
    const x0 = (((g.lon + 180) / 360) * k - x) * size, z0 = ((0.5 - Math.asinh(Math.tan((g.lat * Math.PI) / 180)) / (2 * Math.PI)) * k - y) * size; if (Math.abs(x0 - size / 2) > size || Math.abs(z0 - size / 2) > size) continue;
    const a = (g.turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); out.push({ y: g.y, bare: g.bare, ring: g.ring.map((v, q) => (q % 2 ? z0 + g.ring[q - 1] * s + v * c : x0 + v * c - g.ring[q + 1] * s)) });
  }
  return out;
}
