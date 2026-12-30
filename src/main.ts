import "./style.css";
import { loadDestinations, GETTYSBURG, type Destination } from "./destinations";
import { localAt, setOrigin } from "./geo";
import { AerialMap } from "./ui/map";
import { LoadBar } from "./ui/load";
import { atLocalHour, localClock, setZone } from "./render/sun";
import { View } from "./render/view";
import { Input } from "./player/input";
import { Walker } from "./player/walker";
import { loadSettings, Menu } from "./ui/menu";
import { setBuildingLook } from "./world/buildings";
import { World } from "./world/world";
import { buildLive, inUsa, lookOf, tzOf, type BuiltWorld } from "./live/build";

const base = import.meta.env.BASE_URL;
const params = new URLSearchParams(location.search);
const canvas = document.getElementById("view") as HTMLCanvasElement;
const hud = document.getElementById("hud")!;
const boot = document.getElementById("boot")!;
const loadBar = new LoadBar(boot);

const phone = matchMedia("(pointer: coarse)").matches;
const settings = loadSettings();
if (params.has("hour")) settings.hour = Number(params.get("hour"));

const view = new View(canvas);
const world = new World(view.scene, view.renderer);
const walker = new Walker(world);
const input = new Input(canvas, hud);
view.onSky = (s, a) => world.setSky(s, a, view.shadeDirection);

let dest: Destination = GETTYSBURG;
let towns: Destination[] = [GETTYSBURG];
let menu: Menu;
const aerial = new AerialMap(hud);
let clockAt = -1e9;
let liveDrop: { lat: number; lon: number } | null = null;
function refreshTime(now: number): void {
  clockAt = now;
  const real = new Date();
  const date = settings.hour === null ? real : atLocalHour(real, settings.hour);
  const text = localClock(date);
  const m = text.match(/(\d+):(\d+)\s*(AM|PM)/i)!;
  menu.setClock(text, (Number(m[1]) % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0) + Number(m[2]) / 60, settings.hour === null);
  world.setDate(date);
  view.setTime(date, now / 1000);
}

let queued = 0;
function wireMenu(): void {
  menu.onChange = () => {
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame((t) => refreshTime(t));
  };
  menu.onToggle = (open) => input.setEnabled(!open);
  menu.onMap = () => {
    menu.toggle(false);
    input.setEnabled(false);
    const [lat, lon] = world.latLon(walker.x, walker.z);
    aerial.show(towns.filter((t) => t.bbox).map((t) => ({ id: t.id, name: t.name, bbox: t.bbox })), { lat, lon, heading: (walker.heading * 180) / Math.PI }, towns.find((t) => t.id === dest.id));
  };
  aerial.onClose = () => input.setEnabled(true);
  aerial.onDrop = (lat, lon) => {
    const hit = towns.find((t) => t.bbox && lon >= t.bbox[0] && lon <= t.bbox[2] && lat >= t.bbox[1] && lat <= t.bbox[3]);
    if (hit) {
      const p = localAt(lat, lon, hit.lat, hit.lon);
      if (hit.id !== dest.id || liveDrop) {
        const q = new URLSearchParams();
        if (hit.id !== "gettysburg") q.set("town", hit.id);
        q.set("x", p.x.toFixed(1));
        q.set("z", p.z.toFixed(1));
        location.search = q.toString();
        return;
      }
      aerial.hide();
      busy = true;
      loadBar.show(hit.region);
      loadBar.set("Loading nearby streets", 0.2);
      void world.ready(p.x, p.z).then(async () => {
        loadBar.set("Finalizing scene", 0.85);
        const spot = world.snapWalk(p.x, p.z);
        walker.place(spot.x, spot.z, (walker.heading * 180) / Math.PI, 3);
        world.settle(spot.x, spot.z);
        await loadBar.finish();
        busy = false;
      }).catch(() => {
        busy = false;
        menu.say("That spot could not load. Check the connection and try again.");
      });
      return;
    }
    if (!inUsa(lat, lon)) {
      aerial.say("Drop in anywhere in the United States.");
      return;
    }
    const q = new URLSearchParams();
    q.set("live", `${lat.toFixed(5)},${lon.toFixed(5)}`);
    location.search = q.toString();
  };
  menu.onTown = (id) => {
    const q = new URLSearchParams(location.search);
    q.delete("live");
    if (id === "gettysburg") q.delete("town");
    else q.set("town", id);
    q.delete("at"); q.delete("x"); q.delete("z");
    location.search = q.toString();
  };
  menu.onPlace = async (p) => {
    loadBar.show(p.name);
    loadBar.set("Loading nearby streets", 0.25);
    busy = true;
    try {
      await Promise.all([world.ready(p.x, p.z), new Promise((r) => setTimeout(r, 250))]);
      loadBar.set("Finalizing scene", 0.9);
      walker.place(p.x, p.z, p.heading, p.pitch);
      world.settle(p.x, p.z);
      await loadBar.finish();
    } catch {
      menu.say("That place could not load. Check the connection and try again.");
    }
    busy = false;
  };
}
addEventListener("resize", () => view.resize());

let busy = false;
let last = 0;
let whereAt = 0;
let recenterAt = 0;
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
  if (now - whereAt > 250) {
    whereAt = now;
    menu.setWhere(world.latLon(walker.x, walker.z));
    menu.setHeading(walker.heading);
  }
  if (liveDrop && now - recenterAt > 1200) {
    const m = world.terrain.meta;
    const edge = 90;
    const x0 = m.x0 + 20, x1 = m.x0 + (world.terrain.cols - 1) * m.step - 30;
    const z0 = m.z0 + 20, z1 = m.z0 + (world.terrain.rows - 1) * m.step - 60;
    if (walker.x < x0 + edge || walker.x > x1 - edge || walker.z < z0 + edge || walker.z > z1 - edge) {
      recenterAt = now;
      const [lat, lon] = world.latLon(walker.x, walker.z);
      const q = new URLSearchParams();
      q.set("live", `${lat.toFixed(5)},${lon.toFixed(5)}`);
      location.search = q.toString();
    }
  }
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

function liveDestination(built: BuiltWorld): Destination {
  return {
    id: "live", name: built.name, region: built.region, lat: built.lat, lon: built.lon, tz: built.tz,
    path: "", kind: "town", look: built.look, bbox: [built.lon - 0.01, built.lat - 0.01, built.lon + 0.01, built.lat + 0.01],
    start: { ...built.start, pitch: 3 },
    places: [["Places", [{ id: "start", name: "Drop-in", note: built.region, ...built.start, pitch: 3 }]]],
  };
}

async function start(): Promise<void> {
  const townsReady = loadDestinations(base);
  const liveParam = params.get("live");
  let built: BuiltWorld | null = null;
  if (liveParam) {
    const [lat, lon] = liveParam.split(",").map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inUsa(lat, lon)) throw new Error("bad live drop");
    liveDrop = { lat, lon };
    loadBar.show("United States", true);
    const liveStage = (label: string, frac: number) => {
      if (document.body.dataset.walkable === "1") loadBar.stream(label, frac);
      else loadBar.set(label, frac);
    };
    built = await buildLive(lat, lon, liveStage, undefined, (id, state, detail) => loadBar.source(id, state, detail));
    if (params.has("still") && built.detail) {
      loadBar.set("Streaming full detail", 0.84);
      built = await built.detail;
    }
    dest = liveDestination(built);
  } else {
    towns = await townsReady;
    dest = towns.find((t) => t.id === params.get("town")) ?? GETTYSBURG;
    loadBar.show(dest.region);
    loadBar.set("Loading town files", 0.08);
  }
  towns = await townsReady;
  setOrigin(dest.lat, dest.lon);
  setZone(dest.tz);
  setBuildingLook(dest.kind === "gettysburg", dest.look ?? lookOf(dest.lat, dest.lon), dest.lat, dest.lon);
  boot.querySelector("p")!.textContent = dest.region;
  document.title = `Atlas Drift · ${dest.name}`;
  menu = new Menu(hud, dest.places, settings, dest.path ? `${base}${dest.path}addresses.json` : "", dest.name, towns.map((t) => ({ id: t.id, name: t.name, region: t.region })), dest.kind === "gettysburg");
  wireMenu();

  const all = dest.places.flatMap((a) => a[1]), place = all.find((p) => p.id === params.get("at")) ?? all[0] ?? { ...dest.start, id: "start", name: dest.name, note: dest.region };
  const n = (k: string, d: number) => (params.has(k) ? Number(params.get(k)) : d);
  const x = n("x", built ? built.start.x : place.x), z = n("z", built ? built.start.z : place.z);
  if (!built) loadBar.set("Streaming tiles", 0.35);
  await world.load(base, x, z, (f) => { if (!built) loadBar.set(f < 0.5 ? "Loading town files" : f < 0.95 ? "Streaming tiles" : "Finalizing scene", 0.2 + f * 0.7); }, dest.path || "data/", dest.kind === "gettysburg", built ? { base: built.basePack as never, tiles: built.tiles as never, woods: built.woods } : undefined);
  loadBar.set("Finalizing scene", 0.96);
  const spot = world.snapWalk(x, z);
  walker.place(spot.x, spot.z, n("dir", built ? built.start.heading : place.heading), n("pitch", place.pitch));
  refreshTime(0);
  world.settle(walker.x, walker.z);
  if (params.has("still")) {
    (window as unknown as Record<string, unknown>).atlas = {
      view, world, walker,
      shot: async (x: number, z: number, dir: number, pitch: number, hour: number | null, y?: number) => {
        settings.hour = hour;
        // Still captures do not stream tiles, and furniture waits for every live tile.
        for (const [tx, tz] of [[-256, -256], [256, -256], [-256, 256], [256, 256], [x, z]] as const) await world.ready(tx, tz);
        for (let i = 0; i < 80 && !world.furniture; i++) { world.update(x, z); await new Promise((r) => setTimeout(r, 40)); }
        await world.ready(x, z);
        for (let i = 0; i < 40; i++) { world.update(x, z); await new Promise((r) => setTimeout(r, 15)); }
        const spot = y !== undefined ? { x, z } : world.snapWalk(x, z);
        walker.place(spot.x, spot.z, dir, pitch);
        world.settle(spot.x, spot.z);
        walker.apply(view.camera);
        if (y !== undefined) view.camera.position.y = y;
        refreshTime(0);
        world.update(x, z);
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
  if (params.has("probe")) (window as unknown as Record<string, unknown>).atlasWalker = walker;
  await loadBar.finish(!!built && !built.partial);
  if (built?.partial && built.detail && !params.has("still")) {
    loadBar.stream("Streaming full detail", 0.08);
    void built.detail.then(async (full) => {
      const keep = { x: walker.x, z: walker.z, heading: (walker.heading * 180) / Math.PI, pitch: (walker.pitch * 180) / Math.PI };
      loadBar.stream("Updating streets and terrain", 0.72);
      await world.upgradeLive(base, keep.x, keep.z, { base: full.basePack as never, tiles: full.tiles as never, woods: full.woods });
      walker.place(keep.x, keep.z, keep.heading, keep.pitch);
      refreshTime(0);
      world.settle(walker.x, walker.z);
      loadBar.stream("Ready", 1);
    }).catch(() => {
      loadBar.stream("Mapped detail will retry", 1);
    });
  } else {
    document.body.dataset.detail = "1";
  }
}
start().catch((e) => {
  console.error(e);
  boot.querySelector("p")!.textContent = "The world could not load. Check the connection and reload the page.";
});
