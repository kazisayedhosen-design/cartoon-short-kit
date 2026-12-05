// 3D world for "hornet-oven":
//   - Stage 1 (0,0,0): Cedar forest glade, sculpted tree trunk, honeycomb fortress porch & glowing bee-ball core
//   - Stage 2A (120,5,-80): Miniature cutaway sealed exercise room (analogy)
//   - Stage 2B (160,5,-80): Thermal bee-ball cutaway hemisphere vault
// Every world mesh uses twoTone() shading; 2D cast/FX/sky/clouds live on NOINK layer 3.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, prop, Kit, Ray, kitClone } from "./build";
import { ctex, planksHD, beamHD, stoneHD, grassHD, cloudHD, rng, jit } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, HIVE_Y, CUT_ROOM, CUT_BALL, SHOTS, ShotDef, V3,
  camAt, sceneState, FOREGROUND, smooth,
} from "./story";

const KENNEY = [
  "tree_oak", "tree_default", "tree_detailed", "tree_fat", "tree_cone", "tree-high-round", "tree",
  "plant_bushLarge", "plant_bushDetailed", "plant_bush", "hedge",
  "flower_redA", "flower_yellowA", "flower_purpleA",
];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};

/** Hand-painted furrowed cedar bark texture with dark plum crevices. */
const barkHD = () => ctex("cedarBarkHD", 512, 512, (g, r) => {
  g.fillStyle = "#7b4e32";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 36; i++) {
    const x = (i * 512) / 36, w = 8 + r() * 10;
    g.fillStyle = jit(r, i % 2 ? "#8b5a3c" : "#6c432b", 0.10, 4, 0.12);
    g.fillRect(x, 0, w, 512);
    g.fillStyle = "rgba(42,24,18,0.65)";
    g.fillRect(x, 0, 2.5, 512);
  }
  for (let i = 0; i < 42; i++) {
    const x = r() * 512, y = r() * 512, h = 28 + r() * 70;
    g.strokeStyle = "rgba(38,22,16,0.55)";
    g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (r() - 0.5) * 14, y + h * 0.5, x, y + h); g.stroke();
  }
});

/** Hand-painted golden hexagonal honeycomb texture with crisp dark mortar seams. */
const honeycombHD = () => ctex("honeycombHD", 512, 512, (g, r) => {
  g.fillStyle = "#a66418";
  g.fillRect(0, 0, 512, 512);
  const rad = 26, dx = rad * 1.5, dy = rad * Math.sqrt(3);
  for (let col = -1; col < 15; col++) {
    for (let row = -1; row < 14; row++) {
      const cx = col * dx, cy = row * dy + (col % 2 ? dy * 0.5 : 0);
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const px = cx + (rad - 2) * Math.cos(a), py = cy + (rad - 2) * Math.sin(a);
        if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      g.fillStyle = jit(r, r() < 0.25 ? "#f5c242" : "#e2a22a", 0.12, 5, 0.12);
      g.fill();
      g.strokeStyle = "#5c320d";
      g.lineWidth = 3;
      g.stroke();
    }
  }
});

const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});

const sightLines = (): Ray[] => {
  const out: Ray[] = [];
  for (const s of SHOTS) {
    if (s.place !== "forest") continue;
    for (let f = s.a; f < s.b; f += 4) {
      const c = camAt(s.id, f), o = V(...c.pos), look = V(...c.look);
      const fw = look.clone().sub(o), len = fw.length();
      fw.normalize();
      const rt = fw.clone().cross(V(0, 1, 0)).normalize(), up = rt.clone().cross(fw);
      const ty = Math.tan((c.fov * Math.PI) / 360), tx = ty * (9 / 16);
      for (const [sx, sy] of [[0, 0], [-0.65, 0], [0.65, 0], [0, 0.55], [0, -0.4]] as const) {
        out.push({ o, d: fw.clone().addScaledVector(rt, sx * tx).addScaledVector(up, sy * ty), len, core: sx === 0 && sy === 0 });
      }
    }
  }
  return out;
};

function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, y = 0) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#b8d0ec", 26, 260);
  private sunDisc: THREE.Sprite;
  private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];

  // Dynamic glowing props
  private ballCore: THREE.Mesh;
  private ballCoreMat: THREE.MeshBasicMaterial;
  private hiveGlowMat: THREE.MeshBasicMaterial;
  private lanternMats: THREE.MeshBasicMaterial[] = [];
  private roomWallMat: THREE.MeshLambertMaterial;
  private vaultInnerMat: THREE.MeshBasicMaterial;

  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4();
  private v = new THREE.Vector3();
  private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;

    // ---- sky, sun & clouds ----
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() },
      },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);

    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true, transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }

    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.0);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    R.add(this.hemi, this.sun, this.sun.target);

    this.cloudMaps = {
      day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)),
      golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden_climax.cloud)),
    };
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3, d = 560 + (i % 3) * 50;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], transparent: true, depthWrite: false, fog: false }));
      const w = 120 + (i % 3) * 28;
      m.position.set(Math.cos(a) * d, 115 + (i % 4) * 32, Math.sin(a) * d);
      m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m);
      R.add(m);
    }

    // ---- Stage 1: Cedar Forest Glade & Giant Honeycomb Fortress ----
    const b = new Batch();
    const grassM = lam("grassHD", () => ({ map: grassHD() }));
    const barkM = lam("cedarBarkHD", () => ({ map: barkHD() }));
    const plankM = lam("planksHD", () => ({ map: planksHD() }));
    const beamM = lam("beamHD", () => ({ map: beamHD() }));
    const combM = lam("honeycombHD", () => ({ map: honeycombHD() }));
    const stoneM = lam("stonePath", () => ({ map: stoneHD("pathHD", ["#c7b89c", "#b8a88d", "#d2c4aa", "#ad9d82"], "#7f705c") }));
    const leafM = [0, 1, 2].map((k) => lam("canopy" + k, () => ({ color: ["#55a442", "#478f3c", "#66b249"][k] })));
    const hillM = [lam("fhillA", () => ({ color: "#6aa84d" })), lam("fhillB", () => ({ color: "#589244" }))];
    const brassM = twoTone(new THREE.MeshPhongMaterial({ color: "#c99634", specular: "#ffe296", shininess: 55 }), 0.15);

    // Forest meadow ground & stone clearing trail
    b.add(quadUp(-900, 900, -900, 900, 360, 360, 0), grassM);
    b.add(quadUp(-2.2, 2.2, -3.0, 24.0, 1.5, 9, 0.02), stoneM);

    // Distant rolling forest hills
    const hillGeo = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    ([[-180, -240, 140, 44, 110], [160, -250, 150, 48, 120], [-290, 60, 130, 38, 130], [280, 90, 140, 42, 120], [0, -340, 220, 58, 130]] as const)
      .forEach(([x, z, sx, sy, sz], i) => {
        b.add(hillGeo, hillM[i % 2], new THREE.Matrix4().compose(V(x, -2, z), new THREE.Quaternion(), V(sx, sy, sz)));
      });

    // Towering Giant Cedar Tree Trunk at (0, 0, -4.5)
    b.add(new THREE.CylinderGeometry(2.35, 3.05, 19, 16).translate(0, 9.5, 0), barkM, new THREE.Matrix4().makeTranslation(0, 0, -4.5));
    // Root buttresses anchoring trunk cleanly to grass
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3 + 0.4;
      const mx = Math.sin(ang) * 2.75, mz = -4.5 + Math.cos(ang) * 2.75;
      b.add(new THREE.CylinderGeometry(0.42, 0.95, 3.2, 8).translate(0, 1.4, 0), barkM,
        new THREE.Matrix4().compose(V(mx, -0.1, mz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35 * Math.cos(ang), ang, -0.35 * Math.sin(ang))), V(1, 1, 1)));
    }
    // Overhead Cedar Canopy (y = 11..19.5 — clear of hive porch!)
    const lobe = new THREE.SphereGeometry(1, 18, 12);
    ([[-4.8, 13.4, -5.2, 3.8], [4.9, 13.6, -5.0, 3.9], [0, 15.8, -5.0, 4.6], [-2.8, 14.5, -1.6, 3.1], [2.9, 14.4, -1.8, 3.0], [0, 17.6, -4.2, 3.8]] as const)
      .forEach(([x, y, z, s], i) => {
        b.add(lobe, leafM[i % 3], new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion(), V(s, s * 0.82, s)));
      });

    // Beehive Porch Deck at y = HIVE_Y (5.0), x in [-2.6, 2.6], z in [-2.4, 1.35]
    b.add(boxGeo(V(-2.6, HIVE_Y - 0.38, -2.4), V(2.6, HIVE_Y, 1.35), 2, true), plankM);
    b.add(boxGeo(V(-2.72, HIVE_Y - 0.45, -2.45), V(2.72, HIVE_Y - 0.32, 1.42), 2, true), beamM);
    // Support timber brackets under porch
    for (const bx of [-1.9, 0, 1.9]) {
      b.add(boxGeo(V(bx - 0.22, HIVE_Y - 1.6, -2.6), V(bx + 0.22, HIVE_Y - 0.35, -1.9), 1), beamM);
      b.add(new THREE.BoxGeometry(0.28, 2.3, 0.28), beamM,
        new THREE.Matrix4().compose(V(bx, HIVE_Y - 1.15, -0.8), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.72, 0, 0)), V(1, 1, 1)));
    }
    // Side Balustrades (kept on outer x edges so front +z sight lines stay unobstructed)
    for (const sx of [-2.48, 2.48]) {
      b.add(boxGeo(V(sx - 0.08, HIVE_Y + 0.72, -2.2), V(sx + 0.08, HIVE_Y + 0.86, 1.25), 1), beamM);
      for (const pz of [-1.8, -0.8, 0.2, 1.15]) {
        b.add(boxGeo(V(sx - 0.07, HIVE_Y, pz - 0.07), V(sx + 0.07, HIVE_Y + 0.75, pz + 0.07), 1), beamM);
      }
    }

    // Main Carved Honeycomb Archway Facade on Trunk (z = -1.75)
    b.add(boxGeo(V(-1.75, HIVE_Y, -2.55), V(-0.92, HIVE_Y + 2.55, -1.7), 1.5), combM);
    b.add(boxGeo(V(0.92, HIVE_Y, -2.55), V(1.75, HIVE_Y + 2.55, -1.7), 1.5), combM);
    b.add(boxGeo(V(-1.9, HIVE_Y + 1.85, -2.55), V(1.9, HIVE_Y + 2.85, -1.62), 1.5), combM);
    b.add(boxGeo(V(-2.15, HIVE_Y + 2.8, -2.7), V(2.15, HIVE_Y + 3.15, -1.45), 2, true), beamM);
    // Flanking elevated comb balconies for bee onlookers
    for (const sx of [-2.15, 2.15]) {
      b.add(boxGeo(V(sx - 0.65, HIVE_Y + 1.0, -1.75), V(sx + 0.65, HIVE_Y + 1.16, -0.75), 1, true), plankM);
      b.add(boxGeo(V(sx - 0.65, HIVE_Y + 1.16, -1.75), V(sx + 0.65, HIVE_Y + 2.25, -1.55), 1.5), combM);
      b.add(boxGeo(V(sx - 0.65, HIVE_Y + 1.16, -0.85), V(sx + 0.65, HIVE_Y + 1.48, -0.75), 1), beamM);
    }

    // Hanging Brass Honey Lanterns flanking archway
    for (const sx of [-1.45, 1.45]) {
      b.add(boxGeo(V(sx - 0.05, HIVE_Y + 2.15, -1.62), V(sx + 0.05, HIVE_Y + 2.25, -0.9), 1), brassM);
      b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 8), brassM, new THREE.Matrix4().makeTranslation(sx, HIVE_Y + 2.0, -0.96));
      b.add(new THREE.CylinderGeometry(0.20, 0.16, 0.08, 8), brassM, new THREE.Matrix4().makeTranslation(sx, HIVE_Y + 1.84, -0.96));
      b.add(new THREE.CylinderGeometry(0.16, 0.18, 0.08, 8), brassM, new THREE.Matrix4().makeTranslation(sx, HIVE_Y + 1.44, -0.96));
    }

    // Forest trees & flowers outside camera sight lines
    const rays = sightLines();
    const r = rng(42);
    const trees = ["tree_oak", "tree_default", "tree_detailed", "tree_fat", "tree-high-round", "tree"];
    for (let i = 0; i < 64; i++) {
      const ang = (i / 64) * Math.PI * 2 + (r() - 0.5) * 0.12;
      const dist = 16 + r() * 44;
      const tx = Math.cos(ang) * dist, tz = -4.5 + Math.sin(ang) * dist;
      if (tz > 1.5 && Math.abs(tx) < 8.5) continue; // keep foreground camera corridor clear
      prop(b, kit, trees[i % trees.length], tx, 0, tz, 8 + r() * 5, r() * 6.28);
    }
    for (let i = 0; i < 24; i++) {
      const fx = (r() - 0.5) * 24, fz = 3 + r() * 14;
      if (Math.abs(fx) < 2.4) continue;
      prop(b, kit, ["flower_redA", "flower_yellowA", "flower_purpleA"][i % 3], fx, 0, fz, 0.55, r() * 6);
    }

    // ---- Stage 2 Studio Cyclorama Floor & Backdrop (hides green forest grass completely) ----
    const studioFloorM = lam("studioFloor", () => ({ color: "#4e3e4d" }));
    const studioWallM = lam("studioWall", () => ({ color: "#685264" }));
    b.add(quadUp(100, 190, -92, -62, 12, 6, HIVE_Y - 0.39), studioFloorM);
    b.add(boxGeo(V(100, HIVE_Y - 2, -88), V(190, HIVE_Y + 14, -87.4), 6), studioWallM);

    // ---- Stage 2A: Miniature Cutaway Sealed Exercise Room at CUT_ROOM ----
    const [rx, ry, rz] = CUT_ROOM;
    const roomFrameM = lam("roomFrame", () => ({ color: "#3d2f3a" }));
    const woodTrimM = lam("roomWood", () => ({ color: "#8c5736" }));
    const shutterM = lam("roomShutter", () => ({ color: "#4e6d88" }));
    this.roomWallMat = twoTone(new THREE.MeshLambertMaterial({ color: "#f2dec0" }));
    // Floor, ceiling, side walls, back wall (4.2m wide x 3.4m tall x 3.2m deep)
    b.add(boxGeo(V(rx - 2.15, ry - 0.28, rz - 1.65), V(rx + 2.15, ry, rz + 1.55), 1.5, true), plankM);
    b.add(boxGeo(V(rx - 2.15, ry + 3.4, rz - 1.65), V(rx + 2.15, ry + 3.68, rz + 1.55), 1.5, true), beamM);
    b.add(boxGeo(V(rx - 2.15, ry, rz - 1.65), V(rx - 1.92, ry + 3.4, rz + 1.55), 1.5), this.roomWallMat);
    b.add(boxGeo(V(rx + 1.92, ry, rz - 1.65), V(rx + 2.15, ry + 3.4, rz + 1.55), 1.5), this.roomWallMat);
    b.add(boxGeo(V(rx - 1.92, ry, rz - 1.65), V(rx + 1.92, ry + 3.4, rz - 1.45), 1.5), this.roomWallMat);
    // Bold cutaway front cross-section bevel frame
    b.add(boxGeo(V(rx - 2.22, ry - 0.34, rz + 1.46), V(rx - 1.90, ry + 3.74, rz + 1.62), 0), roomFrameM);
    b.add(boxGeo(V(rx + 1.90, ry - 0.34, rz + 1.46), V(rx + 2.22, ry + 3.74, rz + 1.62), 0), roomFrameM);
    b.add(boxGeo(V(rx - 2.22, ry + 3.38, rz + 1.46), V(rx + 2.22, ry + 3.74, rz + 1.62), 0), roomFrameM);
    b.add(boxGeo(V(rx - 2.22, ry - 0.34, rz + 1.46), V(rx + 2.22, ry + 0.02, rz + 1.62), 0), roomFrameM);
    // Closed sealed wooden door (left) with frame & brass knob
    b.add(boxGeo(V(rx - 1.72, ry, rz - 1.45), V(rx - 0.78, ry + 2.12, rz - 1.38), 1), beamM);
    b.add(boxGeo(V(rx - 1.64, ry, rz - 1.40), V(rx - 0.86, ry + 2.04, rz - 1.32), 1), woodTrimM);
    b.add(new THREE.SphereGeometry(0.065, 10, 8), brassM, new THREE.Matrix4().makeTranslation(rx - 0.96, ry + 1.0, rz - 1.29));
    // Tightly shut shuttered window (right) with lintel & twin closed shutters
    b.add(boxGeo(V(rx + 0.78, ry + 1.08, rz - 1.45), V(rx + 1.72, ry + 2.16, rz - 1.38), 1), beamM);
    b.add(boxGeo(V(rx + 0.85, ry + 1.15, rz - 1.40), V(rx + 1.23, ry + 2.08, rz - 1.31), 1), shutterM);
    b.add(boxGeo(V(rx + 1.27, ry + 1.15, rz - 1.40), V(rx + 1.65, ry + 2.08, rz - 1.31), 1), shutterM);

    // ---- Stage 2B: Thermal Bee-Ball Cutaway Pedestal & Thermometer Stand at CUT_BALL ----
    const [vx, vy, vz] = CUT_BALL;
    b.add(boxGeo(V(vx - 2.8, vy - 0.38, vz - 2.2), V(vx + 2.8, vy, vz + 1.7), 2, true), plankM);
    b.add(boxGeo(V(vx + 0.72, vy, vz - 0.06), V(vx + 1.78, vy + 0.14, vz + 0.36), 1), beamM);
    // Cutaway half-sphere honeycomb dome (back hemisphere open toward +z)
    const shell = new THREE.SphereGeometry(1.75, 24, 16, Math.PI, Math.PI);
    b.add(shell, combM, new THREE.Matrix4().compose(V(vx - 0.55, vy + 1.32, vz), new THREE.Quaternion(), V(1.08, 0.92, 0.9)));

    b.build(R);

    // Dynamic emissive objects (NOINK or emissive bloom anchors)
    this.hiveGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.72, 0.16) });
    const hg = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), this.hiveGlowMat);
    hg.position.set(0, HIVE_Y + 0.95, -2.05);
    hg.layers.set(NOINK);
    R.add(hg);

    for (const sx of [-1.45, 1.45]) {
      const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.95, 0.35) });
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 8), lm);
      bulb.position.set(sx, HIVE_Y + 1.64, -0.96);
      bulb.layers.set(NOINK);
      this.lanternMats.push(lm);
      R.add(bulb);
    }

    // Subtle inner additive heat glow inside the Bee-Ball (never opaque disk)
    this.ballCoreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.52, 0.12), transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.ballCore = new THREE.Mesh(new THREE.SphereGeometry(0.75, 18, 12), this.ballCoreMat);
    this.ballCore.position.set(0, HIVE_Y + 1.05, 0.25);
    this.ballCore.layers.set(NOINK);
    R.add(this.ballCore);

    // Subtle back inner heat liner inside Cutaway Vault (keeps honeycomb & Hornet high-contrast)
    this.vaultInnerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.45, 0.14), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const vShell = new THREE.Mesh(new THREE.SphereGeometry(1.58, 22, 14, Math.PI, Math.PI), this.vaultInnerMat);
    vShell.position.set(vx - 0.55, vy + 1.32, vz + 0.05);
    vShell.scale.set(1.04, 0.88, 0.85);
    vShell.layers.set(NOINK);
    R.add(vShell);

    // Foreground framing props
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos);
      o.rotation.y = fg.yaw ?? 0;
      o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b });
      R.add(o);
    }
    void rays;
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 4) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(s.sunAz ?? L.az), el = THREE.MathUtils.degToRad(s.sunEl ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], stState = sceneState(f), L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);

    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    const Rr = THREE.MathUtils.clamp(dist * 1.2 + 8, 12, 70);
    this.sun.position.copy(focus).addScaledVector(sunDir, 200);
    this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 450; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);

    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term;
    TONE.uBounce.value.set(...K.bounce); TONE.uSat.value = K.sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade;
    CHAR.uGrad.value = L.charGrad; CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);

    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;

    const showSun = s.light === "golden_climax" || s.light === "dusk";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position);
      this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(s.light === "golden_climax" ? 1.35 : 0.7);
    }

    const useGoldenClouds = s.light === "golden_climax" || s.light === "dusk";
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.visible = s.light !== "cutaway" && s.light !== "storm";
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[useGoldenClouds ? "golden" : "day"][i % 4];
      mat.color.set(s.light === "night" ? "#3b4c7a" : "#ffffff");
    }

    // Dynamic thermal glows & room wall warming
    this.ballCore.visible = (id === 3 || id === 4) && stState.ballTight > 0.45 && stState.ballHeat > 0.1;
    this.ballCoreMat.opacity = 0.16 + 0.28 * stState.ballHeat;
    const pulse = 1 + 0.05 * Math.sin(t * 16);
    this.ballCore.scale.setScalar(pulse * Math.max(0.4, stState.ballTight));
    const lanternGain = s.light === "night" ? 2.4 : s.light === "dusk" ? 1.7 : 1.0;
    for (const lm of this.lanternMats) lm.color.setRGB(1.4 * lanternGain, 0.85 * lanternGain, 0.28 * lanternGain);
    this.roomWallMat.color.set("#f2dec0").lerp(new THREE.Color("#f07846"), stState.roomHeat * 0.72);
    this.vaultInnerMat.opacity = 0.12 + 0.26 * stState.ballHeat;

    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;

    // ---- Stage cast & 2D VFX ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, f, stState, { pos: cam.position, right, sun: sunDir });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));

    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 4.0))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;

    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h) * 1.5))) continue;
      const e = this.fx(fi++);
      e.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e.use(p.add ? "add" : p.soft ? "soft" : "cut");
      e.mesh.visible = true;
      e.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e.mesh.quaternion.copy(cam.quaternion); e.mesh.rotateZ(p.rot ?? 0); }
      e.mesh.scale.set(p.w, p.h, 1);
      fused.push(e);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;

    this.pool.flush();
    for (const a of used) a.bind();
    for (const e of fused) e.bind();
    return focus;
  }
}
