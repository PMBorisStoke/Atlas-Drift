import "./style.css";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { DESTINATIONS, TIMES, defaultQuality, type CameraMode, type Destination, type Quality, type TimeOfDay, type WorldMode } from "./data";
import { GameAudio } from "./audio";
import { cameraPose, haversine, bearingTo, lerp, stepFlight, type FlightState } from "./flight";
import { InputController } from "./input";
import { atlasStyle, nightWindowImage } from "./mapStyle";
import { PostPipeline } from "./postfx";
import { AtlasScene } from "./scene3d";
import { searchPlaces, type SearchHit } from "./search";
import { loadSave, writeSave, type SaveState } from "./storage";
import { GameUI } from "./ui";
import type { GoogleWorld } from "./googleWorld";

const save: SaveState = loadSave();
const audio = new GameAudio();
audio.muted = save.muted;

const mapEl = document.getElementById("map")!;
const viewEl = document.getElementById("view") as HTMLCanvasElement;
const googleCanvas = document.getElementById("google-canvas") as HTMLCanvasElement;
const hudEl = document.getElementById("hud")!;
const boot = document.getElementById("boot")!;
const bootFill = document.getElementById("boot-fill")!;
const bootStatus = document.getElementById("boot-status")!;
const bootStart = document.getElementById("boot-start") as HTMLButtonElement;

const params = new URLSearchParams(location.search);
const start = DESTINATIONS.find((d) => d.id === params.get("dest")) ?? DESTINATIONS.find((d) => d.id === "gettysburg") ?? DESTINATIONS[0];
const flight: FlightState = {
  lng: start.lng,
  lat: start.lat,
  alt: start.alt,
  heading: start.heading,
  pitch: -6,
  roll: 0,
  speed: 40,
  yawRate: 0,
  lookYaw: 0,
  lookPitch: start.lookPitch,
  orbit: start.heading,
};

let cameraMode: CameraMode = save.camera;
let timeOfDay: TimeOfDay = save.time;
const timeParam = params.get("time");
if (timeParam === "sunrise" || timeParam === "golden" || timeParam === "midday" || timeParam === "twilight" || timeParam === "night") {
  timeOfDay = timeParam;
}
let quality: Quality = save.quality;
let worldMode: WorldMode = save.world === "google" && save.googleKey ? "google" : "atlas";
let hudOn = save.hud;
let photo = false;
let currentDest: Destination | null = start;
let placeName = start.name;
let fact = "";
let factUntil = 0;
let lookPitchRest = start.lookPitch;
let flyingTo: {
  dest?: Destination;
  fromLng: number;
  fromLat: number;
  fromAlt: number;
  lng: number;
  lat: number;
  alt: number;
  heading: number;
  startedAt: number;
} | null = null;
let last = performance.now();
let started = false;

const ui = new GameUI(hudEl);
const input = new InputController(viewEl);
if (!localStorage.getItem("atlas-drift-v1")) save.quality = defaultQuality();
quality = save.quality;
const qualityParam = params.get("quality");
if (qualityParam === "ultra" || qualityParam === "high" || qualityParam === "balanced") quality = qualityParam;

function mapPixelRatio(q: Quality): number {
  if (q === "ultra") return Math.min(devicePixelRatio, 2);
  if (q === "high") return Math.min(devicePixelRatio, 1.5);
  return 1;
}

const scene = new AtlasScene();
scene.setQuality(quality);
scene.setLook(TIMES[timeOfDay]);

const map = new maplibregl.Map({
  container: mapEl,
  style: atlasStyle(timeOfDay),
  center: [flight.lng, flight.lat],
  zoom: 14,
  pitch: 70,
  maxPitch: 85,
  interactive: false,
  attributionControl: { compact: true },
  canvasContextAttributes: { antialias: true, preserveDrawingBuffer: true },
  fadeDuration: 180,
  centerClampedToGround: false,
  pixelRatio: mapPixelRatio(quality),
});

map.on("styleimagemissing", (event) => {
  if (event.id === "night-windows" && !map.hasImage("night-windows")) {
    map.addImage("night-windows", nightWindowImage(), { pixelRatio: 2 });
  }
});

const post = new PostPipeline(viewEl, map.getCanvas());
post.setQuality(quality);
post.resize();

let google: GoogleWorld | null = null;

async function getGoogle(): Promise<GoogleWorld> {
  if (!google) {
    const mod = await import("./googleWorld");
    google = new mod.GoogleWorld(googleCanvas);
    google.resize();
  }
  return google;
}

function persist(): void {
  save.camera = cameraMode;
  save.time = timeOfDay;
  save.quality = quality;
  save.world = worldMode;
  save.muted = audio.muted;
  save.hud = hudOn;
  writeSave(save);
}

function collectedSet(destId: string): Set<string> {
  return new Set(save.collected[destId] ?? []);
}

function refreshBeacons(): void {
  const dest = currentDest;
  if (!dest) {
    scene.setBeacons([], new Set());
    return;
  }
  scene.setBeacons(dest.beacons, collectedSet(dest.id));
}

function applyTime(next: TimeOfDay): void {
  timeOfDay = next;
  if (worldMode === "atlas") {
    map.setStyle(atlasStyle(next));
    map.once("style.load", () => {
      if (!map.hasImage("night-windows")) map.addImage("night-windows", nightWindowImage(), { pixelRatio: 2 });
      map.addLayer(scene.layer);
      map.setTerrain({ source: "terrain", exaggeration: 1.18 });
      scene.setLook(TIMES[next]);
      refreshBeacons();
    });
  }
  persist();
}

function flyTo(lng: number, lat: number, alt: number, heading: number, dest?: Destination, name?: string): void {
  flyingTo = {
    dest,
    fromLng: flight.lng,
    fromLat: flight.lat,
    fromAlt: flight.alt,
    lng,
    lat,
    alt,
    heading,
    startedAt: performance.now(),
  };
  currentDest = dest ?? nearestDest(lng, lat);
  lookPitchRest = dest?.lookPitch ?? -6;
  flight.lookPitch = lookPitchRest;
  placeName = name ?? dest?.name ?? "Open flight";
  refreshBeacons();
  audio.whoosh();
}

function lerpLng(a: number, b: number, t: number): number {
  let delta = b - a;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return ((((a + delta * t) + 180) % 360) + 360) % 360 - 180;
}

function nearestDest(lng: number, lat: number): Destination | null {
  let best: Destination | null = null;
  let bestD = 18000;
  for (const dest of DESTINATIONS) {
    const d = haversine(lng, lat, dest.lng, dest.lat);
    if (d < bestD) {
      best = dest;
      bestD = d;
    }
  }
  return best;
}

function terrainAt(lng: number, lat: number): number {
  return map.queryTerrainElevation([lng, lat]) ?? 0;
}

function collectNearby(): void {
  const dest = currentDest;
  if (!dest) return;
  const have = collectedSet(dest.id);
  for (const beacon of dest.beacons) {
    if (have.has(beacon.id)) continue;
    const dist = haversine(flight.lng, flight.lat, beacon.lng, beacon.lat);
    const dAlt = Math.abs(flight.alt - beacon.alt);
    if (dist < 90 && dAlt < 140) {
      have.add(beacon.id);
      save.collected[dest.id] = [...have];
      fact = `${beacon.name} — ${beacon.fact}`;
      factUntil = performance.now() + 7000;
      scene.burst(beacon.lng, beacon.lat, beacon.alt + 10);
      audio.chime();
      if (have.size >= dest.beacons.length && !save.stamps.includes(dest.id)) {
        save.stamps.push(dest.id);
        fact = `Passport stamp earned: ${dest.name}. ${dest.blurb}`;
      }
      persist();
      refreshBeacons();
    }
  }
}

async function enableGoogle(key: string): Promise<void> {
  bootStatus.textContent = "Loading Google Photorealistic 3D Tiles…";
  const world = await getGoogle();
  googleCanvas.hidden = false;
  await world.enable(key);
  worldMode = "google";
  post.setSource(world.canvas);
  mapEl.style.visibility = "hidden";
}

function enableAtlas(): void {
  google?.disable();
  googleCanvas.hidden = true;
  worldMode = "atlas";
  post.setSource(map.getCanvas());
  mapEl.style.visibility = "visible";
}

ui.onSearch = async (q) => {
  try {
    ui.setHits(await searchPlaces(q));
  } catch {
    ui.setHits([]);
  }
};
ui.onPickHit = (hit: SearchHit) => {
  flyTo(hit.lng, hit.lat, 420, flight.heading, nearestDest(hit.lng, hit.lat) ?? undefined, hit.name);
  ui.setHits([]);
};
ui.onFly = (dest) => flyTo(dest.lng, dest.lat, dest.alt, dest.heading, dest);
ui.onCamera = (mode) => {
  cameraMode = mode;
  persist();
};
ui.onTime = (time) => applyTime(time);
ui.onQuality = (q) => {
  quality = q;
  scene.setQuality(q);
  scene.setLook(TIMES[timeOfDay]);
  post.setQuality(q);
  map.setPixelRatio(mapPixelRatio(q));
  map.resize();
  persist();
};
ui.onPhoto = () => {
  photo = !photo;
  if (!photo) return;
  requestAnimationFrame(() => {
    const raw = post.snapshot();
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      ctx.fillStyle = "rgba(8,10,14,0.45)";
      ctx.fillRect(0, c.height - 92, c.width, 92);
      ctx.fillStyle = "#f4efe4";
      ctx.font = "28px Fraunces, serif";
      ctx.fillText(placeName, 28, c.height - 48);
      ctx.font = "16px Outfit, sans-serif";
      ctx.fillText(`${flight.lat.toFixed(4)}°, ${flight.lng.toFixed(4)}°`, 28, c.height - 22);
      const a = document.createElement("a");
      a.href = c.toDataURL("image/png");
      a.download = `atlas-drift-${placeName.replace(/\s+/g, "-").toLowerCase()}.png`;
      a.click();
      photo = false;
    };
    img.src = raw;
  });
};
ui.onMute = () => {
  audio.muted = !audio.muted;
  persist();
};
ui.onHud = () => {
  hudOn = !hudOn;
  persist();
};
ui.onSettings = () => ui.openSettings(save);
ui.onLookLock = () => input.requestLookLock();
ui.onSaveKey = (key) => {
  save.googleKey = key;
  persist();
};
ui.onEnableGoogle = () => {
  const key = (document.getElementById("google-key") as HTMLInputElement | null)?.value.trim() ?? "";
  if (!key) {
    fact = "Paste a Google Maps Platform key first. It unlocks photorealistic 3D houses, roofs, trees, and streets.";
    factUntil = performance.now() + 6000;
    return;
  }
  save.googleKey = key;
  persist();
  ui.closeSettings();
  void ui.onWorld("google");
};
ui.onWorld = async (mode) => {
  try {
    if (mode === "google") {
      if (!save.googleKey) {
        fact = "Add a Google Maps Platform key in Settings to fly through real photorealistic houses and streets.";
        factUntil = performance.now() + 6000;
        enableAtlas();
        return;
      }
      await enableGoogle(save.googleKey);
    } else {
      enableAtlas();
    }
    persist();
  } catch (err) {
    enableAtlas();
    fact = err instanceof Error ? err.message : "Google 3D Tiles could not start.";
    factUntil = performance.now() + 7000;
  }
};

window.addEventListener("keydown", (e) => {
  if (e.code === "KeyH") {
    hudOn = !hudOn;
    persist();
  }
});
window.addEventListener("resize", () => {
  map.resize();
  post.resize();
  google?.resize();
});

function tick(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  if (started) {
    const sample = input.sample();
    sample.yaw += ui.stick.x;
    sample.throttle = ui.stick.y !== 0 ? ui.stick.y : sample.throttle;
    sample.climb += ui.stick.climb;
    sample.boost = sample.boost || ui.stick.boost;

    if (flyingTo) {
      const k = Math.min(1, (now - flyingTo.startedAt) / 1800);
      const e = k * k * (3 - 2 * k);
      flight.lng = lerpLng(flyingTo.fromLng, flyingTo.lng, e);
      flight.lat = lerp(flyingTo.fromLat, flyingTo.lat, e);
      flight.alt = lerp(flyingTo.fromAlt, flyingTo.alt, e) + Math.sin(e * Math.PI) * 520;
      flight.heading = flyingTo.heading;
      if (k >= 1) {
        flight.lng = flyingTo.lng;
        flight.lat = flyingTo.lat;
        flight.alt = flyingTo.alt;
        flyingTo = null;
      }
    } else {
      const ground = terrainAt(flight.lng, flight.lat);
      if (flight.alt < ground + 40) flight.alt = ground + 80;
      stepFlight(flight, sample, dt, ground, cameraMode, lookPitchRest);
    }

    collectNearby();
    if (now > factUntil) fact = "";

    const pose = cameraPose(flight, cameraMode);
    if (worldMode === "atlas") {
      try {
        const cam = map.calculateCameraOptionsFromTo(
          new maplibregl.LngLat(pose.camLng, pose.camLat),
          pose.camAlt,
          new maplibregl.LngLat(pose.lookLng, pose.lookLat),
          pose.lookAlt,
        );
        map.jumpTo(cam);
      } catch {
        map.jumpTo({ center: [flight.lng, flight.lat], zoom: 14.2, pitch: 72, bearing: flight.heading });
      }
      scene.update(flight, cameraMode, sample.boost, t, { lng: flight.lng, lat: flight.lat }, (lng, lat) => terrainAt(lng, lat));
    } else {
      google?.update(flight, cameraMode, TIMES[timeOfDay].sky);
    }

    post.applyLook(TIMES[timeOfDay], flight.heading, 72);
    post.render(t);

    const dest = currentDest;
    const marks = dest
      ? dest.beacons
          .filter((b) => !collectedSet(dest.id).has(b.id))
          .map((b) => ({ bearing: bearingTo(flight.lng, flight.lat, b.lng, b.lat), label: b.name.split(" ")[0] }))
      : [];
    ui.setCompass(flight.heading, marks);
    ui.update(
      {
        alt: flight.alt,
        speed: flight.speed,
        heading: flight.heading,
        place: placeName,
        collected: dest ? collectedSet(dest.id).size : 0,
        total: dest ? dest.beacons.length : 0,
        stamps: save.stamps.length,
        camera: cameraMode,
        time: timeOfDay,
        world: worldMode,
        muted: audio.muted,
        photo,
        hud: hudOn,
        fact,
        googleNote: worldMode === "google" ? google?.attributions() ?? "" : "",
      },
      save,
    );
  }

  requestAnimationFrame(tick);
}

map.on("load", () => {
  if (!map.hasImage("night-windows")) map.addImage("night-windows", nightWindowImage(), { pixelRatio: 2 });
  map.addLayer(scene.layer);
  map.setTerrain({ source: "terrain", exaggeration: 1.18 });
  scene.setLook(TIMES[timeOfDay]);
  refreshBeacons();
  bootFill.style.width = "100%";
  bootStatus.textContent = "Ready when you are.";
  bootStart.hidden = false;
});

map.on("error", (e) => {
  console.warn("Map error", e.error);
});

bootStart.addEventListener("click", async () => {
  audio.unlock();
  started = true;
  boot.style.display = "none";
  if (worldMode === "google" && save.googleKey) {
    try {
      await enableGoogle(save.googleKey);
    } catch {
      enableAtlas();
    }
  }
});

requestAnimationFrame(tick);

// Keep a little boot progress moving while tiles arrive.
const bootTimer = window.setInterval(() => {
  const w = parseFloat(bootFill.style.width) || 8;
  if (w < 92) bootFill.style.width = `${w + 7}%`;
  else window.clearInterval(bootTimer);
}, 280);

