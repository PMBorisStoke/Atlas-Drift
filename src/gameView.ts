import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import type { Quality, TimeLook } from "./data";
import { toLocal } from "./geo";
import { World3D } from "./world3d";
import type { WalkState } from "./walk";

export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly world = new World3D();
  readonly camera = new THREE.PerspectiveCamera(68, 1, 0.12, 4200);
  private scene = new THREE.Scene();
  private sun = new THREE.DirectionalLight(0xffe2b0, 2.1);
  private hemi = new THREE.HemisphereLight(0xb9d4ff, 0x3a3024, 0.7);
  private sky: THREE.Mesh;
  private clouds: THREE.Sprite[] = [];
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private smaa: SMAAPass;
  private quality: Quality = "high";
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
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
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.fog = new THREE.FogExp2(0xc9d8e6, 0.00115);
    this.scene.add(this.hemi, this.sun, new THREE.AmbientLight(0xfff4e4, 0.62));
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 340;
    this.sun.shadow.camera.left = -120;
    this.sun.shadow.camera.right = 120;
    this.sun.shadow.camera.top = 120;
    this.sun.shadow.camera.bottom = -120;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.world.group);

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1800, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTop: { value: new THREE.Color("#4d7eae") },
          uHorizon: { value: new THREE.Color("#f0b56a") },
        },
        vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `varying vec3 vPos; uniform vec3 uTop; uniform vec3 uHorizon; void main(){ float h = clamp(normalize(vPos).y * 0.5 + 0.5, 0.0, 1.0); gl_FragColor = vec4(mix(uHorizon, uTop, pow(h, 0.72)), 1.0); }`,
      }),
    );
    this.scene.add(this.sky);
    this.buildClouds();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.5, 0.82);
    this.composer.addPass(this.bloom);
    this.smaa = new SMAAPass();
    this.composer.addPass(this.smaa);
    this.resize();
  }

  setQuality(quality: Quality): void {
    this.quality = quality;
    const dpr = quality === "ultra" ? Math.min(devicePixelRatio, 2) : quality === "high" ? Math.min(devicePixelRatio, 1.6) : 1;
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = quality !== "balanced";
    this.sun.castShadow = quality !== "balanced";
    this.bloom.enabled = quality !== "balanced";
    this.smaa.enabled = quality !== "balanced";
    this.resize();
  }

  applyLook(look: TimeLook): void {
    const sky = this.sky.material as THREE.ShaderMaterial;
    sky.uniforms.uTop.value.set(look.sky);
    sky.uniforms.uHorizon.value.set(look.horizon);
    this.scene.fog = new THREE.FogExp2(new THREE.Color(look.fog).getHex(), look.id === "night" ? 0.0012 : 0.00055);
    this.renderer.toneMappingExposure = look.sunElev < 8 ? 1.28 : Math.max(1.18, look.exposure + 0.22);
    this.sun.color.set(look.sun);
    this.sun.intensity = look.sunElev < -4 ? 0.35 : look.sunElev < 8 ? 1.35 : 2.45;
    this.hemi.color.set(look.sky);
    this.hemi.intensity = look.sunElev < -4 ? 0.55 : look.sunElev < 8 ? 1.25 : 1.2;
    this.bloom.strength = look.bloom * (look.sunElev < 2 ? 0.55 : 0.28);
    this.world.setLook(look);
    const az = (look.sunAzimuth * Math.PI) / 180;
    const elev = (Math.max(look.sunElev, -8) * Math.PI) / 180;
    this.sun.position.set(Math.sin(az) * Math.cos(elev) * 120, Math.sin(elev) * 120 + 20, -Math.cos(az) * Math.cos(elev) * 120);
  }

  setPose(walk: WalkState): void {
    const local = toLocal(this.world.origin, walk.lng, walk.lat);
    this.camera.position.set(local.x, walk.alt, local.z);
    const heading = (walk.heading * Math.PI) / 180;
    const pitch = (walk.lookPitch * Math.PI) / 180;
    const lx = Math.sin(heading) * Math.cos(pitch);
    const ly = Math.sin(pitch);
    const lz = -Math.cos(heading) * Math.cos(pitch);
    this.camera.lookAt(local.x + lx * 20, walk.alt + ly * 20, local.z + lz * 20);
    this.sky.position.copy(this.camera.position);
    this.sun.target.position.set(local.x, walk.ground, local.z);
    this.scene.add(this.sun.target);
  }

  update(time: number): void {
    this.world.update(time);
    for (const cloud of this.clouds) {
      cloud.position.x += 0.4;
      if (cloud.position.x > 700) cloud.position.x = -700;
    }
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.setSize(w, h);
  }

  private buildClouds(): void {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    for (let i = 0; i < 10; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.42, depthWrite: false }));
      sprite.position.set((Math.random() - 0.5) * 1200, 180 + Math.random() * 80, (Math.random() - 0.5) * 1200);
      sprite.scale.set(140 + Math.random() * 80, 40 + Math.random() * 20, 1);
      this.clouds.push(sprite);
      this.scene.add(sprite);
    }
  }
}
