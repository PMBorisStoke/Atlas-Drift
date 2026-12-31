/**
 * Stonework for the walls of palaces, churches and halls: rows of windows in their frames, pilasters, buttresses, string courses, cornices,
 * balustrades and pinnacles, set on the plain bodies the map gives. How a wall is divided follows photographs and published heights; the
 * number of bays comes from the length of the wall, so it can differ by one or two from the real one.
 */
type P2 = [number, number];
export interface Row { /** sill and crown, metres above the ground */ y: P2; w: number; /** flat, round, pointed, or an open arcade on piers */ k: "flat" | "round" | "point" | "arcade"; head?: "tri" | "seg" | "hood" | "alt"; twin?: boolean; rose?: boolean }
export interface Clad { wall: string; trim: string; glass: string; bay: number; rows: Row[]; courses?: [number, number, number][]; /** foot, head, half width, standing out, round */ post?: [number, number, number, number, boolean?][]; top?: "rail" | "pins" | "plain" | "corbel"; roof?: string; /** rustication up to here */ rough?: number; pin?: number; /** height of the wall these measures were taken for: other heights stretch them */ tall?: number; /** slated slope above the eaves */ slate?: number; /** tall walls go on with the last row of windows every so many metres */ again?: number; /** height of the eaves where the map only gives the ridge */ eaves?: number }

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
  // Perpendicular Gothic of Barry and Pugin: narrow bays, tall mullioned windows, panels and pinnacles.
  perpendicular: { again: 5.6, wall: "c9b188", trim: "d9c39c", glass: "3b4148", bay: 3.7, roof: "6c7378", rows: [{ y: [2, 6], w: 2, k: "point", twin: true }, { y: [8, 13], w: 2.1, k: "point", twin: true }, { y: [15, 18.4], w: 2, k: "point", twin: true }], courses: [[6.8, 0.7, 0.3], [13.8, 0.7, 0.3]], post: [[0, 90, 0.3, 0.62]], top: "pins", pin: 3 },
  // Palaces of the eighteenth century in their painted plaster.
  court: { wall: "e8c97e", trim: "f3ead2", glass: "3b4146", bay: 4.1, roof: "7b8184", tall: 19, rows: [{ y: [1, 4.4], w: 1.5, k: "flat", head: "hood" }, { y: [7, 11.4], w: 1.6, k: "round", head: "alt" }, { y: [13.4, 15.6], w: 1.4, k: "flat", head: "hood" }], courses: [[5.6, 0.7, 0.4]], post: [[6.4, 17, 0.4, 0.24]], top: "rail" },
  winter: { wall: "86b3a2", trim: "f1ece0", glass: "3b4146", bay: 4, roof: "7e8b86", tall: 21, rows: [{ y: [1.2, 4.8], w: 1.6, k: "round", head: "hood" }, { y: [8, 12], w: 1.6, k: "flat", head: "alt" }, { y: [14.6, 17.4], w: 1.5, k: "flat", head: "hood" }], courses: [[6.4, 0.8, 0.5]], post: [[0.6, 6.4, 0.38, 0.4, true], [7.2, 19.4, 0.4, 0.42, true]], top: "rail" },
  // Stone palaces and public halls with one great order over a channelled ground floor.
  grand: { wall: "d8ccb0", trim: "e6dcc4", glass: "3a4047", bay: 5, roof: "8b8f8e", tall: 24, rough: 7, rows: [{ y: [1.4, 5.4], w: 1.9, k: "round" }, { y: [9, 13.8], w: 1.9, k: "flat", head: "alt" }, { y: [16.2, 18.8], w: 1.7, k: "flat", head: "hood" }], courses: [[7, 0.8, 0.5]], post: [[7.9, 21.2, 0.5, 0.34]], top: "rail" },
  // Temples and memorials: closed walls under a strong beam.
  blank: { wall: "e8e4da", trim: "f0ede4", glass: "3a4047", bay: 99, rows: [], roof: "c9c6bd", top: "plain" },
  // Churches of the Renaissance and the Baroque.
  baroque: { wall: "e0d3b8", trim: "ece1ca", glass: "3b3f43", bay: 6.4, roof: "9a8f80", rows: [{ y: [3, 8], w: 2, k: "round", head: "hood" }, { y: [13, 18], w: 2.1, k: "flat", head: "alt" }], courses: [[1.4, 0.4, 0.3], [10.6, 1, 0.6]], post: [[1.8, 10.6, 0.5, 0.32], [11.6, 60, 0.46, 0.3]], top: "plain" },
  // Tuscan churches in white and dark marble, arch beside arch.
  tuscan: { again: 9, wall: "e9e4d8", trim: "f4f0e7", glass: "37393b", bay: 4.6, roof: "a5684c", rows: [{ y: [1.4, 7.4], w: 1.1, k: "round" }, { y: [13, 17.4], w: 1, k: "round" }, { y: [23, 27], w: 1, k: "round" }], courses: [[0.6, 0.4, 0.3], [9.8, 0.6, 0.4], [20, 0.6, 0.4]], post: [[1, 9.8, 0.28, 0.24, true], [10.6, 60, 0.24, 0.2]], top: "corbel" },
  romanesque: { again: 8, wall: "c8b592", trim: "d8c7a6", glass: "35373a", bay: 5.4, roof: "8d8c86", rows: [{ y: [3.4, 7.6], w: 1.5, k: "round", head: "hood" }, { y: [11.4, 14.6], w: 1.4, k: "round", head: "hood" }, { y: [18, 21.6], w: 1.5, k: "round", head: "hood" }], courses: [[1.2, 0.4, 0.3], [9.4, 0.5, 0.3], [16.4, 0.5, 0.3]], post: [[0, 80, 0.5, 0.42]], top: "corbel" },
  // Rough stone and brick halls of medieval cities.
  communal: { wall: "b08f63", trim: "c2a378", glass: "35373a", bay: 6, roof: "a5684c", rows: [{ y: [12, 17], w: 2.6, k: "round", twin: true }, { y: [22, 27], w: 2.6, k: "round", twin: true }], courses: [[10, 0.4, 0.25], [20, 0.4, 0.25]], top: "corbel" },
  marco: { wall: "c6b7a2", trim: "ded6c7", glass: "3a3733", bay: 6, roof: "8f9b9e", rows: [{ y: [4, 8.4], w: 1.8, k: "round" }], top: "plain" },
  // The Paris Opera: arches below, a loggia of paired columns above.
  garnier: { wall: "dccfb3", trim: "eae0ca", glass: "3a3c3d", bay: 5.2, roof: "7fa08e", tall: 25, rows: [{ y: [0.4, 7], w: 2.9, k: "round", head: "hood" }, { y: [10, 16], w: 2.4, k: "flat", head: "seg" }, { y: [17, 18.6], w: 1.3, k: "round" }], courses: [[8.4, 0.9, 0.6], [20, 1.2, 0.8]], post: [[9.4, 20, 0.42, 0.5, true]], top: "rail" },
  mezquita: { wall: "c9a877", trim: "d8ba8c", glass: "3a322a", bay: 7.4, roof: "b17f58", rows: [{ y: [0.6, 5.4], w: 2.2, k: "round", head: "hood" }], post: [[0, 14, 0.9, 0.9]], top: "pins", pin: 1.1 },
  // The Doge's Palace: two open arcades carry a wall of pink and white stone.
  doge: { wall: "e0c2b0", trim: "ece4d6", glass: "3f3b38", bay: 5.6, roof: "a5603f", rows: [{ y: [0, 4.9], w: 4.3, k: "arcade" }, { y: [6.4, 10.4], w: 2.1, k: "arcade", twin: true }, { y: [13.2, 19.6], w: 3.1, k: "point" }], courses: [[5.4, 0.5, 0.35], [11.2, 0.6, 0.4]], top: "pins", pin: 2 },
  // St Paul's: two orders of paired pilasters, round windows below and framed niches above.
  paul: { wall: "d5d2c8", trim: "e2dfd6", glass: "363b41", bay: 7.6, roof: "9aa3a6", rough: 13, rows: [{ y: [4.6, 11], w: 2.5, k: "round", head: "hood" }, { y: [18.6, 24.4], w: 2.2, k: "flat", head: "tri" }], courses: [[13.4, 1.6, 0.7], [27.6, 1.8, 0.9]], post: [[2.6, 13.4, 0.55, 0.35], [15.4, 27.6, 0.5, 0.32]], top: "rail" },
  // Candoglia marble, buttress by buttress, each with its spire and statue.
  milan: { again: 14, wall: "d9d4cb", trim: "e8e3da", glass: "4a4f5c", bay: 8, roof: "d6d2ca", rows: [{ y: [4, 17], w: 3.4, k: "point", twin: true }, { y: [24, 29], w: 2.2, k: "point" }], courses: [[2, 0.5, 0.3], [19, 0.6, 0.4]], post: [[0, 60, 0.55, 1.1]], top: "pins", pin: 7.5 },
  gothic: { again: 15, wall: "cfc7b4", trim: "ddd6c5", glass: "3f4654", bay: 6.4, roof: "8a8f91", rows: [{ y: [3.4, 11.4], w: 2.9, k: "point", twin: true }, { y: [18, 27], w: 3, k: "point", twin: true }], courses: [[2, 0.4, 0.3], [13, 0.5, 0.35]], post: [[0, 60, 0.5, 0.9]], top: "pins", pin: 3.2 },
  // Travertine that whitens in the rain.
  coeur: { again: 11, wall: "eeebe3", trim: "f6f4ee", glass: "4b5157", bay: 4.4, roof: "e9e6de", rows: [{ y: [3.4, 8.6], w: 1.3, k: "round", head: "hood" }, { y: [13, 19], w: 1.4, k: "round", head: "hood" }, { y: [25, 29.6], w: 1.2, k: "round" }], courses: [[10.4, 0.5, 0.3], [21.6, 0.6, 0.4]], post: [[0, 60, 0.3, 0.3]], top: "corbel" },
  // Plaster over brick, windows in rows under round heads.
  sophia: { wall: "d9b59b", trim: "e2c4ac", glass: "3c3f42", bay: 5.2, roof: "8d9799", rows: [{ y: [3, 6], w: 1.7, k: "round" }, { y: [10, 13.6], w: 1.8, k: "round" }, { y: [17.5, 20.5], w: 1.7, k: "round" }], top: "plain" },
  // The Capitol and the White House: painted or white stone, a rusticated foot and one great order.
  capitol: { wall: "ece8de", trim: "f5f2ea", glass: "3b4148", bay: 4.6, roof: "b9bcbb", rough: 5.4, rows: [{ y: [1.4, 4], w: 1.5, k: "round" }, { y: [7, 11], w: 1.6, k: "flat", head: "alt" }, { y: [13.2, 15.4], w: 1.4, k: "flat" }], courses: [[5.4, 0.7, 0.4], [16.6, 1.2, 0.7]], post: [[6.1, 16.6, 0.45, 0.28]], top: "rail" },
  whitehouse: { tall: 17, wall: "f2efe7", trim: "faf8f2", glass: "363c42", bay: 4.5, roof: "8f9393", rows: [{ y: [1.2, 3.6], w: 1.3, k: "flat" }, { y: [5.8, 9.2], w: 1.35, k: "flat", head: "alt" }, { y: [11, 13.2], w: 1.3, k: "flat", head: "hood" }], courses: [[4.6, 0.4, 0.25], [14.4, 0.8, 0.5]], post: [[5, 14.4, 0.36, 0.18]], top: "rail" },
};
/** Buildings, or parts of them, by the first eight characters of their id on the map. */
const WHO: Record<string, string> = {
  "2f30b3f5": "buckingham", "1226e1ed": "versailles", e80238ff: "procuratie", "551debe5": "paul", "47a4fcf6": "milan", cd5df908: "gothic", f37ff5b3: "coeur", "2e1ae02f": "marco", "6a55a090": "procuratie", "44544456": "marciana", "8c6f7587": "whitehouse", efd6d69b: "capitol",
  ea404c57: "doge", c7670add: "louvre", "358eb2c0": "perpendicular", b0aa5388: "perpendicular", "694e005f": "sophia", "1a9d66b5": "baroque", c06f50fc: "baroque", b402b8a3: "grand:c8b48f:d8c6a4", "93fdec9f": "grand:e3ddcd:efeadc", d5c0898e: "court", "64a0a1a0": "winter", "898ef479": "grand:e2ddd0:efebe0",
  da1e2463: "gothic:9b958a:aca69a", "12e9d75d": "gothic:d6c8a9:e3d7bc", "0c3bf410": "gothic:cdc1a4:dbd0b6", df05e84b: "gothic:c4b89c:d3c8ae", "02a4b671": "garnier", "663695b1": "grand:d9cdb0:e6dcc4", "842cd9ed": "baroque", "1be3a05e": "blank:d9cfb6:e6ddc8", "5706f8cd": "grand:dcd7ca:e8e4d9", "08e653c6": "blank:cfcabd:dedace",
  "3a32bbd6": "blank", "541ad045": "blank", "9d69c52f": "grand:efece4:f7f5ef", b5100adc: "grand:d9d5ca:e6e2d8", eea72a43: "grand:e6e2d8:f0ede5", d78b2d58: "gothic:dcd8ce:e8e5dc", "028604ba": "gothic:d5cfbf:e1dccd", "5ecdb3f3": "communal", aec13ea0: "grand:dfd2b4:b9b3a6", "7c12e1e1": "tuscan", f98dee03: "baroque:e9e3d3:f3eee1", bbb2a68b: "baroque:d3bf95:c2ad84",
  "1f85d46d": "sophia:c5c2ba:d3d0c8", c728ae79: "perpendicular:dcd6c8:e8e3d7", "4b17cebb": "gothic:a89c86:b9ad97", "743cec7e": "grand:b98f6c:cdb99c", "7ce933d0": "grand:b5aa94:c8beaa", "1b481da0": "grand:c2b7a2:cfc5b2", "7b9ee166": "gothic:cdb68c:dbc7a1", ca41ff3a: "gothic:d9d0bb:e5ddca", "2f88a37f": "grand",
  "115513a5": "blank:cfc4aa:ddd3bc", ee98a568: "mezquita", e7236049: "baroque:b9ab8d:c9bca0", "5f96c75e": "gothic:cfc3a6:dcd1b7", "516cfa68": "gothic:d8cdb2:e4dac2", "7ea9db1d": "gothic:cfc3a3:dcd1b5", "6ecb45a2": "gothic:c6bfa9:d4cdb9", "44ee0261": "romanesque:b9a27c:c8b28e", a724b8de: "gothic:c9b48c:d7c4a0", "36c47ed0": "gothic:c0ae8d:cfbea0", "03a90fa5": "gothic:b98c74:c79d86", "95db8a71": "gothic:cfc3a8:dcd1b9", "331811a5": "gothic:cbbfa5:d9ceb7", "10fa2c88": "gothic:cfc5ae:dcd3bf",
  "0595dd29": "tuscan", b1e7d608: "tuscan", "34a852f1": "tuscan", "23507ae9": "tuscan", "0f5209b1": "capitol:c99a86:d8ac98", e2ceb15a: "blank:efece6:f7f5f0", c8a42681: "court:efe9da:f8f4ea", c00a0ea0: "court:edd08a:f4ecd6", e06d5763: "court:ead9ae:f3ead3", "07362427": "court:e9c36c:f6efdf", f05164d7: "blank:a7a39c:b8b4ac", d32674e7: "blank:b5a98f:c6bba3", "62731336": "winter:6d9fc4:f3efe4",
};
const made = new Map<string, Clad | undefined>();
/** "style", or "style:wall:trim" where the stone has another colour. */
const read = (k: string): Clad | undefined => { if (!made.has(k)) { const [n, wall, trim] = k.split(":"); made.set(k, wall ? { ...S[n], wall, trim } : S[n]); } return made.get(k); };
export const cladOf = (id: unknown, whole: unknown): Clad | undefined => { const k = WHO[String(id ?? "").slice(0, 8)] ?? WHO[String(whole ?? "").slice(0, 8)]; return k ? read(k) : undefined; };

