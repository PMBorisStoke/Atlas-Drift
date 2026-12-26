import type { Finish, V2, V3 } from "../render/mesh";
import type { Band, Look, WallPen } from "./facade";
import type { Part } from "./buildings";

export interface WallInfo { part: Part; len: number; front: boolean; normal: V3; base: number; top: number; i: number; mid: V2 }

/** A building whose fronts are drawn from photographs instead of the general rules. */
export interface Hero {
  look?: Partial<Look>;
  roof?: Finish;
  parapet?: number;
  bands?: (w: WallInfo) => Band[] | undefined;
  extra?: (pen: WallPen, w: WallInfo, near: boolean) => void;
}

/** Keyed by OpenStreetMap way. */
export const HEROES: Record<string, Hero> = {};
