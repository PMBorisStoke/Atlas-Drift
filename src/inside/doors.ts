import type { Plan } from "./hall";

/** Buildings that can be entered, and how near to come: a tap on the name then goes in. The rest of each is fetched only when someone goes in. */
export interface Door { id: string; name: string; note: string; lat: number; lon: number; reach: number; load: () => Promise<Plan> }
export const DOORS: Door[] = [
  { id: "pantheon", name: "Inside the Pantheon", note: "The great dome and its open eye", lat: 41.89893, lon: 12.476805, reach: 17, load: async () => (await import("./pantheon")).PANTHEON },
  { id: "peter", name: "Inside St. Peter's", note: "The nave, the Pietà, Bernini's canopy and the great dome", lat: 41.90218, lon: 12.45505, reach: 26, load: async () => (await import("./peter")).PETER },
  { id: "sistine", name: "Inside the Sistine Chapel", note: "Michelangelo's ceiling and the Last Judgment", lat: 41.90313, lon: 12.45445, reach: 15, load: async () => (await import("./sistine")).SISTINE },
  { id: "sepulchre", name: "Inside the Church of the Holy Sepulchre", note: "The empty tomb, Calvary and the Stone of Unction", lat: 31.77825, lon: 35.2298, reach: 11, load: async () => (await import("./sepulchre")).SEPULCHRE },
  { id: "nativity", name: "Inside the Church of the Nativity", note: "Through the Door of Humility to the cave and the silver star", lat: 31.704356, lon: 35.207068, reach: 9, load: async () => (await import("./nativity")).NATIVITY },
  { id: "beat", name: "Inside the Church of the Beatitudes", note: "The altar under its alabaster arch, and the golden dome", lat: 32.88085, lon: 35.55591, reach: 7, load: async () => (await import("./beat")).BEAT },
  { id: "hagia", name: "Inside Hagia Sophia", note: "The floating dome, the great names and the galleries", lat: 41.00882, lon: 28.97934, reach: 26, load: async () => (await import("./hagia")).HAGIA },
  { id: "anne", name: "Inside the Anne Frank House", note: "Behind the bookcase to the rooms where Anne wrote her diary", lat: 52.37535, lon: 4.88401, reach: 12, load: async () => (await import("./anne")).ANNE },
  { id: "indhall", name: "Inside Independence Hall", note: "The Assembly Room, the courtroom and the Long Gallery upstairs", lat: 39.94899, lon: -75.150005, reach: 13, load: async () => (await import("./indhall")).INDHALL },
  { id: "rotunda", name: "Inside the U.S. Capitol", note: "The Rotunda, its eight great paintings and the fresco in the dome", lat: 38.8898, lon: -77.00855, reach: 30, load: async () => (await import("./rotunda")).ROTUNDA },
  { id: "lincoln", name: "Inside the Lincoln Memorial", note: "The great statue and both speeches on the walls", lat: 38.88927, lon: -77.049995, reach: 10, load: async () => (await import("./lincoln")).LINCOLN },
  { id: "khufu", name: "Inside the Great Pyramid", note: "Up the Grand Gallery to the King's Chamber", lat: 29.98048, lon: 31.1342, reach: 24, load: async () => (await import("./khufu")).KHUFU },
  { id: "seti", name: "Inside the tomb of Seti I", note: "Down painted corridors to the vault with the star map", lat: 25.73997, lon: 32.60199, reach: 9, load: async () => (await import("./seti")).SETI },
  { id: "tut", name: "Inside the tomb of Tutankhamun", note: "Four small rooms, and a burial chamber with every wall painted", lat: 25.740354, lon: 32.60157, reach: 9, load: async () => (await import("./tut")).TUT },
  { id: "notre", name: "Inside Notre-Dame", note: "The nave, the three rose windows and the choir", lat: 48.85326, lon: 2.34895, reach: 22, load: async () => (await import("./notre")).NOTRE },
  { id: "paul", name: "Inside St Paul's Cathedral", note: "Wren's dome, the Whispering Gallery and the carved choir", lat: 51.51369, lon: -0.09966, reach: 16, load: async () => (await import("./paul")).PAUL },
  { id: "fiore", name: "Inside Florence Cathedral", note: "Brunelleschi's dome, painted from edge to edge, and two painted captains on horseback", lat: 43.77315, lon: 11.25545, reach: 16, load: async () => (await import("./fiore")).FIORE },
  { id: "grand", name: "Inside Grand Central Terminal", note: "The painted stars, the four-faced clock, and the whispering gallery below", lat: 40.752202, lon: -73.97748, reach: 13, load: async () => (await import("./grand")).GRAND },
  { id: "abbey", name: "Inside Westminster Abbey", note: "Royal tombs, Poets' Corner and the fan vault of Henry VII", lat: 51.499475, lon: -0.12866, reach: 22, load: async () => (await import("./abbey")).ABBEY },
];
