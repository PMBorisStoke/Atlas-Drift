import type { Quality } from "./data";
import { defaultQuality } from "./data";
import type { TimeMode } from "./solar";

const KEY = "atlas-drift-v2";

export interface SaveState {
  muted: boolean;
  time: TimeMode;
  quality: Quality;
}

const fallback = (): SaveState => ({
  muted: false,
  time: "live",
  quality: defaultQuality(),
});

export function loadSave(): SaveState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback();
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const next = { ...fallback(), ...parsed };
    if (next.time !== "live" && next.time !== "sunrise" && next.time !== "golden" && next.time !== "midday" && next.time !== "twilight" && next.time !== "night") {
      next.time = "live";
    }
    return next;
  } catch {
    return fallback();
  }
}

export function writeSave(state: SaveState): void {
  localStorage.setItem(KEY, JSON.stringify(state));
}
