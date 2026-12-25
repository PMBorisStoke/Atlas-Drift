import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { FXAAPass } from "three/addons/postprocessing/FXAAPass.js";
import type { Quality, TimeLook } from "./data";

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uExposure: { value: 1.08 },
    uSaturation: { value: 1.12 },
    uContrast: { value: 1.06 },
    uWarmth: { value: 0.16 },
    uLift: { value: 0.02 },
    uVignette: { value: 0.28 },
    uHaze: { value: 0.3 },
    uHazeColor: { value: new THREE.Color("#e8c49a") },
    uSun: { value: new THREE.Vector2(0.72, 0.78) },
    uSunColor: { value: new THREE.Color("#ffcc7a") },
    uSunStrength: { value: 0.55 },
    uTime: { value: 0 },
    uNight: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uExposure;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uWarmth;
    uniform float uLift;
    uniform float uVignette;
    uniform float uHaze;
    uniform vec3 uHazeColor;
    uniform vec2 uSun;
    uniform vec3 uSunColor;
    uniform float uSunStrength;
    uniform float uTime;
    uniform float uNight;
    varying vec2 vUv;

    vec3 aces(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      vec2 uv = vUv;
      vec3 color = texture2D(tDiffuse, uv).rgb;
      vec3 linear = pow(max(color, 0.0), vec3(2.2));
      linear *= uExposure;

      float luma = dot(linear, vec3(0.2126, 0.7152, 0.0722));
      linear = mix(vec3(luma), linear, uSaturation);
      linear = (linear - 0.18) * uContrast + 0.18;
      linear += vec3(uWarmth, uWarmth * 0.4, -uWarmth * 0.28) * 0.08;
      linear += uLift;

      float horizon = smoothstep(0.42, 0.98, uv.y);
      linear = mix(linear, pow(uHazeColor, vec3(2.2)), horizon * uHaze * 0.16);

      float sunDist = distance(uv, uSun);
      float glow = exp(-sunDist * 8.5) * uSunStrength * 0.55;
      float core = exp(-sunDist * 42.0) * uSunStrength * 0.8;
      linear += pow(uSunColor, vec3(2.2)) * (glow + core);

      if (uNight > 0.5) {
        float stars = step(0.9965, fract(sin(dot(uv * 420.0, vec2(12.9898, 78.233))) * 43758.5453));
        linear += stars * 0.22 * smoothstep(0.5, 0.98, uv.y);
      }

      vec2 vc = uv * 2.0 - 1.0;
      float vig = smoothstep(1.45, 0.42, dot(vc, vc));
      linear *= mix(1.0, vig, uVignette * 0.72);

      vec3 mapped = aces(linear);
      mapped = mix(color, mapped, 0.38);
      gl_FragColor = vec4(mapped, 1.0);
    }
  `,
};

export class PostPipeline {
  readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private texture: THREE.CanvasTexture;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;
  private smaa: SMAAPass;
  private fxaa: FXAAPass;
  private quality: Quality = "high";
  private source: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, source: HTMLCanvasElement) {
    this.source = source;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.texture = new THREE.CanvasTexture(source);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    this.quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({ map: this.texture, depthTest: false, depthWrite: false }),
    );
    this.scene.add(this.quad);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.42, 0.86);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    this.smaa = new SMAAPass();
    this.fxaa = new FXAAPass();
    this.composer.addPass(this.smaa);
    this.composer.addPass(this.fxaa);
  }

  setSource(source: HTMLCanvasElement): void {
    this.source = source;
    this.texture.dispose();
    this.texture = new THREE.CanvasTexture(source);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    (this.quad.material as THREE.MeshBasicMaterial).map = this.texture;
  }

  setQuality(quality: Quality): void {
    this.quality = quality;
    const dpr = quality === "ultra" ? Math.min(devicePixelRatio, 2) : quality === "high" ? Math.min(devicePixelRatio, 1.6) : 1;
    this.renderer.setPixelRatio(dpr);
    this.bloom.enabled = quality !== "balanced";
    this.smaa.enabled = quality === "ultra";
    this.fxaa.enabled = quality === "high";
    this.resize();
  }

  applyLook(look: TimeLook, heading: number, pitch: number): void {
    const u = this.grade.uniforms;
    u.uExposure.value = look.exposure;
    u.uSaturation.value = look.saturation;
    u.uContrast.value = look.contrast;
    u.uWarmth.value = look.warmth;
    u.uLift.value = look.lift;
    u.uHaze.value = look.haze;
    u.uHazeColor.value.set(look.fog);
    u.uSunColor.value.set(look.sun);
    u.uSunStrength.value = look.id === "night" ? 0.16 : 0.28 + look.bloom * 0.12;
    u.uNight.value = look.id === "night" ? 1 : 0;
    this.bloom.strength = look.bloom * (this.quality === "ultra" ? 1 : 0.78);
    this.bloom.threshold = look.id === "night" ? 0.62 : 0.8;
    this.renderer.toneMappingExposure = look.exposure;

    const az = ((look.sunAzimuth - heading) * Math.PI) / 180;
    const elev = look.sunElev / 90;
    const x = 0.5 + Math.sin(az) * 0.42;
    const y = 0.52 + elev * 0.28 + (pitch - 70) * 0.004;
    u.uSun.value.set(THREE.MathUtils.clamp(x, 0.05, 0.95), THREE.MathUtils.clamp(y, 0.2, 0.95));
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.setSize(w, h);
  }

  render(time: number): void {
    this.texture.needsUpdate = true;
    this.grade.uniforms.uTime.value = time;
    if (this.quality === "balanced") {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.composer.render();
  }

  snapshot(): string {
    return this.renderer.domElement.toDataURL("image/png");
  }
}
