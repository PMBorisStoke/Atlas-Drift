/** A slippy cartographic map of the United States, drawn from OSM-based illustrated tiles. */

export interface MapTown {
  id: string;
  name: string;
  bbox: [west: number, south: number, east: number, north: number];
}

export interface MapPin {
  lat: number;
  lon: number;
  heading: number;
}

const TILE = 256;
/** OpenStreetMap Carto: drawn street map, no satellite photography. */
const OSM_LABELS = "https://tile.openstreetmap.org";
const OSM_PLAIN = "https://tile.openstreetmap.org";

export class AerialMap {
  open = false;
  onDrop: (lat: number, lon: number) => void = () => {};
  onClose: () => void = () => {};
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private note: HTMLElement;
  private labels = true;
  private lat = 39.83;
  private lon = -77.23;
  private zoom = 5;
  private towns: MapTown[] = [];
  private pin: MapPin | null = null;
  private tiles = new Map<string, HTMLImageElement | "miss">();
  private drag: { x: number; y: number; lat: number; lon: number } | null = null;
  private pinch: { d: number; zoom: number } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private moved = false;

  constructor(hud: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "map";
    this.root.className = "map";
    this.root.hidden = true;
    this.root.innerHTML = `
      <canvas aria-label="Illustrated map of the United States"></canvas>
      <div class="map-bar">
        <button type="button" data-map="close">Walk</button>
        <button type="button" data-map="labels" class="on">Street names</button>
        <span>Illustrated map · tap anywhere in the U.S. to drop in</span>
      </div>
      <p class="map-note" hidden></p>`;
    this.canvas = this.root.querySelector("canvas")!;
    this.note = this.root.querySelector(".map-note")!;
    hud.append(this.root);

    this.root.querySelector("[data-map=close]")!.addEventListener("click", () => this.hide());
    this.root.querySelector("[data-map=labels]")!.addEventListener("click", () => {
      this.labels = !this.labels;
      this.root.querySelector("[data-map=labels]")!.classList.toggle("on", this.labels);
      this.draw();
    });
    this.canvas.addEventListener("pointerdown", (e) => this.down(e));
    this.canvas.addEventListener("pointermove", (e) => this.move(e));
    this.canvas.addEventListener("pointerup", (e) => this.up(e));
    this.canvas.addEventListener("pointercancel", (e) => this.up(e));
    this.canvas.addEventListener("wheel", (e) => this.wheel(e), { passive: false });
    addEventListener("resize", () => { if (this.open) this.resize(); });
  }

  show(towns: MapTown[], pin: MapPin | null, focus?: MapTown): void {
    this.towns = towns;
    this.pin = pin;
    this.open = true;
    this.root.hidden = false;
    document.body.classList.add("map-open");
    if (focus) {
      this.lat = (focus.bbox[1] + focus.bbox[3]) / 2;
      this.lon = (focus.bbox[0] + focus.bbox[2]) / 2;
      this.zoom = 15;
    } else if (pin) {
      this.lat = pin.lat;
      this.lon = pin.lon;
      this.zoom = 15;
    } else {
      this.lat = 39.5;
      this.lon = -98.3;
      this.zoom = 4;
    }
    this.resize();
  }

  hide(): void {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    document.body.classList.remove("map-open");
    this.onClose();
  }

  say(text: string): void {
    this.note.hidden = false;
    this.note.textContent = text;
    clearTimeout((this as unknown as { t?: number }).t);
    (this as unknown as { t?: number }).t = window.setTimeout(() => { this.note.hidden = true; }, 4200);
  }

  private resize(): void {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = this.root.clientWidth, h = this.root.clientHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.draw();
  }

  private draw(): void {
    const ctx = this.canvas.getContext("2d")!;
    const dpr = this.canvas.width / Math.max(1, this.canvas.clientWidth);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    ctx.fillStyle = "#e8e0d0";
    ctx.fillRect(0, 0, w, h);
    const z = Math.round(this.zoom);
    const scale = 2 ** (this.zoom - z);
    const [cx, cy] = project(this.lon, this.lat, z);
    const originX = cx - w / 2 / scale, originY = cy - h / 2 / scale;
    const x0 = Math.floor(originX / TILE), y0 = Math.floor(originY / TILE);
    const x1 = Math.floor((originX + w / scale) / TILE), y1 = Math.floor((originY + h / scale) / TILE);
    const n = 2 ** z;
    const base = this.labels ? OSM_LABELS : OSM_PLAIN;
    ctx.save();
    ctx.filter = this.labels ? "saturate(0.82) sepia(0.16) brightness(1.04)" : "saturate(0.55) sepia(0.22) brightness(1.08)";
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (ty < 0 || ty >= n) continue;
      const wx = ((tx % n) + n) % n;
      this.blit(ctx, `${base}/${z}/${wx}/${ty}.png`, (tx * TILE - originX) * scale, (ty * TILE - originY) * scale, TILE * scale);
    }
    ctx.restore();
      ctx.lineWidth = 3;
    for (const town of this.towns) {
      const [west, south, east, north] = town.bbox;
      const a = this.screen(west, north, z, scale, originX, originY);
      const b = this.screen(east, south, z, scale, originX, originY);
      ctx.strokeStyle = "#8a5a22";
      ctx.fillStyle = "rgb(196 132 48 / .18)";
      ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
      ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
      ctx.fillStyle = "#3a2a18";
      ctx.font = "600 13px Figtree, sans-serif";
      ctx.fillText(town.name, a[0] + 6, a[1] + 16);
      ctx.fillStyle = "#8a5a22";
      ctx.font = "600 10px Figtree, sans-serif";
      ctx.fillText("BAKED", a[0] + 6, a[1] + 30);
    }
    if (this.pin) {
      const [px, py] = this.screen(this.pin.lon, this.pin.lat, z, scale, originX, originY);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((this.pin.heading * Math.PI) / 180);
      ctx.fillStyle = "#c48430";
      ctx.strokeStyle = "#3a2a18";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(9, 11);
      ctx.lineTo(0, 6);
      ctx.lineTo(-9, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private blit(ctx: CanvasRenderingContext2D, url: string, x: number, y: number, size: number, alpha = 1): void {
    const hit = this.tiles.get(url);
    if (hit === "miss") return;
    if (hit && hit.complete && hit.naturalWidth) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(hit, x, y, size, size);
      ctx.globalAlpha = 1;
      return;
    }
    if (hit) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => { this.tiles.set(url, img); if (this.open) this.draw(); };
    img.onerror = () => this.tiles.set(url, "miss");
    img.src = url;
    this.tiles.set(url, img);
  }

  private screen(lon: number, lat: number, z: number, scale: number, originX: number, originY: number): [number, number] {
    const [x, y] = project(lon, lat, z);
    return [(x - originX) * scale, (y - originY) * scale];
  }

  private at(clientX: number, clientY: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    const z = Math.round(this.zoom);
    const scale = 2 ** (this.zoom - z);
    const [cx, cy] = project(this.lon, this.lat, z);
    const x = cx + (clientX - r.left - r.width / 2) / scale;
    const y = cy + (clientY - r.top - r.height / 2) / scale;
    return unproject(x, y, z);
  }

  private down(e: PointerEvent): void {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.moved = false;
    if (this.pointers.size === 1) this.drag = { x: e.clientX, y: e.clientY, lat: this.lat, lon: this.lon };
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.zoom };
      this.drag = null;
    }
  }

  private move(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      this.zoom = clamp(Math.round(this.pinch.zoom + Math.log2(d / Math.max(8, this.pinch.d))), 3, 18);
      this.moved = true;
      this.draw();
      return;
    }
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
    if (Math.hypot(dx, dy) > 4) this.moved = true;
    const z = Math.round(this.zoom);
    const scale = 2 ** (this.zoom - z);
    const [cx, cy] = project(this.drag.lon, this.drag.lat, z);
    const [lon, lat] = unproject(cx - dx / scale, cy - dy / scale, z);
    this.lon = lon;
    this.lat = lat;
    this.draw();
  }

  private up(e: PointerEvent): void {
    const start = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.pointers.size === 0) {
      if (!this.moved && start) {
        const [lon, lat] = this.at(e.clientX, e.clientY);
        this.onDrop(lat, lon);
      }
      this.drag = null;
    } else if (this.pointers.size === 1) {
      const p = [...this.pointers.values()][0];
      this.drag = { x: p.x, y: p.y, lat: this.lat, lon: this.lon };
    }
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    const [lon, lat] = this.at(e.clientX, e.clientY);
    const next = clamp(this.zoom + (e.deltaY > 0 ? -1 : 1), 3, 18);
    this.zoom = next;
    const r = this.canvas.getBoundingClientRect();
    const z = Math.round(this.zoom);
    const scale = 2 ** (this.zoom - z);
    const [px, py] = project(lon, lat, z);
    const [cx, cy] = [px - (e.clientX - r.left - r.width / 2) / scale, py - (e.clientY - r.top - r.height / 2) / scale];
    const [nlon, nlat] = unproject(cx, cy, z);
    this.lon = nlon;
    this.lat = nlat;
    this.draw();
  }
}

function project(lon: number, lat: number, z: number): [number, number] {
  const n = 2 ** z;
  const x = ((lon + 180) / 360) * n * TILE;
  const s = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n * TILE;
  return [x, y];
}

function unproject(x: number, y: number, z: number): [number, number] {
  const n = 2 ** z;
  const lon = (x / (n * TILE)) * 360 - 180;
  const t = Math.PI - (2 * Math.PI * y) / (n * TILE);
  const lat = (180 / Math.PI) * Math.atan(Math.sinh(t));
  return [lon, lat];
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
