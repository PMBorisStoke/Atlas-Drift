import * as THREE from "three";

/** What a pin marks: a point in the scene, `y` where its top is, `foot` the ground it stands on. */
export interface Mark { x: number; y: number; z: number; foot: number }

/** The name of the sight ahead, like a caption beneath the real thing, so that it never covers it. When that is out of view the name waits at the edge of the screen it lies beyond. */
export class Pin {
  readonly el = document.createElement("button");
  private name = document.createElement("span"); private far = document.createElement("small"); private stem = document.createElement("i");
  private mark: Mark | null = null; private sx = NaN; private sy = 0; private size = [0, 0]; private seen = false;
  private v = new THREE.Vector3();
  constructor(private hud: HTMLElement) {
    const { el } = this; el.type = "button"; el.className = "what"; el.hidden = true;
    el.append(this.name, this.far, this.stem); hud.append(el);
  }
  /** Whether the thing itself is on the screen. */
  get inView(): boolean { return this.seen; }
  set(name: string, title: string, mark: Mark | null): void {
    this.name.textContent = name; this.el.title = title; this.far.textContent = ""; this.mark = mark; this.sx = NaN;
    this.el.hidden = !name; this.el.classList.toggle("pin", !!mark); this.el.dataset.at = ""; if (!mark) this.el.style.transform = "";
    this.size = [0, 0];
  }
  /** `far` is what the label says about the distance. */
  say(far: string): void { if (far !== this.far.textContent) { this.far.textContent = far; this.size = [0, 0]; } }
  update(camera: THREE.PerspectiveCamera): void {
    const { el, mark, v } = this; if (!mark || el.hidden) return;
    const W = innerWidth, H = innerHeight; if (!this.size[0]) this.size = [el.offsetWidth, el.offsetHeight]; const [w, h] = this.size; if (!w) return;
    v.set(mark.x, mark.foot, mark.z).applyMatrix4(camera.matrixWorldInverse);
    const back = v.z > -0.5, f = H / 2 / Math.tan((camera.fov * Math.PI) / 360), px = back ? (v.x < 0 ? -1e5 : 1e5) : W / 2 + (v.x / -v.z) * f, py = back ? H / 2 : H / 2 - (v.y / -v.z) * f;
    // Clear of the buttons at the top, and of the card or the thumbs at the bottom.
    const extra = this.hud.querySelectorAll(".goal:not([hidden]), .onward:not([hidden])").length, top = (W > H ? 58 : 68) + extra * 52, card = this.hud.querySelector<HTMLElement>(".sheet:not([hidden])"), low = card ? Math.max(top + 20, card.offsetTop - h - 34) : H - h - (W > 700 ? 34 : 112);
    const out = px < 14 ? "left" : px > W - 14 ? "right" : "", x = out ? (out === "left" ? 12 + w / 2 : W - 12 - w / 2) : Math.max(12 + w / 2, Math.min(W - 12 - w / 2, px));
    const foot = out ? H * 0.42 : Math.max(top + 20, Math.min(low, py)), y = out ? foot : foot + 18 + h;
    if (Number.isNaN(this.sx) || Math.abs(x - this.sx) > W * 0.6) { this.sx = x; this.sy = y; } else { this.sx += (x - this.sx) * 0.35; this.sy += (y - this.sy) * 0.35; }
    this.seen = !out; if (el.dataset.at !== out) el.dataset.at = out;
    el.style.transform = `translate(${(this.sx - w / 2).toFixed(1)}px, ${(this.sy - h).toFixed(1)}px)`;
    if (!out) { const lean = Math.max(-w / 2 + 16, Math.min(w / 2 - 16, px - this.sx)); this.stem.style.left = `${(w / 2 + lean).toFixed(1)}px`; this.stem.style.height = `${Math.max(12, Math.min(H * 0.3, this.sy - h - foot)).toFixed(1)}px`; } else this.stem.style.left = this.stem.style.height = "";
  }
}
