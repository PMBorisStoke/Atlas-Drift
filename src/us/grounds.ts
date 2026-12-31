import { LUXOR } from "./luxor";

/** Levelled floors of ruins: a middle, a frame turned as the monument is (u right, w toward the visitor), corners in metres and the height above the sea. */
export const GROUNDS: { lat: number; lon: number; turn: number; y: number; ring: number[] }[] = [
  // The hollow the quarrymen left around the Great Sphinx, and the ground of the two temples before it (east, south).
  { lat: 29.97526, lon: 31.13758, turn: 0, y: 20.6, ring: [-43, 15, -20, 21, 43, 25, 43, -26, -20, -27, -43, -18] }, { lat: 29.97526, lon: 31.13758, turn: 0, y: 19.2, ring: [43.5, 86, 94, 86, 94, -23, 43.5, -23] },
  LUXOR,
];
