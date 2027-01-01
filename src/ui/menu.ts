export interface Place { id: string; name: string; note: string; x: number; z: number; heading: number; pitch: number; /** the thing to look at */ aim?: [number, number] }

/** Every address by street: number, x, z, compass heading, and so on. Fetched the first time someone searches. */
type Addresses = Record<string, number[]>;

const SHORT: Record<string, string> = { street: "st", avenue: "ave", road: "rd", drive: "dr", lane: "ln", court: "ct", place: "pl", square: "sq", highway: "hwy", alley: "aly", circle: "cir", terrace: "ter", boulevard: "blvd", extension: "ext", north: "n", south: "s", east: "e", west: "w", first: "1st", second: "2nd", third: "3rd", fourth: "4th", fifth: "5th", sixth: "6th", seventh: "7th", eighth: "8th" };
const plain = (s: string) => s.toLowerCase().replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean).map((w) => SHORT[w] ?? w);

export interface Settings { hour: number | null; /** the real weather, or a fair sky */ weather: boolean; sound: boolean; /** the view moves with each step and bump */ sway: boolean }

/** Somewhere to go: in Gettysburg by its position there, elsewhere by latitude and longitude. */
export type Pick = Place | { name: string; note: string; lat: number; lon: number };

const KEY = "atlas-drift-v3";

export function loadSettings(): Settings {
  const base: Settings = { hour: null, weather: true, sound: true, sway: !matchMedia("(prefers-reduced-motion: reduce)").matches };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    return { hour: saved.hour ?? base.hour, weather: saved.weather ?? base.weather, sound: saved.sound ?? base.sound, sway: saved.sway ?? base.sway };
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
  onChange: (s: Settings) => void = () => {};
  onMap: () => void = () => {};
  onSurprise: () => void = () => {};
  /** Journeys, listed after whatever is near. */
  journeys: Pick[] = [];
  private shown: [[string, Pick[]][], string, boolean] = [[], "", false];
  setJourneys(list: Pick[]): void { this.journeys = list; this.setSights(...this.shown); }
  /** True stories from all over the world, by kind, listed last. */
  private tales: [string, Pick[]][] = [];
  setTales(list: [string, Pick[]][]): void { this.tales = list; this.setSights(...this.shown); }
  private button: HTMLButtonElement;
  private panel: HTMLElement;
  private clock: HTMLElement;
  private where: HTMLElement;
  private street: HTMLElement;
  private town: HTMLElement;
  private coords: HTMLElement;
  private compass: HTMLElement;
  private townName = "";
  private sights: HTMLElement;
  private about: HTMLElement;
  /** Finds places anywhere, for when the built-in list has none. */
  lookup: ((text: string) => Promise<Pick[]>) | null = null;
  onReport: () => void = () => {};
  onPick: (p: Pick) => void = () => {};

  private books: Promise<Addresses> | null = null;

  private places: Place[] = [];
  private addresses = "";

  constructor(hud: HTMLElement, private settings: Settings) {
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
      <h2></h2>
      <button type="button" id="open-map">World map</button>
      <button type="button" id="surprise">Take me somewhere</button>
      <form role="search"><input id="find" type="search" placeholder="Any address or place" aria-label="Go to an address or place" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="go"></form>
      <nav id="found" aria-label="Search results" aria-live="polite" hidden></nav>
      <nav id="places" aria-label="Places"></nav>
      <h3 id="tod">Time and weather</h3>
      <p class="clock" aria-live="polite"></p>
      <label class="check"><input type="checkbox" id="live"> Follow the real time here</label>
      <input type="range" id="hour" min="0" max="24" step="0.25" aria-label="Time of day">
      <label class="check"><input type="checkbox" id="weather"> <span>The real weather here</span></label>
      <label class="check"><input type="checkbox" id="sound"> Sounds of the place</label>
      <label class="check"><input type="checkbox" id="sway"> Gentle sway as you move</label>
      <button type="button" id="report">Report a problem</button>
      <details class="about"><summary>Where this comes from</summary><div></div></details>`;
    this.sights = this.panel.querySelector("#places")!;
    this.about = this.panel.querySelector(".about div")!;
    this.clock = this.panel.querySelector(".clock")!;
    this.where = document.createElement("output");
    this.where.className = "where";
    this.where.setAttribute("aria-label", "Where you are");
    this.street = document.createElement("b"); this.town = document.createElement("span"); this.coords = document.createElement("span");
    this.where.append(this.street, this.town, this.coords);
    this.compass = document.createElement("div");
    this.compass.className = "compass";
    this.compass.setAttribute("aria-label", "Compass");
    this.compass.innerHTML = "<i></i><b>N</b>";
    hud.append(this.where, this.compass, this.panel, this.button);
    this.search();

    this.button.addEventListener("click", () => this.toggle(!this.open));
    addEventListener("keydown", (e) => { if (e.key === "Escape" && !document.body.classList.contains("map-open")) this.toggle(!this.open); });
    this.panel.querySelector("#open-map")!.addEventListener("click", () => { this.toggle(false); this.onMap(); });
    this.panel.querySelector("#surprise")!.addEventListener("click", () => { this.toggle(false); this.onSurprise(); });
    this.panel.querySelector("#report")!.addEventListener("click", () => { this.toggle(false); this.onReport(); });
    const live = this.panel.querySelector<HTMLInputElement>("#live")!;
    const hour = this.panel.querySelector<HTMLInputElement>("#hour")!;
    live.checked = settings.hour === null;
    hour.value = String(settings.hour ?? 14);
    const changed = () => { save(this.settings); this.onChange(this.settings); };
    live.addEventListener("change", () => { this.settings.hour = live.checked ? null : Number(hour.value); changed(); });
    for (const k of ["weather", "sound", "sway"] as const) { const box = this.panel.querySelector<HTMLInputElement>(`#${k}`)!; box.checked = settings[k]; box.addEventListener("change", () => { this.settings[k] = box.checked; changed(); }); }
    hour.addEventListener("input", () => { live.checked = false; this.settings.hour = Number(hour.value); changed(); });
  }

  /** Tells the menu where the visitor is. */
  setTown(name: string, about: string, addresses: string): void {
    this.townName = name; this.addresses = addresses; this.books = null;
    this.panel.querySelector("h2")!.textContent = name;
    this.about.innerHTML = about;
  }
  /** Lists what there is to see, by area. */
  setSights(areas: [string, Pick[]][], note = "", open = false): void {
    this.shown = [areas, note, open];
    this.places = areas.flatMap((a) => a[1]).filter((p): p is Place => "x" in p);
    const last = "Trips";
    this.sights.replaceChildren(...[...areas, ...(this.journeys.length ? [[last, this.journeys] as [string, Pick[]]] : [])].map(([area, list]) => {
      const d = document.createElement("details"), h = document.createElement("summary");
      d.open = open && area !== last; h.textContent = area; d.append(h, ...list.map((p) => this.row(p)));
      return d;
    }));
    if (this.tales.length) {
      const all = document.createElement("details"), h = document.createElement("summary"); all.className = "tales"; h.textContent = "True stories worldwide";
      all.append(h, ...this.tales.map(([kind, list]) => { const d = document.createElement("details"), s = document.createElement("summary"); s.textContent = kind; d.append(s, ...list.map((p) => this.row(p))); return d; }));
      this.sights.append(all);
    }
    if (note) { const p = document.createElement("p"); p.className = "note"; p.textContent = note; this.sights.prepend(p); }
  }
  private row(p: Pick): HTMLButtonElement {
    const b = document.createElement("button"), n = document.createElement("b"), s = document.createElement("span");
    b.type = "button"; n.textContent = p.name; s.textContent = p.note; b.append(n, s);
    b.addEventListener("click", () => { this.toggle(false); this.onPick(p); });
    return b;
  }

  /** Finds addresses in the built area, and places by name. */
  private search(): void {
    const box = this.panel.querySelector<HTMLInputElement>("#find")!, found = this.panel.querySelector<HTMLElement>("#found")!, list = this.panel.querySelector<HTMLElement>("#places")!;
    let hits: Pick[] = [], turn = 0;
    const show = async (): Promise<void> => {
      const mine = ++turn, words = plain(box.value);
      list.hidden = words.length > 0; found.hidden = !words.length;
      if (!words.length) { hits = []; return; }
      let book: Addresses = {}, note = "";
      if (this.addresses) try {
        book = await (this.books ??= fetch(this.addresses).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Addresses>; }));
      } catch { this.books = null; note = "Addresses could not load. Check the connection and try again."; }
      if (mine !== turn) return; // typed on meanwhile
      hits = this.match(words, book);
      const paint = (wait = "") => { found.replaceChildren(...hits.map((p) => { const b = this.row(p); b.addEventListener("click", clear); return b; })); if (!hits.length) { const p = document.createElement("p"); p.textContent = wait || note || "Nothing found by that name."; found.append(p); } };
      paint(this.lookup ? "Searching" : "");
      if (!this.lookup) return;
      await new Promise((r) => setTimeout(r, 280)); // wait for a pause in typing
      if (mine !== turn) return;
      try { const more = await this.lookup(box.value); if (mine !== turn) return; hits = [...hits, ...more.filter((m) => !hits.some((h) => h.name === m.name && h.note === m.note))].slice(0, 9); } catch { note ||= "Search did not answer. Check the connection and try again."; }
      if (mine === turn) paint();
    };
    const clear = () => { box.value = ""; box.blur(); void show(); }, go = (p: Pick) => { clear(); this.toggle(false); this.onPick(p); };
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

  setStreet(street: string, town: string): void { if (this.street.textContent !== street) this.street.textContent = street; if (this.town.textContent !== town) this.town.textContent = town; }

  setWhere([lat, lon]: [number, number]): void {
    const text = `${Math.abs(lat).toFixed(5)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(5)}° ${lon < 0 ? "W" : "E"}`;
    if (this.coords.textContent !== text) this.coords.textContent = text;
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
    document.getElementById("hint")?.remove();
    const el = document.createElement("div");
    el.id = "hint";
    el.setAttribute("role", "status");
    el.textContent = text;
    this.panel.parentElement!.append(el);
    setTimeout(() => el.remove(), 5000);
  }

  /** What it is like outside, beside its checkbox. */
  setWeather(text: string): void { this.panel.querySelector("#weather + span")!.textContent = `The real weather here${text ? `: ${text}` : ""}`; }
  /** the hour there now, from 0 to 24, and the street and town as shown */
  clock24 = 12;
  get here(): string { return [this.street.textContent, this.town.textContent].filter(Boolean).join(", "); }
  setClock(text: string, hour: number, live: boolean): void {
    this.clock24 = hour;
    this.clock.textContent = live ? `${text}, the real time here` : text;
    if (live) this.panel.querySelector<HTMLInputElement>("#hour")!.value = String(hour);
  }
}
