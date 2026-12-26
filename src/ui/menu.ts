import type { Quality } from "../render/view";

export interface Place { id: string; name: string; note: string; x: number; z: number; heading: number; pitch: number }

export interface Settings { hour: number | null; quality: Quality; sound: boolean }

const KEY = "atlas-drift-v3";

export function loadSettings(fallback: Quality): Settings {
  const base: Settings = { hour: null, quality: fallback, sound: true };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return base;
  }
}

function save(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private browsing: settings just do not persist */ }
}

/** Everything that is not the world lives behind this one button. */
export class Menu {
  open = false;
  onToggle: (open: boolean) => void = () => {};
  onPlace: (p: Place) => void = () => {};
  onChange: (s: Settings) => void = () => {};
  private button: HTMLButtonElement;
  private panel: HTMLElement;
  private clock: HTMLElement;

  constructor(hud: HTMLElement, places: Place[], private settings: Settings) {
    this.button = document.createElement("button");
    this.button.className = "burger";
    this.button.type = "button";
    this.button.setAttribute("aria-label", "Menu");
    this.button.setAttribute("aria-expanded", "false");
    this.button.setAttribute("aria-controls", "menu");
    this.button.innerHTML = "<i></i><i></i><i></i>";

    this.panel = document.createElement("aside");
    this.panel.id = "menu";
    this.panel.className = "menu";
    this.panel.inert = true;
    this.panel.innerHTML = `
      <h2>Gettysburg</h2>
      <nav aria-label="Places">${places.map((p) => `<button type="button" data-place="${p.id}"><b>${p.name}</b><span>${p.note}</span></button>`).join("")}</nav>
      <h3 id="tod">Time of day</h3>
      <p class="clock" aria-live="polite"></p>
      <label class="check"><input type="checkbox" id="live"> Follow the real time in Gettysburg</label>
      <input type="range" id="hour" min="0" max="24" step="0.25" aria-labelledby="tod">
      <h3>Picture</h3>
      <div class="seg" role="radiogroup" aria-label="Picture quality">
        ${(["light", "standard", "high"] as const).map((q) => `<label><input type="radio" name="q" value="${q}"><span>${{ light: "Smoother", standard: "Balanced", high: "Sharpest" }[q]}</span></label>`).join("")}
      </div>
      <label class="check"><input type="checkbox" id="sound"> Sound</label>
      <details><summary>Where this comes from</summary>
        <p>Shapes and heights: USGS 3D Elevation Program lidar. Streets and footprints: © OpenStreetMap contributors (ODbL), Overture Maps. Surface scans: Poly Haven (CC0). <span id="credits"></span></p>
      </details>`;
    this.clock = this.panel.querySelector(".clock")!;
    hud.append(this.panel, this.button);

    this.button.addEventListener("click", () => this.toggle(!this.open));
    addEventListener("keydown", (e) => { if (e.key === "Escape") this.toggle(!this.open); });
    this.panel.querySelectorAll<HTMLButtonElement>("[data-place]").forEach((b) =>
      b.addEventListener("click", () => {
        this.toggle(false);
        this.onPlace(places.find((p) => p.id === b.dataset.place)!);
      }));
    const live = this.panel.querySelector<HTMLInputElement>("#live")!;
    const hour = this.panel.querySelector<HTMLInputElement>("#hour")!;
    const sound = this.panel.querySelector<HTMLInputElement>("#sound")!;
    live.checked = settings.hour === null;
    hour.value = String(settings.hour ?? 14);
    sound.checked = settings.sound;
    const changed = () => { save(this.settings); this.onChange(this.settings); };
    live.addEventListener("change", () => { this.settings.hour = live.checked ? null : Number(hour.value); changed(); });
    hour.addEventListener("input", () => { live.checked = false; this.settings.hour = Number(hour.value); changed(); });
    sound.addEventListener("change", () => { this.settings.sound = sound.checked; changed(); });
    this.panel.querySelectorAll<HTMLInputElement>("[name=q]").forEach((r) => {
      r.checked = r.value === settings.quality;
      r.addEventListener("change", () => { this.settings.quality = r.value as Quality; changed(); });
    });
  }

  toggle(open: boolean): void {
    if (open === this.open) return;
    this.open = open;
    document.body.classList.toggle("menu-open", open);
    this.button.setAttribute("aria-expanded", String(open));
    this.button.setAttribute("aria-label", open ? "Close menu" : "Menu");
    this.panel.inert = !open;
    this.onToggle(open);
  }

  setClock(text: string, hour: number, live: boolean): void {
    this.clock.textContent = live ? `${text} in Gettysburg now` : text;
    if (live) this.panel.querySelector<HTMLInputElement>("#hour")!.value = String(hour);
  }
}
