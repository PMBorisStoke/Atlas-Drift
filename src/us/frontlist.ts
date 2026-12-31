const TAJ_ID = "b8313fde-ded1-46f8-9ed6-50198107bfe2";
const T = 27.17501, U = 78.04215, taj = (e: number, n: number): [number, number] => [T + n / 111320, U + e / (111320 * Math.cos((T * Math.PI) / 180))];
/** id, form, place, turn in degrees, width, height, and the building on the map it belongs to. */
export const FRONTS: [string, string, number, number, number, number, number, string, string[]?][] = [
  ["front-notre", "NOTRE", 48.853264, 2.349093, 115.8, 43.4, 69, "417173a5-339e-4475-8b61-a3728947d338"],
  ["front-peter", "PETER", 41.902182, 12.455026, 269.5, 114.7, 46, "4aa92bd2-86fe-4228-bdd4-56bb66efa205", ["305ec6c9", "8d8f9ec5", "ac1d9951"]],
  ["front-taj-s", "TAJ_FACE", ...taj(-5.7, -26.9), 0, 42, 33, TAJ_ID], ["front-taj-n", "TAJ_FACE", ...taj(-6.1, 29.7), 180, 42, 33, TAJ_ID], ["front-taj-e", "TAJ_FACE", ...taj(21.9, 1.5), 270, 42, 33, TAJ_ID], ["front-taj-w", "TAJ_FACE", ...taj(-34.2, 1.4), 90, 42, 33, TAJ_ID],
  ["front-taj-se", "TAJ_CORNER", ...taj(18.9, -23.3), 315, 9, 30, TAJ_ID], ["front-taj-sw", "TAJ_CORNER", ...taj(-30.5, -23), 45, 9, 30, TAJ_ID], ["front-taj-nw", "TAJ_CORNER", ...taj(-30.8, 25.7), 135, 9, 30, TAJ_ID], ["front-taj-ne", "TAJ_CORNER", ...taj(18.3, 26.4), 225, 9, 30, TAJ_ID],
  ["front-taj-dome", "TAJ_DOME", ...taj(-7, 3), 0, 30, 73, TAJ_ID, ["82463d8b", "61b48c17"]],
  ["front-pantheon", "PANTHEON_DOOR", 41.898846, 12.476811, 176.6, 11, 14, "822cd1fd-1a37-4301-a86e-74015683d1ee"],
  ["front-fiore", "FIORE", 43.773154, 11.255602, 90, 43, 50, "ba87e752-7c15-41b2-8bdd-8b12888617b9"],
  ["front-anne", "ANNE", 52.3753225, 4.884046, 119.1, 5.9, 13, "e6ea860d-d9d5-46e3-98ea-bda31ee38fae"],
  ["front-humility", "HUMILITY", 31.7043645, 35.207083, 94.5, 2.4, 8, "33459f99-d648-4c4a-84eb-0c77781febc5"],
  ["front-buck", "BUCK", 51.5013683, -0.1417655, 236.7, 20, 26, "2f30b3f5"],
  ["front-marco", "MARCO", 45.4344620, 12.3393328, 72.4, 46, 30, "2e1ae02f"],
  ["front-campanile", "CAMPANILE", 45.4340362, 12.3390467, 71.4, 14, 98.6, "", ["2524133a"]],
  ["front-paul", "PAUL", 51.5137036, -0.0995465, 83.8, 40, 40, "551debe5"],
  ["front-paul-dome", "PAUL_DOME", 51.5137871, -0.0983066, 83.8, 36, 111, "551debe5", ["9865fe63", "bbac6d80", "d63e421e", "f739f57d", "5d3dac5b"]],
  ["front-duomo", "DUOMO", 45.4641907, 9.1906085, 89.7, 67, 66, "47a4fcf6"],
  ["front-madonnina", "MADONNINA", 45.4641853, 9.1919035, 89.7, 12, 108.5, "47a4fcf6", ["bdb325e9"]],
  ["front-coeur", "COEUR", 48.8863658, 2.3430672, 357.2, 19, 38, "f37ff5b3"],
  ["front-pisa", "PISA", 43.7230057, 10.3966336, 0, 16, 56, "", ["a4626df5"]],
  ["front-senso", "SENSO", 35.7147359, 139.7967498, 354.2, 48, 31, "", ["03cb55be"]],
  ["front-towerbridge", "TOWERBRIDGE", 51.5055157, -0.0753639, 292.7, 40, 65, "f8578f77", ["21e24213", "6f7179cf", "99db0342", "b53d3ff0"]],
  ["front-wh-south", "WH_SOUTH", 38.8975635, -77.0365485, 0, 18, 19, "8c6f7587", ["d4e60b61"]],
  ["front-wh-north", "WH_NORTH", 38.8977988, -77.0365519, 180, 18, 19, "8c6f7587", ["ea72efba", "1b26013c", "cbad4a4a"]],
  ["front-capitol", "CAPITOL_DOME", 38.8898057, -77.0090727, 90, 42, 88, "efd6d69b", ["1d599231", "29bc59ee", "48c03955", "56cab2eb", "4774a313", "8f721bb6", "e778f422", "79ac56f3"]],
];
