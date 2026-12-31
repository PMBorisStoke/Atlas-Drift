import { clamp } from "../geo";

const RADIUS = 52; // px the thumb travels for full walking speed
const RUN = 1.35; // beyond this multiple of RADIUS the player runs

/**
 * Keyboard and mouse on desktop; on a phone the left thumb walks and the right thumb looks.
 * The stick appears under the thumb wherever it lands, so there is nothing on screen until it is used.
 */
export class Input {
  yaw = 0;
  pitch = 0;
  enabled = false;
  private keys = new Set<string>();
  private walkId = -1;
  private lookId = -1;
  private start = { x: 0, y: 0 };
  private last = { x: 0, y: 0 };
  private move = { x: 0, y: 0, run: false };
  private stick: HTMLElement;
  private knob: HTMLElement;

  constructor(private el: HTMLElement, hud: HTMLElement) {
    this.stick = document.createElement("div");
    this.stick.className = "stick";
    this.stick.innerHTML = "<i></i>";
    this.knob = this.stick.firstElementChild as HTMLElement;
    hud.append(this.stick);

    addEventListener("keydown", (e) => {
      if (!this.enabled || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Tab") { e.preventDefault(); if (!e.repeat) this.mouse(); return; }
      this.keys.add(e.code);
      if (/^Arrow|Space/.test(e.code)) e.preventDefault();
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => this.release());
    el.addEventListener("pointerdown", (e) => this.down(e));
    el.addEventListener("pointermove", (e) => this.drag(e));
    el.addEventListener("pointerup", (e) => this.up(e));
    el.addEventListener("pointercancel", (e) => this.up(e));
    el.addEventListener("lostpointercapture", (e) => this.up(e));
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    // iOS otherwise treats quick taps as a zoom.
    el.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) return;
    this.release();
    if (document.pointerLockElement === this.el) document.exitPointerLock();
  }

  /** Hands the mouse to the view, or gives it back to the person. */
  private mouse(): void {
    if (document.pointerLockElement === this.el) { document.exitPointerLock(); return; }
    this.lookId = -1; try { void Promise.resolve(this.el.requestPointerLock()).catch(() => {}); } catch { /* not allowed here */ }
  }

  private release(): void {
    this.keys.clear();
    this.walkId = this.lookId = -1;
    this.move = { x: 0, y: 0, run: false };
    this.stick.classList.remove("on");
  }

  private down(e: PointerEvent): void {
    if (!this.enabled || document.pointerLockElement === this.el) return;
    // Mouselook: a click hands the mouse to the view until Tab or Escape. Dragging still works where that is refused.
    if (e.pointerType === "mouse") { try { void Promise.resolve(this.el.requestPointerLock()).catch(() => {}); } catch { /* not allowed here */ } }
    try { this.el.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ }
    if (e.pointerType === "touch" && e.clientX < innerWidth * 0.45 && this.walkId < 0) {
      this.walkId = e.pointerId;
      this.start = { x: e.clientX, y: e.clientY };
      this.stick.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
      this.knob.style.transform = "";
      this.stick.classList.add("on");
      this.stick.classList.remove("run");
    } else if (this.lookId < 0) {
      this.lookId = e.pointerId;
      this.last = { x: e.clientX, y: e.clientY };
    }
  }

  private drag(e: PointerEvent): void {
    if (document.pointerLockElement === this.el) {
      this.yaw += clamp(e.movementX, -200, 200) * 0.0022;
      this.pitch -= clamp(e.movementY, -200, 200) * 0.0022;
      return;
    }
    if (e.pointerId === this.walkId) {
      let dx = e.clientX - this.start.x;
      let dy = e.clientY - this.start.y;
      const d = Math.hypot(dx, dy);
      const k = d > 0 ? Math.min(1, d / RADIUS) : 0;
      this.move = { x: d ? (dx / d) * k : 0, y: d ? (-dy / d) * k : 0, run: d > RADIUS * RUN };
      const max = RADIUS * (this.move.run ? RUN : 1);
      if (d > max) { dx *= max / d; dy *= max / d; }
      this.knob.style.transform = `translate(${dx}px,${dy}px)`;
      this.stick.classList.toggle("run", this.move.run);
    } else if (e.pointerId === this.lookId) {
      const s = e.pointerType === "touch" ? 0.0052 : 0.0036;
      this.yaw += (e.clientX - this.last.x) * s;
      this.pitch -= (e.clientY - this.last.y) * s * 0.85;
      this.last = { x: e.clientX, y: e.clientY };
    }
  }

  private up(e: PointerEvent): void {
    if (e.pointerId === this.walkId) {
      this.walkId = -1;
      this.move = { x: 0, y: 0, run: false };
      this.stick.classList.remove("on");
    }
    if (e.pointerId === this.lookId) this.lookId = -1;
  }

  /** Movement for this frame: right, forward in [-1,1], and whether to run. Look deltas are consumed. */
  sample(dt: number): { x: number; y: number; run: boolean; yaw: number; pitch: number } {
    const k = (...c: string[]) => (c.some((q) => this.keys.has(q)) ? 1 : 0);
    const turn = k("KeyE") - k("KeyQ");
    const x = clamp(this.move.x + k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft"), -1, 1);
    const y = clamp(this.move.y + k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown"), -1, 1);
    const out = { x, y, run: this.move.run || k("ShiftLeft", "ShiftRight") > 0, yaw: this.yaw + turn * dt * 1.8, pitch: this.pitch };
    this.yaw = this.pitch = 0;
    return out;
  }
}
