import * as THREE from "three";
import { TilesRenderer } from "3d-tiles-renderer/three";
import { GoogleCloudAuthPlugin } from "3d-tiles-renderer/core/plugins";
import {
  GLTFExtensionsPlugin,
  TileCompressionPlugin,
  TilesFadePlugin,
  UpdateOnChangePlugin,
  UnloadTilesPlugin,
} from "3d-tiles-renderer/three/plugins";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import type { FlightState } from "./flight";
import { cameraPose } from "./flight";
import type { CameraMode } from "./data";

const WGS84_A = 6378137;
const WGS84_E2 = 6.69437999014e-3;

export class GoogleWorld {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 1, 2e7);
  tiles: TilesRenderer | null = null;
  private sun = new THREE.DirectionalLight(0xffe2b8, 2.1);
  private hemi = new THREE.HemisphereLight(0x9ec4ff, 0x3a3024, 0.85);
  ready = false;
  error = "";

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
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.scene.background = new THREE.Color("#87b4dc");
    this.camera.near = 1;
    this.camera.far = 8e6;
    this.scene.add(this.sun, this.hemi, new THREE.AmbientLight(0xffffff, 0.25));
    this.camera.up.set(0, 0, 1);
  }

  async enable(apiKey: string): Promise<void> {
    this.disposeTiles();
    this.error = "";
    this.ready = false;
    const tiles = new TilesRenderer();
    const draco = new DRACOLoader();
    draco.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/");
    tiles.registerPlugin(new GoogleCloudAuthPlugin({ apiToken: apiKey, autoRefreshToken: true, useRecommendedSettings: true }));
    tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: draco }));
    tiles.registerPlugin(new TileCompressionPlugin());
    tiles.registerPlugin(new UpdateOnChangePlugin());
    tiles.registerPlugin(new UnloadTilesPlugin());
    tiles.registerPlugin(new TilesFadePlugin());
    tiles.setCamera(this.camera);
    this.scene.add(tiles.group);
    this.tiles = tiles;

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("Google Photorealistic 3D Tiles timed out. Check that the Map Tiles API is enabled for this key.")), 25000);
      tiles.addEventListener("load-root-tileset", () => {
        window.clearTimeout(timer);
        this.ready = true;
        resolve();
      });
      tiles.addEventListener("load-error", (event) => {
        window.clearTimeout(timer);
        const message = (event as { error?: Error }).error?.message || "Google Photorealistic 3D Tiles failed to load. Enable the Map Tiles API and allow this site on the key.";
        this.error = message;
        reject(new Error(message));
      });
    });
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  update(state: FlightState, mode: CameraMode, sky: string): void {
    if (!this.tiles) return;
    const pose = cameraPose(state, mode);
    const cam = llaToEcef(pose.camLat, pose.camLng, pose.camAlt);
    const look = llaToEcef(pose.lookLat, pose.lookLng, pose.lookAlt);
    const up = enuUp(pose.camLat, pose.camLng);
    this.camera.position.set(cam.x, cam.y, cam.z);
    this.camera.up.set(up.x, up.y, up.z);
    this.camera.lookAt(look.x, look.y, look.z);
    this.camera.updateMatrixWorld();

    const sunDir = enuUp(pose.camLat + 20, pose.camLng + 30);
    this.sun.position.set(cam.x + sunDir.x * 1e6, cam.y + sunDir.y * 1e6, cam.z + sunDir.z * 1e6);
    this.scene.background = new THREE.Color(sky);

    this.tiles.setResolutionFromRenderer(this.camera, this.renderer);
    this.tiles.update();
    this.renderer.render(this.scene, this.camera);
  }

  attributions(): string {
    if (!this.tiles) return "";
    const list: Array<{ type: string; value: unknown }> = [];
    this.tiles.getAttributions(list);
    return list.map((a) => String(a.value)).filter(Boolean).join(" · ");
  }

  disable(): void {
    this.disposeTiles();
    this.ready = false;
  }

  private disposeTiles(): void {
    if (!this.tiles) return;
    this.scene.remove(this.tiles.group);
    this.tiles.dispose();
    this.tiles = null;
  }
}

function llaToEcef(lat: number, lon: number, alt: number): { x: number; y: number; z: number } {
  const φ = (lat * Math.PI) / 180;
  const λ = (lon * Math.PI) / 180;
  const sinφ = Math.sin(φ);
  const cosφ = Math.cos(φ);
  const N = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinφ * sinφ);
  return {
    x: (N + alt) * cosφ * Math.cos(λ),
    y: (N + alt) * cosφ * Math.sin(λ),
    z: (N * (1 - WGS84_E2) + alt) * sinφ,
  };
}

function enuUp(lat: number, lon: number): { x: number; y: number; z: number } {
  const φ = (lat * Math.PI) / 180;
  const λ = (lon * Math.PI) / 180;
  return { x: Math.cos(φ) * Math.cos(λ), y: Math.cos(φ) * Math.sin(λ), z: Math.sin(φ) };
}
