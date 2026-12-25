import maplibregl, { type CustomLayerInterface, type Map as MapLibreMap } from "maplibre-gl";
import * as THREE from "three";
import type { Beacon, CameraMode, Quality } from "./data";
import type { FlightState } from "./flight";

interface Spark {
  mesh: THREE.Points;
  life: number;
}

export class AtlasScene {
  readonly layer: CustomLayerInterface;
  private map: MapLibreMap | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private camera = new THREE.Camera();
  private scene = new THREE.Scene();
  private glider = new THREE.Group();
  private trail: THREE.Line | null = null;
  private trailPts: THREE.Vector3[] = [];
  private beacons = new Map<string, THREE.Group>();
  private clouds: THREE.Sprite[] = [];
  private sparks: Spark[] = [];
  private sun = new THREE.Mesh();
  private quality: Quality = "high";
  private collected = new Set<string>();

  constructor() {
    this.buildGlider();
    this.scene.add(this.glider);
    this.scene.add(new THREE.AmbientLight(0xb9d4ff, 0.55));
    const sun = new THREE.DirectionalLight(0xffe2b0, 1.35);
    sun.position.set(40, 80, 20);
    this.scene.add(sun);
    this.sun = new THREE.Mesh(
      new THREE.SphereGeometry(18, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.0 }),
    );
    this.scene.add(this.sun);

    this.layer = {
      id: "atlas-scene",
      type: "custom",
      renderingMode: "3d",
      onAdd: (map, gl) => {
        this.map = map;
        this.renderer = new THREE.WebGLRenderer({
          canvas: map.getCanvas(),
          context: gl as WebGLRenderingContext,
          antialias: true,
        });
        this.renderer.autoClear = false;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      },
      render: (_gl, options) => {
        if (!this.renderer || !this.map) return;
        // MapLibre v5 mercator MVP flattens Z; mainMatrix keeps 3D elevation.
        const matrix = options.defaultProjectionData.mainMatrix as unknown as number[];
        this.camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix);
        this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
        this.renderer.resetState();
        this.renderer.render(this.scene, this.camera);
      },
    };
  }

  setQuality(quality: Quality): void {
    this.quality = quality;
    const cloudCount = quality === "ultra" ? 18 : quality === "high" ? 12 : 6;
    this.rebuildClouds(cloudCount);
  }

  setBeacons(beacons: Beacon[], collected: Set<string>): void {
    this.collected = collected;
    for (const group of this.beacons.values()) this.scene.remove(group);
    this.beacons.clear();
    for (const beacon of beacons) {
      const group = this.makeBeacon(beacon, collected.has(beacon.id));
      this.beacons.set(beacon.id, group);
      this.scene.add(group);
    }
  }

  burst(lng: number, lat: number, alt: number): void {
    const count = this.quality === "balanced" ? 40 : 90;
    const positions = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe7a8,
      size: 3.2,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    this.place(points, lng, lat, alt, 0, 0, 0);
    (points as THREE.Points & { velocities?: THREE.Vector3[] }).velocities = Array.from({ length: count }, () => {
      return new THREE.Vector3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, Math.random() * 16);
    });
    this.scene.add(points);
    this.sparks.push({ mesh: points, life: 1 });
  }

  update(state: FlightState, mode: CameraMode, boosting: boolean, time: number, cloudAnchor: { lng: number; lat: number }): void {
    const visible = mode !== "drone";
    this.glider.visible = visible;
    this.place(this.glider, state.lng, state.lat, state.alt, state.heading, state.pitch, state.roll, 2.6, true);
    this.updateTrail(state, boosting);
    this.updateBeacons(time);
    this.updateClouds(time, cloudAnchor);
    this.updateSparks();
  }

  private buildGlider(): void {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf3efe4, metalness: 0.35, roughness: 0.32 });
    const accent = new THREE.MeshStandardMaterial({ color: 0xc9a15a, metalness: 0.55, roughness: 0.28 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x7ec8e8, metalness: 0.2, roughness: 0.08, transparent: true, opacity: 0.72 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b2430, metalness: 0.4, roughness: 0.4 });

    const fuselage = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 4.4, 6, 12), bodyMat);
    fuselage.rotation.x = Math.PI / 2;
    this.glider.add(fuselage);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 12), accent);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -2.9;
    this.glider.add(nose);

    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass);
    canopy.position.set(0, 0.28, -0.7);
    canopy.scale.set(1, 0.7, 1.5);
    this.glider.add(canopy);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.12, 1.7), bodyMat);
    wing.position.set(0, 0.05, -0.1);
    this.glider.add(wing);

    const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.7, 0.7), accent);
    wingTipL.position.set(-5.5, 0.28, -0.1);
    const wingTipR = wingTipL.clone();
    wingTipR.position.x = 5.5;
    this.glider.add(wingTipL, wingTipR);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.8), bodyMat);
    tail.position.set(0, 0.15, 2.3);
    this.glider.add(tail);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 0.9), accent);
    fin.position.set(0, 0.7, 2.35);
    this.glider.add(fin);

    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.7, 12), dark);
    engine.rotation.x = Math.PI / 2;
    engine.position.z = 2.55;
    this.glider.add(engine);

    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x7ad7ff }),
    );
    glow.position.z = 2.95;
    this.glider.add(glow);
    this.glider.rotation.order = "YXZ";
  }

  private makeBeacon(beacon: Beacon, collected: boolean): THREE.Group {
    const group = new THREE.Group();
    const color = collected ? 0x8aa0b8 : 0xffd27a;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(22, 1.8, 12, 56),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: collected ? 0.28 : 0.95 }),
    );
    ring.rotation.x = Math.PI / 2;
    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(13, 0.9, 10, 44),
      new THREE.MeshBasicMaterial({ color: collected ? 0x6d7d90 : 0x7ad7ff, transparent: true, opacity: collected ? 0.2 : 0.85 }),
    );
    ring2.rotation.x = Math.PI / 2;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 4.2, 140, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: collected ? 0.05 : 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    beam.position.y = 70;
    group.add(ring, ring2, beam);
    group.userData = { beacon, ring, ring2, beam };
    this.place(group, beacon.lng, beacon.lat, beacon.alt, 0, 0, 0);
    return group;
  }

  private rebuildClouds(count: number): void {
    for (const cloud of this.clouds) this.scene.remove(cloud);
    this.clouds = [];
    const tex = makeCloudTexture();
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.userData = {
        ox: (Math.random() - 0.5) * 4200,
        oy: (Math.random() - 0.5) * 4200,
        alt: 900 + Math.random() * 1400,
        scale: 280 + Math.random() * 420,
        drift: 4 + Math.random() * 8,
      };
      this.clouds.push(sprite);
      this.scene.add(sprite);
    }
  }

  private updateClouds(time: number, anchor: { lng: number; lat: number }): void {
    for (const cloud of this.clouds) {
      const u = cloud.userData as { ox: number; oy: number; alt: number; scale: number; drift: number };
      const east = u.ox + Math.sin(time * 0.03 + u.ox) * u.drift * 8;
      const north = u.oy + time * u.drift * 0.4;
      const lng = anchor.lng + east / (111320 * Math.cos((anchor.lat * Math.PI) / 180));
      const lat = anchor.lat + north / 111320;
      this.place(cloud, lng, lat, u.alt, 0, 0, 0, u.scale);
    }
  }

  private updateBeacons(time: number): void {
    for (const group of this.beacons.values()) {
      const pulse = 1 + Math.sin(time * 2.4 + group.position.x * 20) * 0.06;
      group.userData.ring.scale.setScalar(pulse);
      group.userData.ring2.rotation.z = time * 0.6;
    }
  }

  private updateTrail(state: FlightState, boosting: boolean): void {
    const mc = maplibregl.MercatorCoordinate.fromLngLat([state.lng, state.lat], state.alt);
    this.trailPts.push(new THREE.Vector3(mc.x, mc.y, mc.z));
    const max = boosting ? 48 : 22;
    if (this.trailPts.length > max) this.trailPts.shift();
    if (this.trail) {
      this.scene.remove(this.trail);
      this.trail.geometry.dispose();
    }
    if (this.trailPts.length < 2) return;
    const geo = new THREE.BufferGeometry().setFromPoints(this.trailPts);
    const mat = new THREE.LineBasicMaterial({
      color: boosting ? 0x9be7ff : 0xffe2a8,
      transparent: true,
      opacity: boosting ? 0.7 : 0.28,
    });
    this.trail = new THREE.Line(geo, mat);
    this.scene.add(this.trail);
  }

  private updateSparks(): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const spark = this.sparks[i];
      spark.life -= 0.025;
      const pos = spark.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      const vel = (spark.mesh as THREE.Points & { velocities: THREE.Vector3[] }).velocities;
      const scale = spark.mesh.scale.x || 1;
      for (let p = 0; p < pos.count; p++) {
        pos.setXYZ(
          p,
          pos.getX(p) + (vel[p].x * 0.016) / Math.max(scale, 1e-8) * scale,
          pos.getY(p) + (vel[p].y * 0.016) / Math.max(scale, 1e-8) * scale,
          pos.getZ(p) + (vel[p].z * 0.016) / Math.max(scale, 1e-8) * scale,
        );
      }
      pos.needsUpdate = true;
      (spark.mesh.material as THREE.PointsMaterial).opacity = Math.max(0, spark.life);
      if (spark.life <= 0) {
        this.scene.remove(spark.mesh);
        spark.mesh.geometry.dispose();
        this.sparks.splice(i, 1);
      }
    }
  }

  private place(
    obj: THREE.Object3D,
    lng: number,
    lat: number,
    alt: number,
    heading: number,
    pitch: number,
    roll: number,
    extraScale = 1,
    orient = false,
  ): void {
    const mc = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], alt);
    const s = mc.meterInMercatorCoordinateUnits() * extraScale;
    obj.position.set(mc.x, mc.y, mc.z ?? 0);
    obj.scale.set(s, -s, s);
    if (orient) {
      obj.rotation.set(
        Math.PI / 2 + THREE.MathUtils.degToRad(pitch),
        THREE.MathUtils.degToRad(roll),
        THREE.MathUtils.degToRad(-heading),
      );
    } else {
      obj.rotation.set(Math.PI / 2, 0, 0);
    }
  }
}

function makeCloudTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
  g.addColorStop(0, "rgba(255,255,255,0.85)");
  g.addColorStop(0.45, "rgba(255,255,255,0.28)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}
