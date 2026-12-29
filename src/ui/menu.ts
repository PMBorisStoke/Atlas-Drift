export interface Place { id: string; name: string; note: string; x: number; z: number; heading: number; pitch: number }

/** Every address by street: number, x, z, compass heading, and so on. Fetched the first time someone searches. */
type Addresses = Record<string, number[]>;

const SHORT: Record<string, string> = { street: "st", avenue: "ave", road: "rd", drive: "dr", lane: "ln", court: "ct", place: "pl", square: "sq", highway: "hwy", alley: "aly", circle: "cir", terrace: "ter", boulevard: "blvd", extension: "ext", north: "n", south: "s", east: "e", west: "w", first: "1st", second: "2nd", third: "3rd", fourth: "4th", fifth: "5th", sixth: "6th", seventh: "7th", eighth: "8th" };
const plain = (s: string) => s.toLowerCase().replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean).map((w) => SHORT[w] ?? w);

export interface Settings { hour: number | null; mapillaryToken: string }

export interface DestinationLink { id: string; name: string; region: string }

const KEY = "atlas-drift-v3";

export function loadSettings(): Settings {
  const env = String(import.meta.env.VITE_MAPILLARY_TOKEN ?? "").trim();
  const base: Settings = { hour: null, mapillaryToken: env };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    return {
      ...base,
      ...saved,
      mapillaryToken: typeof saved.mapillaryToken === "string" ? saved.mapillaryToken : env,
    };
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
  onTown: (id: string) => void = () => {};
  onMap: () => void = () => {};
  private button: HTMLButtonElement;
  private panel: HTMLElement;
  private clock: HTMLElement;
  private where: HTMLElement;
  private compass: HTMLElement;
  private places: Place[];
  private townName: string;

  private books: Promise<Addresses> | null = null;

  constructor(hud: HTMLElement, areas: [string, Place[]][], private settings: Settings, private addresses: string, town = "Gettysburg", towns: DestinationLink[] = [], gettysburg = true) {
    const places = (this.places = areas.flatMap((a) => a[1]));
    this.townName = town;
    const about = gettysburg
      ? `<p>Shapes and heights: USGS 3D Elevation Program lidar. Ground colour, curbs and grave rows: Pennsylvania state aerial photography. Streets, footprints and fences: © OpenStreetMap contributors (ODbL), Overture Maps. Addresses: Adams County parcels through PASDA. Regimental monument names and places: Wikipedia's list of monuments of the Gettysburg Battlefield (CC BY-SA 4.0).</p>
        <p>No photograph is shown here. Fronts and monuments were drawn after pictures by KartaView contributors, Veggies, Piotrus, Karl Gerhardt, Marciam30, Melissa Reiling and Acroterion (CC BY-SA), Doug Kerr (CC BY-SA 2.0), Ron Shawley (CC BY 3.0), Nicolas Raymond (CC BY 2.0), Carol M. Highsmith (Library of Congress), Midnightdreary and the National Park Service.</p>`
      : `<p>Shapes and heights for ${town}: USGS 3D Elevation Program lidar and 1 m elevation on baked towns; live drop-ins use USGS 3DEP elevation when it answers, otherwise AWS Terrain Tiles; Overture Maps building heights, materials, colours, classes, and 3D parts where OpenStreetMap has none; Overture Maps Places for missing store names; and Meta/WRI canopy height for trees, with NLCD as the fallback. Streets, footprints, addresses, signs and landmarks: © OpenStreetMap contributors (ODbL). Geyser timing uses the NPS prediction table when a window is still current, then GeyserTimes, otherwise each geyser's documented typical interval. Missing building outlines: FEMA / Oak Ridge National Laboratory USA Structures (CC BY 4.0) and Microsoft US Building Footprints (ODbL). Roof and ground tint: USGS NAIP orthoimagery, sampled at bake time. Street-level colour, material, and storefront cues: Panoramax, KartaView, and Wikimedia Commons when they cover the town, and Mapillary when a client token is saved.</p>
        <p>No photograph is shown here. Walls, roofs and trees are drawn from the survey, not from pictures. The drop-in map uses a drawn OpenStreetMap street map.</p>`;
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
      <h2>${town}</h2>
      ${towns.length ? `<nav id="towns" aria-label="Towns">${towns.map((t) => `<button type="button" data-town="${t.id}"><b>${t.name}</b><span>${t.region}</span></button>`).join("")}</nav>` : ""}
      <button type="button" id="open-map">Map</button>
      <form role="search"><input id="find" type="search" placeholder="Address or place" aria-label="Go to an address or place" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="go"></form>
      <nav id="found" aria-label="Search results" aria-live="polite" hidden></nav>
      <nav id="places" aria-label="Places">${areas.map(([area, list]) => `<details><summary>${area}</summary>` + list.map((p) => `<button type="button" data-place="${p.id}"><b>${p.name}</b><span>${p.note}</span></button>`).join("") + "</details>").join("")}</nav>
      <h3 id="tod">Time of day</h3>
      <p class="clock" aria-live="polite"></p>
      <label class="check"><input type="checkbox" id="live"> Follow the real time in ${town}</label>
      <input type="range" id="hour" min="0" max="24" step="0.25" aria-labelledby="tod">
      <h3 id="mly">Mapillary token</h3>
      <p class="note">Optional. Used only to sample street-level colour and missing street details. Photos are never shown.</p>
      <input type="password" id="mapillary" autocomplete="off" spellcheck="false" placeholder="Client access token" aria-labelledby="mly">
      <details class="about"><summary>Where this comes from</summary>
        ${about}
      </details>`;
    this.clock = this.panel.querySelector(".clock")!;
    this.where = document.createElement("output");
    this.where.className = "where";
    this.where.setAttribute("aria-label", "Coordinates");
    this.compass = document.createElement("div");
    this.compass.className = "compass";
    this.compass.setAttribute("aria-label", "Compass");
    this.compass.innerHTML = "<i></i><b>N</b>";
    hud.append(this.where, this.compass, this.panel, this.button);
    this.search();

    this.button.addEventListener("click", () => this.toggle(!this.open));
    addEventListener("keydown", (e) => { if (e.key === "Escape") this.toggle(!this.open); });
    this.panel.querySelectorAll<HTMLButtonElement>("[data-place]").forEach((b) =>
      b.addEventListener("click", () => {
        this.toggle(false);
        this.onPlace(places.find((p) => p.id === b.dataset.place)!);
      }));
    this.panel.querySelectorAll<HTMLButtonElement>("[data-town]").forEach((b) =>
      b.addEventListener("click", () => this.onTown(b.dataset.town!)));
    this.panel.querySelector("#open-map")!.addEventListener("click", () => { this.toggle(false); this.onMap(); });
    const mapBtn = document.createElement("button");
    mapBtn.type = "button";
    mapBtn.className = "map-btn";
    mapBtn.setAttribute("aria-label", "Map");
    mapBtn.textContent = "Map";
    hud.append(mapBtn);
    mapBtn.addEventListener("click", () => this.onMap());
    const live = this.panel.querySelector<HTMLInputElement>("#live")!;
    const hour = this.panel.querySelector<HTMLInputElement>("#hour")!;
    live.checked = settings.hour === null;
    hour.value = String(settings.hour ?? 14);
    const token = this.panel.querySelector<HTMLInputElement>("#mapillary")!;
    token.value = settings.mapillaryToken || "";
    const changed = () => { save(this.settings); this.onChange(this.settings); };
    live.addEventListener("change", () => { this.settings.hour = live.checked ? null : Number(hour.value); changed(); });
    hour.addEventListener("input", () => { live.checked = false; this.settings.hour = Number(hour.value); changed(); });
    token.addEventListener("change", () => { this.settings.mapillaryToken = token.value.trim(); changed(); });
  }

  /** Finds addresses in the built area, and places by name. */
  private search(): void {
    const box = this.panel.querySelector<HTMLInputElement>("#find")!, found = this.panel.querySelector<HTMLElement>("#found")!, list = this.panel.querySelector<HTMLElement>("#places")!;
    let hits: Place[] = [], turn = 0;
    const show = async (): Promise<void> => {
      const mine = ++turn, words = plain(box.value);
      list.hidden = words.length > 0; found.hidden = !words.length;
      if (!words.length) { hits = []; return; }
      let book: Addresses = {}, note = "";
      try {
        book = await (this.books ??= fetch(this.addresses).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Addresses>; }));
      } catch { this.books = null; note = "Addresses could not load. Check the connection and try again."; }
      if (mine !== turn) return; // typed on meanwhile
      hits = this.match(words, book);
      found.replaceChildren(...hits.map((p) => {
        const b = document.createElement("button"), n = document.createElement("b"), s = document.createElement("span");
        b.type = "button"; n.textContent = p.name; s.textContent = p.note; b.append(n, s);
        b.addEventListener("click", () => go(p));
        return b;
      }));
      if (!hits.length) { const p = document.createElement("p"); p.textContent = note || `Not found in the area built so far, which is ${this.townName}.`; found.append(p); }
    };
    const go = (p: Place) => { box.value = ""; box.blur(); void show(); this.toggle(false); this.onPlace(p); };
    box.addEventListener("input", () => void show());
    box.form!.addEventListener("submit", (e) => { e.preventDefault(); void show().then(() => { if (hits[0]) go(hits[0]); }); });
  }

  private match(words: string[], book: Addresses): Place[] {
    const named = this.places.filter((p) => { const n = plain(p.name); return words.every((w) => n.some((k) => k.startsWith(w))); });
    const number = /^\d+$/.test(words[0]) ? Number(words[0]) : null;
    // A town, state or zip typed after the street is fine; it is dropped.
    const rest = (number === null ? words : words.slice(1)).join(" ").replace(/( gettysburg| cumberland township| straban township| santa fe| cedar city| rancho cucamonga| san francisco)?( pa| pennsylvania| nm| ca| ut| california| utah)?( \d{5})?$/, "").split(" ").filter(Boolean);
    if (!rest.length || rest.join("").length < 2) return named.slice(0, 7);
    const streets = Object.keys(book).map((name) => ({ name, k: plain(name) }))
      .filter(({ k }) => rest.every((w, i) => (i === rest.length - 1 ? k.some((q) => q.startsWith(w)) : k.includes(w))))
      .sort((a, b) => a.k.length - b.k.length || a.name.localeCompare(b.name));
    const out: Place[] = [];
    for (const { name } of streets) {
      const v = book[name], n = v.length / 4;
      let best = number === null ? n >> 1 : 0;
      if (number !== null) for (let i = 1; i < n; i++) if (Math.abs(v[i * 4] - number) < Math.abs(v[best * 4] - number)) best = i;
      const [found, x, z, heading] = v.slice(best * 4, best * 4 + 4), exact = found === number;
      out.push({ id: "address", name: number === null ? name : `${found} ${name}`, note: number === null ? "Street" : exact ? "Address" : `Closest to ${number} on this street`, x, z, heading, pitch: 3 });
    }
    if (number !== null) out.sort((a, b) => Number(b.note === "Address") - Number(a.note === "Address"));
    return [...named, ...out].slice(0, 7);
  }

  setWhere([lat, lon]: [number, number]): void {
    const text = `${Math.abs(lat).toFixed(5)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(5)}° ${lon < 0 ? "W" : "E"}`;
    if (this.where.textContent !== text) this.where.textContent = text;
  }

  setHeading(heading: number): void {
    this.compass.style.transform = `rotate(${(-heading * 180) / Math.PI}deg)`;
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

  /** A short message over the view. */
  say(text: string): void {
    const el = document.createElement("div");
    el.id = "hint";
    el.setAttribute("role", "status");
    el.textContent = text;
    this.panel.parentElement!.append(el);
    setTimeout(() => el.remove(), 5000);
  }

  setClock(text: string, hour: number, live: boolean): void {
    this.clock.textContent = live ? `${text} in ${this.townName} now` : text;
    if (live) this.panel.querySelector<HTMLInputElement>("#hour")!.value = String(hour);
  }
}
