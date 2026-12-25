import "./style.css";
import { DESTINATIONS, defaultQuality, type Destination, type Quality } from "./data";
import { GameAudio } from "./audio";
import { GameView } from "./gameView";
import { InputController } from "./input";
import { searchPlaces, type SearchHit } from "./search";
import { lookForMode, type TimeMode } from "./solar";
import { loadSave, writeSave, type SaveState } from "./storage";
import { GameUI } from "./ui";
import { EYE_HEIGHT, haversine, stepWalk, type WalkState } from "./walk";
import type { TimeLook } from "./data";

const save: SaveState = loadSave();
const audio = new GameAudio();
audio.muted = save.muted;

const viewEl = document.getElementById("view") as HTMLCanvasElement;
const hudEl = document.getElementById("hud")!;
const boot = document.getElementById("boot")!;
const bootFill = document.getElementById("boot-fill")!;
const bootStatus = document.getElementById("boot-status")!;
const bootStart = document.getElementById("boot-start") as HTMLButtonElement;

const params = new URLSearchParams(location.search);
const start = DESTINATIONS.find((d) => d.id === params.get("dest")) ?? DESTINATIONS.find((d) => d.id === "gettysburg") ?? DESTINATIONS[0];

const walk: WalkState = {
  lng: start.lng,
  lat: start.lat,
  alt: EYE_HEIGHT,
  heading: start.heading,
  lookPitch: start.lookPitch,
  speed: 0,
  ground: 0,
};

let timeMode: TimeMode = save.time;
const timeParam = params.get("time");
if (timeParam === "live" || timeParam === "sunrise" || timeParam === "golden" || timeParam === "midday" || timeParam === "twilight" || timeParam === "night") {
  timeMode = timeParam;
}
let quality: Quality = save.quality;
if (!localStorage.getItem("atlas-drift-v2")) save.quality = defaultQuality();
quality = save.quality;
const qualityParam = params.get("quality");
if (qualityParam === "ultra" || qualityParam === "high" || qualityParam === "balanced") quality = qualityParam;

let placeName = start.name;
let look: TimeLook = lookForMode(timeMode, walk.lat, walk.lng);
let lastSolarAt = 0;
let lastSolarLng = walk.lng;
let lastSolarLat = walk.lat;
let last = performance.now();
let started = false;
let loading = false;

const ui = new GameUI(hudEl);
const input = new InputController(viewEl);
const view = new GameView(viewEl);
view.setQuality(quality);
view.applyLook(look);

function persist(): void {
  save.time = timeMode;
  save.quality = quality;
  writeSave(save);
}

function refreshLook(): void {
  look = lookForMode(timeMode, walk.lat, walk.lng);
  lastSolarAt = performance.now();
  lastSolarLng = walk.lng;
  lastSolarLat = walk.lat;
  view.applyLook(look);
}

function maybeRefreshLiveLook(): void {
  if (timeMode !== "live") return;
  const moved = haversine(walk.lng, walk.lat, lastSolarLng, lastSolarLat) > 25000;
  if (moved || performance.now() - lastSolarAt > 60000) refreshLook();
}

async function loadWorld(lng: number, lat: number): Promise<void> {
  loading = true;
  bootStatus.textContent = "Building the 3D world…";
  await view.world.load(lng, lat, quality, (s) => {
    bootStatus.textContent = s;
  });
  const ground = view.world.heightAt(walk.lng, walk.lat);
  walk.ground = ground;
  walk.alt = ground + EYE_HEIGHT;
  view.applyLook(look);
  loading = false;
}

async function teleport(lng: number, lat: number, heading: number, dest?: Destination, name?: string, lookPitch?: number): Promise<void> {
  walk.lng = lng;
  walk.lat = lat;
  walk.heading = heading;
  walk.lookPitch = lookPitch ?? dest?.lookPitch ?? -4;
  walk.speed = 0;
  placeName = name ?? dest?.name ?? "Open ground";
  refreshLook();
  audio.whoosh();
  boot.style.display = "grid";
  bootStart.hidden = true;
  await loadWorld(lng, lat);
  boot.style.display = "none";
}

ui.onSearch = async (q) => {
  try {
    ui.setHits(await searchPlaces(q));
  } catch {
    ui.setHits([]);
  }
};
ui.onPickHit = (hit: SearchHit) => {
  ui.setHits([]);
  void teleport(hit.lng, hit.lat, walk.heading, undefined, hit.name);
};
ui.onFly = (dest) => {
  void teleport(dest.lng, dest.lat, dest.heading, dest, dest.name, dest.lookPitch);
};
ui.onTime = (time) => {
  timeMode = time;
  persist();
  refreshLook();
};
ui.onQuality = (q) => {
  quality = q;
  view.setQuality(q);
  persist();
  void loadWorld(walk.lng, walk.lat);
};
ui.onMenu = (open) => {
  input.menuOpen = open;
};

window.addEventListener("resize", () => view.resize());

function tick(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  if (started && !loading) {
    const sample = input.sample();
    sample.forward = Math.max(-1, Math.min(1, sample.forward + ui.stick.y));
    sample.strafe = Math.max(-1, Math.min(1, sample.strafe + ui.stick.x));
    sample.sprint = sample.sprint || ui.stick.sprint;

    const prevLng = walk.lng;
    const prevLat = walk.lat;
    const ground = view.world.heightAt(walk.lng, walk.lat);
    stepWalk(walk, sample, dt, ground);
    if (view.world.blocked(walk.lng, walk.lat)) {
      walk.lng = prevLng;
      walk.lat = prevLat;
      walk.speed = 0;
    }
    maybeRefreshLiveLook();

    const dist = haversine(walk.lng, walk.lat, view.world.loadedLng, view.world.loadedLat);
    if (dist > 520) void loadWorld(walk.lng, walk.lat);

    view.setPose(walk);
    view.update(t);
    view.render();

    ui.update(
      {
        place: placeName,
        time: timeMode,
        timeLabel: look.label,
        menuOpen: ui.menuOpen,
      },
      save,
    );
  }

  requestAnimationFrame(tick);
}

bootStart.addEventListener("click", () => {
  audio.unlock();
  started = true;
  boot.style.display = "none";
  refreshLook();
});

requestAnimationFrame(tick);

void (async () => {
  try {
    bootFill.style.width = "28%";
    await loadWorld(start.lng, start.lat);
    bootFill.style.width = "100%";
    bootStatus.textContent = "Ready when you are.";
    bootStart.hidden = false;
  } catch (err) {
    console.error(err);
    bootStatus.textContent = err instanceof Error ? err.message : "The world could not be built.";
  }
})();

const bootTimer = window.setInterval(() => {
  const w = parseFloat(bootFill.style.width) || 8;
  if (w < 92) bootFill.style.width = `${Math.min(92, w + 6)}%`;
  else window.clearInterval(bootTimer);
}, 280);

