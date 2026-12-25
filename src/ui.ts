import { DESTINATIONS, TIMES, type CameraMode, type Destination, type Quality, type TimeOfDay, type WorldMode } from "./data";
import type { SearchHit } from "./search";
import type { SaveState } from "./storage";

export interface HudModel {
  alt: number;
  speed: number;
  heading: number;
  place: string;
  collected: number;
  total: number;
  stamps: number;
  camera: CameraMode;
  time: TimeOfDay;
  world: WorldMode;
  muted: boolean;
  photo: boolean;
  hud: boolean;
  fact: string;
  googleNote: string;
}

export class GameUI {
  readonly root: HTMLElement;
  onSearch: (q: string) => void = () => {};
  onPickHit: (hit: SearchHit) => void = () => {};
  onFly: (dest: Destination) => void = () => {};
  onCamera: (mode: CameraMode) => void = () => {};
  onTime: (time: TimeOfDay) => void = () => {};
  onQuality: (quality: Quality) => void = () => {};
  onPhoto: () => void = () => {};
  onMute: () => void = () => {};
  onHud: () => void = () => {};
  onSettings: () => void = () => {};
  onSaveKey: (key: string) => void = () => {};
  onWorld: (mode: WorldMode) => void = () => {};
  onLookLock: () => void = () => {};
  onEnableGoogle: () => void = () => {};

  private stampKey = "";

  constructor(root: HTMLElement) {
    this.root = root;
    this.root.innerHTML = template();
    this.bind();
    this.renderPassport(loadSaveSafe());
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
      btn.addEventListener("click", () => this.onPickHit(hit));
      box.appendChild(btn);
    }
  }

  setCompass(heading: number, marks: Array<{ bearing: number; label: string }>): void {
    const tape = this.root.querySelector("#compass-tape") as HTMLElement;
    tape.style.transform = `translateX(${-heading * 4}px)`;
    const marksEl = this.root.querySelector("#compass-marks")!;
    marksEl.innerHTML = "";
    for (const mark of marks) {
      let delta = ((mark.bearing - heading + 540) % 360) - 180;
      const el = document.createElement("div");
      el.className = "beacon-mark";
      el.style.left = `${50 + delta * 0.42}%`;
      el.textContent = mark.label;
      marksEl.appendChild(el);
    }
  }

  update(model: HudModel, save: SaveState): void {
    this.root.classList.toggle("photo", model.photo);
    this.root.classList.toggle("hud-off", !model.hud || model.photo);
    setText("#stat-alt", `${Math.round(model.alt)} m`);
    setText("#stat-speed", `${Math.round(model.speed * 3.6)} km/h`);
    setText("#stat-hdg", `${Math.round(model.heading).toString().padStart(3, "0")}°`);
    setText("#stat-place", model.place);
    setText("#stat-beacons", `${model.collected}/${model.total}`);
    setText("#stat-stamps", `${model.stamps}/${DESTINATIONS.length}`);
    const fact = this.root.querySelector("#fact") as HTMLElement;
    fact.hidden = !model.fact;
    fact.textContent = model.fact;
    const note = this.root.querySelector("#google-attr") as HTMLElement;
    note.hidden = model.world !== "google";
    note.textContent = model.googleNote || "Google Photorealistic 3D Tiles";
    this.root.querySelectorAll<HTMLButtonElement>("[data-camera]").forEach((btn) => {
      btn.classList.toggle("on", btn.dataset.camera === model.camera);
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-time]").forEach((btn) => {
      btn.classList.toggle("on", btn.dataset.time === model.time);
    });
    const mute = this.root.querySelector("#btn-mute")!;
    mute.textContent = model.muted ? "Unmute" : "Mute";
    const stampKey = save.stamps.join("|");
    if (stampKey !== this.stampKey) {
      this.stampKey = stampKey;
      this.renderPassport(save);
    }
  }

  openSettings(save: SaveState): void {
    const modal = this.root.querySelector("#settings") as HTMLElement;
    modal.hidden = false;
    (this.root.querySelector("#google-key") as HTMLInputElement).value = save.googleKey;
    (this.root.querySelector("#quality") as HTMLSelectElement).value = save.quality;
    (this.root.querySelector("#world-mode") as HTMLSelectElement).value = save.world;
  }

  closeSettings(): void {
    (this.root.querySelector("#settings") as HTMLElement).hidden = true;
  }

  private renderPassport(save: SaveState): void {
    const list = this.root.querySelector("#passport-list")!;
    list.innerHTML = "";
    for (const dest of DESTINATIONS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dest";
      const stamped = save.stamps.includes(dest.id);
      btn.innerHTML = `<span class="stamp">${stamped ? "STAMPED" : "OPEN"}</span><strong></strong><em></em>`;
      btn.querySelector("strong")!.textContent = dest.name;
      btn.querySelector("em")!.textContent = dest.region;
      btn.addEventListener("click", () => this.onFly(dest));
      list.appendChild(btn);
    }
  }

  private bind(): void {
    const search = this.root.querySelector("#search") as HTMLInputElement;
    let timer = 0;
    search.addEventListener("input", () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => this.onSearch(search.value), 280);
    });
    this.root.querySelector("#btn-photo")!.addEventListener("click", () => this.onPhoto());
    this.root.querySelector("#btn-mute")!.addEventListener("click", () => this.onMute());
    this.root.querySelector("#btn-hud")!.addEventListener("click", () => this.onHud());
    this.root.querySelector("#btn-settings")!.addEventListener("click", () => this.onSettings());
    this.root.querySelector("#btn-look")!.addEventListener("click", () => this.onLookLock());
    this.root.querySelector("#enable-google")!.addEventListener("click", () => this.onEnableGoogle());
    this.root.querySelector("#settings-close")!.addEventListener("click", () => this.closeSettings());
    this.root.querySelector("#save-settings")!.addEventListener("click", () => {
      const key = (this.root.querySelector("#google-key") as HTMLInputElement).value.trim();
      const quality = (this.root.querySelector("#quality") as HTMLSelectElement).value as Quality;
      const world = (this.root.querySelector("#world-mode") as HTMLSelectElement).value as WorldMode;
      this.onQuality(quality);
      this.onSaveKey(key);
      this.onWorld(world);
      this.closeSettings();
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-camera]").forEach((btn) => {
      btn.addEventListener("click", () => this.onCamera(btn.dataset.camera as CameraMode));
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-time]").forEach((btn) => {
      btn.addEventListener("click", () => this.onTime(btn.dataset.time as TimeOfDay));
    });
    this.bindStick();
  }

  stick = { x: 0, y: 0, climb: 0, boost: false };

  private bindStick(): void {
    const stick = this.root.querySelector("#stick") as HTMLElement;
    const knob = this.root.querySelector("#knob") as HTMLElement;
    const set = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = ((e.clientY - r.top) / r.height) * 2 - 1;
      this.stick.x = Math.max(-1, Math.min(1, x));
      this.stick.y = Math.max(-1, Math.min(1, -y));
      knob.style.transform = `translate(${this.stick.x * 28}px, ${-this.stick.y * 28}px)`;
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

    const hold = (id: string, on: () => void, off: () => void) => {
      const el = this.root.querySelector(id)!;
      el.addEventListener("pointerdown", (e) => {
        (el as HTMLElement).setPointerCapture((e as PointerEvent).pointerId);
        on();
      });
      el.addEventListener("pointerup", off);
      el.addEventListener("pointercancel", off);
    };
    hold("#btn-up", () => (this.stick.climb = 1), () => (this.stick.climb = 0));
    hold("#btn-down", () => (this.stick.climb = -1), () => (this.stick.climb = 0));
    hold("#btn-boost", () => (this.stick.boost = true), () => (this.stick.boost = false));
  }
}

function loadSaveSafe(): SaveState {
  try {
    const raw = localStorage.getItem("atlas-drift-v1");
    if (!raw) return { collected: {}, stamps: [], muted: false, time: "golden", quality: "high", camera: "glider", googleKey: "", world: "atlas", hud: true };
    return { collected: {}, stamps: [], muted: false, time: "golden", quality: "high", camera: "glider", googleKey: "", world: "atlas", hud: true, ...JSON.parse(raw) };
  } catch {
    return { collected: {}, stamps: [], muted: false, time: "golden", quality: "high", camera: "glider", googleKey: "", world: "atlas", hud: true };
  }
}

function setText(sel: string, value: string): void {
  const el = document.querySelector(sel);
  if (el) el.textContent = value;
}

function template(): string {
  const times = Object.values(TIMES)
    .map((t) => `<button type="button" data-time="${t.id}">${t.label}</button>`)
    .join("");
  return `
    <div class="compass">
      <div class="compass-window">
        <div id="compass-tape" class="compass-tape">${compassTape()}</div>
        <div id="compass-marks" class="compass-marks"></div>
        <div class="compass-needle"></div>
      </div>
    </div>
    <header class="topbar">
      <div class="brand">
        <span>Atlas Drift</span>
        <small id="stat-place">Golden Gate</small>
      </div>
      <div class="search-wrap">
        <input id="search" type="search" placeholder="Search any place on Earth" autocomplete="off" />
        <div id="hits" class="hits"></div>
      </div>
      <div class="top-actions">
        <button type="button" id="btn-look">Look</button>
        <button type="button" id="btn-photo">Photo</button>
        <button type="button" id="btn-hud">HUD</button>
        <button type="button" id="btn-mute">Mute</button>
        <button type="button" id="btn-settings">Settings</button>
      </div>
    </header>
    <aside class="passport panel">
      <div class="panel-head">
        <h2>World Passport</h2>
        <span id="stat-stamps">0/${DESTINATIONS.length}</span>
      </div>
      <div id="passport-list" class="passport-list"></div>
    </aside>
    <div class="stats panel">
      <div><small>ALT</small><strong id="stat-alt">0 m</strong></div>
      <div><small>SPD</small><strong id="stat-speed">0 km/h</strong></div>
      <div><small>HDG</small><strong id="stat-hdg">000°</strong></div>
      <div><small>RINGS</small><strong id="stat-beacons">0/4</strong></div>
    </div>
    <div class="modes">
      <button type="button" data-camera="glider">Glider</button>
      <button type="button" data-camera="drone">Drone</button>
      <button type="button" data-camera="orbit">Orbit</button>
      <button type="button" data-camera="hover">Hover</button>
    </div>
    <div class="times">${times}</div>
    <div id="fact" class="fact" hidden></div>
    <div id="google-attr" class="google-attr" hidden></div>
    <div class="touch">
      <div id="stick" class="stick"><div id="knob" class="knob"></div></div>
      <div class="touch-btns">
        <button type="button" id="btn-up">Climb</button>
        <button type="button" id="btn-boost">Boost</button>
        <button type="button" id="btn-down">Dive</button>
      </div>
    </div>
    <p class="hint">WASD fly · E/Space climb · Q/Shift dive · F boost · drag to look · H hide HUD</p>
    <div id="settings" class="modal" hidden>
      <div class="modal-card">
        <h2>Settings</h2>
        <label>Graphics
          <select id="quality">
            <option value="ultra">Ultra</option>
            <option value="high">High</option>
            <option value="balanced">Balanced</option>
          </select>
        </label>
        <label>World
          <select id="world-mode">
            <option value="atlas">Satellite, terrain, and city buildings</option>
            <option value="google">Google Photorealistic 3D — real houses, roofs, and streets</option>
          </select>
        </label>
        <label>Google Maps Platform API key
          <input id="google-key" type="password" placeholder="Paste a key to unlock real 3D places" />
        </label>
        <button type="button" id="enable-google" class="enable-google">Use photorealistic 3D now</button>
        <p class="note">The default world is a full 3D flight over satellite imagery, elevation, and city buildings, with no key required. Paste a Google Maps Platform key and choose Use photorealistic 3D now to replace generic building boxes with Google Photorealistic 3D Tiles: real houses, roofs, trees, and neighborhoods. Enable the Map Tiles API on that key.</p>
        <p class="note">Ultra adds stronger bloom, SMAA, and denser clouds. High keeps the cinematic grade with lighter anti-aliasing. Balanced keeps the color grade and atmosphere on phones and slower GPUs.</p>
        <div class="modal-actions">
          <button type="button" id="settings-close">Close</button>
          <button type="button" id="save-settings">Save</button>
        </div>
      </div>
    </div>
  `;
}

function compassTape(): string {
  const labels = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  let html = "";
  for (let i = 0; i < 3; i++) {
    for (let d = 0; d < 360; d += 15) {
      const label = d % 45 === 0 ? labels[d / 45] : `${d}`;
      html += `<span style="left:${(i * 360 + d) * 4}px">${label}</span>`;
    }
  }
  return html;
}
