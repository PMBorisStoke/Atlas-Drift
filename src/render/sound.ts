import { clamp, smooth } from "../geo";
import type { Weather } from "./weather";

/** What can be heard where the visitor stands, 0 to 1 each. */
export interface Around { water: number; trees: number; street: number }
interface Scene extends Around { weather: Weather | null; /** degrees above the horizon */ sun: number; speed: number; driving: boolean; cave: boolean; /** under a great roof */ hall: boolean }

export type Underfoot = "stone" | "asphalt" | "grass" | "gravel" | "wood" | "snow" | "water" | "sand";
const PHONE = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/** Quiet sounds made on the spot from noise and a few tones, so that nothing has to be loaded. They follow the place, the hour and the weather; none is a recording. */
export class Sound {
  private ctx: AudioContext | null = null; private out!: GainNode; private lines: Record<string, { g: GainNode; f: BiquadFilterNode }> = {}; private motor!: OscillatorNode; private motorGain!: GainNode;
  private noise!: AudioBuffer; private echo!: GainNode; private scene: Scene | null = null; private next = { bird: 0, cricket: 0, drip: 0, thunder: 0 }; private want = false; private stale = false;
  constructor() {
    // Browsers let a page be heard only after a touch or a key.
    const wake = () => { if (this.want) this.start(); };
    for (const e of ["pointerup", "keydown", "touchend"]) addEventListener(e, wake, { passive: true });
    const back = () => { if (this.ctx && this.want && !document.hidden) void this.ctx.resume().catch(() => {}); };
    document.addEventListener("visibilitychange", () => { if (!this.ctx) return; if (document.hidden) { this.stale = PHONE; void this.ctx.suspend().catch(() => {}); } else back(); });
    addEventListener("pageshow", back); addEventListener("focus", back);
  }
  set on(v: boolean) { this.want = v; if (!v && this.ctx) { this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15); setTimeout(() => { if (!this.want) void this.ctx?.suspend(); }, 700); } else if (v && this.ctx) this.start(); }
  private start(): void {
    // An iPhone may leave the sound mute after the page was put away, even while it claims to be playing. The first touch afterwards makes it anew.
    if (this.stale && this.ctx && !document.hidden) { const old = this.ctx; this.ctx = null; this.stale = false; this.next = { bird: 0, cricket: 0, drip: 0, thunder: 0 }; void old.close().catch(() => {}); }
    if (!this.ctx) {
      try { this.ctx = new AudioContext({ latencyHint: "playback" }); } catch { this.want = false; return; }
      this.build(this.ctx);
    }
    if (this.ctx.state !== "running" && !document.hidden) void this.ctx.resume();
    this.out.gain.setTargetAtTime(0.5, this.ctx.currentTime, 0.8);
  }
  private build(c: AudioContext): void {
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination);
    const n = c.sampleRate * 5, buf = this.noise = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) { const d = buf.getChannelData(k); let a = 0, b = 0, e = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a = 0.997 * a + w * 0.03; b = 0.96 * b + w * 0.06; e = 0.6 * e + w * 0.12; d[i] = (a * 1.6 + b + e) * 0.6; } for (let i = 0; i < 4000; i++) d[i] = d[i] * (i / 4000) + d[n - 4000 + i] * (1 - i / 4000); }
    const line = (name: string, type: BiquadFilterType, hz: number, q: number, rate: number) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; s.loop = true; s.loopEnd = 5 - 4000 / c.sampleRate; s.playbackRate.value = rate; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(this.out); s.start(0, Math.random() * 4); this.lines[name] = { g, f }; };
    line("wind", "lowpass", 260, 0.8, 0.8); line("leaves", "bandpass", 2600, 0.5, 1); line("water", "bandpass", 620, 0.4, 0.9); line("rain", "highpass", 1700, 0.3, 1.2); line("street", "lowpass", 150, 0.5, 0.6);
    // Under a great roof every step comes back for a few seconds.
    this.echo = c.createGain(); this.echo.gain.value = 0.5; const room = c.createConvolver(), long = Math.round(c.sampleRate * 2.6), ir = c.createBuffer(2, long, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let a = 0; for (let i = 0; i < long; i++) { a = 0.55 * a + (Math.random() * 2 - 1) * 0.45; d[i] = a * Math.exp((-5.2 * i) / long) * (i < 900 ? 0 : 1); } } room.buffer = ir; this.echo.connect(room).connect(this.out);
    this.motor = c.createOscillator(); this.motor.type = "sawtooth"; const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 240; this.motorGain = c.createGain(); this.motorGain.gain.value = 0; this.motor.connect(f).connect(this.motorGain).connect(this.out); this.motor.start();
  }
  private tone(at: number, from: number, to: number, long: number, loud: number, pan: number, type: OscillatorType = "sine"): void {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); o.type = type; p.pan.value = pan;
    o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + long); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + long * 0.25); g.gain.linearRampToValueAtTime(0, at + long);
    o.connect(g).connect(p).connect(this.out); o.start(at); o.stop(at + long + 0.02);
  }
  /** A short burst of noise, as a foot or a wheel makes. */
  private hiss(at: number, hz: number, q: number, long: number, loud: number, pan: number, type: BiquadFilterType = "bandpass"): void {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.noise; f.type = type; f.frequency.value = hz; f.Q.value = q; p.pan.value = pan;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0004, at + long); s.connect(f).connect(g).connect(p).connect(this.out); if (this.scene?.hall || this.scene?.cave) p.connect(this.echo); s.start(at, Math.random() * 4); s.stop(at + long + 0.02);
  }
  /** A foot comes down on some kind of ground. */
  step(kind: Underfoot, hard: number, side: number): void {
    const c = this.ctx; if (!c || c.state !== "running" || !this.want) return;
    const t = c.currentTime + 0.005, r = 0.85 + Math.random() * 0.3, k = hard * r * 1.7, p = side * 0.12;
    if (kind === "stone" || kind === "asphalt") { const a = kind === "stone" ? 1 : 0.7; this.hiss(t, 1500 * r, 1.4, 0.045, 0.16 * k * a, p); this.hiss(t, 190 * r, 1, 0.07, 0.42 * k * a, p); this.hiss(t + 0.07, 2400 * r, 0.9, 0.05, 0.05 * k, p); }
    else if (kind === "grass") { this.hiss(t, 900 * r, 0.5, 0.13, 0.13 * k, p); this.hiss(t + 0.03, 3200 * r, 0.6, 0.12, 0.05 * k, p); }
    else if (kind === "gravel") { for (let i = 0; i < 5; i++) this.hiss(t + i * 0.017 + Math.random() * 0.01, (1900 + Math.random() * 2600) * r, 2.2, 0.03, 0.15 * k * (1 - i * 0.13), p); this.hiss(t, 260, 0.8, 0.08, 0.2 * k, p); }
    else if (kind === "sand") { this.hiss(t, 420 * r, 0.6, 0.16, 0.2 * k, p, "lowpass"); this.hiss(t + 0.05, 1500 * r, 0.5, 0.2, 0.075 * k, p); } // soft and dull, then the grains running back
    else if (kind === "wood") { this.hiss(t, 320 * r, 3.5, 0.11, 0.6 * k, p); this.hiss(t, 1100 * r, 1.5, 0.04, 0.13 * k, p); }
    else if (kind === "snow") { for (let i = 0; i < 4; i++) this.hiss(t + i * 0.028, (700 + i * 160) * r, 1.6, 0.06, 0.14 * k, p); }
    else { this.hiss(t, 700 * r, 0.8, 0.2, 0.25 * k, p); this.hiss(t + 0.05, 1700 * r, 0.8, 0.18, 0.1 * k, p); }
    if (this.scene?.weather && this.scene.weather.rain > 0.3 && !this.scene.hall && !this.scene.cave && kind !== "water") this.hiss(t + 0.02, 2600 * r, 0.7, 0.09, 0.07 * k, p); // wet ground
  }
  /** Many wings going up at once. */
  flutter(near: number): void {
    const c = this.ctx; if (!c || c.state !== "running" || !this.want) return;
    for (let b = 0; b < 5; b++) { const from = c.currentTime + 0.05 + Math.random() * 0.25, beat = 0.085 + Math.random() * 0.03, pan = Math.random() * 1.2 - 0.6; for (let i = 0; i < 9; i++) this.hiss(from + i * beat, 700 + Math.random() * 900, 1.3, 0.05, 0.13 * near * (1 - i / 10), pan); }
  }
  knock(hard: number, what: "land" | "bump" | "wall"): void {
    const c = this.ctx; if (!c || c.state !== "running" || !this.want) return;
    const t = c.currentTime + 0.005; this.tone(t, what === "wall" ? 150 : 88, 40, 0.2, 0.32 * hard, 0); this.hiss(t, what === "wall" ? 900 : 260, 0.8, 0.16, 0.65 * hard, 0); if (what === "land") this.hiss(t + 0.03, 1900, 1.2, 0.18, 0.13 * hard, 0, "bandpass");
  }
  /** Called a few times a second. */
  hear(s: Scene): void {
    this.scene = s;
    const c = this.ctx; if (!c || c.state !== "running" || !this.want) return;
    const t = c.currentTime, w = s.weather, blow = clamp((w?.wind ?? 7) / 45, 0.05, 1), gale = smooth(16, 60, w?.wind ?? 7), gust = 0.75 + 0.25 * Math.sin(t * 0.31) * Math.sin(t * 0.17 + 1), open = s.cave || s.hall ? 0 : 1, hush = s.driving ? 0.55 : 1;
    const to = (k: string, v: number, hz?: number) => { const l = this.lines[k]; l.g.gain.setTargetAtTime(v, t, 0.6); if (hz) l.f.frequency.setTargetAtTime(hz, t, 0.8); };
    to("wind", s.cave || s.hall ? 0.012 : (0.012 + gale * 0.6 + (s.driving ? clamp(s.speed / 40, 0, 0.5) : 0)) * gust, s.cave || s.hall ? 110 : 160 + blow * 420 + (s.driving ? s.speed * 9 : 0));
    to("leaves", open * hush * s.trees * (blow * 0.12 + gale * 0.3) * gust);
    to("water", open * hush * s.water * 0.3 * (0.65 + 0.35 * Math.sin(t * 0.75)));
    to("rain", open * (w?.rain ? clamp(0.12 + w.rain * 0.07, 0, 0.5) : 0));
    to("street", open * hush * s.street * 0.32 * smooth(-30, 10, s.sun) + open * hush * s.street * 0.1);
    this.motor.frequency.setTargetAtTime(38 + (Math.abs(s.speed) % 11) * 3.4 + Math.abs(s.speed) * 0.9, t, 0.12); this.motorGain.gain.setTargetAtTime(s.driving ? 0.035 + Math.min(0.05, Math.abs(s.speed) * 0.003) : 0, t, 0.2);
    const warm = w?.celsius ?? 15, quiet = !w || (w.rain < 0.8 && !w.snow && w.wind < 38), r = Math.random;
    if (s.cave) { if (t > this.next.drip) { this.next.drip = t + 1.5 + r() * 6; const p = r() * 1.6 - 0.8, h = 900 + r() * 900; for (let k = 0; k < 4; k++) this.tone(t + k * 0.23, h, h * 1.5, 0.07, 0.05 / (1 + k * 1.6), p * (1 - k * 0.3)); } return; }
    if (s.hall) return;
    if (t > this.next.bird && s.trees > 0.05 && s.sun > -5 && warm > -4 && quiet) {
      this.next.bird = t + (0.8 + r() * 6) / (0.35 + s.trees) * (s.sun < 14 ? 0.6 : 1.3) * (warm < 5 ? 2.5 : 1);
      const p = r() * 1.8 - 0.9, far = 0.008 + r() * r() * 0.035, h = 2300 + r() * 2300, n = 2 + Math.floor(r() * 5), kind = Math.floor(r() * 3), gap = 0.09 + r() * 0.12;
      for (let k = 0; k < n; k++) { const a = kind === 0 ? h * (1 + 0.1 * (k % 2)) : h * (1 - k * 0.035); this.tone(t + 0.05 + k * gap, a, a * (kind === 1 ? 1.35 : kind === 2 ? 0.75 : 1.08), gap * 0.75, far, p); }
    }
    if (t > this.next.cricket && s.sun < -3 && warm > 12 && quiet && s.trees + (1 - s.street) * 0.4 > 0.3) { this.next.cricket = t + 0.45 + r() * 0.5; const p = r() * 1.6 - 0.8, h = 4100 + r() * 500; for (let k = 0; k < 3; k++) this.tone(t + 0.02 + k * 0.045, h, h * 1.01, 0.035, 0.012, p, "triangle"); }
    if (w?.thunder && t > this.next.thunder) { this.next.thunder = t + 14 + r() * 30; const g = this.lines.street.g.gain; g.setTargetAtTime(1.6, t + 0.05, 0.12); g.setTargetAtTime(0.2, t + 1.4, 1.3); }
  }
  /** For checks. */
  get state(): unknown { return { ctx: this.ctx?.state, scene: this.scene, gains: Object.fromEntries(Object.entries(this.lines).map(([k, l]) => [k, +l.g.gain.value.toFixed(3)])) }; }
}
