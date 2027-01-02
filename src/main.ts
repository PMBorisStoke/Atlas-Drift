import { Blow } from "./world/blow";
import { Pigeons } from "./world/pigeons";
import { Turf } from "./world/turf";
import { Pin } from "./ui/pin";
import "./style.css";
import * as THREE from "three";
import { GETTYSBURG as HOME } from "./destinations";
import { localAt, setOrigin } from "./geo";
import { LoadBar } from "./ui/load";
import { Sound } from "./render/sound";
import { weatherAt, type Weather } from "./render/weather";
import { atLocalHour, localClock, setZone } from "./render/sun";
import { View } from "./render/view";
import { shared } from "./render/materials";
import { Input } from "./player/input";
import { Walker } from "./player/walker";
import { Car } from "./player/car";
import { Report } from "./ui/report";
import { loadSettings, Menu, type Pick } from "./ui/menu";
import { CAVE_ABOUT, COUNTRY_ABOUT, GETTYSBURG_ABOUT } from "./ui/about";
import { Nav, type Goal } from "./ui/nav";
import { Sheet } from "./ui/sheet";
import { Globe } from "./ui/globe";
import { setBuildingLook } from "./world/buildings";
import { bakeLamps } from "./world/light";
import { World } from "./world/world";
import { Country } from "./us/country";
import type { Cave } from "./cave/cave";
import { DOORS, type Door } from "./inside/doors";
import type { Hall } from "./inside/hall";
import type { Underfoot } from "./render/sound";
import { LIFT, MOUTH, STOPS } from "./cave/plan";
import { find, alike, merge } from "./us/sights";
import { outdoors, sights, villages } from "./us/look";
import type { Sight } from "./us/sights";
import { anywhere, PAGE, trips, type Stop, type Trip } from "./us/trips";
import { facing, story, tour, type Tour } from "./us/tour";
import { byKind, nearby, talesOf, taleTrips, tellTales, type Tale } from "./us/stories";
import type { Hike, Outdoors } from "./us/outdoors";
import { Boards, Falls, under } from "./us/trails";
import { hand, setHand } from "./world/lanes";
import { cities, learn, match, placeOf, townName, viewOf, world } from "./us/where";
import { atlas, countryAt, mph, tzAt } from "./us/lands";

const base = import.meta.env.BASE_URL, params = new URLSearchParams(location.search), still = params.has("still");
const canvas = document.getElementById("view") as HTMLCanvasElement, hud = document.getElementById("hud")!, boot = document.getElementById("boot")!;
const loadBar = new LoadBar(boot), phone = matchMedia("(pointer: coarse)").matches;
const settings = loadSettings();
if (params.has("hour")) settings.hour = Number(params.get("hour"));

const view = new View(canvas), input = new Input(canvas, hud), menu = new Menu(hud, settings), sheet = new Sheet(hud);
/** Gettysburg, made ahead of time from surveys, and everywhere else, made on the way. Only one of them exists at a time. */
let town: World | null = null, country: Country | null = null, stage: THREE.Group | null = null;
/** Carlsbad Cavern, while we are inside it. The land above waits for our return. */
let cave: Cave | null = null, hall: Hall | null = null;
const land = () => (cave ?? hall ?? country ?? town)!;
const frameOf = { local: (lat: number, lon: number) => (cave ?? hall ?? country)?.local(lat, lon) ?? localAt(lat, lon, HOME.lat, HOME.lon), latLon: (x: number, z: number) => land().latLon(x, z) };
const walker = new Walker({ heightAt: (x, z, f) => land().heightAt(x, z, f), resolve: (p, r, y) => land().resolve(p, r, y), going: (x, z, y) => (country && !hall && !cave ? country.going(x, z, y) : town && !cave && !hall && town.under(x, z) === "grass" ? "open" : "way") });
const nav = new Nav(hud, () => frameOf, land);
const car: Car = new Car(land, (x, z, h, keep) => { const way = nav.ahead(x, z, 5 + Math.abs(car.speed) * 0.5)?.dir; return land().lane(x, z, h, way, way === undefined ? keep : ""); });
view.scene.add(nav.group, car.group);
view.onSky = (s, a) => (hall ? hall.setSky(s.sunElevation, a.zenith, a.horizon, s, a.sun, a.sunIntensity) : cave ? cave.setSky(s.sunElevation, a.zenith, a.horizon) : country ? country.setSky(s, a) : town?.setSky(s, a, view.shadeDirection));

let driving = false, probing = false, busy = true, last = 0, clockAt = -1e9, whereAt = 0, placeAt = 0, lookAt = 0, title = "";
const me = () => (driving ? { x: car.x, y: car.y, z: car.z, heading: car.heading } : { x: walker.x, y: walker.y, z: walker.z, heading: walker.heading });

const sound = new Sound(); sound.on = settings.sound; walker.sway = car.sway = settings.sway;
const pigeons = new Pigeons(); view.scene.add(pigeons.mesh);
const blow = new Blow(); view.scene.add(blow.mesh);
const dunes = { sand: (x: number, z: number) => country!.sand(x, z), height: (x: number, z: number) => country!.level(x, z) ?? 0 };
/** still being tried out */
const GRASS = !/[?&]turf=0/.test(location.search), turf = new Turf(); view.scene.add(turf.mesh);
const lawn = (x: number, z: number) => (country ? country.lawn(x, z) : town!.lawn(x, z));
pigeons.onFlight = (near) => sound.flutter(1 / (1 + near / 6));
const paving = { free: (x: number, z: number) => (country ? country.paved(x, z) : town!.under(x, z) === "stone"), height: (x: number, z: number) => (country ? country.level(x, z) ?? 0 : town!.heightAt(x, z, 1e6)) };
let around = { water: 0, trees: 0.4, street: 0.3 }, listenAt = 0;
walker.onStep = (hard, side) => sound.step(underfoot2(walker.x, walker.z, walker.y), hard, side);
car.onKnock = (hard, what) => sound.knock(hard, what);
function underfoot2(x: number, z: number, y: number): Underfoot {
  if (hall) return hall.plan.tread ?? "stone"; if (cave) return "asphalt";
  if (view.weather && view.weather.lying > 0.35) return "snow";
  return country ? country.under(x, z, y) : town ? town.under(x, z) : "grass";
}
function listen(now: number): void {
  if (now - listenAt < 700) return;
  listenAt = now;
  const q = me();
  around = hall ? { water: 0, trees: 0, street: 0 } : country && !cave ? country.around(q.x, q.z) : { water: 0, trees: 0.4, street: 0.3 };
  sound.hear({ ...around, weather: hall ? null : view.weather, sun: view.state.sunElevation, hall: !!hall, speed: driving ? car.speed : 0, driving, cave: !!cave });
}
/** The weather now, eased in so that the light never jumps. */
let sky: Weather | null = null, skyFor = "", easing = 0;
async function outside(): Promise<void> {
  if (cave) return;
  const p = me(), [lat, lon] = land().latLon(p.x, p.z), key = `${lat.toFixed(1)},${lon.toFixed(1)},${settings.weather},${Math.floor(Date.now() / 9e5)}`;
  if (key === skyFor) return;
  skyFor = key;
  const w = settings.weather ? await weatherAt(lat, lon) : null;
  if (skyFor !== key) return;
  if (!w && settings.weather) setTimeout(() => { if (skyFor === key) skyFor = ""; }, 125000);
  const warm = w && (/^(US|BS|BZ|KY|PW|FM|MH|LR)$/.test(country ? countryAt(lat, lon) : "US") ? `${Math.round(w.celsius * 1.8 + 32)}°F` : `${Math.round(w.celsius)}°C`);
  menu.setWeather(w ? `${w.text.toLowerCase()}, ${warm}` : settings.weather ? "no report" : "");
  const from = sky, id = ++easing, t0 = performance.now();
  sky = w;
  const fair: Weather = { cloud: 0.4, rain: 0, snow: 0, lying: 0, sight: 24000, wind: 6, from: 270, celsius: 15, text: "", thunder: false }, a = from ?? fair, b = w ?? fair;
  const step = () => {
    if (id !== easing) return;
    const k = busy ? 1 : Math.min(1, (performance.now() - t0) / 2500), mix = (p: number, q: number) => p + (q - p) * k;
    view.weather = k === 1 ? w : { ...b, cloud: mix(a.cloud, b.cloud), lying: mix(a.lying, b.lying), sight: Math.exp(mix(Math.log(a.sight), Math.log(b.sight))) };
    refreshTime(performance.now());
    if (k < 1) setTimeout(step, 120);
  };
  step();
}
function refreshTime(now: number): void {
  clockAt = now;
  const real = new Date(), date = settings.hour === null ? real : atLocalHour(real, settings.hour), text = localClock(date), m = text.match(/(\d+):(\d+)\s*(AM|PM)/i)!;
  menu.setClock(text, (Number(m[1]) % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0) + Number(m[2]) / 60, settings.hour === null);
  land().setDate(date);
  view.setTime(date, now / 1000);
}

// --- Getting about ------------------------------------------------------------------------------------------------
const button = document.createElement("button");
button.type = "button"; button.className = "ride"; hud.append(button);
const pace = document.createElement("output"); pace.className = "pace"; pace.hidden = true; hud.append(pace);
const CAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11l1.6-4.4A2 2 0 0 1 8.5 5.3h7a2 2 0 0 1 1.9 1.3L19 11a2 2 0 0 1 2 2v5h-3v-1.6H6V18H3v-5a2 2 0 0 1 2-2zm2.2-.2h9.6l-1.1-3.2H8.3zM7 15.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4zm10 0a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z"/></svg>`, FEET = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.4 5.6a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8zM9.7 8.8L7.6 22h2.2l1.5-7 2.3 2.1V22h2v-6.5l-2.2-2.1.7-3.4c1.2 1.4 2.9 2.3 4.9 2.3v-2c-1.7 0-3.1-.9-3.8-2.2l-1-1.6c-.4-.6-1-1-1.7-1l-.8.2L6.500 8.300V13h2V9.600z"/></svg>`;
function ride(on: boolean, x?: number, z?: number, heading?: number): void {
  driving = on;
  car.group.visible = on; pace.hidden = !on;
  document.body.classList.toggle("driving", on);
  button.innerHTML = on ? FEET : CAR;
  button.setAttribute("aria-label", on ? "Get out and walk" : "Drive");
  button.title = `${on ? "Walk" : "Drive"} (F)`;
  if (x !== undefined) { if (on) car.place(x, z!, heading!); else walker.place(x, z!, (heading! * 180) / Math.PI, 2); if (on) car.apply(view.camera, 0, true); }
}
function swap(): void {
  if (busy || cave || hall) return;
  if (driving) {
    const s = Math.sin(car.heading), c = Math.cos(car.heading);
    ride(false, car.x + c * 1.7 - s * 0.3, car.z + s * 1.7 + c * 0.3, car.heading);
    return;
  }
  const r = land().street(walker.x, walker.z, 70);
  if (r) { let d = r.dir; if (!r.oneway && Math.cos(d - walker.heading) < 0) d += Math.PI; const o = r.oneway ? 0 : hand * r.half * 0.5; ride(true, r.x + Math.cos(d) * o, r.z + Math.sin(d) * o, d); } else ride(true, walker.x, walker.z, walker.heading);
}
button.addEventListener("click", swap);
addEventListener("keydown", (e) => { if (e.code === "KeyF" && input.enabled && !e.repeat) swap(); if (e.code === "KeyM" && input.enabled) openMap(); });

/** Clears away the world on show, so that another can take its place. */
function clear(): void {
  pigeons.clear(); turf.clear();
  country?.dispose(); country = null;
  boards?.dispose(); boards = null; falls?.dispose(); falls = null; groups = {}; listed = ""; walked = "";
  if (stage) { view.scene.remove(stage); stage.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); stage = null; }
  town = null;
  bakeLamps([]); shared.uShadeOn.value = 0;
}
const inHome = (lat: number, lon: number, inset = 0) => { const [w, s, e, n] = HOME.bbox, a = inset / 111320, b = a / Math.cos((lat * Math.PI) / 180); return lat > s + a && lat < n - a && lon > w + b && lon < e - b; };

interface Arrive { heading?: number; pitch?: number; drive?: boolean; exact?: boolean; /** at the spot itself when no street comes near it */ close?: boolean }
/** Goes to any point in the country. */
async function goTo(lat: number, lon: number, how: Arrive = {}, progress: (f: number, what: string) => void = (f, w) => loadBar.set(w, f)): Promise<void> {
  pigeons.clear(); turf.clear();
  busy = true;
  surface();
  await Promise.all([cities(base), atlas(), tellTales(base)]);
  if (nearby(lat, lon, 3).length) how = { ...how, close: true };
  if (countryAt(lat, lon) !== "US") await world(base);
  const spot = how.exact || how.heading !== undefined || how.drive ? undefined : viewOf(lat, lon);
  if (spot) { how = { ...how, heading: Math.atan2((spot[3] - spot[1]) * Math.cos((lat * Math.PI) / 180), spot[2] - spot[0]), pitch: spot[4], exact: true, drive: false }; [lat, lon] = spot; }
  if (settings.weather) void weatherAt(lat, lon); // asked early, so that it is there on arrival
  const home = inHome(lat, lon);
  view.haze = home ? 1 : 0.36; // the wide view beyond the streets is drawn in clear air, and what is near must match it
  try {
    if (home) {
      const p = localAt(lat, lon, HOME.lat, HOME.lon);
      if (!town) {
        clear();
        setOrigin(HOME.lat, HOME.lon); setZone(HOME.tz); setBuildingLook(true, "gettysburg", HOME.lat, HOME.lon); setHand(false);
        stage = new THREE.Group(); view.scene.add(stage);
        town = new World(stage as unknown as THREE.Scene, view.renderer);
        await town.load(base, p.x, p.z, (f) => progress(0.1 + f * 0.85, "Loading Gettysburg"), "data/", true);
      } else { progress(0.4, "Loading nearby streets"); await town.ready(p.x, p.z); }
      arrive(p.x, p.z, how);
    } else {
      if (!country) { clear(); country = new Country(view.scene, view.renderer); country.onShift = shift; }
      setOrigin(lat, lon); setZone(tzAt(lat, lon));
      const names = countryAt(lat, lon) === "US" ? null : villages(lat, lon).then(learn, () => {});
      await country.load(lat, lon, progress);
      if (names) await Promise.race([names, new Promise((r) => setTimeout(r, 1500))]);
      arrive(0, 0, how);
      // The street we were put on can lie a few squares off: wait until there is ground under our feet.
      for (let i = 0; i < 80 && !country.solid(me().x, me().z); i++) { country.update(me().x, me().z); await new Promise((r) => setTimeout(r, 100)); }
    }
    await Promise.race([outside(), new Promise((r) => setTimeout(r, 1000))]);
    refreshTime(performance.now());
    const q = me();
    land().settle(q.x, q.z);
    describe(true);
  } finally { busy = false; last = performance.now(); }
}
function arrive(x: number, z: number, how: Arrive): void {
  const tx = x, tz = z;
  let heading = how.heading ?? 0;
  const drive = how.drive ?? driving;
  if (country && !how.exact) {
    // On the pavement of the closest street, looking at the place itself when there is one.
    const r = country.street(x, z, 400, true) ?? country.street(x, z, 400), seen = !drive && how.heading === undefined && (!r || r.d > r.half + 26) ? country.vantage(x, z) : null;
    if (seen) { heading = Math.atan2(x - seen.x, -(z - seen.z)); x = seen.x; z = seen.z; how = { ...how, pitch: seen.pitch }; }
    else if (r) {
      if (drive && how.heading !== undefined && !r.oneway && Math.cos(r.dir - how.heading) < 0) r.dir += Math.PI; // carry on the way we were going
      const away = Math.hypot(x - r.x, z - r.z), side = Math.sign((x - r.x) * Math.cos(r.dir) + (z - r.z) * Math.sin(r.dir)) || 1, o = drive ? (r.oneway ? 0 : hand * r.half * 0.5) : (away > 6 ? -side : 1) * (r.half + (r.half > 3 ? 1.2 : 0.2));
      let px = r.x + Math.cos(r.dir) * o, pz = r.z + Math.sin(r.dir) * o;
      // At a crossing, step back along the pavement until clear of the other street.
      if (!drive && country.heightAt(r.x, r.z, 1e6) > country.heightAt(px, pz, 1e6) + 1.5) { const s = Math.sign(o) * (r.half - 0.8); px = r.x + Math.cos(r.dir) * s; pz = r.z + Math.sin(r.dir) * s; } // on a bridge
      else if (!drive) for (let k = 1; k < 24 && country.onRoad(px, pz); k++) { const d = Math.ceil(k / 2) * (k % 2 ? 3 : -3); px = r.x + Math.cos(r.dir) * o + Math.sin(r.dir) * d; pz = r.z + Math.sin(r.dir) * o - Math.cos(r.dir) * d; }
      heading = drive || away < 6 ? r.dir : Math.atan2(x - px, -(z - pz));
      x = px; z = pz;
    }
    if (how.close && !drive && (Math.hypot(x - tx, z - tz) > 80 || !country.open(x, z))) {
      // No good street: the nearest open ground around the spot itself, on the street's side if it can be.
      const side = Math.atan2(z - tz, x - tx);
      search: for (let k = 14; k < 400; k *= 1.25) for (let i = 0; i < 16; i++) {
        const a = side + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8), px = tx + Math.cos(a) * k, pz = tz + Math.sin(a) * k;
        if (country.open(px, pz)) { x = px; z = pz; heading = Math.atan2(tx - x, z - tz); break search; }
      }
    }
  } else if (town && drive) {
    const r = town.street(x, z, 120);
    if (r) { heading = !r.oneway && Math.cos(r.dir - heading) < 0 ? r.dir + Math.PI : r.dir; const o = r.oneway ? 0 : r.half * 0.5; x = r.x + Math.cos(heading) * o; z = r.z + Math.sin(heading) * o; }
  } else if (town && !how.exact) { const s = town.snapWalk(x, z); x = s.x; z = s.z; }
  if (drive) ride(true, x, z, heading); else { ride(false); walker.place(x, z, (heading * 180) / Math.PI, how.pitch ?? 3); }
}
/** The country's origin moved along with us. */
function shift(dx: number, dz: number): void {
  if (falls) { falls.mesh.position.x += dx; falls.mesh.position.z += dz; }
  walker.x += dx; walker.z += dz; car.shift(dx, dz); pigeons.shift(dx, dz); turf.clear();
  setOrigin(country!.lat, country!.lon); setZone(tzAt(country!.lat, country!.lon));
  nav.group.position.set(0, 0, 0);
}

/** Names the street and the town, and lists the sights around. */
let spotted: [number, number] | null = null;
let relist: (note?: string, open?: boolean) => void = () => {}, walked = "";
let listed = "", groups: { near?: Pick[]; out?: Outdoors } = {}, boards: Boards | null = null, falls: Falls | null = null;
function describe(force = false): void {
  if (cave) return tell(cave);
  if (hall) return toldHall(hall);
  const q = me(), [lat, lon] = land().latLon(q.x, q.z), near = town ? "Gettysburg" : townName(lat, lon), wild = groups.out?.park && spotted && Math.hypot(spotted[0] - lat, spotted[1] - lon) < 0.06 ? groups.out.park : "", name = wild && near.startsWith("Near ") ? wild : near; // out in a park its name says more than a town far off
  if (name !== title || force) {
    title = name;
    document.title = `Atlas Drift · ${name}`;
    canvas.setAttribute("aria-label", `3D view of ${name}`);
    menu.setTown(name, town ? GETTYSBURG_ABOUT : COUNTRY_ABOUT, town ? `${base}data/addresses.json` : "");
    if (town) { const t = tour(HOME.places.flatMap((a) => a[1]).map((p) => ({ ...spotOf(p), name: p.name, note: p.note })), lat, lon); const own = nearby(lat, lon, 12000); menu.setSights([...(t ? [["A walk near here", [t]] as [string, Pick[]]] : []), ...HOME.places, ...(own.length ? [["True stories near here", own] as [string, Pick[]]] : [])]); }
  }
  const key = town ? "home" : `${lat.toFixed(1)},${lon.toFixed(1)}`;
  if (key !== listed || force) {
    listed = key;
    if (!town) {
      menu.setSights([], "Looking for sights nearby");
      if (countryAt(lat, lon) !== "US") void villages(lat, lon).then((v) => { learn(v); if (listed === key) describe(); }, () => {});
      groups = { out: groups.out };
      relist = (note = "", open = true) => {
        const o = groups.out, more = (o?.hikes.length ?? 0) + (o?.views.length ?? 0) > 0;
        const all: [string, Pick[]][] = [];
        if (underfoot(lat, lon)) all.push(["Inside Carlsbad Cavern", STOPS.map(([name, n], i) => ({ id: `cave-${i}`, name, note: n, lat: MOUTH[0], lon: MOUTH[1] }))]);
        const inside = DOORS.filter((d) => Math.hypot(d.lat - lat, (d.lon - lon) * Math.cos((lat * Math.PI) / 180)) < 0.03);
        if (inside.length) all.push(["Go inside", inside.map((d) => ({ id: `hall-${d.id}`, name: d.name.replace(/^Inside (.)/, (_, c: string) => c.toUpperCase()), note: d.note, lat: d.lat, lon: d.lon }))]);
        const t = groups.near && tour(groups.near as Sight[], lat, lon);
        if (t) all.push(["A walk near here", [t]]);
        if (o?.hikes.length) all.push([`Trails${o.park ? ` in ${o.park}` : ""}`, o.hikes]);
        // Each place once, under the first heading it belongs to.
        const had: Sight[] = inside.map((d) => ({ name: d.name.replace(/^Inside (the )?/, ""), note: "", lat: d.lat, lon: d.lon })), fresh = (l: Sight[]) => l.filter((p) => { if (had.some((q) => alike(q, p))) return false; had.push(p); return true; }), known = fresh((groups.near ?? []) as Sight[]), views = fresh((o?.views ?? []) as Sight[]);
        if (views.length) all.push(["Overlooks and landmarks", views]);
        if (known.length) all.push(["Sights near here", known]);
        const own = nearby(lat, lon, 40000).slice(0, 14); if (own.length) all.push(["True stories near here", own]);
        menu.setSights(all, note || (all.length ? "" : groups.near ? "Nothing well known within 40 miles." : "Looking for sights nearby"), open && !more);
      };
      Promise.all([sights(lat, lon), countryAt(lat, lon) === "US" ? [] : world(base)]).then(([s, w]) => { if (listed === key) { groups.near = merge(w.filter((c) => c.note && Math.hypot(c.lat - lat, (c.lon - lon) * Math.cos((lat * Math.PI) / 180)) < 0.11).map((c): Sight => ({ name: c.name, note: c.note!, lat: c.lat, lon: c.lon, page: s.find((o) => o.page && alike(o, { name: c.name, note: "", lat: c.lat, lon: c.lon }))?.page ?? PAGE[c.name] ?? c.name })), s).slice(0, 26); relist(); } }, () => { if (listed === key) { relist("Sights could not load. Check the connection."); setTimeout(() => { if (listed === key) listed = ""; }, 60000); } });
    }
  }
  const spot = country ? `${Math.round(lat / 0.02)},${Math.round(lon / 0.02)}` : "";
  if (spot !== walked) {
    walked = spot;
    if (spot) outdoors(lat, lon, countryAt(lat, lon) === "US").then((o) => { if (walked !== spot || JSON.stringify(groups.out?.hikes[0]?.way) === JSON.stringify(o?.hikes[0]?.way) && groups.out?.hikes.length === o?.hikes.length && boards) return; groups.out = o ?? undefined; spotted = [lat, lon]; boards?.dispose(); boards = null; falls?.dispose(); falls = null; if (o && country) view.scene.add((boards = new Boards(o.hikes)).group, (falls = new Falls(o.views)).mesh); relist(); }, () => {});
  }
  const on = (!driving && groups.out && under(groups.out.hikes, lat, lon)?.name) || land().lane(q.x, q.z, q.heading)?.name || (land().street(q.x, q.z, 30, true)?.name ?? "");
  menu.setStreet(on, name);
  try { localStorage.setItem("atlas-last", JSON.stringify({ lat, lon, heading: q.heading, driving })); } catch { /* private browsing */ }
}

const spotOf = (p: Pick): { lat: number; lon: number } => { if (!("x" in p)) return p; const [lat, lon] = frameOf.latLon(p.x, p.z); return { lat, lon }; };
async function travel(p: Pick): Promise<void> {
  const stop = /^cave-(\d+)$/.exec("id" in p ? String(p.id) : "");
  if (stop) return enter(Number(stop[1]));
  if ("id" in p && p.id === "cave-up") return leave(true);
  const room = /^hall-([a-z]+)(?:-(\d+))?$/.exec("id" in p ? String(p.id) : ""), door1 = room && DOORS.find((d) => d.id === room[1]);
  if (door1) return enterHall(door1, room[2] === undefined ? -1 : Number(room[2]));
  if ("id" in p && p.id === "hall-out") return leaveHall();
  const s = spotOf(p);
  if ("x" in p && town) {
    busy = true; loadBar.show(p.name); loadBar.set("Loading nearby streets", 0.3);
    try { await Promise.all([town.ready(p.x, p.z), new Promise((r) => setTimeout(r, 250))]); ride(false); walker.place(p.x, p.z, p.heading, p.pitch); town.settle(p.x, p.z); } catch { menu.say("That place could not load. Check the connection and try again."); }
    await loadBar.finish(); busy = false;
    return;
  }
  if (!("tale" in p)) return void await fly(s.lat, s.lon, p.name);
  const t = p as Tale; if (!await settleAt(t)) return;
  point(t); if (ahead) face(ahead);
  if (!menu.open && !globe?.open) sheet.show(t.name, t.tale, more(t));
}
menu.lookup = async (text) => {
  const q = me(), [lat, lon] = land().latLon(q.x, q.z), own: Pick[] = [...match(text, lat, lon).map((c) => ({ name: c.name, note: placeOf(c), lat: c.lat, lon: c.lon })), ...talesOf(text)];
  const more = await find(text, lat, lon).catch((e) => { if (own.length) return []; throw e; });
  return [...own, ...more.filter((m) => !own.some((o) => o.name === m.name && m.note.endsWith(o.note)))];
};
menu.onPick = (p) => {
  if ("id" in p && /^(cave|hall)-/.test(String(p.id))) return void travel(p);
  const s = spotOf(p);
  if ("way" in p) { const h = p as Hike; return sheet.show(h.name, h.note, [["Hike it", () => void hike(h)], ["Guide me to the trailhead", () => nav.set({ ...s, name: `${h.name} trailhead` })]]); }
  if ("trip" in p) {
    const t = p as Trip, i = afar?.stops[0].name === t.stops[0].name ? afar.i + 1 : 0, on = i > 0 && i < t.stops.length;
    return sheet.show(t.name, t.stops.map((q) => q.name).join(", "), [...(on ? [[`Go on: ${t.stops[i].name}`, () => void stopAt(t.stops, i)] as [string, () => void]] : []), [on ? "Start again" : "Start the trip", () => void stopAt(t.stops, 0)]]);
  }
  if ("stops" in p) { const t = p as Tour, [a, b] = land().latLon(me().x, me().z), far = Math.hypot(a - t.lat, (b - t.lon) * Math.cos((a * Math.PI) / 180)) * 111320 > 700; return sheet.show(t.name, t.note, [["Start walking", () => void visit(t.stops, 0, far)]]); }
  sheet.show(p.name, p.note, [["Guide me there", () => { nav.set({ ...s, name: p.name }); }], ["Jump there", () => void travel(p)]]);
};
/** Puts us at the start of a trail with the way ahead marked out. */
async function hike(h: Hike): Promise<void> {
  const [a, b] = h.way, far = h.way.find((q) => Math.hypot(q[0] - a[0], q[1] - a[1]) * 111320 > 14) ?? b, c = Math.cos((a[0] * Math.PI) / 180), here = me(), at = land().latLon(here.x, here.z);
  const heading = Math.atan2((far[1] - a[1]) * c, far[0] - a[0]);
  if (driving) ride(false, here.x, here.z, here.heading);
  if (Math.hypot(at[0] - a[0], (at[1] - a[1]) * c) * 111320 > 40) await fly(a[0], a[1], h.name, { heading, exact: true, drive: false, pitch: 2 });
  nav.follow({ lat: h.way[h.way.length - 1][0], lon: h.way[h.way.length - 1][1], name: h.name, note: "You have reached the end of the trail" }, h.way);
}
/** The walk under way: its sights, and the one we are heading for. */
let walk: { stops: Sight[]; i: number; goal?: Goal } | null = null;
/** What comes next on a trip, a walk or a lucky dip: it stays on screen while one looks around. */
const onward = document.createElement("div"); onward.className = "onward"; onward.hidden = true; hud.append(onward);
function then(label = "", go: () => void = () => {}): void {
  onward.hidden = !label; if (!label) return;
  const b = document.createElement("button"), x = document.createElement("button"); b.type = x.type = "button";
  b.textContent = label; b.addEventListener("click", () => { then(); sheet.hide(); go(); }); x.textContent = "×"; x.setAttribute("aria-label", "End here"); x.addEventListener("click", () => then());
  onward.replaceChildren(b, x);
}
async function visit(stops: Sight[], i: number, jump = false): Promise<void> {
  const s = stops[i], q = me(); then();
  if (driving) ride(false, q.x, q.z, q.heading);
  if (jump) { if (!await settleAt(s)) return; walk = { stops, i }; return void meet(s); }
  walk = { stops, i, goal: { lat: s.lat, lon: s.lon, name: `${i + 1} of ${stops.length}: ${s.name}` } };
  nav.set(walk.goal!);
  void story(s); // ready by the time we get there
}
async function meet(s: Sight): Promise<void> {
  const w = walk!, next = w.stops[w.i + 1], text = await story(s);
  if (walk !== w) return;
  walk = null; aim = s; ahead = null; look(); if (ahead) face(ahead);
  if (next) then(`Next: ${next.name}`, () => void visit(w.stops, w.i + 1));
  sheet.show(s.name, next ? text : ended(text), next ? [[`Next: ${next.name}`, () => void visit(w.stops, w.i + 1)]] : [["Done", () => {}]]);
}
const ended = (t: string) => `${t}${/[.!?]\s*$/.test(t) ? "" : "."} This was the last stop.`;
/** What to look at comes first, then the story. */
const told = async (s: Stop) => { const t = await story(s, true); return !s.see ? t : t === s.note ? s.see : `${s.see}\n\n${t}`; };
/** The journey under way: too far apart to walk, so we fly from stop to stop. */
let afar: { stops: Stop[]; i: number } | null = null;
/** Hangs the pin on what the stop is about. Where the stop is a view, there is no one thing to mark. */
function point(s: Stop): void { stood = s; aim = s.aim ? { ...s, lat: s.aim[0], lon: s.aim[1], high: s.aim[2], name: s.aim[3] ?? s.name } : s.aim === null ? null : s.view && Math.hypot(s.lat - s.view[0], s.lon - s.view[1]) * 111320 < 50 ? null : s; ahead = null; look(); }
async function settleAt(s: Stop): Promise<boolean> {
  if (driving) { const q = me(); ride(false, q.x, q.z, q.heading); }
  const v = s.view, rad = Math.PI / 180;
  void story(s, true);
  return v ? fly(v[0], v[1], s.name, { heading: v[2] * rad, pitch: v[3], exact: true, drive: false }) : fly(s.lat, s.lon, s.name);
}
async function stopAt(stops: Stop[], i: number): Promise<void> {
  const s = stops[i], here = (afar = { stops, i });
  if (!await settleAt(s)) return;
  const text = await told(s), next = stops[i + 1];
  if (afar !== here || globe?.open || menu.open) return;
  point(s);
  if (next) then(`Next stop: ${next.name}`, () => void stopAt(stops, i + 1));
  sheet.show(`${i + 1}. ${s.name}`, next ? text : ended(text), [["Look around", () => {}], ...(next ? [["Next stop", () => void stopAt(stops, i + 1)] as [string, () => void]] : [])]);
}
let chance = 0;
menu.onSurprise = async () => {
  const mine = ++chance, s = anywhere(await world(base));
  if (!await settleAt(s)) return;
  const text = await told(s);
  if (mine !== chance || globe?.open || menu.open) return;
  point(s);
  then("Somewhere else", () => menu.onSurprise());
  sheet.show(s.name, text, [["Look around", () => {}], ["Somewhere else", () => menu.onSurprise()]]);
};
nav.onArrive = (g) => walk?.goal === g ? void meet(walk!.stops[walk!.i]) : menu.say(g.note ? `${g.name}. ${g.note}` : `You are at ${g.name}`);
let queued = 0;
menu.onChange = () => { void outside(); sound.on = settings.sound; walker.sway = car.sway = settings.sway; cancelAnimationFrame(queued); queued = requestAnimationFrame((t) => refreshTime(t)); };
menu.onToggle = (open) => { input.setEnabled(!open); if (!open) return; sheet.hide(); if (!menu.journeys.length) void world(base).then((w) => { if (w.length) menu.setJourneys([...trips(w), ...taleTrips()]); }); };
menu.onMap = () => openMap();
// --- Problems found on the way ------------------------------------------------------------------------------------
const report = new Report(hud), version = new URL(import.meta.url).pathname.split("/").pop();
report.onClose = () => { input.setEnabled(true); canvas.focus(); }; report.onSay = (t) => menu.say(t);
/** What stands in the middle of the view, and how far off. */
function sighted(): THREE.Vector3 | null {
  const cast = new THREE.Raycaster(); cast.setFromCamera(new THREE.Vector2(0, 0), view.camera); cast.near = 0.3; cast.far = 700;
  const list: THREE.Object3D[] = []; (cave?.scene ?? hall?.scene ?? view.scene).traverseVisible((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(m.geometry instanceof THREE.InstancedBufferGeometry) && o !== car.group && m.geometry.attributes.position) list.push(o); });
  try { return cast.intersectObjects(list, false)[0]?.point ?? null; } catch { return null; }
}
menu.onReport = () => {
  if (busy) return;
  const q = me(), at = land().latLon(q.x, q.z), deg = (r: number) => ((((r * 180) / Math.PI) % 360) + 360) % 360, dir = deg(driving ? car.heading : walker.heading), pitch = driving ? 0 : (walker.pitch * 180) / Math.PI, hit = sighted(), m = menu.clock24, u = new URL(location.pathname, location.origin), g = (v: number, n: number) => String(+v.toFixed(n));
  u.search = `live=${at[0].toFixed(6)},${at[1].toFixed(6)}&dir=${g(dir, 1)}&pitch=${g(pitch, 1)}&hour=${g(m, 2)}${cave || hall ? `&in=${hall ? hall.plan.id : "cave"}&spot=${g(walker.x, 2)},${g(walker.z, 2)},${g(walker.y, 2)}` : ""}`;
  const lines = [`Standing: ${at.map((v) => v.toFixed(6)).join(", ")}, feet at ${g(driving ? car.group.position.y : walker.y, 1)} m, ${driving ? "driving" : "walking"}, facing ${Math.round(dir)}°, looking ${Math.abs(Math.round(pitch))}° ${pitch < 0 ? "down" : "up"}`];
  if (hit) { const c = view.camera.position; lines.push(`Middle of the view: ${land().latLon(hit.x, hit.z).map((v) => v.toFixed(6)).join(", ")}, height ${g(hit.y, 1)} m, ${g(hit.distanceTo(c), 1)} m away`); }
  lines.push(`Time there: ${String(Math.floor(m)).padStart(2, "0")}:${String(Math.floor((m % 1) * 60)).padStart(2, "0")}${settings.hour === null ? "" : " (set by hand)"}${settings.weather && view.weather ? `, ${view.weather.text.toLowerCase()}` : ""}; view ${innerWidth} by ${innerHeight}; ${version}`);
  sheet.hide(); document.exitPointerLock?.(); input.setEnabled(false); report.show({ place: menu.here || title, lines, link: u.href });
};
addEventListener("keydown", (e) => { if (e.code === "KeyR" && input.enabled && !e.repeat && !e.metaKey && !e.ctrlKey) { e.preventDefault(); menu.onReport(); } });

// --- The globe ----------------------------------------------------------------------------------------------------
let globe: Globe | null = null;
const theGlobe = () => (globe ??= new Globe(hud, view.renderer, base, { towns: async () => [...await cities(base), ...await world(base)], name: townName, find: menu.lookup! }));
function openMap(): void {
  if (globe?.open) return;
  const q = me(), [lat, lon] = land().latLon(q.x, q.z);
  menu.toggle(false); sheet.hide(); input.setEnabled(false);
  const g = theGlobe();
  g.onClose = () => input.setEnabled(true);
  g.onGo = (a, b, name) => { if (Math.abs(a) > 82) { g.say("The map ends before the poles. Pick a place nearer the equator."); return; } void fly(a, b, name); };
  g.show(lat, lon, q.heading);
}
/** Down from the sky to a place, while it is being built. */
async function fly(lat: number, lon: number, name = "", how: Arrive = {}): Promise<boolean> {
  const g = theGlobe();
  input.setEnabled(false); then(); aim = stood = null;
  if (!g.open) { const q = me(), [a, b] = land().latLon(q.x, q.z); g.show(a, b, q.heading, true); }
  try {
    await Promise.all([g.dive(lat, lon, name || townName(lat, lon)), goTo(lat, lon, how, (f, w) => g.progress(f, w))]);
    // The last stretch is through the place itself.
    if (driving) car.apply(view.camera, 0, true); else walker.apply(view.camera);
    descent = { t: 0, from: country ? 260 : 170 };
    g.hide();
    input.setEnabled(true);
    return true;
  } catch (e) { console.error(e); g.say("That place could not load. Check the connection and try another."); g.rise(); return false; }
}
/** The camera sinking from the clouds to eye height. */
let lapse = 0;
let descent: { t: number; from: number } | null = null;
function sink(dt: number): void {
  if (!descent) return;
  descent.t += dt / 3;
  if (descent.t >= 1) { descent = null; return; }
  const c = view.camera, k = (1 - descent.t) ** 3, back = new THREE.Vector3(0, 0, 1).applyQuaternion(c.quaternion).setY(0).normalize();
  c.position.y += descent.from * k; c.position.addScaledVector(back, descent.from * k * 0.45);
  const e = new THREE.Euler().setFromQuaternion(c.quaternion, "YXZ"); e.x = e.x * (1 - k) - 1.08 * Math.min(1, k * 1.6 + (k > 0 ? 0.12 * Math.sin(Math.PI * k) : 0)); c.quaternion.setFromEuler(e);
}

addEventListener("resize", () => { view.resize(); globe?.resize(); });

function frame(now: number): void {
  requestAnimationFrame(frame);
  if (globe?.open) { globe.frame(now); last = now; return; }
  if (document.hidden || busy || probing) { last = now; return; }
  // After a long wait the first frame can carry a time from before it, and time must never run backwards.
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(raw, 0.05); lapse = raw;
  last = now;
  tick(dt, input.sample(dt), now);
  if (raw < 0.25) view.adapt(raw);
  if (!busy) listen(now);
  view.render(now / 1000);
}
let roughAt = 0;
function tick(dt: number, move: ReturnType<Input["sample"]>, now: number): void {
  if (cave) return below(cave, dt, move, now);
  if (hall) return within(hall, dt, move, now);
  if (driving) {
    let limit = 1e9;
    if (country) { const s = Math.sin(car.heading), c = -Math.cos(car.heading), v = Math.max(0, car.speed); if (!country.solid(car.x + s * (30 + v * 0.8), car.z + c * (30 + v * 0.8))) limit = country.solid(car.x + s * 12, car.z + c * 12) ? 5 : 0; else if (!country.solid(car.x + s * (90 + v * 3), car.z + c * (90 + v * 3))) limit = 16; }
    // On a route the car slows for its turns, as long as the wheel is left to it.
    const bend = Math.abs(move.x) < 0.12 && nav.goal ? nav.ahead(car.x, car.z, 8)?.turn ?? 1e9 : 1e9;
    if (bend < 110) limit = Math.min(limit, Math.sqrt(36 + 7 * Math.max(0, bend - 8)));
    if (now - roughAt > 150) { roughAt = now; car.rough = { stone: 0.45, asphalt: 0.06, grass: 0.8, gravel: 0.7, sand: 0.8, wood: 0.35, snow: 0.3, water: 0.9 }[underfoot2(car.x, car.z, car.y)]; }
    car.step(move, dt, limit);
    car.apply(view.camera, dt);
  } else { turning(dt, move); walker.step(move, dt); walker.apply(view.camera); }
  sink(Math.min(lapse, 0.25));
  const q = me(), v = driving ? car.speed : 0;
  view.town = country && !hall ? country.lights : town ? 0.4 : 0;
  if (now - clockAt > 30000) refreshTime(now);
  if (country) country.update(q.x, q.z, { x: Math.sin(q.heading) * Math.min(750, v * 16), z: -Math.cos(q.heading) * Math.min(750, v * 16) }); else town!.update(q.x, q.z);
  const at = me(); // the origin may just have moved
  pigeons.update(dt, { x: at.x, z: at.z, heading: at.heading, quick: Math.abs(v) }, paving, () => !view.weather || view.weather.rain < 2 ? !country || country.town(at.x, at.z) : false);
  blow.update(dt, at, view.renderer.domElement.height, country && !cave && !hall && country.sand(at.x, at.z) ? dunes : null);
  if (GRASS) turf.update(at.x, at.z, driving || view.weary || cave || hall || !(country ?? town) ? null : lawn);
  nav.update(at.x, at.z, at.y, at.heading, driving, view.camera); pin.update(view.camera);
  if (now - whereAt > 250) {
    whereAt = now;
    menu.setWhere(land().latLon(at.x, at.z)); menu.setHeading(driving ? car.heading : walker.heading);
    if (driving) pace.textContent = ((c) => (c ? `${Math.round(Math.abs(car.speed) * 2.237)} mph` : `${Math.round(Math.abs(car.speed) * 3.6)} km/h`))(!country || mph(countryAt(country.lat, country.lon)));
  }
  if (now - lookAt > 500) { lookAt = now; look(); }
  if (now - placeAt > 1500) { placeAt = now; if (country) { boards?.update(country, at.x, at.z); void falls?.update(country, at.x, at.z).catch(() => {}); } describe(); border(at.x, at.z); void outside(); }
  if (country && now - doorAt > 400) { doorAt = now; door(at.x, at.z); }
}
// --- What is that? -------------------------------------------------------------------------------------------------
/** The name of the landmark ahead, hung over it. A tap turns us toward it and tells its story. */
const pin = new Pin(hud), what = pin.el;
let ahead: Sight | null = null, gate: Door | null = null, turnTo: { h: number; p: number } | null = null;
/** The stop just reached on a trip or walk: it keeps its pin until we have left it behind. */
let aim: Target | null = null;
/** The stop we stand at: where it is a view, its own name needs no pin. */
let stood: Sight | null = null;
/** The other thing to tell about the place ahead: the story behind a landmark, or the landmark where a story happened. */
let beside: Sight | null = null;
interface Target extends Sight { /** height of the pin above the ground */ high?: number }
const HERE = HOME.places.flatMap((a) => a[1]).map((p): Sight => { const [x, z] = p.aim ?? [p.x, p.z]; return { lat: HOME.lat - z / 111030, lon: HOME.lon + x / (111320 * Math.cos((HOME.lat * Math.PI) / 180)), name: p.name, note: p.note }; });
const spotIn = (s: Sight) => country ? country.local(s.lat, s.lon) : { x: (s.lon - HOME.lon) * 111320 * Math.cos((HOME.lat * Math.PI) / 180), z: (HOME.lat - s.lat) * 111030 };
const markOf = (s: Target) => { const p = spotIn(s), q = me(); if (s.high !== undefined) { const foot = land().heightAt(p.x, p.z, 1e6); return { ...p, y: foot + s.high, foot, clear: true }; } return { ...p, ...(country ?? town)!.mark(p.x, p.z, q.x, q.z) }; };
function look(): void {
  const q = me(), [lat, lon] = land().latLon(q.x, q.z), way = (!driving && !cave && !hall && DOORS.find((d) => Math.hypot((d.lat - lat) * 111132, (d.lon - lon) * 111320 * Math.cos((lat * Math.PI) / 180)) < d.reach)) || null;
  if (way !== gate) { gate = way; ahead = null; pin.set(way ? `Go ${way.name.replace(/^I/, "i")}` : "", "Go inside (E)", null); if (way) what.setAttribute("aria-label", what.textContent!); }
  if (way) return;
  const far = (s: Sight) => Math.hypot((s.lat - lat) * 111132, (s.lon - lon) * 111320 * Math.cos((lat * Math.PI) / 180));
  if (aim && far(aim) > 700) aim = null;
  const none = driving || cave || hall, list = (town ? HERE : (groups.near ?? []) as Sight[]).filter((s) => !(aim && alike(aim, s)) && !(stood && s.name === stood.name));
  let s = none ? null : facing(list, lat, lon, q.heading, (s) => markOf(s).clear);
  if (aim && !none && !(s && far(s) < 40 && far(aim) > 90)) s = aim;
  // What happened on the spot, once we are close to it and closer than to anything else worth naming.
  const own = none || s && s === aim ? null : facing(nearby(lat, lon, 200).filter((t) => t.name !== stood?.name), lat, lon, q.heading);
  if (own && (!s || far(own) < far(s) + 20)) { beside = s; s = own; } else beside = s ? nearby(s.lat, s.lon, 70).find((t) => t.name !== s!.name) ?? null : null;
  what.classList.toggle("tale", !!s?.tale);
  if (s?.name !== ahead?.name) { ahead = s; if (s) { pin.set(s.name, "What is this? (E)", markOf(s)); what.setAttribute("aria-label", `About ${s.name}`); } else pin.set("", "", null); }
  if (s) pin.say(((m) => (m < 12 || m > 900 ? "" : !country || mph(countryAt(lat, lon)) ? `${Math.round((m * 3.281) / 10) * 10} ft` : `${Math.round(m / 5) * 5} m`))(far(s)));
}
/** Turns the head smoothly toward what the pin marks. */
function face(s: Sight): void {
  const m = markOf(s), q = me(), c = view.camera.position, d = Math.max(4, Math.hypot(m.x - q.x, m.z - q.z)), high = Math.atan2(m.y - c.y, d);
  turnTo = { h: Math.atan2(m.x - q.x, -(m.z - q.z)), p: Math.max(-0.2, Math.min(0.5, high * 0.6)) };
}
function turning(dt: number, move: { yaw: number; pitch: number }): void {
  if (!turnTo) return; if (Math.abs(move.yaw) + Math.abs(move.pitch) > 0.002 || driving) { turnTo = null; return; }
  const k = 1 - Math.exp(-dt * 6), e = Math.atan2(Math.sin(turnTo.h - walker.heading), Math.cos(turnTo.h - walker.heading));
  walker.heading += e * k; walker.pitch += (turnTo.p - walker.pitch) * k; if (Math.abs(e) < 0.004) turnTo = null;
}
async function about(): Promise<void> {
  if (gate && !busy && !sheet.open) return void enterHall(gate, -1);
  const s = ahead, other = beside; if (!s || busy || sheet.open) return;
  face(s);
  const text = await story(s, true);
  if (ahead !== s && ahead?.name !== s.name) return;
  sheet.show(s.name, text, [...more(s), ...(other ? [[other.tale ? "What happened here" : `About ${other.name}`, () => void story(other, true).then((t) => sheet.show(other.name, t, more(other)))] as [string, () => void]] : [])]);
}
/** The way to the whole article. */
function more(s: Sight): [string, () => void][] {
  const page = s.page; return page ? [["Read more", () => void open(`https://en.wikipedia.org/wiki/${encodeURIComponent(page.replace(/ /g, "_"))}`, "_blank", "noopener")]] : [];
}
what.addEventListener("click", () => void about());
addEventListener("keydown", (e) => { if (e.code === "KeyE" && input.enabled && !e.repeat) void about(); });

// --- Carlsbad Cavern ----------------------------------------------------------------------------------------------
let doorAt = 0, armed = true, offered = false, heard = -1;
const underfoot = (lat: number, lon: number) => Math.hypot(lat - MOUTH[0], lon - MOUTH[1]) < 0.35;
/** Back to the land above, if we were below it. */
function surface(): void {
  hall?.dispose(); hall = null;
  cave?.dispose(); cave = null; view.inside = null;
  document.body.classList.remove("below");
}
/** Walks into the cave where its mouth is, and offers the elevator at the visitor center. */
function door(x: number, z: number): void {
  if (busy || driving) return;
  if (!underfoot(country!.lat, country!.lon)) return;
  const m = country!.local(MOUTH[0], MOUTH[1]), l = country!.local(LIFT[0], LIFT[1]), a = Math.hypot(m.x - x, m.z - z), b = Math.hypot(l.x - x, l.z - z);
  if (a > 18) armed = true;
  if (a < 5 && armed) { armed = false; void enter(-1); return; }
  if (b > 70) offered = false;
  if (b < 45 && !offered && !menu.open && !sheet.open) { offered = true; sheet.show("Carlsbad Cavern", "The elevators here go 755 feet down to the Big Room. You can also walk in at the Natural Entrance.", [["Take the elevator", () => void enter(-2)], ["Walk to the entrance", () => nav.set({ lat: MOUTH[0], lon: MOUTH[1], name: "Natural Entrance" })]]); }
}
/** Goes into the cave: at a stop of the tour, at its mouth (-1) or by the elevator (-2). */
async function enter(stop: number): Promise<void> {
  if (busy) return;
  busy = true; sheet.hide(); input.setEnabled(false);
  loadBar.show(stop === -2 ? "Going down" : "Carlsbad Cavern", true); loadBar.set("", 0.05);
  try {
    if (!cave) {
      const { Cave } = await import("./cave/cave");
      await new Promise((r) => setTimeout(r, 60));
      const c = new Cave();
      await c.build((f) => loadBar.set("Lighting the way", f));
      if (driving) ride(false, car.x, car.z, car.heading);
      cave = c; view.inside = c.scene;
      document.body.classList.add("below");
    }
    const c = cave, p = c.places()[stop];
    if (p) put(p.x, p.z, p.y, p.heading, p.pitch);
    else { const t = c.shape.trails[stop === -1 ? 0 : 1], i = stop === -1 ? 6 : t.n - 7, d = stop === -1 ? 1 : -1; put(t.x[i], t.z[i], t.y[i], stop === -1 ? 160 : (Math.atan2(t.x[i + d] - t.x[i], -(t.z[i + d] - t.z[i])) * 180) / Math.PI, stop === -1 ? -22 : 0); }
    c.update(walker.x, walker.z); heard = stop; descent = null;
    refreshTime(performance.now()); describe(true);
    if (p) menu.say(`${p.name}. ${p.note}`);
  } catch (e) { console.error(e); surface(); menu.say("The cave could not load. Check the connection and try again."); }
  await loadBar.finish(); input.setEnabled(true); busy = false; last = performance.now();
}
function put(x: number, z: number, y: number, dir: number, pitch: number): void { cave!.forget(); walker.place(x, z, dir, pitch); walker.y = y; cave!.resolve({ x, z }, 0.3, y); }
/** Comes out again, by the mouth or by the elevator. */
async function leave(lift: boolean): Promise<void> {
  if (busy || !cave) return;
  busy = true; armed = false; offered = true;
  loadBar.show(lift ? "Going up" : "Natural Entrance", true); loadBar.set("", 0.4);
  await new Promise((r) => setTimeout(r, lift ? 900 : 350));
  surface();
  const [lat, lon] = lift ? LIFT : MOUTH;
  if (country) {
    const p = country.local(lat, lon);
    // Out of the elevator by the visitor center's door; out of the mouth onto the path that leads away from it.
    const r = lift ? country.street(p.x, p.z, 120) : null;
    if (r) { const l = Math.hypot(r.x - p.x, r.z - p.z) || 1; r.x += ((r.x - p.x) / l) * 9; r.z += ((r.z - p.z) / l) * 9; walker.place(r.x, r.z, (Math.atan2(p.x - r.x, -(p.z - r.z)) * 180) / Math.PI, 2); } else walker.place(p.x - 11, p.z + 4, 235, 4);
    country.update(walker.x, walker.z); country.settle(walker.x, walker.z);
  }
  refreshTime(performance.now()); describe(true);
  await loadBar.finish(); busy = false; last = performance.now();
}
/** Names where we are along the trail, and lists the stops. */
function tell(c: Cave): void {
  if (title !== "Carlsbad Cavern") {
    title = "Carlsbad Cavern"; listed = "";
    document.title = "Atlas Drift · Carlsbad Cavern"; canvas.setAttribute("aria-label", "3D view inside Carlsbad Cavern");
    menu.setTown(title, CAVE_ABOUT, "");
    menu.setSights([["Inside the cave", c.places()], ["Way out", [{ id: "cave-up", name: "Elevator to the visitor center", note: "755 feet up", lat: LIFT[0], lon: LIFT[1] } as Pick]]], "", true);
  }
}
function below(c: Cave, dt: number, move: ReturnType<Input["sample"]>, now: number): void {
  walker.step(move, dt); walker.apply(view.camera);
  c.update(walker.x, walker.z);
  if (now - clockAt > 30000) refreshTime(now);
  if (now - whereAt < 250) return;
  whereAt = now;
  menu.setWhere(c.latLon(walker.x, walker.z)); menu.setHeading(walker.heading);
  const all = (stops ??= c.places()), d = all.map((p, i) => ({ i, d: Math.hypot(p.x - walker.x, p.z - walker.z) + Math.abs(p.y - walker.y) * 2 })).sort((a, b) => a.d - b.d)[0], on = c.where;
  menu.setStreet(d.d < 30 ? all[d.i].name : on?.trail === 0 ? "Natural Entrance trail" : on?.trail === 1 ? "Rest area" : "Big Room trail", `${c.depth(walker.y).toLocaleString("en-US")} feet down`);
  if (d.d < 7 && heard !== d.i) { heard = d.i; menu.say(`${all[d.i].name}. ${all[d.i].note}`); }
  const t = c.shape.trails[0];
  if (on?.trail === 0 && t.s[on.i] < 2.5) void leave(false);
  else if (Math.hypot(walker.x - c.lift[0], walker.z - c.lift[2]) < 1.6) void leave(true);
}
let stops: ReturnType<Cave["places"]> | null = null;

// --- Inside great buildings ----------------------------------------------------------------------------------------
/** Goes in by the door (-1), or straight to one of the things to see. */
async function enterHall(d: Door, stop: number): Promise<void> {
  if (busy) return;
  busy = true; sheet.hide(); input.setEnabled(false);
  gate = null; ahead = null; pin.set("", "", null);
  loadBar.show(d.name, true); loadBar.set("", 0.1);
  try {
    if (!hall || hall.plan.id !== d.id) {
      const [{ Hall }, plan] = await Promise.all([import("./inside/hall"), d.load()]), h = new Hall(plan);
      await h.build((f) => loadBar.set("", f));
      if (driving) ride(false, car.x, car.z, car.heading);
      surface(); hall = h; view.inside = h.scene;
      document.body.classList.add("below");
    }
    const h = hall, p = h.places()[stop];
    if (p) walker.place(p.x, p.z, p.heading, p.pitch);
    else { const s = h.plan.start, a = h.spot(s.x, s.z), b = h.spot(...s.to); walker.place(a.x, a.z, (Math.atan2(b.x - a.x, -(b.z - a.z)) * 180) / Math.PI, 6); }
    walker.y = p ? p.y : h.heightAt(walker.x, walker.z, h.plan.start.y === undefined ? 1e6 : h.plan.start.y + 0.5); heard = p ? stop : -1; stops = h.places(); h.update(walker.x, walker.z, walker.y);
    refreshTime(performance.now()); describe(true);
    if (p) menu.say(`${p.name}. ${p.note}`);
  } catch (e) { console.error(e); surface(); menu.say("The inside could not load. Check the connection and try again."); }
  await loadBar.finish(); input.setEnabled(true); busy = false; last = performance.now();
}
async function leaveHall(): Promise<void> {
  if (busy || !hall) return;
  const o = hall.plan.out;
  if (!country?.solid(country.local(o.lat, o.lon).x, country.local(o.lat, o.lon).z)) { // came in from far away
    loadBar.show("Going outside"); try { await goTo(o.lat, o.lon, { heading: (o.heading * Math.PI) / 180, exact: true }); } catch { menu.say("The street could not load. Check the connection."); } await loadBar.finish(); return;
  }
  busy = true; loadBar.show("Going outside", true); loadBar.set("", 0.5);
  await new Promise((r) => setTimeout(r, 300));
  surface();
  const p = country.local(o.lat, o.lon); walker.place(p.x, p.z, o.heading, 4); country.update(p.x, p.z); country.settle(p.x, p.z);
  refreshTime(performance.now()); describe(true);
  await loadBar.finish(); busy = false; last = performance.now();
}
function toldHall(h: Hall): void {
  if (title === h.plan.name) return;
  title = h.plan.name; listed = "";
  document.title = `Atlas Drift · ${title}`; canvas.setAttribute("aria-label", `3D view: ${title}`);
  menu.setTown(title.replace(/^Inside (.)/, (_, c: string) => c.toUpperCase()), h.plan.about, "");
  menu.setSights([["What to see inside", h.places()], ["Way out", [{ id: "hall-out", name: "Go outside", note: "Back to the street", lat: h.plan.out.lat, lon: h.plan.out.lon } as Pick]]], "", true);
}
/** how far a visitor stoops under a low ceiling */
let stoop = 0;
function within(h: Hall, dt: number, move: ReturnType<Input["sample"]>, now: number): void {
  walker.step(move, dt); walker.apply(view.camera);
  const low = Math.max(0, view.camera.position.y - walker.y - h.eyeAt(walker.x, walker.z, walker.y)); stoop += (low - stoop) * Math.min(1, dt * 7); view.camera.position.y -= stoop;
  if (now - clockAt > 30000) refreshTime(now);
  if (now - whereAt < 250) return;
  whereAt = now;
  h.update(walker.x, walker.z, walker.y);
  menu.setWhere(h.latLon(walker.x, walker.z)); menu.setHeading(walker.heading);
  const all = stops ?? [], d = all.map((p, i) => ({ i, d: Math.hypot(p.x - walker.x, p.z - walker.z) + Math.abs(p.y - walker.y) * 3 })).sort((a, b) => a.d - b.d)[0];
  menu.setStreet(d && d.d < 9 ? all[d.i].name : "", title.replace(/^Inside (.)/, (_, c: string) => c.toUpperCase()));
  if (d && d.d < 3.5 && heard !== d.i) { heard = d.i; menu.say(`${all[d.i].name}. ${all[d.i].note}`); }
  const e = h.spot(h.plan.exit.x, h.plan.exit.z);
  if (Math.hypot(e.x - walker.x, e.z - walker.z) < h.plan.exit.r) void leaveHall();
}

/** Crosses between Gettysburg and the country around it. */
function border(x: number, z: number): void {
  const [lat, lon] = land().latLon(x, z);
  if (town ? inHome(lat, lon, 90) : !inHome(lat, lon, 260)) return;
  const h = me().heading, out = !!town;
  loadBar.show(out ? "Leaving Gettysburg" : "Gettysburg", true);
  void (async () => {
    // Step well past the line, so that turning round does not cross it again at once.
    let a = lat, b = lon;
    if (out) for (let i = 0; i < 60 && inHome(a, b); i++) { a += ((Math.cos(h) * 10) / 111320); b += (Math.sin(h) * 10) / (111320 * Math.cos((lat * Math.PI) / 180)); }
    const r = driving;
    try { await goTo(a, b, { heading: h, drive: r }); } catch { menu.say("The way ahead could not load. Check the connection."); }
    await loadBar.finish();
  })();
}

function hint(): void {
  const el = document.createElement("div");
  el.id = "hint";
  el.textContent = phone ? "Left thumb walks, right thumb looks" : "Click to look around with the mouse, Tab to free it. W A S D to walk, Shift to run, F to drive, M for the map, R to report a problem";
  hud.append(el);
  const gone = () => { el.style.opacity = "0"; setTimeout(() => el.remove(), 900); removeEventListener("pointerdown", gone); removeEventListener("keydown", gone); };
  setTimeout(gone, 7000);
  addEventListener("pointerdown", gone);
  addEventListener("keydown", gone);
}

async function start(): Promise<void> {
  const all = HOME.places.flatMap((a) => a[1]), place = all.find((p) => p.id === params.get("at")) ?? all[0], n = (k: string, d: number) => (params.has(k) ? Number(params.get(k)) : d);
  ride(false);
  let spot: { lat: number; lon: number; heading: number; driving?: boolean } | null = null;
  const live = params.get("live")?.split(",").map(Number);
  if (live && live.every(Number.isFinite) && Math.abs(live[0]) < 82) spot = { lat: live[0], lon: live[1], heading: (n("dir", 0) * Math.PI) / 180 };
  else if (!still && !location.search) try { spot = JSON.parse(localStorage.getItem("atlas-last") ?? "null"); } catch { /* nothing saved */ }
  await Promise.all([cities(base), atlas()]);
  void tellTales(base).then(() => { menu.setTales(byKind()); listed = ""; });
  if (spot && Number.isFinite(spot.lat) && countryAt(spot.lat, spot.lon) !== "US") await world(base);
  if (spot && Number.isFinite(spot.lat) && Number.isFinite(spot.lon) && Math.abs(spot.lat) < 82 && !inHome(spot.lat, spot.lon)) {
    loadBar.show(townName(spot.lat, spot.lon));
    await goTo(spot.lat, spot.lon, live ? { heading: params.has("dir") ? spot.heading : undefined, exact: params.has("dir"), pitch: params.has("pitch") ? n("pitch", 0) : undefined } : { heading: spot.heading, exact: true, drive: spot.driving });
  } else {
    loadBar.show(HOME.region);
    const x = n("x", place.x), z = n("z", place.z);
    if (spot && inHome(spot.lat, spot.lon) && !still) await goTo(spot.lat, spot.lon, { heading: spot.heading, exact: true, drive: spot.driving });
    else { await goTo(HOME.lat - z / 111030, HOME.lon + x / (111320 * Math.cos((HOME.lat * Math.PI) / 180)), { heading: (n("dir", place.heading) * Math.PI) / 180, pitch: n("pitch", place.pitch) }); walker.place(x, z, n("dir", place.heading), n("pitch", place.pitch)); land().settle(walker.x, walker.z); }
  }
  (window as unknown as Record<string, unknown>).atlas = still ? {
    view, get world() { return town; }, get country() { return country; }, walker, car, nav,
    shot: async (x: number, z: number, dir: number, pitch: number, hour: number | null, y?: number) => {
      settings.hour = hour;
      if (town) { for (const [tx, tz] of [[-256, -256], [256, -256], [-256, 256], [256, 256], [x, z]] as const) await town.ready(tx, tz); }
      for (let i = 0; i < 40; i++) { land().update(x, z); await new Promise((r) => setTimeout(r, 15)); }
      const p = y !== undefined || !town ? { x, z } : town.snapWalk(x, z);
      walker.place(p.x, p.z, dir, pitch); land().settle(p.x, p.z); walker.apply(view.camera);
      if (y !== undefined) view.camera.position.y = y;
      refreshTime(0); land().update(x, z); turf.clear(); if (GRASS) turf.update(p.x, p.z, cave || hall ? null : lawn); view.render(0); view.render(0);
    },
  } : undefined;
  if (params.has("probe")) Object.assign(window, { atlasTale: (n: string) => travel(byKind().flatMap((k) => k[1]).find((q) => q.name === n)!), atlasStop: async (t: number, i: number) => { const l = trips(await world(base))[t].stops; await stopAt(l, i); return l[i].name; }, atlasWalker: walker, atlasSound: sound, atlasBirds: pigeons, atlasView: view, atlasHall: () => hall, atlasDoors: (id: string, k: number) => enterHall(DOORS.find((d) => d.id === id)!, k), atlasCar: car, atlasNav: nav, atlasLand: land, atlasFalls: () => falls, atlasRide: swap, atlasFly: fly, atlasEnter: enter, atlasCave: () => cave, atlasMap: () => { openMap(); return globe; }, atlasRun: async (s: number, y = 1, x = 0, run = false) => { probing = true; for (let i = 0; i < s * 60; i++) { while (busy) await new Promise((r) => setTimeout(r, 100)); tick(1 / 60, { x, y, run, yaw: 0, pitch: 0 }, performance.now()); if (i % 12 === 11) await new Promise((r) => setTimeout(r, 40)); } probing = false; } });
  if (!still) { input.setEnabled(true); last = performance.now(); requestAnimationFrame(frame); hint(); }
  // A report from inside a building or the cave leads back to the same spot.
  const inside = params.get("in"), exact = params.get("spot")?.split(",").map(Number);
  if (inside && exact?.length === 3 && exact.every(Number.isFinite)) {
    const d = DOORS.find((q) => q.id === inside); busy = false; if (d) await enterHall(d, -1); else if (inside === "cave") await enter(-1);
    if (hall || cave) { cave?.forget(); walker.place(exact[0], exact[1], n("dir", 0), n("pitch", 0)); walker.y = exact[2]; }
  }
  await loadBar.finish();
  document.body.dataset.ready = "1"; document.body.dataset.detail = "1";
}
start().catch((e) => {
  console.error(e);
  try { localStorage.removeItem("atlas-last"); } catch { /* nothing saved */ }
  boot.querySelector("p")!.textContent = "The world could not load. Check the connection and reload the page.";
});
