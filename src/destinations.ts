import { PLACES } from "./places";
import type { Place } from "./ui/menu";

export interface Destination {
  id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
  tz: string;
  path: string;
  kind: "gettysburg" | "town";
  look?: "gettysburg" | "adobe" | "clapboard" | "brick" | "mixed";
  start: { x: number; z: number; heading: number; pitch: number };
  places: [string, Place[]][];
  bbox: [number, number, number, number];
}

export const GETTYSBURG: Destination = {
  id: "gettysburg",
  name: "Gettysburg",
  region: "Gettysburg, Pennsylvania",
  lat: 39.8309,
  lon: -77.2311,
  tz: "America/New_York",
  path: "data/",
  kind: "gettysburg",
  look: "gettysburg",
  start: { x: -18.5, z: 29, heading: 36, pitch: 4 },
  places: PLACES,
  bbox: [-77.26354, 39.78114, -77.20969, 39.85493],
};
