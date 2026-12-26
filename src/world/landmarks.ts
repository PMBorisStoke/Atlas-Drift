import type { Hero } from "./heroes";
import { CODORI } from "./codori";
import { FARMS } from "./farms";
import { GATEHOUSE } from "./gatehouse";
import { MCPHERSON } from "./mcpherson";
import { SEMINARY } from "./seminary";
import { TOWN } from "./town";
import { SALOON, VISITOR_CENTER } from "./visitor";

/** Well-known buildings away from the square, each drawn from photographs or measured drawings named in its own file. */
export const LANDMARKS: Record<string, Hero> = {
  ...FARMS, ...CODORI, ...TOWN, r15013271: VISITOR_CENTER, w1122659184: SALOON, w778778066: GATEHOUSE, w711547748: SEMINARY, w711545174: MCPHERSON,
};
