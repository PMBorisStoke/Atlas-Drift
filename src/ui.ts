import { DESTINATIONS, TIMES, type Destination, type Quality, type TimeOfDay } from "./data";
import type { SearchHit } from "./search";
import type { TimeMode } from "./solar";
import type { SaveState } from "./storage";

export interface HudModel {
  place: string;
  time: TimeMode;
  timeLabel: string;
  menuOpen: boolean;
}

export class GameUI {
  readonly root: HTMLElement;
  onSearch: (q: string) => void = () => {};
  onPickHit: (hit: SearchHit) => void = () => {};
  onFly: (dest: Destination) => void = () => {};
  onTime: (time: TimeMode) => void = () => {};
  onQuality: (quality: Quality) => void = () => {};
  onMenu: (open: boolean) => void = () => {};

  stick = { x: 0, y: 0, sprint: false };
  menuOpen = false;

  constructor(root: HTMLElement) {
    this.root = root;
    this.root.innerHTML = template();
    this.bind();
  }

  setHits(hits: SearchHit[]): void {
    const box = this.root.querySelector("#hits")!;
    box.innerHTML = "";
    for (const hit of hits) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hit";
      btn.innerHTML = `<strong></strong><span></span>`;
      btn.querySelector("strong")!.textContent = hit.name;
      btn.querySelector("span")!.textContent = hit.detail;
      btn.addEventListener("click", () => {
        this.onPickHit(hit);
        this.closeMenu();
      });
      box.appendChild(btn);
    }
  }

  update(model: HudModel, save: SaveState): void {
    const place = this.root.querySelector("#place-name");
    if (place) place.textContent = model.place;
    this.root.querySelectorAll<HTMLButtonElement>("[data-time]").forEach((btn) => {
      btn.classList.toggle("on", btn.dataset.time === model.time);
    });
    const live = this.root.querySelector("#live-label");
    if (live) live.textContent = model.time === "live" ? model.timeLabel : "Override";
    (this.root.querySelector("#quality") as HTMLSelectElement).value = save.quality;
  }

  openMenu(save: SaveState): void {
    this.menuOpen = true;
    this.root.classList.add("menu-open");
    (this.root.querySelector("#drawer") as HTMLElement).hidden = false;
    (this.root.querySelector("#quality") as HTMLSelectElement).value = save.quality;
    this.onMenu(true);
  }

  closeMenu(): void {
    this.menuOpen = false;
    this.root.classList.remove("menu-open");
    (this.root.querySelector("#drawer") as HTMLElement).hidden = true;
    this.onMenu(false);
  }

  private bind(): void {
    const search = this.root.querySelector("#search") as HTMLInputElement;
    let timer = 0;
    search.addEventListener("input", () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => this.onSearch(search.value), 280);
    });
    this.root.querySelector("#menu-btn")!.addEventListener("click", () => {
      if (this.menuOpen) this.closeMenu();
      else this.openMenu(loadSaveSafe());
    });
    this.root.querySelector("#drawer-close")!.addEventListener("click", () => this.closeMenu());
    this.root.querySelector("#drawer-scrim")!.addEventListener("click", () => this.closeMenu());
    this.root.querySelectorAll<HTMLButtonElement>("[data-time]").forEach((btn) => {
      btn.addEventListener("click", () => this.onTime(btn.dataset.time as TimeMode));
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-dest]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const dest = DESTINATIONS.find((d) => d.id === btn.dataset.dest);
        if (dest) {
          this.onFly(dest);
          this.closeMenu();
        }
      });
    });
    this.root.querySelector("#save-settings")!.addEventListener("click", () => {
      const quality = (this.root.querySelector("#quality") as HTMLSelectElement).value as Quality;
      this.onQuality(quality);
    });
    this.bindStick();
  }

  private bindStick(): void {
    const stick = this.root.querySelector("#stick") as HTMLElement;
    const knob = this.root.querySelector("#knob") as HTMLElement;
    const set = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = ((e.clientY - r.top) / r.height) * 2 - 1;
      this.stick.x = Math.max(-1, Math.min(1, x));
      this.stick.y = Math.max(-1, Math.min(1, -y));
      knob.style.transform = `translate(${this.stick.x * 26}px, ${-this.stick.y * 26}px)`;
    };
    const clear = () => {
      this.stick.x = 0;
      this.stick.y = 0;
      knob.style.transform = "translate(0,0)";
    };
    stick.addEventListener("pointerdown", (e) => {
      stick.setPointerCapture(e.pointerId);
      set(e);
    });
    stick.addEventListener("pointermove", (e) => {
      if (stick.hasPointerCapture(e.pointerId)) set(e);
    });
    stick.addEventListener("pointerup", clear);
    stick.addEventListener("pointercancel", clear);

    const sprint = this.root.querySelector("#btn-sprint") as HTMLElement;
    const on = () => {
      this.stick.sprint = true;
      sprint.classList.add("on");
    };
    const off = () => {
      this.stick.sprint = false;
      sprint.classList.remove("on");
    };
    sprint.addEventListener("pointerdown", (e) => {
      sprint.setPointerCapture(e.pointerId);
      on();
    });
    sprint.addEventListener("pointerup", off);
    sprint.addEventListener("pointercancel", off);
  }
}

function loadSaveSafe(): SaveState {
  try {
    const raw = localStorage.getItem("atlas-drift-v2");
    if (!raw) return { muted: false, time: "live", quality: "high" };
    return { muted: false, time: "live", quality: "high", ...JSON.parse(raw) };
  } catch {
    return { muted: false, time: "live", quality: "high" };
  }
}

function template(): string {
  const times: Array<{ id: TimeMode; label: string }> = [
    { id: "live", label: "Live (Local Time)" },
    ...Object.values(TIMES).map((t) => ({ id: t.id as TimeOfDay, label: t.label })),
  ];
  const timeButtons = times.map((t) => `<button type="button" data-time="${t.id}">${t.label}</button>`).join("");
  const places = DESTINATIONS.map(
    (d) => `<button type="button" class="dest" data-dest="${d.id}"><strong>${d.name}</strong><em>${d.region}</em></button>`,
  ).join("");
  return `
    <button type="button" id="menu-btn" class="menu-btn" aria-label="Menu">
      <span class="burger">☰</span>
      <span id="place-name">Gettysburg</span>
    </button>
    <div id="drawer-scrim" class="drawer-scrim"></div>
    <aside id="drawer" class="drawer" hidden>
      <div class="drawer-head">
        <h2>Gettysburg</h2>
        <button type="button" id="drawer-close" aria-label="Close">✕</button>
      </div>
      <label class="field">Search
        <input id="search" type="search" placeholder="Street, monument, place…" autocomplete="off" />
      </label>
      <div id="hits" class="hits"></div>
      <h3>Quick Places</h3>
      <div class="places">${places}</div>
      <h3>Time of Day</h3>
      <p id="live-label" class="live-label">Live · Local Time</p>
      <div class="times">${timeButtons}</div>
      <h3>Settings</h3>
      <label class="field">Graphics
        <select id="quality">
          <option value="ultra">Ultra</option>
          <option value="high">High</option>
          <option value="balanced">Balanced</option>
        </select>
      </label>
      <button type="button" id="save-settings" class="save-settings">Save settings</button>
      <p class="credit">Terrain from AWS elevation tiles. Streets and buildings from OpenStreetMap.</p>
    </aside>
    <div class="touch">
      <div id="stick" class="stick"><div id="knob" class="knob"></div></div>
      <button type="button" id="btn-sprint" class="sprint">Sprint</button>
    </div>
  `;
}
