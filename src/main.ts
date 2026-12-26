import "./style.css";
import { atLocalHour, localClock, setClockZone, setSkyPlace } from "./render/sun";
import { View } from "./render/view";
import { Input } from "./player/input";
import { Walker } from "./player/walker";
import { loadSettings, Menu, type Place } from "./ui/menu";
import { PLACES } from "./places";
import { nearbySights } from "./live/nearby";
import { Atlas } from "./atlas";

const base = import.meta.env.BASE_URL;
const params = new URLSearchParams(location.search);
const canvas = document.getElementById("view") as HTMLCanvasElement;
const hud = document.getElementById("hud")!;
const boot = document.getElementById("boot")!;
const bar = boot.querySelector<HTMLElement>(".bar i")!;

const phone = matchMedia("(pointer: coarse)").matches;
const settings = loadSettings();
if (params.has("hour")) settings.hour = Number(params.get("hour"));

const view = new View(canvas);
const world = new Atlas(view.scene, view.renderer);
const walker = new Walker(world);
const input = new Input(canvas, hud);
const menu = new Menu(hud, PLACES, settings, `${base}data/addresses.json`);
view.onSky = (s, a) => world.setSky(s, a, view.shadeDirection);

let clockAt = -1e9;
function refreshTime(now: number): void {
  clockAt = now;
  const [lat, lon] = world.latLon(walker.x, walker.z);
  setSkyPlace(lat, lon);
  setClockZone(world.zone);
  const real = new Date();
  const date = settings.hour === null ? real : atLocalHour(real, settings.hour);
  const text = localClock(date);
  const m = text.match(/(\d+):(\d+)\s*(AM|PM)/i)!;
  menu.setClock(text, (Number(m[1]) % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0) + Number(m[2]) / 60, settings.hour === null, world.mode === "gettysburg" ? "Gettysburg" : "here");
  world.setDate(date);
  view.setTime(date, now / 1000);
}

let queued = 0;
menu.onChange = () => {
  cancelAnimationFrame(queued);
  queued = requestAnimationFrame((t) => refreshTime(t));
};
menu.onToggle = (open) => { input.setEnabled(!open); if (open) void refreshNearby(); };

let nearKey = "";
async function refreshNearby(): Promise<void> {
  if (world.mode !== "live") { menu.setNearby(null); nearKey = ""; return; }
  const [lat, lon] = world.latLon(walker.x, walker.z);
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  if (key === nearKey) return;
  nearKey = key;
  menu.setNearby([], "Looking for nearby sights…");
  try {
    const rows = await nearbySights(lat, lon);
    if (nearKey !== key) return;
    menu.setNearby(rows.map((s) => ({ name: s.name, note: `${s.note} · ${s.dist < 1000 ? Math.round(s.dist) + " m" : (s.dist / 1000).toFixed(1) + " km"}`, lat: s.lat, lon: s.lon })));
  } catch {
    if (nearKey !== key) return;
    nearKey = "";
    menu.setNearby([], "Nearby sights could not load. Check the connection and try again.");
  }
}

async function travel(p: Place): Promise<void> {
  boot.querySelector("p")!.textContent = p.name;
  boot.classList.add("travel");
  boot.classList.remove("done");
  busy = true;
  try {
    if (p.lat !== undefined && p.lon !== undefined) {
      const local = p.face ? world.standNear(p.lat, p.lon) : null;
      if (local) walker.place(local.x, local.z, local.heading, p.pitch);
      else {
        const at = await world.goLive(p.lat, p.lon);
        const heading = p.face ? ((Math.atan2(-at.x, at.z) * 180) / Math.PI + 360) % 360 : (p.heading || at.heading);
        walker.place(at.x, at.z, heading, p.pitch);
      }
    } else {
      await world.goGettysburg(p.x, p.z);
      await Promise.all([world.ready(p.x, p.z), new Promise((r) => setTimeout(r, 250))]);
      walker.place(p.x, p.z, p.heading, p.pitch);
    }
    world.settle(walker.x, walker.z);
    menu.setSurvey(world.survey);
    void refreshNearby();
    refreshTime(performance.now());
  } catch {
    menu.say("That place could not load. Check the connection and try again.");
  }
  busy = false;
  boot.classList.add("done");
}

menu.onPlace = (p) => { void travel(p); };
addEventListener("resize", () => view.resize());

let busy = false;
let last = 0;
let whereAt = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  if (document.hidden || busy) { last = now; return; }
  const raw = (now - last) / 1000;
  last = now;
  const dt = Math.min(raw, 0.05);
  walker.step(input.sample(dt), dt);
  walker.apply(view.camera);
  if (now - clockAt > 30000) refreshTime(now);
  world.update(walker.x, walker.z);
  menu.setHeading(walker.heading);
  if (now - whereAt > 250) { whereAt = now; menu.setWhere(world.latLon(walker.x, walker.z)); }
  if (raw < 0.25) view.adapt(raw);
  view.render(now / 1000);
}

function hint(): void {
  const el = document.createElement("div");
  el.id = "hint";
  el.textContent = phone ? "Left thumb walks, right thumb looks" : "Click to look around with the mouse. W A S D to walk, Shift to run";
  hud.append(el);
  const gone = () => { el.style.opacity = "0"; setTimeout(() => el.remove(), 900); removeEventListener("pointerdown", gone); removeEventListener("keydown", gone); };
  setTimeout(gone, 7000);
  addEventListener("pointerdown", gone);
  addEventListener("keydown", gone);
}

async function start(): Promise<void> {
  const all = PLACES.flatMap((a) => a[1]), place = all.find((p) => p.id === params.get("at")) ?? all[0];
  const n = (k: string, d: number) => (params.has(k) ? Number(params.get(k)) : d);
  await world.gettysburg.load(base, n("x", place.x), n("z", place.z), (f) => { bar.style.transform = `scaleX(${f})`; });
  if (params.has("lat") && params.has("lon")) {
    const at = await world.goLive(Number(params.get("lat")), Number(params.get("lon")));
    walker.place(at.x, at.z, n("dir", at.heading), n("pitch", 3));
  } else {
    const x = n("x", place.x), z = n("z", place.z);
    if (place.lat !== undefined && place.lon !== undefined && params.get("at") === place.id) {
      const at = await world.goLive(place.lat, place.lon);
      walker.place(at.x, at.z, n("dir", place.heading || at.heading), n("pitch", place.pitch));
    } else {
      walker.place(x, z, n("dir", place.heading), n("pitch", place.pitch));
    }
  }
  refreshTime(0);
  world.settle(walker.x, walker.z);
  menu.setSurvey(world.survey);
  void refreshNearby();
  if (params.has("still")) {
    (window as unknown as Record<string, unknown>).atlas = {
      view, world, walker,
      shot: async (x: number, z: number, dir: number, pitch: number, hour: number | null, y?: number) => {
        settings.hour = hour;
        await world.ready(x, z);
        for (let i = 0; i < 40; i++) { world.update(x, z); await new Promise((r) => setTimeout(r, 15)); }
        walker.place(x, z, dir, pitch);
        world.settle(x, z);
        walker.apply(view.camera);
        if (y !== undefined) view.camera.position.y = y;
        refreshTime(0);
        world.update(x, z);
        view.render(0);
        view.render(0);
      },
      jump: async (lat: number, lon: number, dir: number, pitch: number, hour: number | null) => {
        settings.hour = hour;
        const at = await world.goLive(lat, lon);
        walker.place(at.x, at.z, dir || at.heading, pitch);
        world.settle(walker.x, walker.z);
        walker.apply(view.camera);
        refreshTime(0);
        await world.measure(walker.x, walker.z);
        for (let i = 0; i < 50; i++) { world.update(walker.x, walker.z); await new Promise((r) => setTimeout(r, 20)); }
        world.settle(walker.x, walker.z);
        walker.apply(view.camera);
        view.render(0);
        view.render(0);
      },
    };
  } else {
    input.setEnabled(true);
    last = performance.now();
    requestAnimationFrame(frame);
    hint();
  }
  if (params.has("probe")) {
    (window as unknown as Record<string, unknown>).atlasWalker = walker;
    (window as unknown as Record<string, unknown>).atlasWorld = world;
  }
  boot.classList.add("done");
  document.body.dataset.ready = "1";
}
start().catch((e) => {
  console.error(e);
  boot.querySelector("p")!.textContent = "The world could not load. Check the connection and reload the page.";
});
