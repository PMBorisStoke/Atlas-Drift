import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { FXAAPass } from "three/addons/postprocessing/FXAAPass.js";
import type { Quality, TimeLook } from "./data";

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uExposure: { value: 1.0 },
    uSaturation: { value: 1.16 },
    uContrast: { value: 1.1 },
    uWarmth: { value: 0.14 },
    uLift: { value: 0.004 },
    uVignette: { value: 0.3 },
    uHaze: { value: 0.28 },
    uHazeColor: { value: new THREE.Color("#e8c49a") },
    uSun: { value: new THREE.Vector2(0.72, 0.78) },
    uSunColor: { value: new THREE.Color("#ffcc7a") },
    uSunStrength: { value: 0.42 },
    uTime: { value: 0 },
    uNight: { value: 0 },
    uWater: { value: 0.55 },
    uGrain: { value: 0.018 },
    uGrade: { value: 1 },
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
    uniform float uWater;
    uniform float uGrain;
    uniform float uGrade;
    varying vec2 vUv;

    vec3 srgbToLinear(vec3 c) {
      return pow(max(c, 0.0), vec3(2.2));
    }

    vec3 linearToSrgb(vec3 c) {
      return pow(max(c, 0.0), vec3(1.0 / 2.2));
    }

    vec3 aces(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec3 src = texture2D(tDiffuse, uv).rgb;
      vec3 linear = srgbToLinear(src) * uExposure;

      float luma = dot(linear, vec3(0.2126, 0.7152, 0.0722));
      linear = mix(vec3(luma), linear, uSaturation);
      linear = (linear - 0.18) * uContrast + 0.18;
      linear += vec3(uWarmth, uWarmth * 0.38, -uWarmth * 0.32) * 0.07;
      linear += uLift;

      float horizon = smoothstep(0.38, 0.96, uv.y);
      float aerial = horizon * uHaze;
      linear = mix(linear, srgbToLinear(uHazeColor), aerial * 0.22);
      linear = mix(linear, vec3(dot(linear, vec3(0.2126, 0.7152, 0.0722))), aerial * 0.1);

      float sunDist = distance(uv, uSun);
      float glow = exp(-sunDist * 7.2) * uSunStrength;
      float core = exp(-sunDist * 36.0) * uSunStrength * 0.55;
      float shaft = exp(-abs(uv.x - uSun.x) * 14.0) * exp(-max(uSun.y - uv.y, 0.0) * 4.2) * uSunStrength * 0.08;
      linear += srgbToLinear(uSunColor) * (glow * 0.16 + core + shaft);

      float waterMask = smoothstep(0.05, 0.18, src.b - max(src.r, src.g * 0.92));
      waterMask *= smoothstep(0.95, 0.38, uv.y);
      float shimmer = sin(uv.x * 70.0 + uTime * 1.3) * sin(uv.y * 48.0 - uTime * 0.9);
      shimmer += 0.4 * sin(uv.x * 28.0 - uTime * 0.55 + uv.y * 16.0);
      linear += waterMask * max(shimmer, 0.0) * uWater * vec3(0.08, 0.14, 0.18);

      if (uNight > 0.5) {
        float stars = step(0.9972, hash(floor(uv * vec2(720.0, 400.0))));
        linear += stars * 0.34 * smoothstep(0.42, 0.98, uv.y);
        linear += vec3(0.01, 0.016, 0.04) * horizon;
      }

      vec2 vc = uv * 2.0 - 1.0;
      float vig = smoothstep(1.62, 0.42, dot(vc, vc));
      linear *= mix(1.0, vig, uVignette);

      vec3 mapped = linearToSrgb(aces(linear));
      float grain = (hash(uv * vec2(1920.0, 1080.0) + uTime) - 0.5) * uGrain;
      float dither = (hash(uv * vec2(1280.0, 720.0)) - 0.5) / 255.0;
      mapped += grain + dither;
      mapped = mix(src, mapped, uGrade);
      gl_FragColor = vec4(clamp(mapped, 0.0, 1.0), 1.0);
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
  private gradeMaterial: THREE.ShaderMaterial;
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
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.texture = this.makeTexture(source);
    this.quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({ map: this.texture, depthTest: false, depthWrite: false, toneMapped: false }),
    );
    this.scene.add(this.quad);

    this.gradeMaterial = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(GradeShader.uniforms),
      vertexShader: GradeShader.vertexShader,
      fragmentShader: GradeShader.fragmentShader,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    const target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      colorSpace: THREE.LinearSRGBColorSpace,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.48, 0.78);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.smaa = new SMAAPass();
    this.fxaa = new FXAAPass();
    this.composer.addPass(this.smaa);
    this.composer.addPass(this.fxaa);
  }

  private makeTexture(source: HTMLCanvasElement): THREE.CanvasTexture {
    const texture = new THREE.CanvasTexture(source);
    texture.colorSpace = THREE.NoColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    return texture;
  }

  setSource(source: HTMLCanvasElement): void {
    this.source = source;
    this.texture.dispose();
    this.texture = this.makeTexture(source);
    (this.quad.material as THREE.MeshBasicMaterial).map = this.texture;
  }

  setQuality(quality: Quality): void {
    this.quality = quality;
    const dpr = quality === "ultra" ? Math.min(devicePixelRatio, 2) : quality === "high" ? Math.min(devicePixelRatio, 1.6) : 1;
    this.renderer.setPixelRatio(dpr);
    this.bloom.enabled = quality !== "balanced";
    this.smaa.enabled = quality === "ultra";
    this.fxaa.enabled = quality === "high";
    this.grade.uniforms.uGrain.value = quality === "ultra" ? 0.022 : quality === "high" ? 0.014 : 0.008;
    this.grade.uniforms.uGrade.value = quality === "balanced" ? 0.82 : 1;
    this.resize();
  }

  applyLook(look: TimeLook, heading: number, pitch: number): void {
    const uniforms = [this.grade.uniforms, this.gradeMaterial.uniforms];
    for (const u of uniforms) {
      u.uExposure.value = look.exposure;
      u.uSaturation.value = look.saturation;
      u.uContrast.value = look.contrast;
      u.uWarmth.value = look.warmth;
      u.uLift.value = look.lift;
      u.uHaze.value = look.haze;
      u.uHazeColor.value.set(look.fog);
      u.uSunColor.value.set(look.sun);
      u.uSunStrength.value = look.id === "night" ? 0.08 : 0.12 + look.bloom * 0.1;
      u.uNight.value = look.id === "night" ? 1 : 0;
      u.uWater.value = look.id === "night" ? 0.22 : look.id === "midday" ? 0.42 : 0.32;
      u.uVignette.value = look.id === "night" ? 0.38 : 0.26;
    }
    this.bloom.strength = look.bloom * (this.quality === "ultra" ? 0.42 : 0.28) * (look.id === "night" ? 0.7 : 1);
    this.bloom.radius = this.quality === "ultra" ? 0.46 : 0.34;
    this.bloom.threshold = look.id === "night" ? 0.62 : 0.86;
    this.renderer.toneMappingExposure = look.exposure;

    const az = ((look.sunAzimuth - heading) * Math.PI) / 180;
    const elev = look.sunElev / 90;
    const x = 0.5 + Math.sin(az) * 0.42;
    const y = 0.54 + elev * 0.26 + (pitch - 70) * 0.0035;
    const sun = new THREE.Vector2(THREE.MathUtils.clamp(x, 0.04, 0.96), THREE.MathUtils.clamp(y, 0.18, 0.96));
    this.grade.uniforms.uSun.value.copy(sun);
    this.gradeMaterial.uniforms.uSun.value.copy(sun);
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
    this.gradeMaterial.uniforms.uTime.value = time;
    if (this.quality === "balanced") {
      const previous = this.quad.material;
      this.quad.material = this.gradeMaterial;
      this.gradeMaterial.uniforms.tDiffuse.value = this.texture;
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      this.quad.material = previous;
      return;
    }
    this.composer.render();
  }

  snapshot(): string {
    return this.renderer.domElement.toDataURL("image/png");
  }
}
