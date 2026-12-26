import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { shared } from "./materials";
import { atmosphereAt, Sky, type Atmosphere } from "./sky";
import { skyAt, type SkyState } from "./sun";

export type Quality = "light" | "standard" | "high";

const NEAR_SHADE = 70;

export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(65, 1, 0.08, 6000);
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  state: SkyState = skyAt(new Date());
  atmosphere: Atmosphere = atmosphereAt(this.state.sunElevation);
  private sky: Sky;
  private composer: EffectComposer | null = null;
  private quality: Quality = "standard";
  private lightDir = new THREE.Vector3();
  private scale = 1;
  private maxRatio = 1;
  private slow = 0;
  private fast = 0;
  onSky: (state: SkyState, a: Atmosphere) => void = () => {};

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sky = new Sky(this.renderer);
    this.scene.add(this.sky.mesh, this.sun, this.sun.target);
    this.sun.castShadow = true;
    const s = this.sun.shadow;
    s.camera.left = s.camera.bottom = -NEAR_SHADE;
    s.camera.right = s.camera.top = NEAR_SHADE;
    s.camera.near = 1;
    s.camera.far = 420;
    s.bias = -0.0003;
    s.normalBias = 0.035;
    this.setQuality("standard");
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.maxRatio = q === "light" ? 1.25 : q === "standard" ? 2 : 2;
    this.scale = 1;
    const size = q === "light" ? 1536 : q === "standard" ? 2048 : 4096;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.composer?.dispose();
    this.composer = null;
    if (q === "high") {
      const t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
      const c = new EffectComposer(this.renderer, t);
      c.addPass(new RenderPass(this.scene, this.camera));
      c.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.55, 1.0));
      c.addPass(new OutputPass());
      this.composer = c;
    }
    this.resize();
  }

  resize(): void {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, this.maxRatio) * this.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    // Phones held upright need a taller view, or streets feel like tunnels.
    this.camera.fov = this.camera.aspect < 1 ? 74 : 62;
    this.camera.updateProjectionMatrix();
  }

  setTime(date: Date, time: number): void {
    const s = (this.state = skyAt(date));
    const a = (this.atmosphere = atmosphereAt(s.sunElevation));
    this.sky.update(s, a, time);
    this.scene.environment = this.sky.environment();
    this.scene.environmentIntensity = a.ambient * (a.night > 0.5 ? 1.5 : 1);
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
    shared.uFogNear.value.copy(a.horizon).multiplyScalar(0.94);
    shared.uFogSun.value.copy(a.horizon).lerp(a.glow, 0.7);
    shared.uFogDensity.value = a.night > 0.5 ? 0.00075 : 0.00042;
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
    this.sky.time = time;
    shared.uTime.value = time;
    this.aimSun();
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  /** Trades resolution for smoothness when a phone cannot keep up, and gives it back when it can. */
  adapt(dt: number): void {
    if (dt > 1 / 40) { this.slow += dt; this.fast = 0; } else if (dt < 1 / 55) { this.fast += dt; this.slow = Math.max(0, this.slow - dt); }
    if (this.slow > 1.2 && this.scale > 0.55) {
      this.scale = Math.max(0.55, this.scale * 0.85);
      this.slow = 0;
      this.resize();
    } else if (this.fast > 12 && this.scale < 1) {
      this.scale = Math.min(1, this.scale * 1.08);
      this.fast = 0;
      this.resize();
    }
  }
}
