import "./style.css";
import { loadTextures } from "./render/materials";
import { atLocalHour, localClock } from "./render/sun";
import { View, type Quality } from "./render/view";
import { Input } from "./player/input";
import { Walker } from "./player/walker";
import { loadSettings, Menu } from "./ui/menu";
import { World, PLACES } from "./world/world";

const base = import.meta.env.BASE_URL;
const params = new URLSearchParams(location.search);
const canvas = document.getElementById("view") as HTMLCanvasElement;
const hud = document.getElementById("hud")!;
const boot = document.getElementById("boot")!;
const bar = boot.querySelector<HTMLElement>(".bar i")!;

const phone = matchMedia("(pointer: coarse)").matches;
const guess: Quality = phone ? "standard" : "high";
const settings = loadSettings(guess);
if (params.has("q")) settings.quality = params.get("q") as Quality;
if (params.has("hour")) settings.hour = Number(params.get("hour"));

const view = new View(canvas);
const world = new World(view.scene, phone);
const walker = new Walker(world);
const input = new Input(canvas, hud);
const menu = new Menu(hud, PLACES, settings);
view.onSky = (s, a) => world.setSky(s, a, view.shadeDirection);
view.setQuality(settings.quality);

let clockAt = -1e9;
function refreshTime(now: number): void {
  clockAt = now;
  const real = new Date();
  const date = settings.hour === null ? real : atLocalHour(real, settings.hour);
  const text = localClock(date);
  const m = text.match(/(\d+):(\d+)\s*(AM|PM)/i)!;
  menu.setClock(text, (Number(m[1]) % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0) + Number(m[2]) / 60, settings.hour === null);
  view.setTime(date, now / 1000);
}

let queued = 0;
menu.onChange = (s) => {
  cancelAnimationFrame(queued);
  queued = requestAnimationFrame((t) => refreshTime(t));
  if (s.quality !== quality) view.setQuality((quality = s.quality));
};
let quality = settings.quality;
menu.onToggle = (open) => input.setEnabled(!open);
menu.onPlace = (p) => {
  walker.place(p.x, p.z, p.heading, p.pitch);
  world.settle(p.x, p.z);
};
addEventListener("resize", () => view.resize());

let last = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const raw = (now - last) / 1000;
  last = now;
  const dt = Math.min(raw, 0.05);
  walker.step(input.sample(dt), dt);
  walker.apply(view.camera);
  if (now - clockAt > 30000) refreshTime(now);
  world.update(walker.x, walker.z, now / 1000, view.camera);
  if (raw < 0.25) view.adapt(raw);
  view.render(now / 1000);
}

function hint(): void {
  const el = document.createElement("div");
  el.id = "hint";
  el.textContent = phone ? "Left thumb walks, right thumb looks" : "W A S D to walk, drag to look, Shift to run";
  hud.append(el);
  const gone = () => { el.style.opacity = "0"; setTimeout(() => el.remove(), 900); removeEventListener("pointerdown", gone); removeEventListener("keydown", gone); };
  setTimeout(gone, 7000);
  addEventListener("pointerdown", gone);
  addEventListener("keydown", gone);
}

async function start(): Promise<void> {
  const parts = [0, 0];
  const show = () => { bar.style.transform = `scaleX(${parts[0] * 0.35 + parts[1] * 0.65})`; };
  await Promise.all([
    loadTextures(base, (f) => { parts[0] = f; show(); }),
    world.load(base, (f) => { parts[1] = f; show(); }),
  ]);
  const place = PLACES.find((p) => p.id === params.get("at")) ?? PLACES[0];
  const n = (k: string, d: number) => (params.has(k) ? Number(params.get(k)) : d);
  walker.place(n("x", place.x), n("z", place.z), n("dir", place.heading), n("pitch", place.pitch));
  refreshTime(0);
  world.settle(walker.x, walker.z);
  if (params.has("still")) {
    // Used by tools/shot.mjs: draw exactly when asked.
    (window as unknown as Record<string, unknown>).atlas = {
      view, world, walker,
      shot: (x: number, z: number, dir: number, pitch: number, hour: number | null, y?: number) => {
        settings.hour = hour;
        walker.place(x, z, dir, pitch);
        world.settle(x, z);
        walker.apply(view.camera);
        if (y !== undefined) view.camera.position.y = y;
        refreshTime(0);
        world.update(x, z, 0, view.camera);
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
  boot.classList.add("done");
  document.body.dataset.ready = "1";
}
start().catch((e) => {
  console.error(e);
  boot.querySelector("p")!.textContent = "The world could not load. Check the connection and reload the page.";
});
