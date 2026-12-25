import maplibregl, { type CustomLayerInterface, type Map as MapLibreMap } from "maplibre-gl";
import * as THREE from "three";
import type { Beacon, CameraMode, Quality, TimeLook } from "./data";
import type { FlightState } from "./flight";
import { metersToLngLat } from "./flight";

interface Spark {
  mesh: THREE.Points;
  life: number;
}

interface Ribbon {
  mesh: THREE.Mesh;
  pts: THREE.Vector3[];
}

export class AtlasScene {
  readonly layer: CustomLayerInterface;
  private map: MapLibreMap | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private camera = new THREE.Camera();
  private scene = new THREE.Scene();
  private glider = new THREE.Group();
  private engineGlow: THREE.Mesh | null = null;
  private leftRibbon: Ribbon;
  private rightRibbon: Ribbon;
  private beacons = new Map<string, THREE.Group>();
  private clouds: THREE.Sprite[] = [];
  private sparks: Spark[] = [];
  private landmarks = new Map<string, THREE.Group>();
  private sun = new THREE.Mesh();
  private sunGlow = new THREE.Mesh();
  private moon = new THREE.Mesh();
  private sunLight = new THREE.DirectionalLight(0xffe2b0, 1.45);
  private hemi = new THREE.HemisphereLight(0xb9d4ff, 0x3a3024, 0.72);
  private quality: Quality = "high";
  private look: TimeLook | null = null;
  private collected = new Set<string>();
  private cloudTex: THREE.Texture | null = null;

  constructor() {
    this.buildGlider();
    this.scene.add(this.glider);
    this.scene.add(this.hemi);
    this.scene.add(this.sunLight);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.22));

    this.sun = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 18),
      new THREE.MeshBasicMaterial({
        color: 0xfff1c4,
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.sunGlow = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 16),
      new THREE.MeshBasicMaterial({
        color: 0xffc978,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.moon = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0xd5e2ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.sun.frustumCulled = false;
    this.sunGlow.frustumCulled = false;
    this.moon.frustumCulled = false;
    this.scene.add(this.sun, this.sunGlow, this.moon);
    this.buildLandmarks();

    this.leftRibbon = this.makeRibbon();
    this.rightRibbon = this.makeRibbon();
    this.scene.add(this.leftRibbon.mesh, this.rightRibbon.mesh);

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
    const cloudCount = quality === "ultra" ? 22 : quality === "high" ? 14 : 8;
    this.rebuildClouds(cloudCount);
  }

  setLook(look: TimeLook): void {
    this.look = look;
    this.sunLight.color.set(look.sun);
    this.sunLight.intensity = look.id === "night" ? 0.35 : look.id === "twilight" ? 0.95 : 1.45;
    this.hemi.color.set(look.sky);
    this.hemi.groundColor.set(look.id === "night" ? 0x121820 : 0x3a3024);
    this.hemi.intensity = look.id === "night" ? 0.38 : 0.78;
    const night = look.id === "night";
    (this.sun.material as THREE.MeshBasicMaterial).opacity = night ? 0 : 0.98;
    (this.sunGlow.material as THREE.MeshBasicMaterial).opacity = night ? 0 : look.id === "midday" ? 0.12 : 0.22;
    (this.sun.material as THREE.MeshBasicMaterial).color.set(look.sun);
    (this.sunGlow.material as THREE.MeshBasicMaterial).color.set(look.sun);
    (this.moon.material as THREE.MeshBasicMaterial).opacity = night ? 0.9 : look.id === "twilight" ? 0.28 : 0;
    for (const cloud of this.clouds) {
      const mat = cloud.material as THREE.SpriteMaterial;
      mat.color.set(night ? "#8ea0c4" : look.id === "twilight" ? "#f0c2b0" : look.id === "golden" || look.id === "sunrise" ? "#ffe6c4" : "#ffffff");
      mat.opacity = night ? 0.22 : 0.46;
    }
    for (const group of this.landmarks.values()) {
      const glow = (group.userData.nightGlow as number) ?? 0x000000;
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
        if (!mesh.isMesh || !mat?.emissive) return;
        mat.emissive.setHex(night ? glow : 0x000000);
        mat.emissiveIntensity = night ? 0.7 : 0;
      });
    }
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
    const count = this.quality === "balanced" ? 48 : 110;
    const positions = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe7a8,
      size: 4.4,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      map: makeSparkTexture(),
    });
    const points = new THREE.Points(geo, mat);
    this.place(points, lng, lat, alt, 0, 0, 0);
    (points as THREE.Points & { velocities?: THREE.Vector3[] }).velocities = Array.from({ length: count }, () => {
      return new THREE.Vector3((Math.random() - 0.5) * 22, (Math.random() - 0.5) * 22, Math.random() * 20);
    });
    this.scene.add(points);
    this.sparks.push({ mesh: points, life: 1 });
  }

  update(
    state: FlightState,
    mode: CameraMode,
    boosting: boolean,
    time: number,
    cloudAnchor: { lng: number; lat: number },
    groundAt: (lng: number, lat: number) => number = () => 0,
  ): void {
    const visible = mode !== "drone";
    this.glider.visible = visible;
    this.place(this.glider, state.lng, state.lat, state.alt, state.heading, state.pitch, state.roll, 3.15, true);
    if (this.engineGlow) {
      const glow = this.engineGlow.material as THREE.MeshBasicMaterial;
      glow.color.set(boosting ? 0xb8f4ff : 0x7ad7ff);
      this.engineGlow.scale.setScalar(boosting ? 1.7 : 1);
    }
    this.updateRibbons(state, boosting, visible);
    this.updateBeacons(time);
    this.updateClouds(time, cloudAnchor, state);
    this.updateSkyBodies(state);
    this.updateLandmarks(groundAt);
    this.updateSparks();
  }

  private buildGlider(): void {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xf6f1e6,
      metalness: 0.42,
      roughness: 0.24,
      clearcoat: 0.7,
      clearcoatRoughness: 0.18,
    });
    const accent = new THREE.MeshPhysicalMaterial({
      color: 0xd4ae62,
      metalness: 0.72,
      roughness: 0.2,
      clearcoat: 0.45,
    });
    const glass = new THREE.MeshPhysicalMaterial({
      color: 0x8fd4f0,
      metalness: 0.08,
      roughness: 0.04,
      transparent: true,
      opacity: 0.62,
      transmission: 0.15,
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b2430, metalness: 0.55, roughness: 0.32 });

    const fuselage = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 4.4, 8, 16), bodyMat);
    fuselage.rotation.x = Math.PI / 2;
    this.glider.add(fuselage);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 16), accent);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -2.9;
    this.glider.add(nose);

    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass);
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

    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.7, 14), dark);
    engine.rotation.x = Math.PI / 2;
    engine.position.z = 2.55;
    this.glider.add(engine);

    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), new THREE.MeshBasicMaterial({ color: 0x7ad7ff }));
    glow.position.z = 2.95;
    this.glider.add(glow);
    this.engineGlow = glow;
    this.glider.rotation.order = "YXZ";
  }

  private makeBeacon(beacon: Beacon, collected: boolean): THREE.Group {
    const group = new THREE.Group();
    const color = collected ? 0x8aa0b8 : 0xffd27a;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(22, 1.8, 12, 64),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: collected ? 0.28 : 0.98 }),
    );
    ring.rotation.x = Math.PI / 2;
    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(13, 0.9, 10, 48),
      new THREE.MeshBasicMaterial({ color: collected ? 0x6d7d90 : 0x7ad7ff, transparent: true, opacity: collected ? 0.2 : 0.9 }),
    );
    ring2.rotation.x = Math.PI / 2;
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(14, 16, 12),
      new THREE.MeshBasicMaterial({
        color: collected ? 0xc5d0dc : 0xffe7a8,
        transparent: true,
        opacity: collected ? 0.1 : 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    halo.position.y = 6;
    group.add(ring, ring2, halo);
    group.userData = { beacon, ring, ring2, halo };
    this.place(group, beacon.lng, beacon.lat, beacon.alt, 0, 0, 0);
    return group;
  }

  private makeRibbon(): Ribbon {
    const geo = new THREE.BufferGeometry();
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color("#ffe2a8") },
        uOpacity: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        attribute float aFade;
        varying float vFade;
        void main() {
          vFade = aFade;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vFade;
        void main() {
          float edge = smoothstep(0.0, 0.18, vFade) * smoothstep(1.0, 0.72, vFade);
          gl_FragColor = vec4(uColor, uOpacity * vFade * (0.35 + edge));
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return { mesh, pts: [] };
  }

  private rebuildClouds(count: number): void {
    for (const cloud of this.clouds) this.scene.remove(cloud);
    this.clouds = [];
    this.cloudTex ??= makeCloudTexture();
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.cloudTex,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
        color: 0xfff6ea,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.frustumCulled = false;
      sprite.renderOrder = 3;
      sprite.userData = {
        ox: (Math.random() - 0.5) * 3200,
        oy: Math.random() * 3600,
        lift: Math.random(),
        scale: 140 + Math.random() * 180,
        drift: 3 + Math.random() * 7,
      };
      this.clouds.push(sprite);
      this.scene.add(sprite);
    }
    if (this.look) this.setLook(this.look);
  }

  private updateClouds(time: number, anchor: { lng: number; lat: number }, state: FlightState): void {
    const headingRad = (state.heading * Math.PI) / 180;
    const band = state.alt - 60;
    for (const cloud of this.clouds) {
      const u = cloud.userData as { ox: number; oy: number; lift: number; scale: number; drift: number };
      const drift = time * u.drift * 0.25;
      const ahead = 1400 + ((u.oy + drift) % 2800 + 2800) % 2800;
      const side = u.ox + Math.sin(time * 0.04 + u.ox) * 50;
      const east = Math.sin(headingRad) * ahead + Math.cos(headingRad) * side;
      const north = Math.cos(headingRad) * ahead - Math.sin(headingRad) * side;
      const lng = anchor.lng + east / (111320 * Math.cos((anchor.lat * Math.PI) / 180));
      const lat = anchor.lat + north / 111320;
      const alt = band + 80 + u.lift * 260;
      this.placeSprite(cloud, lng, lat, alt, u.scale);
    }
  }

  private updateSkyBodies(state: FlightState): void {
    const look = this.look;
    if (!look) return;
    const az = (look.sunAzimuth * Math.PI) / 180;
    const elev = (Math.max(look.sunElev, look.id === "night" ? 18 : 4) * Math.PI) / 180;
    const dist = 4200;
    const east = Math.sin(az) * Math.cos(elev) * dist;
    const north = Math.cos(az) * Math.cos(elev) * dist;
    const up = Math.sin(elev) * dist;
    const sunPos = metersToLngLat(state.lng, state.lat, east, north);
    const sunAlt = state.alt + Math.max(180, up * 0.42);
    this.place(this.sun, sunPos.lng, sunPos.lat, sunAlt, 0, 0, 0, look.id === "night" ? 70 : 160);
    this.place(this.sunGlow, sunPos.lng, sunPos.lat, sunAlt, 0, 0, 0, look.id === "night" ? 80 : 340);
    const moonPos = metersToLngLat(state.lng, state.lat, -east * 0.55, -north * 0.55);
    this.place(this.moon, moonPos.lng, moonPos.lat, state.alt + 1800, 0, 0, 0, 110);
    const lightEast = Math.sin(az) * 80;
    const lightNorth = Math.cos(az) * 80;
    this.sunLight.position.set(lightEast, 40 + look.sunElev, lightNorth);
  }

  private updateBeacons(time: number): void {
    for (const group of this.beacons.values()) {
      const pulse = 1 + Math.sin(time * 2.4 + group.position.x * 20) * 0.06;
      group.userData.ring.scale.setScalar(pulse);
      group.userData.ring2.rotation.z = time * 0.6;
      (group.userData.halo.material as THREE.MeshBasicMaterial).opacity =
        (this.collected.has(group.userData.beacon.id) ? 0.1 : 0.24) + Math.sin(time * 2.1) * 0.06;
    }
  }

  private updateRibbons(state: FlightState, boosting: boolean, visible: boolean): void {
    const show = visible && boosting;
    this.leftRibbon.mesh.visible = show;
    this.rightRibbon.mesh.visible = show;
    if (!show) {
      this.leftRibbon.pts.length = 0;
      this.rightRibbon.pts.length = 0;
      return;
    }
    const heading = (state.heading * Math.PI) / 180;
    const span = 15.2;
    const rightEast = Math.cos(heading) * span;
    const rightNorth = -Math.sin(heading) * span;
    this.pushTip(this.leftRibbon, state, -rightEast, -rightNorth);
    this.pushTip(this.rightRibbon, state, rightEast, rightNorth);
    const max = boosting ? 42 : 18;
    this.trimRibbon(this.leftRibbon, max);
    this.trimRibbon(this.rightRibbon, max);
    this.rebuildRibbon(this.leftRibbon, boosting);
    this.rebuildRibbon(this.rightRibbon, boosting);
  }

  private pushTip(ribbon: Ribbon, state: FlightState, east: number, north: number): void {
    const tip = metersToLngLat(state.lng, state.lat, east, north);
    const mc = maplibregl.MercatorCoordinate.fromLngLat([tip.lng, tip.lat], state.alt - 1.2);
    const next = new THREE.Vector3(mc.x, mc.y, mc.z ?? 0);
    const prev = ribbon.pts[ribbon.pts.length - 1];
    if (prev && prev.distanceTo(next) < 1e-8) return;
    ribbon.pts.push(next);
  }

  private trimRibbon(ribbon: Ribbon, max: number): void {
    while (ribbon.pts.length > max) ribbon.pts.shift();
  }

  private rebuildRibbon(ribbon: Ribbon, boosting: boolean): void {
    const pts = ribbon.pts;
    if (pts.length < 2) return;
    const positions: number[] = [];
    const fades: number[] = [];
    const indices: number[] = [];
    const width = (boosting ? 18 : 9) * 2.5e-8;
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dir = next.clone().sub(prev);
      const side = new THREE.Vector3(-dir.y, dir.x, 0);
      if (side.lengthSq() < 1e-16) side.set(width, 0, 0);
      else side.normalize().multiplyScalar(width * (0.35 + 0.65 * (i / (pts.length - 1))));
      const fade = i / (pts.length - 1);
      positions.push(pts[i].x - side.x, pts[i].y - side.y, pts[i].z, pts[i].x + side.x, pts[i].y + side.y, pts[i].z);
      fades.push(fade, fade);
      if (i < pts.length - 1) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = ribbon.mesh.geometry;
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("aFade", new THREE.Float32BufferAttribute(fades, 1));
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    const mat = ribbon.mesh.material as THREE.ShaderMaterial;
    mat.uniforms.uColor.value.set(boosting ? "#9be7ff" : "#ffe2a8");
    mat.uniforms.uOpacity.value = boosting ? 0.88 : 0.48;
  }

  private updateSparks(): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const spark = this.sparks[i];
      spark.life -= 0.022;
      const pos = spark.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      const vel = (spark.mesh as THREE.Points & { velocities: THREE.Vector3[] }).velocities;
      for (let p = 0; p < pos.count; p++) {
        pos.setXYZ(p, pos.getX(p) + vel[p].x * 0.016, pos.getY(p) + vel[p].y * 0.016, pos.getZ(p) + vel[p].z * 0.016);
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

  private buildLandmarks(): void {
    const eiffel = makeEiffel();
    const tokyo = makeTokyoTower();
    const skytree = makeSkytree();
    this.landmarks.set("eiffel", eiffel);
    this.landmarks.set("tokyo-tower", tokyo);
    this.landmarks.set("skytree", skytree);
    eiffel.userData.lng = 2.2945;
    eiffel.userData.lat = 48.8584;
    eiffel.userData.fallback = 33;
    tokyo.userData.lng = 139.7454;
    tokyo.userData.lat = 35.6586;
    tokyo.userData.fallback = 18;
    skytree.userData.lng = 139.8107;
    skytree.userData.lat = 35.7101;
    skytree.userData.fallback = 4;
    this.scene.add(eiffel, tokyo, skytree);
  }

  private updateLandmarks(groundAt: (lng: number, lat: number) => number): void {
    for (const group of this.landmarks.values()) {
      const lng = group.userData.lng as number;
      const lat = group.userData.lat as number;
      const sampled = groundAt(lng, lat);
      const ground = Number.isFinite(sampled) && sampled !== 0 ? sampled : (group.userData.fallback as number);
      this.place(group, lng, lat, ground + 0.6, 0, 0, 0);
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
    const rotation = new THREE.Euler(
      orient ? Math.PI / 2 + THREE.MathUtils.degToRad(pitch) : Math.PI / 2,
      orient ? THREE.MathUtils.degToRad(roll) : 0,
      orient ? THREE.MathUtils.degToRad(-heading) : 0,
    );
    // MapLibre expects rotate, then scale by (s, -s, s). Three.js applies scale first,
    // which sends local +Y downward, so the matrix is composed in MapLibre order.
    obj.position.set(mc.x, mc.y, mc.z ?? 0);
    obj.quaternion.setFromEuler(rotation);
    obj.scale.set(s, -s, s);
    obj.matrixAutoUpdate = false;
    obj.matrix
      .makeTranslation(mc.x, mc.y, mc.z ?? 0)
      .scale(new THREE.Vector3(s, -s, s))
      .multiply(new THREE.Matrix4().makeRotationFromEuler(rotation));
    obj.matrixWorldNeedsUpdate = true;
  }

  private placeSprite(obj: THREE.Sprite, lng: number, lat: number, alt: number, meters: number): void {
    const mc = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], alt);
    const s = mc.meterInMercatorCoordinateUnits() * meters;
    obj.position.set(mc.x, mc.y, mc.z ?? 0);
    obj.scale.set(s * 1.8, s * 0.72, 1);
  }
}

function ironMaterial(color: number, metalness = 0.42, roughness = 0.48): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, emissive: 0x000000 });
}

function beam(
  group: THREE.Group,
  mat: THREE.Material,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  thickness: number,
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.01) return;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, len, thickness), mat);
  mesh.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
  group.add(mesh);
}

function ring(group: THREE.Group, mat: THREE.Material, half: number, y: number, thickness: number): void {
  beam(group, mat, -half, y, -half, half, y, -half, thickness);
  beam(group, mat, half, y, -half, half, y, half, thickness);
  beam(group, mat, half, y, half, -half, y, half, thickness);
  beam(group, mat, -half, y, half, -half, y, -half, thickness);
}

function makeEiffel(): THREE.Group {
  const group = new THREE.Group();
  const iron = ironMaterial(0x6d5340, 0.42, 0.46);
  const levels: Array<[number, number]> = [
    [0, 62],
    [57, 34],
    [115, 20],
    [176, 13],
    [236, 8],
    [276, 6.2],
  ];
  for (let i = 0; i < levels.length - 1; i++) {
    const [y0, h0] = levels[i];
    const [y1, h1] = levels[i + 1];
    const thick = i < 2 ? 3.4 : 2.1;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        beam(group, iron, sx * h0, y0, sz * h0, sx * h1, y1, sz * h1, thick);
      }
    }
    for (const sz of [-1, 1]) {
      beam(group, iron, -h0, y0, sz * h0, h1, y1, sz * h1, thick * 0.45);
      beam(group, iron, h0, y0, sz * h0, -h1, y1, sz * h1, thick * 0.45);
    }
    for (const sx of [-1, 1]) {
      beam(group, iron, sx * h0, y0, -h0, sx * h1, y1, h1, thick * 0.45);
      beam(group, iron, sx * h0, y0, h0, sx * h1, y1, -h1, thick * 0.45);
    }
    ring(group, iron, h1, y1, thick * 0.7);
  }
  for (const y of [57, 115, 276]) {
    const half = y === 57 ? 40 : y === 115 ? 24 : 9;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(half * 2.15, 2.4, half * 2.15), iron);
    deck.position.y = y;
    group.add(deck);
  }
  for (const rot of [0, Math.PI / 2]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(30, 2.2, 8, 22, Math.PI), iron);
    arch.rotation.x = Math.PI / 2;
    arch.rotation.z = rot;
    arch.position.y = 8;
    group.add(arch);
  }
  beam(group, iron, 0, 276, 0, 0, 324, 0, 1.3);
  group.userData.nightGlow = 0xc9843a;
  group.traverse((obj) => {
    obj.frustumCulled = false;
  });
  return group;
}

function makeTokyoTower(): THREE.Group {
  const group = new THREE.Group();
  const orange = ironMaterial(0xe85d12, 0.28, 0.42);
  const white = ironMaterial(0xf4efe6, 0.18, 0.46);
  const levels: Array<[number, number, THREE.MeshStandardMaterial]> = [
    [0, 36, orange],
    [78, 24, white],
    [136, 18, orange],
    [210, 13, white],
    [262, 9, orange],
    [320, 4.5, orange],
  ];
  for (let i = 0; i < levels.length - 1; i++) {
    const [y0, h0, mat] = levels[i];
    const [y1, h1] = levels[i + 1];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        beam(group, mat, sx * h0, y0, sz * h0, sx * h1, y1, sz * h1, i < 2 ? 2.6 : 1.7);
      }
    }
    ring(group, mat, h1, y1, 1.4);
    beam(group, mat, -h0, y0, -h0, h1, y1, -h1, 1.1);
    beam(group, mat, h0, y0, h0, -h1, y1, h1, 1.1);
  }
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 8, 16), white);
  deck.position.y = 140;
  group.add(deck);
  const deck2 = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 6, 14), white);
  deck2.position.y = 250;
  group.add(deck2);
  beam(group, white, 0, 320, 0, 0, 333, 0, 1.1);
  group.userData.nightGlow = 0xff7a32;
  group.traverse((obj) => {
    obj.frustumCulled = false;
  });
  return group;
}

function makeSkytree(): THREE.Group {
  const group = new THREE.Group();
  const steel = ironMaterial(0xd5e2ee, 0.55, 0.32);
  const levels: Array<[number, number]> = [
    [0, 28],
    [140, 18],
    [300, 12],
    [450, 7],
    [520, 4],
  ];
  for (let i = 0; i < levels.length - 1; i++) {
    const [y0, h0] = levels[i];
    const [y1, h1] = levels[i + 1];
    for (let k = 0; k < 3; k++) {
      const a0 = (k / 3) * Math.PI * 2;
      const a1 = ((k + 1) / 3) * Math.PI * 2;
      beam(group, steel, Math.cos(a0) * h0, y0, Math.sin(a0) * h0, Math.cos(a0) * h1, y1, Math.sin(a0) * h1, 2.2);
      beam(group, steel, Math.cos(a0) * h0, y0, Math.sin(a0) * h0, Math.cos(a1) * h1, y1, Math.sin(a1) * h1, 1.1);
    }
  }
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(18, 14, 12, 18), steel);
  deck.position.y = 350;
  group.add(deck);
  const deck2 = new THREE.Mesh(new THREE.CylinderGeometry(12, 10, 8, 16), steel);
  deck2.position.y = 450;
  group.add(deck2);
  beam(group, steel, 0, 520, 0, 0, 634, 0, 1.4);
  group.userData.nightGlow = 0x9fd4ff;
  group.traverse((obj) => {
    obj.frustumCulled = false;
  });
  return group;
}

function makeCloudTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const blobs = [
    [128, 140, 78],
    [86, 132, 54],
    [168, 128, 58],
    [118, 108, 46],
    [150, 150, 40],
  ];
  for (const [x, y, r] of blobs) {
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, "rgba(255,255,255,0.92)");
    g.addColorStop(0.45, "rgba(255,255,255,0.38)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function makeGlowTexture(inner: string, outer: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, inner);
  g.addColorStop(0.22, outer);
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function makeSparkTexture(): THREE.Texture {
  return makeGlowTexture("#fff6d8", "#ffd27a");
}
