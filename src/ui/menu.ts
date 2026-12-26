import { searchUS } from "../live/geocode";

export interface Place { id: string; name: string; note: string; x: number; z: number; heading: number; pitch: number; lat?: number; lon?: number; face?: boolean }

/** Every address by street: number, x, z, compass heading, and so on. Fetched the first time someone searches. */
type Addresses = Record<string, number[]>;

const SHORT: Record<string, string> = { street: "st", avenue: "ave", road: "rd", drive: "dr", lane: "ln", court: "ct", place: "pl", square: "sq", highway: "hwy", alley: "aly", circle: "cir", terrace: "ter", boulevard: "blvd", extension: "ext", north: "n", south: "s", east: "e", west: "w", first: "1st", second: "2nd", third: "3rd", fourth: "4th", fifth: "5th", sixth: "6th", seventh: "7th", eighth: "8th" };
const plain = (s: string) => s.toLowerCase().replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean).map((w) => SHORT[w] ?? w);

export interface Settings { hour: number | null }

const KEY = "atlas-drift-v3";

export function loadSettings(): Settings {
  const base: Settings = { hour: null };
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
  private where: HTMLElement;
  private compass: HTMLElement;
  private places: Place[];

  private books: Promise<Addresses> | null = null;

  constructor(hud: HTMLElement, areas: [string, Place[]][], private settings: Settings, private addresses: string) {
    const places = (this.places = areas.flatMap((a) => a[1]));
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
      <h2>Atlas Drift</h2>
      <p class="survey" id="survey">Gettysburg survey lidar</p>
      <form role="search"><input id="find" type="search" placeholder="Address, town or coordinates" aria-label="Go to an address, town or coordinates" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="go"></form>
      <nav id="found" aria-label="Search results" aria-live="polite" hidden></nav>
      <nav id="places" aria-label="Places"><details id="nearby" hidden><summary>Nearby</summary><div id="nearlist"><p>Looking for nearby sights…</p></div></details>${areas.map(([area, list]) => `<details><summary>${area}</summary>` + list.map((p) => `<button type="button" data-place="${p.id}"><b>${p.name}</b><span>${p.note}</span></button>`).join("") + "</details>").join("")}</nav>
      <h3 id="tod">Time of day</h3>
      <p class="clock" aria-live="polite"></p>
      <label class="check"><input type="checkbox" id="live"> Follow the real time here</label>
      <input type="range" id="hour" min="0" max="24" step="0.25" aria-labelledby="tod">
      <details class="about"><summary>Where this comes from</summary>
        <p>Gettysburg: shapes and heights from USGS 3D Elevation Program lidar; ground colour, curbs and grave rows from Pennsylvania state aerial photography; streets, footprints and fences from © OpenStreetMap contributors (ODbL) and Overture Maps; addresses from Adams County parcels through PASDA; regimental monument names from Wikipedia's list of monuments of the Gettysburg Battlefield (CC BY-SA 4.0).</p>
        <p>Elsewhere in the United States the ground is the USGS 3D Elevation Program bare-earth model from The National Map, sampled at about 1 m where that survey exists. Building heights, roof shapes and trees are measured from USGS 3DEP lidar point clouds on the AWS Open Data Entwine tiles, which are U.S. public domain. Streets, mapped footprints, water, parks, fences, lamps, signs and crossings come from © OpenStreetMap contributors, ODbL. Where OpenStreetMap has no building outline, footprints come from FEMA and Oak Ridge National Laboratory USA Structures (CC BY 4.0), or from Microsoft US Building Footprints (ODbL) if that service is unavailable. Nearby sights come from Wikipedia geosearch and OpenStreetMap. Search uses the U.S. Census Bureau geocoder and OpenStreetMap Nominatim. Where lidar is missing, heights fall back to map tags and typical values.</p>
        <p>No photograph is shown here. Gettysburg fronts and monuments were drawn after pictures by KartaView contributors, Veggies, Piotrus, Karl Gerhardt, Marciam30, Melissa Reiling and Acroterion (CC BY-SA), Doug Kerr (CC BY-SA 2.0), Ron Shawley (CC BY 3.0), Nicolas Raymond (CC BY 2.0), Carol M. Highsmith (Library of Congress), Midnightdreary and the National Park Service. Chicago, Santa Fe, Oak Park and Hyde Street facades were checked against Wikimedia Commons pictures by Jeremy Atherton (CC BY-SA 2.5), Frank Schulenburg (CC BY-SA 4.0), Tony Hisgett (CC BY 2.0) and blmurch (CC BY 2.0). Gettysburg farm barns were checked against Wikimedia Commons pictures by Veggies (CC BY 4.0 and CC BY-SA 4.0). Library of Congress HABS and HAER surveys are public domain.</p>
      </details>`;
    this.clock = this.panel.querySelector(".clock")!;
    this.where = document.createElement("output");
    this.where.className = "where";
    this.where.setAttribute("aria-label", "Coordinates");
    this.compass = document.createElement("div");
    this.compass.id = "compass";
    this.compass.className = "compass";
    this.compass.setAttribute("aria-label", "Compass");
    this.compass.innerHTML = `<i></i><b>N</b><span>N</span>`;
    hud.append(this.where, this.compass, this.panel, this.button);
    this.search();

    this.button.addEventListener("click", () => this.toggle(!this.open));
    addEventListener("keydown", (e) => { if (e.key === "Escape") this.toggle(!this.open); });
    this.panel.querySelectorAll<HTMLButtonElement>("[data-place]").forEach((b) =>
      b.addEventListener("click", () => {
        this.toggle(false);
        this.onPlace(places.find((p) => p.id === b.dataset.place)!);
      }));
    const live = this.panel.querySelector<HTMLInputElement>("#live")!;
    const hour = this.panel.querySelector<HTMLInputElement>("#hour")!;
    live.checked = settings.hour === null;
    hour.value = String(settings.hour ?? 14);
    const changed = () => { save(this.settings); this.onChange(this.settings); };
    live.addEventListener("change", () => { this.settings.hour = live.checked ? null : Number(hour.value); changed(); });
    hour.addEventListener("input", () => { live.checked = false; this.settings.hour = Number(hour.value); changed(); });
  }

  /** Finds Gettysburg places and addresses, then anywhere in the United States. */
  private search(): void {
    const box = this.panel.querySelector<HTMLInputElement>("#find")!, found = this.panel.querySelector<HTMLElement>("#found")!, list = this.panel.querySelector<HTMLElement>("#places")!;
    let hits: Place[] = [], turn = 0, wait = 0;
    const paint = (rows: Place[], note: string) => {
      found.replaceChildren(...rows.map((p) => {
        const b = document.createElement("button"), n = document.createElement("b"), s = document.createElement("span");
        b.type = "button"; n.textContent = p.name; s.textContent = p.note; b.append(n, s);
        b.addEventListener("click", () => go(p));
        return b;
      }));
      if (!rows.length) { const p = document.createElement("p"); p.textContent = note; found.append(p); }
    };
    const show = async (): Promise<void> => {
      const mine = ++turn, words = plain(box.value), raw = box.value.trim();
      list.hidden = words.length > 0; found.hidden = !words.length;
      if (!words.length) { hits = []; return; }
      let book: Addresses = {}, note = "";
      try {
        book = await (this.books ??= fetch(this.addresses).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Addresses>; }));
      } catch { this.books = null; note = "Gettysburg addresses could not load. Check the connection and try again."; }
      if (mine !== turn) return;
      hits = this.match(words, book);
      paint(hits, hits.length ? "" : "Looking across the United States…");
      try {
        const far = await searchUS(raw);
        if (mine !== turn) return;
        const extra = far.map((h, i): Place => ({ id: `us-${i}`, name: h.name, note: h.note, x: 0, z: 0, heading: 0, pitch: 3, lat: h.lat, lon: h.lon }));
        hits = [...hits, ...extra].slice(0, 8);
        paint(hits, note || "No matching place in the United States.");
      } catch {
        if (mine !== turn) return;
        if (!hits.length) paint([], note || "Search could not reach the map services. Check the connection and try again.");
      }
    };
    const go = (p: Place) => { box.value = ""; box.blur(); void show(); this.toggle(false); this.onPlace(p); };
    box.addEventListener("input", () => { clearTimeout(wait); wait = window.setTimeout(() => void show(), 280); });
    box.form!.addEventListener("submit", (e) => { e.preventDefault(); void show().then(() => { if (hits[0]) go(hits[0]); }); });
  }

  private match(words: string[], book: Addresses): Place[] {
    const named = this.places.filter((p) => { const n = plain(p.name); return words.every((w) => n.some((k) => k.startsWith(w))); });
    const number = /^\d+$/.test(words[0]) ? Number(words[0]) : null;
    // A town, state or zip typed after the street is fine; it is dropped.
    const rest = (number === null ? words : words.slice(1)).join(" ").replace(/( gettysburg| cumberland township| straban township)?( pa| pennsylvania)?( 173\d\d)?$/, "").split(" ").filter(Boolean);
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

  setHeading(heading: number): void {
    const deg = ((heading * 180) / Math.PI + 360) % 360;
    const dial = this.compass.querySelector("i");
    if (dial) dial.style.transform = `rotate(${-deg}deg)`;
    const card = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];
    const label = this.compass.querySelector("span");
    if (label && label.textContent !== card) label.textContent = card;
    this.compass.dataset.heading = card;
  }

  setWhere([lat, lon]: [number, number]): void {
    const text = `${Math.abs(lat).toFixed(5)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(5)}° ${lon < 0 ? "W" : "E"}`;
    if (this.where.textContent !== text) this.where.textContent = text;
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

  /** Shows or hides the Nearby list. Pass null in Gettysburg. */
  setNearby(rows: { name: string; note: string; lat: number; lon: number }[] | null, message = ""): void {
    const box = this.panel.querySelector<HTMLDetailsElement>("#nearby")!;
    const list = this.panel.querySelector<HTMLElement>("#nearlist")!;
    box.hidden = rows === null;
    if (rows === null) return;
    if (!rows.length) { list.innerHTML = `<p>${message || "No nearby sights found."}</p>`; return; }
    list.replaceChildren(...rows.map((row, i) => {
      const b = document.createElement("button"), n = document.createElement("b"), s = document.createElement("span");
      b.type = "button"; b.dataset.near = String(i); n.textContent = row.name; s.textContent = row.note; b.append(n, s);
      b.addEventListener("click", () => {
        this.toggle(false);
        this.onPlace({ id: `near-${i}`, name: row.name, note: row.note, x: 0, z: 0, heading: 0, pitch: 4, lat: row.lat, lon: row.lon, face: true });
      });
      return b;
    }));
  }

  setSurvey(text: string): void {
    const el = this.panel.querySelector("#survey");
    if (el && el.textContent !== text) el.textContent = text;
  }

  setClock(text: string, hour: number, live: boolean, place = "here"): void {
    this.clock.textContent = live ? `${text} in ${place} now` : text;
    if (live) this.panel.querySelector<HTMLInputElement>("#hour")!.value = String(hour);
  }
}
