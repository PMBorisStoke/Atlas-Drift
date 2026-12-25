import type { FlightInput } from "./flight";

export class InputController {
  readonly keys = new Set<string>();
  lookDx = 0;
  lookDy = 0;
  dragging = false;
  pointerLocked = false;
  stickX = 0;
  stickY = 0;
  climbBtn = 0;
  boostBtn = false;
  private lastX = 0;
  private lastY = 0;
  private canvas: HTMLElement;

  constructor(canvas: HTMLElement) {
    this.canvas = canvas;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    document.addEventListener("pointerlockchange", () => {
      this.pointerLocked = document.pointerLockElement === canvas;
    });
  }

  sample(): FlightInput {
    const k = this.keys;
    const throttle = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) + (k.has("KeyS") || k.has("ArrowDown") ? -0.55 : 0) + this.stickY;
    const yaw = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) + (k.has("KeyA") || k.has("ArrowLeft") ? -1 : 0) + this.stickX;
    const climb =
      (k.has("KeyE") || k.has("Space") ? 1 : 0) +
      (k.has("KeyQ") || k.has("ShiftLeft") || k.has("ShiftRight") ? -1 : 0) +
      this.climbBtn;
    const boost = k.has("KeyF") || this.boostBtn;
    const lookDx = this.lookDx;
    const lookDy = this.lookDy;
    this.lookDx = 0;
    this.lookDy = 0;
    return {
      throttle: Math.max(-1, Math.min(1.2, throttle || 0.72)),
      strafe: 0,
      yaw: Math.max(-1, Math.min(1, yaw)),
      climb: Math.max(-1, Math.min(1, climb)),
      boost,
      lookDx,
      lookDy,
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

  private onPointerDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest("button, input, .panel, .modal, .stick")) return;
    this.dragging = true;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.canvas.setPointerCapture?.(e.pointerId);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.pointerLocked) {
      this.lookDx += e.movementX * 0.08;
      this.lookDy += e.movementY * 0.06;
      return;
    }
    if (!this.dragging) return;
    this.lookDx += (e.clientX - this.lastX) * 0.08;
    this.lookDy += (e.clientY - this.lastY) * 0.06;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
  };

  private onPointerUp = () => {
    this.dragging = false;
  };
}
