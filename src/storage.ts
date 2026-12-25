import type { CameraMode, Quality, TimeOfDay, WorldMode } from "./data";
import { defaultQuality } from "./data";

const KEY = "atlas-drift-v1";

export interface SaveState {
  collected: Record<string, string[]>;
  stamps: string[];
  muted: boolean;
  time: TimeOfDay;
  quality: Quality;
  camera: CameraMode;
  googleKey: string;
  world: WorldMode;
  hud: boolean;
}

const fallback = (): SaveState => ({
  collected: {},
  stamps: [],
  muted: false,
  time: "golden",
  quality: defaultQuality(),
  camera: "glider",
  googleKey: "",
  world: "atlas",
  hud: true,
});

export function loadSave(): SaveState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback();
    return { ...fallback(), ...JSON.parse(raw) };
  } catch {
    return fallback();
  }
}

export function writeSave(state: SaveState): void {
  localStorage.setItem(KEY, JSON.stringify(state));
}
