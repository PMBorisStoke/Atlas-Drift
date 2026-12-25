import type { WalkInput } from "./walk";

export class InputController {
  readonly keys = new Set<string>();
  lookDx = 0;
  lookDy = 0;
  dragging = false;
  pointerLocked = false;
  stickX = 0;
  stickY = 0;
  sprintBtn = false;
  menuOpen = false;
  private lastX = 0;
  private lastY = 0;
  private canvas: HTMLElement;
  private lookScale = 0.14;

  constructor(canvas: HTMLElement) {
    this.canvas = canvas;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("dblclick", () => this.requestLookLock());
    document.addEventListener("pointerlockchange", () => {
      this.pointerLocked = document.pointerLockElement === canvas;
    });
  }

  sample(): WalkInput {
    const k = this.keys;
    const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;
    const forward = typing || this.menuOpen
      ? 0
      : (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) + (k.has("KeyS") || k.has("ArrowDown") ? -1 : 0) + this.stickY;
    const strafe = typing || this.menuOpen
      ? 0
      : (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) + (k.has("KeyA") || k.has("ArrowLeft") ? -1 : 0) + this.stickX;
    const sprint = k.has("ShiftLeft") || k.has("ShiftRight") || this.sprintBtn;
    const lookDx = this.menuOpen ? 0 : this.lookDx;
    const lookDy = this.menuOpen ? 0 : this.lookDy;
    this.lookDx = 0;
    this.lookDy = 0;
    return {
      forward: Math.max(-1, Math.min(1, forward)),
      strafe: Math.max(-1, Math.min(1, strafe)),
      sprint,
      lookDx,
      lookDy: -lookDy,
    };
  }

  requestLookLock(): void {
    if (window.matchMedia("(pointer: coarse)").matches) return;
    void this.canvas.requestPointerLock?.();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keys.add(e.code);
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private blocked(target: EventTarget | null): boolean {
    return Boolean((target as HTMLElement | null)?.closest?.("button, input, select, .drawer, .menu-btn, .stick, .sprint"));
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.blocked(e.target) || this.menuOpen) return;
    this.dragging = true;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.canvas.setPointerCapture?.(e.pointerId);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.menuOpen) return;
    if (this.pointerLocked) {
      this.lookDx += e.movementX * this.lookScale;
      this.lookDy += e.movementY * this.lookScale * 0.82;
      return;
    }
    if (!this.dragging) return;
    this.lookDx += (e.clientX - this.lastX) * this.lookScale;
    this.lookDy += (e.clientY - this.lastY) * this.lookScale * 0.82;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
  };

  private onPointerUp = () => {
    this.dragging = false;
  };
}
