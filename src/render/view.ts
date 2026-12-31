import * as THREE from "three";
import { smooth } from "../geo";
import { shared } from "./materials";
import { atmosphereAt, Sky, type Atmosphere } from "./sky";
import { skyAt, type SkyState } from "./sun";
import { Falling, veil, type Weather } from "./weather";

const PHONE = matchMedia("(pointer: coarse)").matches;
const AMBIENT = 3.7;
const NEAR_SHADE = PHONE ? 42 : 64;

// Colours stay exactly as painted up to three quarters of full brightness, then roll off softly.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  /vec3 CustomToneMapping\( vec3 color \) \{[^}]*\}/,
  "vec3 CustomToneMapping( vec3 color ) { color *= toneMappingExposure; float l = dot( color, vec3( .25, .65, .1 ) ); color = max( mix( vec3( l ), color, 1.13 ), 0. ); color *= mix( vec3( .9, .94, 1.04 ), vec3( 1.045, 1.02, .98 ), smoothstep( .0, .42, l ) ); vec3 over = max( color - 0.7, 0.0 ); return min( color, 0.7 ) + 0.3 * over / ( over + 0.3 ); }",
);

export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(65, 1, 0.18, 7000);
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  state: SkyState = skyAt(new Date());
  atmosphere: Atmosphere = atmosphereAt(this.state.sunElevation);
  private sky: Sky;
  private hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private lightDir = new THREE.Vector3();
  private scale = 1;
  private slow = 0;
  /** the phone is struggling: leave out what is only nice to have */ weary = false;
  private fast = 0;
  /** A place under the ground, shown instead of the world above. */
  /** how thick the air is, against Gettysburg's */ haze = 1;
  inside: THREE.Scene | null = null;
  private fall = new Falling();
  /** News of the weather, or none: then the sky is fair. */
  weather: Weather | null = null;
  /** How much of a town is around, 0 to 1. */ town = 0;
  onSky: (state: SkyState, a: Atmosphere) => void = () => {};

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.CustomToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sky = new Sky();
    this.scene.add(this.sky.mesh, this.sun, this.sun.target, this.hemi, this.fall.group);
    this.sun.castShadow = true;
    const s = this.sun.shadow;
    s.camera.left = s.camera.bottom = -NEAR_SHADE;
    s.camera.right = s.camera.top = NEAR_SHADE;
    s.camera.near = 1;
    s.camera.far = 420;
    s.bias = -0.0003;
    s.normalBias = 0.035;
    s.mapSize.setScalar(PHONE ? 2048 : 4096);
    shared.uShadeFrom.value.set(NEAR_SHADE * 0.72, NEAR_SHADE * 0.95);
    this.resize();
  }

  resize(): void {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2) * this.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    // Phones held upright need a taller view, or streets feel like tunnels.
    this.camera.fov = this.camera.aspect < 1 ? 74 : 62;
    this.camera.updateProjectionMatrix();
  }

  setTime(date: Date, time: number): void {
    const s = (this.state = skyAt(date));
    const a = (this.atmosphere = atmosphereAt(s.sunElevation));
    const w = this.weather, shut = veil(w), murk = w ? 1 - smooth(400, 6000, w.sight) : 0;
    if (w) {
      // Under cloud the light comes from everywhere: colours grey, shadows go.
      const grey = (c: THREE.Color, k: number, by: number) => { const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; c.lerp(new THREE.Color(l * k, l * k * 1.01, l * k * 1.04), by); };
      grey(a.horizon, 0.86, shut * 0.9); grey(a.zenith, 1.5, shut * 0.85); grey(a.glow, 0.8, shut);
      a.zenith.lerp(a.horizon, Math.max(murk * 0.95, shut * 0.35)); a.glow.lerp(a.horizon, shut * 0.8);
      a.sunIntensity *= 1 - 0.9 * Math.max(shut, murk); a.ambient *= 1 + 0.16 * shut;
    }
    this.sky.cover(w ? w.cloud : null, Math.max(shut, murk));
    this.fall.set(w);
    { const a = (((w?.from ?? 290) + 180) * Math.PI) / 180, v = Math.min(20, (w?.wind ?? 8) / 3.6); shared.uWind.value.set(Math.sin(a) * v, -Math.cos(a) * v); }
    shared.uWet.value = w && w.rain > 0 && w.celsius > -1 ? 0.6 + 0.4 * smooth(0, 1.5, w.rain) : 0;
    shared.uSnow.value = w ? smooth(0.3, 9, w.lying) : 0;
    this.sky.update(s, a, time);
    // Light from the open sky, mostly neutral once it has bounced off everything else.
    const l = a.zenith.r * 0.25 + a.zenith.g * 0.6 + a.zenith.b * 0.15 + a.horizon.g * 0.35;
    this.hemi.color.copy(a.zenith).lerp(a.horizon, 0.5).lerp(new THREE.Color(l, l, l), 0.35 + 0.3 * a.night);
    this.hemi.groundColor.copy(this.hemi.color).lerp(new THREE.Color(l, l, l), 0.5).multiply(new THREE.Color(0.6, 0.5, 0.38));
    this.hemi.intensity = a.ambient * AMBIENT;
    this.renderer.toneMappingExposure = a.exposure;
    // Once the sun is down the same lamp becomes the moon.
    if (s.sunElevation > -1.5) {
      this.lightDir.copy(s.sun);
      this.sun.color.copy(a.sun);
      this.sun.intensity = a.sunIntensity;
    } else {
      this.lightDir.copy(s.moon.y > 0.05 ? s.moon : new THREE.Vector3(0.35, 0.8, 0.45));
      this.sun.color.set("#a9bfec");
      this.sun.intensity = 0.08 + 0.4 * s.moonLit * Math.max(0, Math.min(1, s.moon.y * 4));
    }
    if (this.lightDir.y < 0.03) this.lightDir.y = 0.03;
    this.lightDir.normalize();
    shared.uSunDir.value.copy(this.lightDir);
    shared.uZenith.value.copy(a.zenith);
    shared.uFogNear.value.copy(a.horizon).multiplyScalar(0.94);
    shared.uFogSun.value.copy(a.horizon).lerp(a.glow, 0.7);
    shared.uFogDensity.value = (a.night > 0.5 ? 0.00075 : 0.00042) * this.haze;
    if (w) shared.uFogDensity.value = Math.max(shared.uFogDensity.value, 2.6 / w.sight * smooth(24000, 9000, w.sight));
    shared.uNight.value = a.night;
    this.onSky(s, a);
  }

  get shadeDirection(): THREE.Vector3 {
    return this.lightDir;
  }

  /** Keeps the sharp shadow map around the player, snapped to whole texels so edges do not crawl. */
  private aimSun(): void {
    const texel = (NEAR_SHADE * 2) / this.sun.shadow.mapSize.x;
    const f = new THREE.Vector3();
    this.camera.getWorldDirection(f);
    const c = this.camera.position.clone().addScaledVector(f.setY(0).normalize(), NEAR_SHADE * 0.55);
    const z = this.lightDir;
    const x = new THREE.Vector3(0, 1, 0).cross(z).normalize();
    const y = new THREE.Vector3().crossVectors(z, x);
    const a = Math.round(c.dot(x) / texel) * texel;
    const b = Math.round(c.dot(y) / texel) * texel;
    const d = Math.round(c.dot(z));
    this.sun.target.position.set(0, 0, 0).addScaledVector(x, a).addScaledVector(y, b).addScaledVector(z, d);
    this.sun.position.copy(this.sun.target.position).addScaledVector(z, 200);
    this.sun.target.updateMatrixWorld();
  }

  render(time: number): void {
    if (this.inside) { this.renderer.toneMappingExposure = 1; this.renderer.render(this.inside, this.camera); return; }
    this.sky.time = time; this.sky.town = this.town; shared.uTown.value += (this.town - shared.uTown.value) * 0.05;
    shared.uTime.value = time;
    this.aimSun();
    this.fall.update(time, this.camera, this.atmosphere.horizon, this.renderer.domElement.height);
    this.renderer.render(this.scene, this.camera);
  }

  /** Trades resolution for smoothness when a phone cannot keep up, and gives it back when it can. */
  adapt(dt: number): void {
    if (dt > 1 / 40) { this.slow += dt; this.fast = 0; } else if (dt < 1 / 55) { this.fast += dt; this.slow = Math.max(0, this.slow - dt); }
    if (this.slow > 1.2 && this.scale > 0.55) {
      this.scale = Math.max(0.55, this.scale * 0.85);
      this.slow = 0; if (this.scale < 0.66) this.weary = true;
      this.resize();
    } else if (this.fast > 12 && this.scale < 1) {
      this.scale = Math.min(1, this.scale * 1.08);
      this.fast = 0; if (this.scale > 0.9) this.weary = false;
      this.resize();
    }
  }
}
