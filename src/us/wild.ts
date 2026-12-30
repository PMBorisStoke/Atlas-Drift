/** What grows in the open country of the United States, from where it is and how high: a rough map of its deserts, sagebrush and forests. */
export interface Wild {
  /** low plants, each with its share */ low: [kind: number, share: number][];
  /** what small tree crowns are, and wide ones: 0 broadleaf, 1 conifer, 3 juniper and pinyon, 4 evergreen broadleaf */ small: number; wide: number;
  /** a tall plant of the place among the low ones, and its share: 5 saguaro, 6 Joshua tree */ tall?: [number, number];
}
const SAGE = 10, CREOSOTE = 11, BUSH = 12, YUCCA = 14, OCOTILLO = 15, TUFT = 16;
export function wildOf(lat: number, lon: number, h: number): Wild | null {
  const box = (a: number, b: number, c: number, d: number) => lat > a && lat < b && lon > c && lon < d;
  if (lat < 24 || lat > 49.1 || lon < -125 || lon > -66) return null;
  if (lon > -102) return box(25.5, 31, -104, -98) ? { low: [[BUSH, 0.5], [CREOSOTE, 0.2], [TUFT, 0.3]], small: 4, wide: 4 } : { low: [[BUSH, 0.6], [TUFT, 0.4]], small: 0, wide: 0 };
  const woods = lat < 37 ? 2280 : lat < 40 ? 2150 : lat < 43 ? 1950 : lat < 46 ? 1750 : 1200;
  // The Sierra, the Cascades and the coast ranges carry forest from lower down.
  if (lon < (lat < 37 ? -118.25 : lat < 42 ? -119.2 : -120.6) && lat > 35.2) return h > (lat < 42 ? 950 : 150) ? { low: [[BUSH, 1]], small: 1, wide: 1 } : { low: [[BUSH, 0.55], [TUFT, 0.45]], small: 4, wide: 4 };
  if (h > woods) return { low: [[SAGE, 0.35], [BUSH, 0.4], [TUFT, 0.25]], small: 1, wide: 1 };
  if (box(31.2, 34.4, -114.8, -110) && h < 1150) return { low: [[CREOSOTE, 0.6], [BUSH, 0.2], [OCOTILLO, 0.08], [TUFT, 0.12]], small: 4, wide: 4, tall: [5, 0.09] };
  if (box(32.4, 37.6, -118.3, -113)) return h < 700 ? { low: [[CREOSOTE, 0.86], [OCOTILLO, lat < 34.1 ? 0.06 : 0], [TUFT, 0.08]], small: 4, wide: 4 } : { low: [[CREOSOTE, 0.45], [SAGE, 0.25], [YUCCA, 0.12], [TUFT, 0.18]], small: 3, wide: h > 1700 ? 1 : 0, tall: h > 850 && h < 1750 ? [6, 0.07] : undefined };
  if (box(28.8, 33.9, -109.8, -102)) return { low: [[CREOSOTE, 0.42], [YUCCA, 0.16], [OCOTILLO, 0.07], [BUSH, 0.13], [TUFT, 0.22]], small: 3, wide: 0 };
  if (lon < -117 && lat < 35.2) return { low: [[BUSH, 0.6], [SAGE, 0.4]], small: 4, wide: 4 };
  return { low: [[SAGE, 0.68], [TUFT, 0.24], [YUCCA, lat < 38.5 ? 0.04 : 0], [BUSH, 0.06]], small: lat < 42.6 ? 3 : 1, wide: 0 };
}
/** Whether the cliffs here lie in level beds, as they do across the Colorado Plateau, instead of in upright joints. */
export const bedded = (lat: number, lon: number) => (lat > 34.6 && lat < 40.8 && lon > -114.4 && lon < -106.8) || (lat > 43 && lat < 44.2 && lon > -103 && lon < -101) || lat < 34 && lat > 28.8 && lon > -110 && lon < -102;
