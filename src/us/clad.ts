/**
 * Stonework for the walls of palaces, churches and halls: rows of windows in their frames, pilasters, buttresses, string courses, cornices,
 * balustrades and pinnacles, set on the plain bodies the map gives. How a wall is divided follows photographs and published heights; the
 * number of bays comes from the length of the wall, so it can differ by one or two from the real one.
 */
type P2 = [number, number];
interface Row { /** sill and crown, metres above the ground */ y: P2; w: number; /** flat, round, pointed, or an open arcade on piers */ k: "flat" | "round" | "point" | "arcade"; head?: "tri" | "seg" | "hood" | "alt"; twin?: boolean; rose?: boolean }
export interface Clad { wall: string; trim: string; glass: string; bay: number; rows: Row[]; courses?: [number, number, number][]; /** foot, head, half width, standing out, round */ post?: [number, number, number, number, boolean?][]; top?: "rail" | "pins" | "plain" | "corbel"; roof?: string; /** rustication up to here */ rough?: number; pin?: number; /** height of the wall these measures were taken for: other heights stretch them */ tall?: number; /** slated slope above the eaves */ slate?: number; /** height of the eaves where the map only gives the ridge */ eaves?: number }

export const S: Record<string, Clad> = {
  // Portland stone, as rebuilt by Aston Webb in 1913.
  buckingham: { tall: 21.6, wall: "d9d3c4", trim: "e6e0d2", glass: "343a40", bay: 4.7, roof: "8d9092", rough: 5.6, rows: [{ y: [1.4, 4.4], w: 1.5, k: "flat" }, { y: [7.4, 11.6], w: 1.6, k: "flat", head: "alt" }, { y: [13.4, 15.6], w: 1.4, k: "flat", head: "hood" }, { y: [18.6, 20.2], w: 1.3, k: "flat" }], courses: [[5.6, 0.7, 0.45], [17, 1.1, 0.7]], post: [[6.3, 17, 0.42, 0.28]], top: "rail" },
  // The town side of Versailles: brick and stone around the courts.
  versailles: { eaves: 13.4, slate: 4.6, wall: "c9a186", trim: "e3d6b8", glass: "3b4146", bay: 3.4, roof: "5d6670", rows: [{ y: [0.6, 4.6], w: 1.5, k: "round", head: "hood" }, { y: [6.4, 11.2], w: 1.5, k: "round", head: "hood" }], courses: [[5.4, 0.6, 0.35], [12, 0.9, 0.6]], post: [[0, 12, 0.34, 0.14]], top: "plain" },
  // The garden side, by Le Vau and Hardouin-Mansart: channelled ground floor, tall round windows between Ionic pilasters, attic and trophies.
  versaillesPark: { tall: 13.4, wall: "e0d0ac", trim: "ebdfc2", glass: "3b4146", bay: 4.6, roof: "5d6670", rough: 4.2, rows: [{ y: [0.3, 3.6], w: 1.9, k: "round" }, { y: [5.2, 9.1], w: 2, k: "round", head: "hood" }, { y: [10.7, 12], w: 1.6, k: "flat" }], courses: [[4.3, 0.5, 0.35], [9.8, 0.6, 0.5]], post: [[4.9, 9.8, 0.38, 0.24]], top: "rail" },
  louvre: { wall: "d8cbb0", trim: "e6dbc3", glass: "3a4047", bay: 5, roof: "59626c", rows: [{ y: [0.8, 6], w: 2.4, k: "round" }, { y: [8.6, 13.6], w: 1.9, k: "flat", head: "alt" }, { y: [16, 19], w: 1.7, k: "flat", head: "hood" }], courses: [[7, 0.9, 0.5], [14.8, 0.7, 0.4]], post: [[0.4, 6.8, 0.38, 0.24], [8, 14.6, 0.36, 0.22]], top: "rail" },
  // The old and new law courts around St Mark's Square: arcade below, a round window over each half of it above.
  procuratie: { tall: 17.6, wall: "d6cbb6", trim: "e4dac7", glass: "3a3c3d", bay: 3.05, roof: "a5603f", rows: [{ y: [0, 5.4], w: 2.3, k: "arcade" }, { y: [7, 10.6], w: 1.35, k: "round" }, { y: [12.4, 15.8], w: 1.35, k: "round" }], courses: [[6, 0.6, 0.35], [11.4, 0.6, 0.35]], post: [[6.6, 11.4, 0.16, 0.2, true], [12, 16.6, 0.16, 0.2, true]], top: "pins", pin: 1.5 },
  marciana: { wall: "e0d8c8", trim: "ebe4d6", glass: "3a3c3d", bay: 3.9, roof: "c9c4ba", rows: [{ y: [0, 6], w: 2.8, k: "arcade" }, { y: [8.6, 13], w: 1.7, k: "round" }], courses: [[6.8, 0.9, 0.5]], post: [[0, 6.8, 0.3, 0.3, true], [7.9, 14.4, 0.27, 0.28, true]], top: "rail" },
  marco: { wall: "c6b7a2", trim: "ded6c7", glass: "3a3733", bay: 6, roof: "8f9b9e", rows: [{ y: [4, 8.4], w: 1.8, k: "round" }], top: "plain" },
  // The Doge's Palace: two open arcades carry a wall of pink and white stone.
  doge: { wall: "e0c2b0", trim: "ece4d6", glass: "3f3b38", bay: 5.6, roof: "a5603f", rows: [{ y: [0, 4.9], w: 4.3, k: "arcade" }, { y: [6.4, 10.4], w: 2.1, k: "arcade", twin: true }, { y: [13.2, 19.6], w: 3.1, k: "point" }], courses: [[5.4, 0.5, 0.35], [11.2, 0.6, 0.4]], top: "pins", pin: 2 },
  // St Paul's: two orders of paired pilasters, round windows below and framed niches above.
  paul: { wall: "d5d2c8", trim: "e2dfd6", glass: "363b41", bay: 7.6, roof: "9aa3a6", rough: 13, rows: [{ y: [4.6, 11], w: 2.5, k: "round", head: "hood" }, { y: [18.6, 24.4], w: 2.2, k: "flat", head: "tri" }], courses: [[13.4, 1.6, 0.7], [27.6, 1.8, 0.9]], post: [[2.6, 13.4, 0.55, 0.35], [15.4, 27.6, 0.5, 0.32]], top: "rail" },
  // Candoglia marble, buttress by buttress, each with its spire and statue.
  milan: { wall: "d9d4cb", trim: "e8e3da", glass: "4a4f5c", bay: 8, roof: "d6d2ca", rows: [{ y: [4, 17], w: 3.4, k: "point", twin: true }, { y: [24, 29], w: 2.2, k: "point" }], courses: [[2, 0.5, 0.3], [19, 0.6, 0.4]], post: [[0, 60, 0.55, 1.1]], top: "pins", pin: 7.5 },
  gothic: { wall: "cfc7b4", trim: "ddd6c5", glass: "3f4654", bay: 6.4, roof: "8a8f91", rows: [{ y: [3.4, 11.4], w: 2.9, k: "point", twin: true }, { y: [18, 27], w: 3, k: "point", twin: true }], courses: [[2, 0.4, 0.3], [13, 0.5, 0.35]], post: [[0, 60, 0.5, 0.9]], top: "pins", pin: 3.2 },
  // Travertine that whitens in the rain.
  coeur: { wall: "eeebe3", trim: "f6f4ee", glass: "4b5157", bay: 4.4, roof: "e9e6de", rows: [{ y: [3.4, 8.6], w: 1.3, k: "round", head: "hood" }, { y: [13, 19], w: 1.4, k: "round", head: "hood" }, { y: [25, 29.6], w: 1.2, k: "round" }], courses: [[10.4, 0.5, 0.3], [21.6, 0.6, 0.4]], post: [[0, 60, 0.3, 0.3]], top: "corbel" },
  // Plaster over brick, windows in rows under round heads.
  sophia: { wall: "d9b59b", trim: "e2c4ac", glass: "3c3f42", bay: 5.2, roof: "8d9799", rows: [{ y: [3, 6], w: 1.7, k: "round" }, { y: [10, 13.6], w: 1.8, k: "round" }, { y: [17.5, 20.5], w: 1.7, k: "round" }], top: "plain" },
  // The Capitol and the White House: painted or white stone, a rusticated foot and one great order.
  capitol: { wall: "ece8de", trim: "f5f2ea", glass: "3b4148", bay: 4.6, roof: "b9bcbb", rough: 5.4, rows: [{ y: [1.4, 4], w: 1.5, k: "round" }, { y: [7, 11], w: 1.6, k: "flat", head: "alt" }, { y: [13.2, 15.4], w: 1.4, k: "flat" }], courses: [[5.4, 0.7, 0.4], [16.6, 1.2, 0.7]], post: [[6.1, 16.6, 0.45, 0.28]], top: "rail" },
  whitehouse: { tall: 17, wall: "f2efe7", trim: "faf8f2", glass: "363c42", bay: 4.5, roof: "8f9393", rows: [{ y: [1.2, 3.6], w: 1.3, k: "flat" }, { y: [5.8, 9.2], w: 1.35, k: "flat", head: "alt" }, { y: [11, 13.2], w: 1.3, k: "flat", head: "hood" }], courses: [[4.6, 0.4, 0.25], [14.4, 0.8, 0.5]], post: [[5, 14.4, 0.36, 0.18]], top: "rail" },
};
/** Buildings, or parts of them, by the first eight characters of their id on the map. */
const WHO: Record<string, string> = {
  "2f30b3f5": "buckingham", "1226e1ed": "versailles", e80238ff: "procuratie", "551debe5": "paul", "47a4fcf6": "milan", cd5df908: "gothic", f37ff5b3: "coeur", "2e1ae02f": "marco", "6a55a090": "procuratie", "44544456": "marciana", "8c6f7587": "whitehouse", efd6d69b: "capitol",
};
export const cladOf = (id: unknown, whole: unknown): Clad | undefined => S[WHO[String(id ?? "").slice(0, 8)] ?? WHO[String(whole ?? "").slice(0, 8)]];

