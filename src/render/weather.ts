import * as THREE from "three";
import { clamp, smooth } from "../geo";

/** The weather at a place right now, as the forecast models have it. */
export interface Weather { cloud: number; /** mm of water an hour */ rain: number; /** cm an hour */ snow: number; /** cm lying */ lying: number; /** how far one can see, metres */ sight: number; /** km/h */ wind: number; from: number; celsius: number; text: string; thunder: boolean }

const WORDS: [number, string][] = [[0, "Clear"], [1, "Mostly clear"], [2, "Partly cloudy"], [3, "Overcast"], [45, "Fog"], [48, "Freezing fog"], [51, "Light drizzle"], [53, "Drizzle"], [55, "Heavy drizzle"], [56, "Freezing drizzle"], [61, "Light rain"], [63, "Rain"], [65, "Heavy rain"], [66, "Freezing rain"], [71, "Light snow"], [73, "Snow"], [75, "Heavy snow"], [77, "Snow grains"], [80, "Light showers"], [81, "Showers"], [82, "Heavy showers"], [85, "Snow showers"], [86, "Heavy snow showers"], [95, "Thunderstorm"], [96, "Thunderstorm with hail"]];
const word = (code: number) => { let w = "Clear"; for (const [c, t] of WORDS) if (code >= c) w = t; return w; };

const kept = new Map<string, { at: number; w: Promise<Weather | null> }>();
/** Open-Meteo needs no key. A place is asked about once in a quarter of an hour, to a tenth of a degree. */
export function weatherAt(lat: number, lon: number): Promise<Weather | null> {
  const key = `${lat.toFixed(1)},${lon.toFixed(1)}`, had = kept.get(key);
  if (had && performance.now() - had.at < 9e5) return had.w;
  const w = (async () => {
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m,precipitation,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,snow_depth,visibility`, { signal: AbortSignal.timeout(9000) });
      if (!r.ok) return null;
      return read((await r.json() as { current?: Record<string, unknown> }).current);
    } catch { return null; }
  })();
  kept.set(key, { at: performance.now(), w });
  void w.then((v) => { if (!v && kept.get(key)?.w === w) kept.get(key)!.at = performance.now() - 7.8e5; }); // ask again in two minutes
  if (kept.size > 40) kept.delete(kept.keys().next().value!);
  return w;
}
export function read(c: Record<string, unknown> | undefined): Weather | null {
  const n = (k: string, d: number) => { const v = c?.[k]; return typeof v === "number" && Number.isFinite(v) ? v : d; };
  if (!c || typeof c.temperature_2m !== "number" || typeof c.weather_code !== "number") return null;
  const code = c.weather_code, wet = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95, white = (code >= 71 && code <= 77) || code === 85 || code === 86, fog = code === 45 || code === 48;
  // Sums are given for the quarter hour or the hour past; the code says what is falling.
  return {
    cloud: clamp(Math.max(n("cloud_cover", 40) / 100, wet || white ? 0.85 : 0), 0, 1), rain: wet ? Math.max(0.4, n("precipitation", 1)) * (code % 5 === 0 && code !== 95 ? 1.6 : 1) : 0, snow: white ? Math.max(0.3, n("snowfall", 0.5)) : 0,
    lying: Math.max(0, n("snow_depth", 0)) * 100, sight: fog ? Math.min(900, n("visibility", 500)) : clamp(n("visibility", 24000), 150, 60000), wind: n("wind_speed_10m", 6), from: n("wind_direction_10m", 270), celsius: c.temperature_2m, text: word(code), thunder: code >= 95,
  };
}
/** Share of the sky that is closed, for light and colour. */
export const veil = (w: Weather | null): number => (w ? smooth(0.6, 1, w.cloud) : 0);

/** Rain and snow in a box of air that goes along with the visitor. */
export class Falling {
  readonly group = new THREE.Group();
  private rain?: THREE.LineSegments; private snow?: THREE.Points;
  private u = { uTime: { value: 0 }, uAt: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2() }, uInk: { value: new THREE.Color() }, uPx: { value: 1 } };
  set(w: Weather | null): void {
    const drops = w?.rain ? Math.round(clamp(500 + w.rain * 700, 600, 3200)) : 0, flakes = w?.snow ? Math.round(clamp(900 + w.snow * 1500, 1200, 4200)) : 0;
    if (w) { const a = ((w.from + 180) * Math.PI) / 180, v = Math.min(14, w.wind / 3.6); this.u.uWind.value.set(Math.sin(a) * v, -Math.cos(a) * v); }
    if (drops) { this.rain ??= this.make(true); this.rain.geometry.setDrawRange(0, drops * 2); }
    if (flakes) { this.snow ??= this.make(false); this.snow.geometry.setDrawRange(0, flakes); }
    if (this.rain) this.rain.visible = drops > 0;
    if (this.snow) this.snow.visible = flakes > 0;
  }
  update(time: number, camera: THREE.Camera, ink: THREE.Color, px: number): void { this.u.uTime.value = time; this.u.uAt.value.copy(camera.position); this.u.uInk.value.copy(ink); this.u.uPx.value = px; }
  private make(rain: boolean): never {
    const n = rain ? 3200 : 4200, k = rain ? 2 : 1, p = new Float32Array(n * k * 3), e = new Float32Array(n * k);
    for (let i = 0; i < n; i++) { const v = [Math.random(), Math.random(), Math.random()]; for (let j = 0; j < k; j++) { p.set(v, (i * k + j) * 3); e[i * k + j] = j; } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("e", new THREE.BufferAttribute(e, 1));
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, fog: false,
      vertexShader: `attribute float e; uniform float uTime,uPx; uniform vec3 uAt; uniform vec2 uWind; varying float vA;
        void main(){ vec3 B=vec3(${rain ? "22.,14.,22." : "18.,12.,18."}); float s=.8+.4*fract(position.x*91.7);
          vec3 v=vec3(uWind.x,${rain ? "-9.*s" : "-1.1*s"},uWind.y); vec3 p=position*B+v*uTime;
          ${rain ? "" : "p.xz+=.35*vec2(sin(uTime*1.3+position.y*40.),cos(uTime*1.1+position.x*40.));"}
          p=mod(p-uAt,B)-B*.5; ${rain ? "p-=v*e*.045;" : ""} float d=length(p);
          vA=smoothstep(.4,1.6,d)*(1.-smoothstep(B.x*.3,B.x*.5,d)); gl_Position=projectionMatrix*viewMatrix*vec4(p+uAt,1.); ${rain ? "" : "gl_PointSize=clamp(uPx*(.022+.02*fract(position.z*57.))/gl_Position.w,1.,9.);"} }`,
      fragmentShader: `uniform vec3 uInk; varying float vA; void main(){ float a=vA*${rain ? ".34" : ".92"}; ${rain ? "" : "vec2 q=gl_PointCoord-.5; a*=smoothstep(.5,.2,length(q));"} if(a<.01) discard; gl_FragColor=vec4(uInk,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const o = rain ? new THREE.LineSegments(g, m) : new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 20; this.group.add(o); return o as never;
  }
}
