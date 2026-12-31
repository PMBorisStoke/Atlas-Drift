import * as THREE from "three";
import { placeOf, type City } from "../us/where";
import { sights, type Sight } from "../us/sights";
import type { Pick } from "./menu";
import type { Lane } from "./globe.worker";

const R = 6371, RAD = Math.PI / 180, FOV = 40;
/** How deep the drawn squares go, and the height in km below which each depth is wanted. */
const LEVELS: [number, number][] = [[7, 1700], [9, 420], [11, 95], [13, 24], [15, 4.4]];
/** as near as the map comes, in km */
const LOW = 0.55;
const PHONE = matchMedia("(pointer: coarse)").matches;

/** Place on a globe of radius one: y is north. */
export function onGlobe(lat: number, lon: number, r = 1, out = new THREE.Vector3()): THREE.Vector3 {
  const c = Math.cos(lat * RAD) * r;
  return out.set(c * Math.sin(lon * RAD), Math.sin(lat * RAD) * r, c * Math.cos(lon * RAD));
}
const latOf = (v: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) / RAD, rowOf = (lat: number) => (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), mix = (a: number, b: number, t: number) => a + (b - a) * t, step = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

interface Tile { lanes?: Label[]; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null; born: number; seen: number; z: number; failed?: number }
interface Label { el: HTMLElement; at: THREE.Vector3; rank: number; from: number; to: number; w: number; h: number; pick?: Pick; seen: boolean; /** a street: which way it runs, and how long its straight is in km */ turn?: number; long?: number }
interface Tools { towns: () => Promise<City[]>; name: (lat: number, lon: number) => string; find: (text: string) => Promise<Pick[]> }

/** light on the ground: by day as painted, by night dim and blue, warm along the edge between them */
const LIGHT = `uniform vec3 uSun; uniform float uDay; vec3 lit(vec3 c, vec3 n){ if(uDay>.99) return c; float s=mix(dot(n,uSun),1.,uDay), d=smoothstep(-.18,.22,s); vec3 night=c*vec3(.30,.38,.60)+vec3(.0,.006,.02); c=mix(night,c,d); return c+vec3(.30,.12,.02)*c*exp(-pow(s*9.,2.)); }`;

/**
 * The world map: a globe that turns under the finger, comes closer as one zooms, and is flown down from to walk.
 * Everything on it is a drawing. The far view was painted ahead of time, the near view is drawn from map data as one approaches.
 */
export class Globe {
  open = false;
  onClose: () => void = () => {};
  onGo: (lat: number, lon: number, name: string) => void = () => {};
  private el: HTMLElement;
  private layer: HTMLElement;
  private card: HTMLElement;
  private note: HTMLElement;
  private mist: HTMLElement;
  private bar: HTMLElement;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 1e-5, 20);
  private uSun = { value: new THREE.Vector3(0, 0, 1) };
  private uTime = { value: 0 };
  /** close up the map is read, not looked at: then it is bright at any hour */
  private uDay = { value: 0 };
  private uHigh = { value: 1 };
  private tiles = new Map<string, Tile>();
  private queue: { key: string; z: number; x: number; y: number; q: number }[] = [];
  private busy = 0;
  private workers: Worker[] = [];
  private calls = new Map<number, (r: { got?: ImageBitmap; names?: Lane[]; error?: string }) => void>();
  private ids = 0;
  private labels: Label[] = [];
  private pin: THREE.Vector3 | null = null;
  private pinEl: HTMLElement;
  private lat = 39; private lon = -97; private alt = 9000;
  private v = { lat: 0, lon: 0, zoom: 0 };
  private flight: { t: number; ms: number; a: [number, number, number]; b: [number, number, number]; hump: number; done: () => void } | null = null;
  private touch = new Map<number, { x: number; y: number }>();
  private down = { x: 0, y: 0, t: 0, moved: false, wide: 0 };
  private last = 0;
  private diving = false;
  private built = false;
  /** squares the flight down will need */
  private wanted: { key: string; z: number; x: number; y: number; q: number }[] = [];
  private sightKey = "";
  private showing: Label[] = [];
  private labelAt = 0;

  constructor(hud: HTMLElement, private renderer: THREE.WebGLRenderer, private base: string, private tools: Tools) {
    this.el = document.createElement("section");
    this.el.className = "globe"; this.el.hidden = true; this.el.setAttribute("aria-label", "World map");
    this.el.innerHTML = `<div class="names"></div><div class="pin" hidden><svg viewBox="0 0 24 32" aria-hidden="true"><path d="M12 31C12 31 22 18.500 22 11A10 10 0 0 0 2 11c0 7.500 10 20 10 20z"/><circle cx="12" cy="11" r="3.800"/></svg></div>
      <button type="button" class="back" aria-label="Close the map">×</button>
      <form role="search"><input type="search" placeholder="Fly to any address or place" aria-label="Fly to an address or place" autocomplete="off" spellcheck="false" enterkeyhint="go"><nav hidden></nav></form>
      <div class="near"><button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button></div>
      <article class="card" hidden></article><p class="said" role="status" hidden></p>`;
    this.mist = document.createElement("div"); this.mist.className = "mist"; this.mist.innerHTML = "<h2></h2><p></p><b><i></i></b>";
    hud.append(this.el, this.mist);
    this.layer = this.el.querySelector(".names")!; this.pinEl = this.el.querySelector(".pin")!; this.card = this.el.querySelector(".card")!; this.note = this.el.querySelector(".said")!; this.bar = this.mist.querySelector("i")!;
    this.el.querySelector(".back")!.addEventListener("click", () => this.close());
    const [near, wide] = this.el.querySelectorAll<HTMLButtonElement>(".near button");
    near.addEventListener("click", () => void this.to(this.lat, this.lon, this.alt / 2.6, 700)); wide.addEventListener("click", () => void this.to(this.lat, this.lon, this.alt * 2.6, 700));
    addEventListener("keydown", (e) => { if (!this.open || this.diving) return; if (e.key === "Escape") { e.stopImmediatePropagation(); this.close(); } if ((e.target as HTMLElement).tagName === "INPUT") return; if (e.key === "+" || e.key === "=") near.click(); if (e.key === "-") wide.click(); const k = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]; if (k) { e.preventDefault(); const s = this.alt / 60; this.v.lat = k[0] * s * 0.6; this.v.lon = k[1] * s * 0.8; } }, true);
    this.hands(); this.seek();
  }

  // --- Making it ----------------------------------------------------------------------------------------------------
  private async build(): Promise<void> {
    if (this.built) return;
    this.built = true;
    const flat = { depthTest: false, depthWrite: false, toneMapped: false } as const;
    const load = (n: string) => { const t = new THREE.TextureLoader().load(`${this.base}data/map/${n}`); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.wrapS = n === "world.webp" ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; return t; };
    const ball = new THREE.SphereGeometry(1, 128, 96).rotateY(-Math.PI / 2);
    const land = new THREE.Mesh(ball, new THREE.ShaderMaterial({ ...flat, transparent: true, uniforms: { uDay: this.uDay, uWorld: { value: load("world.webp") }, uUsa: { value: load("usa.webp") }, uSun: this.uSun },
      vertexShader: "varying vec3 n; void main(){ n=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `varying vec3 n; uniform sampler2D uWorld,uUsa; ${LIGHT}
        void main(){ vec3 p=normalize(n); float lon=atan(p.x,p.z), lat=asin(clamp(p.y,-1.,1.)); vec2 g=vec2(degrees(lon),degrees(lat));
          vec2 w=vec2(g.x/360.+.5,g.y/180.+.5); vec3 c=textureGrad(uWorld,w,dFdx(abs(w.x-.5)<.45?w:vec2(fract(w.x+.5),w.y)),dFdy(abs(w.x-.5)<.45?w:vec2(fract(w.x+.5),w.y))).rgb;
          vec2 u=vec2((g.x+128.)/64.,(g.y-23.)/28.); vec2 e=min(u,1.-u); float k=smoothstep(0.,.02,min(e.x,e.y)); if(k>0.) c=mix(c,texture2D(uUsa,u).rgb,k);
          float l=dot(c,vec3(.3,.59,.11)), sea=smoothstep(.02,.16,c.b-c.r); c=mix(mix(vec3(l),c,.78)*vec3(.96,.97,.95), vec3(.42,.616,.725)*(.52+l*1.02), sea);
          gl_FragColor=vec4(lit(c,p),1.); }` }));
    land.renderOrder = 1;
    // Thin air seen edge on: a glow just inside the rim and one outside it.
    const rim = new THREE.Mesh(ball, new THREE.ShaderMaterial({ ...flat, transparent: true, uniforms: { uSun: this.uSun }, vertexShader: "varying vec3 n,v; void main(){ n=position; v=(modelMatrix*vec4(position,1.)).xyz-cameraPosition; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying vec3 n,v; uniform vec3 uSun; void main(){ float e=1.-abs(dot(normalize(n),normalize(v))); float s=smoothstep(-.35,.4,dot(normalize(n),uSun)); gl_FragColor=vec4(mix(vec3(.16,.26,.5),vec3(.62,.83,1.),s),pow(e,3.2)*.85); }" }));
    rim.renderOrder = 20;
    const air = new THREE.Mesh(new THREE.SphereGeometry(1.09, 96, 64), new THREE.ShaderMaterial({ ...flat, transparent: true, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: { uSun: this.uSun }, vertexShader: "varying vec3 n; void main(){ n=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying vec3 n; uniform vec3 uSun; void main(){ vec3 d=normalize(n-cameraPosition); float b=length(cross(cameraPosition,d)); float h=(b-1.)/.09; if(h>1.) discard; float a=exp(-max(h,0.)*5.5)*(1.-h); float s=smoothstep(-.35,.5,dot(normalize(cameraPosition+d*max(-dot(cameraPosition,d),0.)),uSun)); gl_FragColor=vec4(mix(vec3(.05,.10,.26),vec3(.33,.62,1.),s)*a,1.); }" }));
    air.renderOrder = 0;
    const cloud = new THREE.Mesh(new THREE.SphereGeometry(1.004, 96, 64), new THREE.ShaderMaterial({ ...flat, transparent: true, uniforms: { uSun: this.uSun, uTime: this.uTime, uHigh: this.uHigh }, vertexShader: "varying vec3 n; void main(){ n=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `varying vec3 n; uniform vec3 uSun; uniform float uTime,uHigh;
        float h(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float f(vec3 x){ vec3 i=floor(x),w=fract(x); w=w*w*(3.-2.*w); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),w.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),w.x),w.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),w.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),w.x),w.y),w.z); }
        void main(){ if(uHigh<.01) discard; vec3 p=normalize(n)*vec3(3.2,5.4,3.2)+vec3(uTime*.006,0.,uTime*.004); p+=.9*vec3(f(p*1.3+4.),f(p*1.3+9.),f(p*1.3+2.)); float a=f(p)*.5+f(p*2.3)*.27+f(p*5.1)*.14+f(p*11.)*.09; a=smoothstep(.52,.78,a); float s=smoothstep(-.2,.25,dot(normalize(n),uSun)); gl_FragColor=vec4(mix(vec3(.16,.2,.32),vec3(1.),s),a*.62*uHigh); }` }));
    cloud.renderOrder = 15;
    const star = new Float32Array(4200), size = new Float32Array(1400);
    for (let i = 0; i < 1400; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, c = Math.sqrt(1 - u * u); star.set([Math.cos(a) * c * 9, u * 9, Math.sin(a) * c * 9], i * 3); size[i] = 0.6 + Math.random() ** 6 * 2.4; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(star, 3)); sg.setAttribute("s", new THREE.BufferAttribute(size, 1));
    const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ ...flat, transparent: true, uniforms: { k: { value: Math.min(2, devicePixelRatio) } }, vertexShader: "attribute float s; uniform float k; varying float a; void main(){ a=min(1.,s*.6); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=(s+.6)*k; }", fragmentShader: "varying float a; void main(){ gl_FragColor=vec4(.9,.93,1.,a*(1.-smoothstep(.2,.5,length(gl_PointCoord-.5)))); }" }));
    stars.renderOrder = -1; stars.frustumCulled = false;
    this.scene.add(stars, air, land, rim, cloud);
    for (let i = 0; i < 2; i++) {
      const w = new Worker(new URL("./globe.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e) => { const c = this.calls.get(e.data.id); this.calls.delete(e.data.id); c?.(e.data); };
      this.workers.push(w);
    }
    // Borders.
    void fetch(`${this.base}data/map/lines.json`).then((r) => r.json()).then((j: { states: number[][]; lands: number[][] }) => {
      for (const [set, a] of [[j.lands, 0.6], [j.states, 0.4]] as const) {
        const p: number[] = [], one = (lat: number, lon: number) => p.push(...onGlobe(lat, lon).toArray());
        for (const l of set) for (let i = 2; i < l.length; i += 2) { const n = Math.max(1, Math.ceil(Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]) / 300)); for (let k = 0; k < n; k++) for (const t of [k / n, (k + 1) / n]) one(mix(l[i - 1], l[i + 1], t) / 200, mix(l[i - 2], l[i], t) / 200); }
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
        const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ ...flat, transparent: true, vertexShader: "varying float f; void main(){ vec3 v=cameraPosition-position; f=step(0.,dot(position,v)); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: `varying float f; void main(){ if(f<.5) discard; gl_FragColor=vec4(1.,.98,.9,${a.toFixed(2)}); }` }));
        m.renderOrder = 14; this.scene.add(m);
      }
    });
    void this.tools.towns().then((all) => {
      const p: number[] = [], s: number[] = [];
      const big = all.filter((c) => !c.note).sort((a, b) => b.pop - a.pop), famous = all.filter((c) => c.note);
      const sight = (c: City, i: number) => { this.known.add(c.name); this.name(c.name, "sight", c.lat, c.lon, 330 + i, 0, 900, { name: c.name, note: c.note!, lat: c.lat, lon: c.lon }); };
      big.forEach((c, i) => {
        if (i === 330) famous.forEach(sight);
        p.push(...onGlobe(c.lat, c.lon).toArray()); s.push(Math.min(1, Math.sqrt(c.pop / 1500)));
        this.name(c.name, "city", c.lat, c.lon, i, 0, i < 60 ? 7000 : i < 150 ? 3600 : i < 330 ? 1700 : i < 1000 ? 700 : i < 2800 ? 260 : 90, { name: c.name, note: placeOf(c), lat: c.lat, lon: c.lon });
      });
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("s", new THREE.Float32BufferAttribute(s, 1));
      // Towns glow on the night side.
      const m = new THREE.Points(g, new THREE.ShaderMaterial({ ...flat, transparent: true, blending: THREE.AdditiveBlending, uniforms: { uSun: this.uSun, uHigh: this.uHigh, k: { value: Math.min(2, devicePixelRatio) } }, vertexShader: "attribute float s; uniform vec3 uSun; uniform float k; varying float a; void main(){ a=(1.-smoothstep(-.12,.06,dot(position,uSun)))*step(0.,dot(position,cameraPosition-position))*(.35+.65*s); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=(4.+16.*s)*k; }", fragmentShader: "varying float a; uniform float uHigh; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(1.,.76,.42,1.)*a*uHigh*(exp(-d*d*9.)+.25*exp(-d*3.5))*(1.-smoothstep(.8,1.,d)); }" }));
      m.renderOrder = 16; m.frustumCulled = false; this.scene.add(m);
    });
  }
  private name(text: string, kind: string, lat: number, lon: number, rank: number, from: number, to: number, pick?: Pick): Label {
    const el = document.createElement(pick ? "button" : "span");
    if (pick) { (el as HTMLButtonElement).type = "button"; el.addEventListener("click", () => this.choose(pick)); }
    el.className = kind; el.textContent = text;
    const l: Label = { el, at: onGlobe(lat, lon), rank, from, to, w: text.length * 7.5 + 14, h: 20, pick, seen: false };
    this.labels.push(l);
    return l;
  }

  // --- Coming and going -----------------------------------------------------------------------------------------------
  /** Opens above a place and draws back until the land around it is in sight. */
  show(lat: number, lon: number, _heading: number, brief = false): void {
    void this.build();
    this.open = true; this.last = performance.now(); this.diving = brief;
    this.lat = lat; this.lon = lon; this.alt = 3; this.v = { lat: 0, lon: 0, zoom: 0 };
    this.el.hidden = false; this.el.classList.toggle("brief", brief);
    document.body.classList.add("map-open");
    this.pin = null; this.pinEl.hidden = this.card.hidden = this.note.hidden = true;
    const d = new Date(), day = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
    onGlobe(-23.44 * Math.cos(((day + 10) / 365.25) * 2 * Math.PI), -15 * (d.getUTCHours() + d.getUTCMinutes() / 60 - 12), 1, this.uSun.value);
    this.resize();
    this.cloud(true, "", true); requestAnimationFrame(() => this.cloud(false));
    if (!brief) void this.to(lat, lon, innerWidth < innerHeight ? 5200 : 3400, 2600);
  }
  close(): void { if (!this.open) return; this.cloud(true, ""); this.diving = true; void this.to(this.lat, this.lon, Math.max(3, this.alt * 0.5), 420).then(() => { this.hide(); this.onClose(); }); }
  hide(): void {
    this.open = this.diving = false; this.el.hidden = true; document.body.classList.remove("map-open");
    this.queue.length = this.wanted.length = 0; this.flight = null;
    for (const [k, t] of this.tiles) if (t.z > 7) this.drop(k, t);
    this.cloud(false);
  }
  /** Flies to a place and down through the clouds. Resolves when there is nothing left to do but land. */
  async dive(lat: number, lon: number, name: string): Promise<void> {
    this.diving = true; this.el.classList.add("brief"); this.card.hidden = true; this.note.hidden = true;
    this.pin = onGlobe(lat, lon); this.pinEl.hidden = false;
    this.mist.querySelector("h2")!.textContent = name; this.progress(0, "");
    const c = Math.cos(lat * RAD), far = Math.hypot(lat - this.lat, (lon - this.lon) * c) * 111;
    this.wanted = LEVELS.slice(1).flatMap(([z], i) => { const n = 2 ** z, u = ((lon + 180) / 360) * n, v = rowOf(lat) * n, x = Math.floor(u), y = Math.floor(v), a = u - x < 0.5 ? -1 : 1; return [[0, 0], [0, -1], [a, 0], [a, -1], ...(z === 9 ? [] : [[-a, 0], [-a, -1]])].map(([p, q], k) => ({ key: `${z}/${x + p}/${y + q}`, z, x: x + p, y: y + q, q: -20 + i * 3 + k })); });
    await this.to(lat, lon, 9, Math.min(5200, 2400 + Math.sqrt(far) * 45 + Math.abs(Math.log(this.alt / 9)) * 220));
    this.pinEl.hidden = true;
    this.cloud(true, name);
    await this.to(lat, lon, 1.6, 900);
  }
  rise(): void { this.diving = false; this.wanted.length = 0; this.el.classList.remove("brief"); this.cloud(false); void this.to(this.lat, this.lon, 900, 1600); }
  progress(f: number, what: string): void { this.bar.style.transform = `scaleX(${f})`; this.mist.querySelector("p")!.textContent = what; }
  private cloud(on: boolean, name = "", now = false): void { this.mist.classList.toggle("now", now); this.mist.classList.toggle("named", !!name); this.mist.classList.toggle("on", on); }
  say(text: string): void { this.note.textContent = text; this.note.hidden = false; setTimeout(() => { if (this.note.textContent === text) this.note.hidden = true; }, 5000); }

  private to(lat: number, lon: number, alt: number, ms: number): Promise<void> {
    this.flight?.done();
    lon = this.lon + ((((lon - this.lon) % 360) + 540) % 360) - 180;
    alt = Math.max(LOW, Math.min(16000, alt));
    const far = Math.hypot(lat - this.lat, (lon - this.lon) * Math.cos(lat * RAD)) * 111, top = Math.min(9000, far * 1.1), hump = Math.max(0, Math.log(top / Math.max(this.alt, alt)));
    this.v = { lat: 0, lon: 0, zoom: 0 };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) ms = Math.min(ms, 350);
    return new Promise((done) => { this.flight = { t: performance.now(), ms, a: [this.lat, this.lon, this.alt], b: [lat, lon, alt], hump, done }; });
  }

  // --- Hands ----------------------------------------------------------------------------------------------------------
  private hands(): void {
    const el = this.el, tilted = () => 1 / Math.cos(this.tilt() * 0.8);
    /** degrees of the globe under one pixel */
    const per = () => (Math.min(this.alt, R * 1.1) * 2 * Math.tan((FOV / 2) * RAD)) / innerHeight / 111;
    el.addEventListener("pointerdown", (e) => {
      if (this.diving || (e.target as HTMLElement).closest("button,form,article")) return;
      el.setPointerCapture(e.pointerId); this.touch.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.flight?.done(); this.flight = null; this.v = { lat: 0, lon: 0, zoom: 0 };
      if (this.touch.size === 1) this.down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, wide: 0 }; else { this.down.moved = true; const [a, b] = [...this.touch.values()]; this.down.wide = Math.hypot(a.x - b.x, a.y - b.y); }
      (document.activeElement as HTMLElement | null)?.blur?.();
    });
    el.addEventListener("pointermove", (e) => {
      const p = this.touch.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y, n = this.touch.size, k = per() / n;
      p.x = e.clientX; p.y = e.clientY;
      if (!this.down.moved && Math.hypot(p.x - this.down.x, p.y - this.down.y) < 7) return;
      this.down.moved = true;
      const a = (-dx * k) / Math.max(0.25, Math.cos(this.lat * RAD)), b = dy * k * tilted();
      this.lon += a; this.lat = Math.max(-80, Math.min(84, this.lat + b));
      this.v.lon = mix(this.v.lon, a * 60, 0.35); this.v.lat = mix(this.v.lat, b * 60, 0.35); this.down.t = performance.now();
      if (n === 2) { const [q, r] = [...this.touch.values()], w = Math.hypot(q.x - r.x, q.y - r.y); if (this.down.wide) this.alt = Math.max(LOW, Math.min(16000, this.alt * (this.down.wide / w))); this.down.wide = w; }
    });
    const up = (e: PointerEvent) => {
      if (!this.touch.delete(e.pointerId)) return;
      this.down.wide = 0;
      if (this.touch.size) return;
      if (performance.now() - this.down.t > 90 && this.down.moved) this.v.lat = this.v.lon = 0;
      if (!this.down.moved && e.type === "pointerup") { const at = this.under(e.clientX, e.clientY); if (at) this.choose({ name: this.tools.name(...at), note: `${Math.abs(at[0]).toFixed(4)}° ${at[0] < 0 ? "S" : "N"}, ${Math.abs(at[1]).toFixed(4)}° ${at[1] < 0 ? "W" : "E"}`, lat: at[0], lon: at[1] }); }
    };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", (e) => {
      if (this.diving || (e.target as HTMLElement).closest("nav")) return;
      e.preventDefault(); this.flight?.done(); this.flight = null;
      const s = Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1)));
      this.v.zoom = Math.max(-7, Math.min(7, this.v.zoom + s * (e.ctrlKey ? 0.06 : 0.02)));
      if (s < 0) { const at = this.under(e.clientX, e.clientY); if (at) { const k = Math.min(0.12, -s * 0.0011); this.lat += (at[0] - this.lat) * k; this.lon += (((at[1] - this.lon + 540) % 360) - 180) * k; } }
    }, { passive: false });
  }
  /** Latitude and longitude at a point of the screen. */
  private under(x: number, y: number): [number, number] | null {
    const d = new THREE.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(this.camera).sub(this.camera.position).normalize(), o = this.camera.position, b = o.dot(d), c = o.lengthSq() - 1, q = b * b - c;
    if (q < 0) return null;
    const p = o.clone().addScaledVector(d, -b - Math.sqrt(q)).normalize();
    return [Math.asin(p.y) / RAD, Math.atan2(p.x, p.z) / RAD];
  }
  private choose(p: Pick): void {
    if ("x" in p || this.diving) return;
    this.pin = onGlobe(p.lat, p.lon); this.pinEl.hidden = false;
    const h = document.createElement("h2"), n = document.createElement("p"), go = document.createElement("button"), x = document.createElement("button");
    h.textContent = p.name; n.textContent = p.note; go.type = x.type = "button"; go.className = "main"; go.textContent = "Fly here"; x.className = "x"; x.textContent = "×"; x.setAttribute("aria-label", "Close");
    go.addEventListener("click", () => this.onGo(p.lat, p.lon, p.name));
    x.addEventListener("click", () => { this.card.hidden = true; this.pin = null; this.pinEl.hidden = true; });
    this.card.replaceChildren(h, n, go, x); this.card.hidden = false; this.note.hidden = true;
    if (this.alt > 140) void this.to(p.lat, p.lon, Math.max(70, this.alt * 0.42), 1300); else void this.to(p.lat, p.lon, this.alt, 600);
  }
  private seek(): void {
    const form = this.el.querySelector("form")!, box = form.querySelector("input")!, list = form.querySelector("nav")!;
    let turn = 0, hits: Pick[] = [];
    const go = (p: Pick) => { box.value = ""; box.blur(); list.hidden = true; this.choose(p); };
    const look = async () => {
      const mine = ++turn, q = box.value.trim();
      if (q.length < 2) { list.hidden = true; hits = []; return; }
      await new Promise((r) => setTimeout(r, 260));
      if (mine !== turn) return;
      let bad = false;
      try { const got = await this.tools.find(q); if (mine !== turn) return; hits = got.slice(0, 6); } catch { bad = true; hits = []; }
      if (mine !== turn) return;
      list.hidden = false;
      list.replaceChildren(...hits.map((p) => { const b = document.createElement("button"), n = document.createElement("b"), s = document.createElement("span"); b.type = "button"; n.textContent = p.name; s.textContent = p.note; b.append(n, s); b.addEventListener("click", () => go(p)); return b; }));
      if (!hits.length) list.textContent = bad ? "Search did not answer. Check the connection." : "Nothing found by that name.";
    };
    box.addEventListener("input", () => void look());
    form.addEventListener("submit", (e) => { e.preventDefault(); void look().then(() => { if (hits[0]) go(hits[0]); }); });
  }

  // --- Every frame ----------------------------------------------------------------------------------------------------
  resize(): void { this.camera.aspect = innerWidth / Math.max(1, innerHeight); this.camera.updateProjectionMatrix(); }
  /** Looks straight down from space, leans forward over the mountains, and levels out again to read the streets. */
  private tilt(): number { const a = Math.log(this.alt); return 0.85 * (1 - step(Math.log(40), Math.log(1500), a)) * (this.diving ? 1 : step(Math.log(18), Math.log(110), a)); }

  frame(now: number): void {
    if (!this.open) return;
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.uTime.value = now / 1000;
    const f = this.flight;
    if (f) {
      const t = Math.max(0, Math.min(1, (now - f.t) / f.ms)), e = ease(t), turn = f.hump ? ease(step(0.08, 0.8, t)) : e;
      this.lat = mix(f.a[0], f.b[0], turn); this.lon = mix(f.a[1], f.b[1], turn);
      this.alt = Math.exp(mix(Math.log(f.a[2]), Math.log(f.b[2]), e) + f.hump * Math.sin(Math.PI * e) ** 1.2);
      if (t >= 1) { this.flight = null; f.done(); }
    } else if (!this.touch.size) {
      const k = Math.exp(-dt * 3.2);
      this.lat = Math.max(-80, Math.min(84, this.lat + this.v.lat * dt)); this.lon += this.v.lon * dt; this.v.lat *= k; this.v.lon *= k;
      this.alt = Math.max(LOW, Math.min(16000, this.alt * Math.exp(this.v.zoom * dt))); this.v.zoom *= Math.exp(-dt * 7);
      if (this.diving) this.lat += dt * 0.0012;
    }
    this.lon = ((((this.lon + 180) % 360) + 360) % 360) - 180;
    if (f) { const s = Math.round((f.a[1] - this.lon) / 360); if (s) { f.a[1] -= s * 360; f.b[1] -= s * 360; } }
    this.uDay.value = this.diving ? 0 : 1 - step(Math.log(30), Math.log(400), Math.log(this.alt));
    this.uHigh.value = step(300, 1500, this.alt);
    const c = this.camera, at = onGlobe(this.lat, this.lon), up = at.clone(), north = onGlobe(this.lat + 0.01, this.lon).sub(at).normalize(), a = this.alt / R, t = this.tilt();
    north.addScaledVector(up, -north.dot(up)).normalize();
    c.near = Math.max(1e-5, a * 0.05); c.far = 24;
    c.position.copy(at).addScaledVector(up, a * Math.cos(t)).addScaledVector(north, -a * Math.sin(t));
    c.up.copy(north); c.lookAt(at); c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.cover(now);
    if (now - this.labelAt > 0) this.write(now);
    const r = this.renderer, tone = r.toneMapping, shade = r.shadowMap.enabled;
    r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = false; r.setClearColor("#05090f", 1);
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.render(this.scene, c);
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = tone; r.shadowMap.enabled = shade;
  }

  /** Chooses the squares worth drawing here and gives back those left behind. */
  private cover(now: number): void {
    this.queue.length = 0;
    for (const [z, below] of LEVELS) {
      if (this.alt > below || z > 7 && this.alt > below) continue;
      if (this.flight && z > 7 && this.alt > below * 0.7 && this.flight.b[2] < this.alt * 0.5) continue;
      const n = 2 ** z, dest = this.flight && this.flight.b[2] < below, spots: [number, number][] = [[this.lat, this.lon]];
      if (dest && !this.flight!.hump) spots.push([this.flight!.b[0], this.flight!.b[1]]);
      for (const [la, lo] of spots) {
        const u = ((lo + 180) / 360) * n, v = rowOf(la) * n, size = (40075 * Math.cos(la * RAD)) / n, half = this.alt * Math.tan((FOV / 2) * RAD), reach = Math.min(z === 7 ? 4.5 : PHONE ? 2.2 : 3, (half * Math.max(1, this.camera.aspect) * 1.15) / size + 0.2), ahead = Math.min(1.6, (half * Math.sin(this.tilt()) * 1.3) / size);
        for (let y = Math.floor(v - reach - ahead); y <= v + reach; y++) for (let x = Math.floor(u - reach); x <= u + reach; x++) {
          if (y < 0 || y >= n) continue;
          const la2 = latOf((y + 0.5) / n), lo2 = ((x + 0.5) / n) * 360 - 180;
          if (z === 7 && (la2 < 23.5 || la2 > 50.5 || lo2 < -126.6 || lo2 > -64)) continue; // painted ahead for the United States only
          const key = `${z}/${x}/${y}`, t = this.tiles.get(key);
          if (t) { t.seen = now; if (!t.failed || now - t.failed < 15000) continue; }
          this.queue.push({ key, z, x, y, q: Math.hypot(x + 0.5 - u, y + 0.5 - v) + (z === 7 ? 0 : 1) });
        }
      }
    }
    for (const w of this.wanted) { const t = this.tiles.get(w.key); if (t) t.seen = now; else this.queue.push(w); }
    this.queue.sort((a, b) => a.q - b.q);
    while (this.busy < 5 && this.queue.length) void this.lay(this.queue.shift()!);
    for (const [k, t] of this.tiles) {
      const m = t.mesh;
      if (m) { m.material.uniforms.a.value = Math.min(1, (now - t.born) / 450) * (t.z === 7 ? 1 - step(1150, 1700, this.alt) : 1); m.visible = this.alt < LEVELS.find((l) => l[0] === t.z)![1] * 1.25; }
      if (now - t.seen > (t.z === 7 ? 60000 : 9000) && (m || t.failed)) this.drop(k, t);
    }
  }
  private drop(k: string, t: Tile): void { for (const l of t.lanes ?? []) { l.el.remove(); this.lanes.delete(l); } if (t.mesh) { this.scene.remove(t.mesh); t.mesh.geometry.dispose(); (t.mesh.material.uniforms.map.value as THREE.Texture).dispose(); t.mesh.material.dispose(); } this.tiles.delete(k); }
  private async lay({ key, z, x, y }: { key: string; z: number; x: number; y: number }): Promise<void> {
    const t: Tile = { mesh: null, born: 0, seen: performance.now(), z };
    this.tiles.set(key, t); this.busy++;
    try {
      const img = z === 7 ? await fetch(`${this.base}data/map/7/${x}_${y}.webp`).then((r) => { if (!r.ok) throw new Error("none"); return r.blob(); }).then((b) => createImageBitmap(b))
        : await new Promise<ImageBitmap>((ok, no) => { this.calls.set(++this.ids, (r) => { if (!r.got) return no(new Error(r.error)); t.lanes = r.names?.map(([text, u, v, turn, long, up]) => { const n = 2 ** z, el = document.createElement("span"); el.className = "lane"; el.textContent = text; return { el, at: onGlobe(latOf((y + v) / n), ((x + u) / n) * 360 - 180), rank: up, from: z === 13 ? LEVELS[4][1] * 0.9 : 0, to: up, w: text.length * 6.4 + 6, h: 15, seen: false, turn, long: long / 1000 }; }); ok(r.got); }); this.workers[(x + y) & 1].postMessage({ id: this.ids, z, x, y }); });
      if (this.tiles.get(key) !== t || !this.open) { img.close(); this.tiles.delete(key); return; }
      const n = 2 ** z, S = z === 7 ? 12 : 6, mid = onGlobe(latOf((y + 0.5) / n), ((x + 0.5) / n) * 360 - 180), p: number[] = [], uv: number[] = [], ix: number[] = [], q = new THREE.Vector3();
      for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) { onGlobe(latOf((y + j / S) / n), ((x + i / S) / n) * 360 - 180, 1, q); p.push(q.x - mid.x, q.y - mid.y, q.z - mid.z); uv.push(i / S, j / S); if (i < S && j < S) { const k = j * (S + 1) + i; ix.push(k, k + S + 1, k + 1, k + 1, k + S + 1, k + S + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
      const map = new THREE.Texture(img); map.flipY = false; map.colorSpace = THREE.NoColorSpace; map.anisotropy = 8; map.needsUpdate = true; map.onUpdate = () => img.close();
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { map: { value: map }, a: { value: 0 }, far: { value: z === 7 ? 1 : 0 }, mid: { value: mid }, uSun: this.uSun, uDay: this.uDay }, vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: `varying vec2 u; uniform sampler2D map; uniform float a,far; uniform vec3 mid; ${LIGHT} void main(){ vec3 c=texture2D(map,u).rgb; float sea=1.-smoothstep(.03,.07,distance(c,vec3(.42,.616,.725))); gl_FragColor=vec4(lit(c,mid),a*(1.-.6*sea*far)); }` }));
      m.position.copy(mid); m.renderOrder = 2 + (z - 7) / 2; this.scene.add(m);
      t.mesh = m; t.born = performance.now(); for (const l of t.lanes ?? []) this.lanes.add(l);
    } catch { t.failed = performance.now(); } finally { this.busy--; }
  }

  /** Places the names, the important ones first, leaving out any that would sit on another. */
  private write(now: number): void {
    const c = this.camera, w = innerWidth, h = innerHeight, v = new THREE.Vector3(), boxes: [number, number, number, number][] = [], kept: Label[] = [];
    const put = (at: THREE.Vector3) => { if (v.copy(c.position).sub(at).dot(at) < 0.0) return null; v.copy(at).project(c); return v.z > 1 ? null : { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h }; };
    if (this.pin) { const s = put(this.pin); this.pinEl.style.transform = s ? `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px)` : "translate(-99px,-99px)"; if (s) boxes.push([s.x - 14, s.y - 36, s.x + 14, s.y + 2]); }
    const most = w < 600 ? 16 : 34;
    if (!this.el.classList.contains("brief") && this.alt < 9000) for (const l of this.labels) {
      if (this.alt > l.to || this.alt < l.from) continue;
      const s = put(l.at);
      if (!s || s.x < 10 || s.x > w - 10 || s.y < 64 || s.y > h - 10) continue;
      const slack = l.seen ? 0 : 5, b: [number, number, number, number] = [s.x - 8 - slack, s.y - l.h / 2 - slack, s.x + l.w + slack, s.y + l.h / 2 + slack];
      if (boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue;
      boxes.push(b); kept.push(l);
      if (!l.el.isConnected) this.layer.append(l.el);
      l.el.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-5px,-50%)`;
      if (!l.seen) { l.seen = true; l.w = l.el.offsetWidth || l.w; l.h = l.el.offsetHeight || l.h; }
      if (kept.length >= most) break;
    }
    // Street names lie along their streets, once each, where there is room.
    if (!this.el.classList.contains("brief") && this.alt < 14) {
      const one = h / (2 * this.alt * Math.tan((FOV / 2) * RAD)), used = new Set<string>(); let n = 0;
      for (const l of [...this.lanes].sort((a, b) => Number(b.seen) - Number(a.seen) || b.rank - a.rank)) {
        if (n >= most * 1.7) break;
        if (this.alt > l.to || this.alt < l.from || l.long! * one < l.w * 0.85 || used.has(l.el.textContent!)) continue;
        const s = put(l.at); if (!s || s.x < 20 || s.x > w - 20 || s.y < 64 || s.y > h - 20) continue;
        // A slanting name is covered by a row of small boxes.
        const a = l.turn! * RAD, k = Math.max(1, Math.round(l.w / 15)), row = Array.from({ length: k }, (_, i) => { const t = ((i + 0.5) / k - 0.5) * l.w; return [s.x + Math.cos(a) * t - 9, s.y + Math.sin(a) * t - 9, s.x + Math.cos(a) * t + 9, s.y + Math.sin(a) * t + 9] as [number, number, number, number]; });
        if (row.some((b) => boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]))) continue;
        boxes.push(...row); kept.push(l); used.add(l.el.textContent!); n++;
        if (!l.el.isConnected) this.layer.append(l.el);
        l.el.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-50%) rotate(${l.turn!.toFixed(1)}deg)`;
        if (!l.seen) { l.seen = true; l.w = l.el.offsetWidth || l.w; }
      }
    }
    for (const l of this.showing) if (!kept.includes(l)) { l.el.remove(); l.seen = false; }
    this.showing = kept;
    // Close to a town its sights are named as well.
    if (this.alt < 60 && !this.diving && !this.flight) {
      const key = `${this.lat.toFixed(1)},${this.lon.toFixed(1)}`;
      if (key !== this.sightKey) { this.sightKey = key; void sights(this.lat, this.lon).then((s) => this.pinSights(s), () => { this.sightKey = ""; this.labelAt = now + 0; }); }
    }
  }
  private lanes = new Set<Label>();
  private known = new Set<string>();
  private pinSights(list: Sight[]): void {
    const at = this.labels.findIndex((l) => l.to <= 700);
    list.forEach((s, i) => { if (this.known.has(s.name)) return; this.known.add(s.name); const l = this.name(s.name, "sight", s.lat, s.lon, i, 0, i < 10 ? 60 : 24, s); this.labels.pop(); this.labels.splice(at < 0 ? this.labels.length : at + i, 0, l); });
  }
}
