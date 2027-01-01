import { LUXOR } from "./luxor";
import { EDGE, ROCK } from "./masada";

/** Levelled floors of ruins: a middle, a frame turned as the monument is (u right, w toward the visitor), corners in metres, the height above the sea, and whether the ground is bare earth. */
export const GROUNDS: { lat: number; lon: number; turn: number; /** none: only the soil is known */ y?: number; bare?: boolean; /** walls the map has here are drawn with the building itself */ own?: boolean; /** trees seen from the air here are only shadows of the building */ clear?: boolean; /** colour of the bare rock */ rock?: number[]; /** a table mountain: how far in from its edge the survey is right, in metres */ mesa?: number; ring: number[] }[] = [
  // The hollow the quarrymen left around the Great Sphinx, and the ground of the two temples before it (east, south).
  { lat: 29.97526, lon: 31.13758, turn: 0, y: 20.6, ring: [-43, 15, -20, 21, 43, 25, 43, -26, -20, -27, -43, -18] }, { lat: 29.97526, lon: 31.13758, turn: 0, y: 19.2, ring: [43.5, 86, 94, 86, 94, -23, 43.5, -23] },
  LUXOR,
  // Masada: the whole rock is brown; its top ends in cliffs; the three terraces of the palace at the northern tip step down between them.
  { lat: ROCK.lat, lon: ROCK.lon, turn: 0, rock: [150, 131, 110], bare: true, ring: [-330, 260, -330, -330, -60, -460, 230, -430, 420, -300, 420, 320, 200, 420, -100, 420] }, { lat: ROCK.lat, lon: ROCK.lon, turn: 0, mesa: 42, bare: true, rock: [178, 160, 136], ring: EDGE.flatMap(([e, n]) => [e, -n]) },
  { lat: ROCK.lat, lon: ROCK.lon, turn: 0, y: 44, bare: true, ring: [40, -240, 72, -240, 72, -284, 62, -293, 50, -293, 40, -284] }, { lat: ROCK.lat, lon: ROCK.lon, turn: 0, y: 24, bare: true, ring: [58, -296, 76, -296, 76, -312, 58, -312] }, { lat: ROCK.lat, lon: ROCK.lon, turn: 0, y: 12, bare: true, ring: [60, -318, 79, -318, 79, -337, 60, -337] },
  // Capernaum's synagogue and Saint Peter's house stood on one gently level shore, which the survey from space sees as lumps; the walk around the Church of the Beatitudes.
  { lat: 32.881046, lon: 35.575337, turn: 0, y: -205.6, ring: [-17, -16, 48, -16, 48, 22, -17, 22] }, { lat: 32.881046, lon: 35.575337, turn: 0, y: -206.7, ring: [-20, 31, 62, 31, 62, 84, -20, 84] }, { lat: 32.880773, lon: 35.555921, turn: 172, y: -90.3, ring: [-13, -13, 13, -13, 13, 13, -13, 13] },
  // Edfu's temple was dug out of the town that had grown over it, down to the old floor; Philae's stands on ground levelled by engineers. No grass grows between either's walls.
  { lat: 24.977355, lon: 32.873484, turn: 1.95, y: 86.5, bare: true, ring: [-42, 22, 42, 22, 42, -14, 27.5, -14, 27.5, -145, -27.5, -145, -27.5, -14, -42, -14] },
  { lat: 24.0252, lon: 32.8843, turn: 0, y: 107.3, bare: true, ring: [-64, 88, -34, 88, -26, 50, -18, 8, -4, -12, 8, -66, -14, -80, -46, -62, -58, -20] }, { lat: 24.0252, lon: 32.8843, turn: 0, bare: true, ring: [-34, 70, -26, 50, -18, 8, 10, 4, 14, 24, 47, 24, 47, -4, 20, -10, 14, -66, 4, -70, -4, -12] },
  // Abu Simbel: the terrace before the two temples and, under the hill heaped over them, their floors.
  { lat: 22.336865, lon: 31.625478, turn: 284, y: 184.5, bare: true, ring: [-33, 2, -33, -33, -15, -36, -15, -60, 15, -60, 15, -36, 33, -33, 33, 2, 46, 2, 46, 34, -46, 34, -46, 2] }, { lat: 22.3375775, lon: 31.6267446, turn: 326.7, y: 184.4, bare: true, ring: [-22, 26, 22, 26, 22, -14, 16, -34, -16, -34, -22, -14] },
  // The abbey on Mont-Saint-Michel: the level before its west door and under the nave, and the ground its buildings cover.
  { lat: 48.6360316, lon: -1.5114798, turn: -18.5, y: 80, ring: [14, 9, -28.1, 9, -45.6, 9, -45.1, 14.4, -39.1, 21.4, -42.5, 27, -62, 16, -68, 14, -67, 9.2, -65, 5.4, -65, -3.7, -55.9, -8, -55, -17.4, -51, -19, -47, -21, -30, -19, -28.2, -10, 14, -10] },
  { lat: 48.6360316, lon: -1.5114798, turn: -18.5, own: true, ring: [-72, 17, -42.6, 31.5, -15.5, 35.3, 16.2, 38.5, 34.2, 31.9, 33.6, 11.7, 45.6, -11.7, 54.2, -34.2, 12.1, -44, -23.6, -50.7, -34.7, -23.8, -61.9, -24.5, -70, -4] },
  // The Sagrada Família: the survey saw its towers as a hill.
  // Angkor Wat: the survey from space sees treetops and towers; the ground inside the moat is level.
  { lat: 13.41245, lon: 103.866934, turn: 0, y: 24.2, ring: [-585, -425, 480, -425, 480, 395, -585, 395] },
  { lat: 41.403589, lon: 2.174347, turn: 225, y: 33.4, ring: [-56, 41, 52, 41, 54, -22, 53, -43, 24, -51, -24, -51, -56, -42] },
  { lat: 41.403589, lon: 2.174347, turn: 225, clear: true, ring: [-57, 53, 54, 53, 54, -58, -57, -58] },
  // Edinburgh Castle: its crag is black basalt; the floor of the two batteries, and the bridge and the way in under the gatehouse.
  { lat: 55.948569, lon: -3.198505, turn: 0, rock: [74, 69, 64], ring: [-277, -74.6, -182, -109.6, -22, -54.6, 4, -24.6, 4, 13.4, -16, 19.4, -22, 95.4, -122, 103.4, -252, 55.4] },
  { lat: 55.948569, lon: -3.198505, turn: 0, y: 133, ring: [-42, 30.4, -41, 42.4, -33, 40.4, -29, 33.4, -28.5, 27.4, -30, 19.4, -35, 12.4, -46, 4.4, -54, 1.4, -54, 25.4] }, { lat: 55.948569, lon: -3.198505, turn: 0, y: 133, ring: [-50, 3.4, -65, -10.6, -77, -21.6, -82, -18.6, -67, -4.6, -57, 7.4] },
  { lat: 55.948569, lon: -3.198505, turn: 0, y: 107, ring: [18, -4.1, 18, 4.4, -7.5, 4.4, -7.5, -4.1] }, { lat: 55.948569, lon: -3.198505, turn: 0, y: 109, ring: [-7.5, -4.1, -7.5, 4.4, -13, 4.4, -13, -4.1] }, { lat: 55.948569, lon: -3.198505, turn: 0, y: 111.5, ring: [-13, -4.1, -13, 4.4, -18.5, 4.4, -18.5, -4.1] },
  { lat: 55.948569, lon: -3.198505, turn: 0, own: true, ring: [-41.5, 45.4, -30, 43.4, -22, 33.4, -22, 21.4, -28, 11.4, -40, 0.4, -48, -4.6, -62, -17.1, -77, -28.6, -81, -23.6, -54, 2.4, -46, 7.4, -36, 15.4, -31, 27.4, -34, 37.4, -41.5, 39.4] },
  // Osaka Castle: the survey took the foot of its keep for a hill.
  { lat: 34.6873725, lon: 135.5258555, turn: 5.2, y: 31.5, ring: [-26, -28, 26, -28, 26, 27, -26, 27] },
  // The forecourt of Buckingham Palace: red tarmac, not lawn.
  { lat: 51.5013683, lon: -0.1417655, turn: 236.7, bare: true, rock: [150, 118, 108], ring: [-52, 44, 52, 44, 52, 0, -52, 0] },
  // The Capitol stands level with the plaza to its east; a terrace carries it out over the hillside to the west.
  { lat: 38.889805, lon: -77.009065, turn: 0, y: 26.3, ring: [-62, 124, 66, 124, 66, -124, -62, -124] },
  // Persepolis: the survey blurs the edge of its terrace into a slope. The terrace, the platform of the Apadana and the palaces south of it, and the plain at its foot.
  { lat: 29.9355, lon: 52.89, turn: 71, y: 1624, bare: true, rock: [178, 164, 140], ring: [-190, 97, -120, 97, -120, 82, -61, 82, -61, 97, -26, 97, -26, 112, 73, 112, 73, 96, 234, 96, 234, -60, 234, -150, 60, -140, -60, -130, -190, -60] },
  { lat: 29.9355, lon: 52.89, turn: 71, y: 1626.6, bare: true, rock: [178, 164, 140], ring: [-23, 112, 73, 112, 73, 96, 206, 96, 206, 8, 78, 8, 76, 5, -23, 5] },
  { lat: 29.9355, lon: 52.89, turn: 71, y: 1612.5, bare: true, rock: [178, 164, 140], ring: [-240, 97, -190, 97, -120, 97, -120, 82, -61, 82, -61, 97, -26, 97, -26, 112, 73, 112, 73, 96, 234, 96, 234, -60, 285, -60, 285, 190, -240, 190] },
  // The Acropolis: from space its rock looks like one smooth hill. The ground inside the gateway, before it, on Nike's bastion and around the Erechtheion, and the bare rock between.
  { lat: 37.9717234, lon: 23.7251659, turn: 76.1, y: 114.7, bare: true, rock: [176, 164, 146], ring: [-30, 21, 10, 21, 10, 15, 21, 15, 21, -13, -30, -13] }, { lat: 37.9717234, lon: 23.7251659, turn: 76.1, y: 117.6, bare: true, rock: [176, 164, 146], ring: [-16, -13, 16, -13, 16, -24, -16, -24] }, { lat: 37.9717234, lon: 23.7251659, turn: 76.1, y: 116, ring: [11, 21, 20, 21, 20, 35, 11, 35] },
  { lat: 37.972091, lon: 23.7264809, turn: -4.9, y: 123.6, bare: true, rock: [176, 164, 146], ring: [-22, -5.7, 20, -5.7, 20, 20, -22, 20] }, { lat: 37.972091, lon: 23.7264809, turn: -4.9, y: 119.6, bare: true, rock: [176, 164, 146], ring: [-22, -20, 8, -20, 8, -6.2, -22, -6.2] },
  { lat: 37.9716, lon: 23.726, turn: 0, bare: true, rock: [176, 164, 146], ring: [-60, -10, -60, -40, 0, -66, 60, -70, 130, -60, 150, 0, 130, 60, 40, 50, -40, 40] },
  // The old causeway and car parks beside the Mount, still in the survey, were cleared away in 2015.
  { lat: 48.6335, lon: -1.5105, turn: 0, y: 4.6, ring: [-16, -105, 2, 0, 24, 75, 70, 180, 106, 310, 174, 310, 138, 180, 92, 75, 70, 0, 52, -105] },
  // The dyke where that bridge begins.
  { lat: 48.633, lon: -1.5097, turn: 0, y: 5.75, ring: [242, 503, 276, 503, 278, 522, 276, 560, 242, 560] },
  // The platform before its gates, level with the end of the bridge.
  { lat: 48.633, lon: -1.5097, turn: 0, y: 7.2, ring: [-122, -112, -101, -126, -92, -150, -84, -205, -100, -226, -126, -240, -160, -232, -166, -204, -148, -160, -134, -130] },
  // The paved space before the Western Wall.
  { lat: 31.776684, lon: 35.23442, turn: 80.3, y: 729.2, ring: [-38, -14, 34, -14, 34, 29, -38, 29] }, { lat: 31.776684, lon: 35.23442, turn: 80.3, own: true, ring: [-31, -3, 30, -3, 30, 17, -31, 17] },
];
/** Their corners in metres from the north-west corner of a map square. */
export function oldFloors(x: number, y: number, size: number): { y?: number; bare?: boolean; own?: boolean; clear?: boolean; rock?: number[]; /** a table mountain: how far in from its edge the survey is right, in metres */ mesa?: number; ring: number[] }[] {
  const k = 2 ** 14, out: { y?: number; bare?: boolean; own?: boolean; clear?: boolean; rock?: number[]; /** a table mountain: how far in from its edge the survey is right, in metres */ mesa?: number; ring: number[] }[] = [];
  for (const g of GROUNDS) {
    const x0 = (((g.lon + 180) / 360) * k - x) * size, z0 = ((0.5 - Math.asinh(Math.tan((g.lat * Math.PI) / 180)) / (2 * Math.PI)) * k - y) * size; if (Math.abs(x0 - size / 2) > size || Math.abs(z0 - size / 2) > size) continue;
    const a = (g.turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); out.push({ y: g.y, bare: g.bare, own: g.own, clear: g.clear, rock: g.rock, mesa: g.mesa, ring: g.ring.map((v, q) => (q % 2 ? z0 + g.ring[q - 1] * s + v * c : x0 + v * c - g.ring[q + 1] * s)) });
  }
  return out;
}
