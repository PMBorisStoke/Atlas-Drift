/** Shop-sign lettering and placement. Names stay whole; boards grow or wrap instead of clipping a word. */

export interface ShopSign {
  x: number;
  z: number;
  name: string;
  heading?: number;
  mount?: "wall" | "pole";
  y?: number;
  lines?: string[];
  post?: number;
}

export function shopSignLines(name: string): string[] {
  const text = name.trim().replace(/\s+/g, " ").toUpperCase();
  if (!text) return [];
  const words = text.split(" ");
  if (text.length <= 18 || words.length === 1) return [text];
  let best = [text];
  let bestScore = text.length;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" ");
    const b = words.slice(i).join(" ");
    const score = Math.max(a.length, b.length) + Math.abs(a.length - b.length) * 0.2;
    if (score < bestScore) {
      bestScore = score;
      best = [a, b];
    }
  }
  return best;
}

export function shopSignWidth(lines: string[], max = 6.2): number {
  const longest = Math.max(1, ...lines.map((line) => line.length));
  return Math.min(max, Math.max(1.7, longest * 0.2 + 0.55));
}

export function shopSignText(lines: string[] | undefined, name: string): string {
  return (lines?.length ? lines : shopSignLines(name)).join(" ");
}

/** Storeys for a shopfront. Untagged strip-mall shells under 7 m stay one floor. */
export function retailFloors(levels: number | null | undefined, height: number): number {
  if ((levels ?? 0) >= 2) return Math.max(2, Math.round(levels!));
  if (height >= 7) return Math.max(2, Math.round(height / 3.4));
  return 1;
}

/** Fascia centre above the glass, and below any upper-floor windows. */
export function shopFasciaY(floor: number, eave: number, levels?: number | null): number {
  const height = Math.max(2.4, eave - floor);
  const floors = retailFloors(levels, height);
  const half = floors > 1 ? 0.34 : 0.3;
  const raw = floors <= 1
    ? floor + Math.min(3.42, Math.max(3.05, height - 0.55))
    : floor + Math.min(3.8, height * 0.48) - 0.16;
  return Math.min(raw, eave - half - 0.06);
}

export function shopSignBand(floor: number, eave: number, levels?: number | null): { y0: number; y1: number; mid: number } {
  const mid = shopFasciaY(floor, eave, levels);
  const half = retailFloors(levels, eave - floor) > 1 ? 0.34 : 0.3;
  return { y0: mid - half, y1: Math.min(mid + half, eave - 0.04), mid };
}
