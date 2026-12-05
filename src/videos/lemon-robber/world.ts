// 3D world for "lemon-robber":
//   - Stage 1 (0,0,0): 1995 Pittsburgh brick bank exterior, limestone columns & sidewalk
//   - Stage 2 (80,0,-60): Warm 1995 kitchen interior with wooden table & tiled floor
//   - Stage 3 (160,0,-60): Marble bank lobby, teller counter, velvet stanchions & HDR red CCTV dome
//   - Stage 4 (240,0,-60): Night porch doorway & parked 90s police cruiser with alternating red/blue HDR lightbar
//   - Stage 5 (320,0,-60): Radiant golden Dunning-Kruger finale podium
// Every world mesh uses twoTone() shading; 2D cast/FX/sky/clouds live on NOINK layer 3.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, Kit, kitClone } from "./build";
import { ctex, planksHD, stoneHD, brick, cloudHD, CLOUD_DAY, rng, jit } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  SET_EXT, SET_KITCH, SET_LOBBY, SET_PORCH, SET_FINALE,
  SHOTS, ShotDef, camAt, sceneState, FOREGROUND,
} from "./story";

const KENNEY = [
  "tree_oak", "tree_default", "plant_bushDetailed", "plant_bush", "hedge",
];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(
      KENNEY.map((n) =>
        loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`))
          .then((g) => [n, g.scene] as const)
          .catch(() => [n, null] as const)
      )
    ).then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};

/** Painted checkered cream/ochre marble tile texture for bank lobby & kitchen. */
const tileHD = (name: string, c1: string, c2: string) => ctex(name, 512, 512, (g, r) => {
  const n = 4, s = 512 / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      g.fillStyle = jit(r, (x + y) % 2 ? c1 : c2, 0.05, 3, 0.06);
      g.fillRect(x * s, y * s, s, s);
      g.strokeStyle = "rgba(42,32,38,0.35)";
      g.lineWidth = 3;
      g.strokeRect(x * s, y * s, s, s);
    }
  }
});

/** Warm 1995 wallpaper plaster texture. */
const plasterHD = () => ctex("plasterHD", 512, 512, (g, r) => {
  g.fillStyle = "#e8d6b8";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? "rgba(194,162,118,0.22)" : "rgba(255,248,232,0.18)";
    g.fillRect(i * 32, 0, 16, 512);
  }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = jit(r, "#dec7a4", 0.06, 3, 0.08);
    g.fillRect(r() * 512, r() * 512, 18 + r() * 24, 6 + r() * 14);
  }
});

const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});

const quadUp = (x0: number, x1: number, z0: number, z1: number, u: number, v: number, y = 0) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
};

export class World {
  root = new THREE.Group();
  private sun = new THREE.DirectionalLight("#fff3e0", 2.8);
  private hemi = new THREE.HemisphereLight("#dcecff", "#9eb37c", 0.55);
  private skyMat: THREE.ShaderMaterial;
  private sunSprite: THREE.Sprite;
  private clouds: THREE.Group;
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private fgNodes: { a: number; b: number; obj: THREE.Object3D }[] = [];
  private cctvLed: THREE.MeshBasicMaterial;
  private sirenRed: THREE.MeshBasicMaterial;
  private sirenBlue: THREE.MeshBasicMaterial;
  private lastShot = -1;

  constructor(kit: Kit) {
    this.root.add(this.sun, this.sun.target, this.hemi);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 140;
    const sc = 22;
    this.sun.shadow.camera.left = -sc; this.sun.shadow.camera.right = sc;
    this.sun.shadow.camera.top = sc; this.sun.shadow.camera.bottom = -sc;

    // Sky dome (NOINK layer)
    const skyCols = new Array(5).fill(0).map(() => new THREE.Color("#b8d0ec"));
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uC: { value: skyCols },
        uE: { value: [0, 3, 8, 16, 40] },
      },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uC[5]; uniform float uE[5]; varying vec3 vD;
        void main() {
          float deg = degrees(asin(clamp(vD.y, -1.0, 1.0)));
          vec3 col = uC[0];
          for (int i = 0; i < 4; i++) {
            float t = smoothstep(uE[i], uE[i + 1], deg);
            col = mix(col, uC[i + 1], t);
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), this.skyMat);
    sky.layers.set(NOINK); sky.frustumCulled = false;
    this.root.add(sky);

    // Sun disc sprite (NOINK)
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: "#000000", fog: false, depthWrite: false }));
    this.sunSprite.layers.set(NOINK);
    this.sunSprite.scale.set(70, 70, 1);
    this.root.add(this.sunSprite);

    // Painted clouds ring (NOINK)
    this.clouds = new THREE.Group();
    const rCloud = rng(1995);
    const cTex = cloudHD(19, CLOUD_DAY);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + rCloud() * 0.25;
      const dist = 160 + rCloud() * 60;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cTex, transparent: true, fog: false, depthWrite: false }));
      sp.position.set(Math.cos(a) * dist, 38 + rCloud() * 24, Math.sin(a) * dist);
      sp.scale.set(55 + rCloud() * 35, 24 + rCloud() * 14, 1);
      sp.layers.set(NOINK);
      this.clouds.add(sp);
    }
    this.root.add(this.clouds);

    // HDR emissive materials for BloomEffect (luminance > 1.0)
    this.cctvLed = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.2, 0.2) });
    this.sirenRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 0.2, 0.25) });
    this.sirenBlue = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.9, 3.8) });

    // Shared painted materials
    const mBrick = lam("bankBrick", () => ({ map: brick() }));
    const mStone = lam("bankStone", () => ({ map: stoneHD("bankStoneHD") }));
    const mAsphalt = lam("streetAsphalt", () => ({ color: "#4f5460" }));
    const mWood = lam("woodTable", () => ({ map: planksHD() }));
    const mPlaster = lam("kitchenWall", () => ({ map: plasterHD() }));
    const mKitchTile = lam("kitchTile", () => ({ map: tileHD("kTile", "#ede4cf", "#c7b89c") }));
    const mMarble = lam("bankMarble", () => ({ map: tileHD("bMarble", "#ebe6dc", "#d4c39e") }));
    const mBrass = lam("brassTrim", () => ({ color: "#c99e44" }));
    const mDarkIron = lam("darkIron", () => ({ color: "#2d323e" }));
    const mVelvet = lam("velvetRed", () => ({ color: "#a82e38" }));
    const mCruiser = lam("policeCar", () => ({ color: "#253147" }));
    const mCruiserDoor = lam("policeDoor", () => ({ color: "#eceae4" }));
    const mGoldPodium = lam("goldPodium", () => ({ color: "#d6a442" }));

    const b = new Batch();

    // ================= STAGE 1: Bank Exterior (SET_EXT) =================
    {
      const [x, y, z] = SET_EXT;
      b.add(quadUp(x - 24, x + 24, z - 12, z + 18, 12, 8, y), mStone);
      b.add(quadUp(x - 32, x + 32, z + 5, z + 26, 8, 6, y - 0.04), mAsphalt);
      b.add(boxGeo(V(x - 9, y, z - 8), V(x + 9, y + 9.2, z - 3.2), 2.5), mBrick);
      b.add(boxGeo(V(x - 9.4, y + 8.6, z - 8.2), V(x + 9.4, y + 9.8, z - 2.8), 2.0), mStone);
      for (const cx of [-6.2, -2.8, 2.8, 6.2]) {
        b.add(boxGeo(V(x + cx - 0.45, y, z - 3.3), V(x + cx + 0.45, y + 8.6, z - 2.4), 1.5), mStone);
      }
      b.add(boxGeo(V(x - 2.2, y, z - 3.3), V(x + 2.2, y + 4.4, z - 3.0), 1.5), mBrass);
      b.add(boxGeo(V(x - 4.2, y, z - 3.0), V(x + 4.2, y + 0.25, z - 1.6), 1.5), mStone);
      const t1 = kitClone(kit, "tree_oak", 6.2);
      if (t1) {
        const m1 = new THREE.Matrix4().makeTranslation(x - 7.8, y, z - 0.5);
        b.addObject(t1, m1);
        const m2 = new THREE.Matrix4().makeTranslation(x + 8.2, y, z + 0.8);
        b.addObject(t1, m2);
      }
    }

    // ================= STAGE 2: 1995 Kitchen (SET_KITCH) =================
    {
      const [x, y, z] = SET_KITCH;
      b.add(quadUp(x - 10, x + 10, z - 8, z + 10, 6, 6, y), mKitchTile);
      b.add(boxGeo(V(x - 8, y, z - 4.5), V(x + 8, y + 7.2, z - 4.0), 2.2), mPlaster);
      b.add(boxGeo(V(x - 8, y, z - 4.5), V(x - 7.5, y + 7.2, z + 6), 2.2), mPlaster);
      b.add(boxGeo(V(x + 7.5, y, z - 4.5), V(x + 8, y + 7.2, z + 6), 2.2), mPlaster);
      b.add(boxGeo(V(x - 1.7, y + 0.82, z + 0.1), V(x + 1.9, y + 0.96, z + 1.3), 1.2), mWood);
      for (const lx of [-1.5, 1.7]) for (const lz of [0.22, 1.15]) {
        b.add(boxGeo(V(x + lx - 0.08, y, z + lz - 0.08), V(x + lx + 0.08, y + 0.82, z + lz + 0.08), 1), mWood);
      }
      b.add(boxGeo(V(x + 1.5, y + 2.2, z - 4.02), V(x + 4.4, y + 4.8, z - 3.82), 1), mWood);
    }

    // ================= STAGE 3: Marble Bank Lobby (SET_LOBBY) =================
    {
      const [x, y, z] = SET_LOBBY;
      b.add(quadUp(x - 12, x + 12, z - 10, z + 12, 8, 8, y), mMarble);
      b.add(boxGeo(V(x - 9, y, z - 5.5), V(x + 9, y + 8.5, z - 5.0), 2.5), mStone);
      for (const px of [-5.5, 0, 5.5]) {
        b.add(boxGeo(V(x + px - 0.45, y, z - 5.0), V(x + px + 0.45, y + 8.5, z - 4.2), 1.5), mStone);
      }
      b.add(boxGeo(V(x - 4.8, y, z - 2.4), V(x - 0.2, y + 1.18, z - 1.2), 1.4), mWood);
      b.add(boxGeo(V(x - 4.8, y + 1.18, z - 2.4), V(x - 0.2, y + 1.30, z - 1.1), 1.4), mBrass);
      for (const sx of [-2.4, 2.4]) {
        b.add(boxGeo(V(x + sx - 0.08, y, z + 2.0), V(x + sx + 0.08, y + 1.05, z + 2.16), 1), mBrass);
      }
      b.add(boxGeo(V(x - 2.4, y + 0.78, z + 2.04), V(x + 2.4, y + 0.88, z + 2.12), 1), mVelvet);
      b.add(boxGeo(V(x + 2.2, y + 3.4, z - 2.2), V(x + 2.9, y + 3.9, z - 1.5), 1), mDarkIron);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), this.cctvLed);
      led.position.set(x + 2.55, y + 3.65, z - 1.45);
      this.root.add(led);
    }

    // ================= STAGE 4: Night Porch Arrest (SET_PORCH) =================
    {
      const [x, y, z] = SET_PORCH;
      b.add(quadUp(x - 16, x + 16, z - 10, z + 14, 10, 8, y), mAsphalt);
      b.add(boxGeo(V(x - 4.2, y, z - 3.6), V(x + 4.2, y + 0.28, z + 1.4), 1.5), mWood);
      b.add(boxGeo(V(x - 6.5, y, z - 6.5), V(x + 6.5, y + 7.5, z - 3.5), 2.2), mBrick);
      b.add(boxGeo(V(x - 1.3, y + 0.28, z - 3.55), V(x + 1.3, y + 3.4, z - 3.35), 1.5), mWood);
      b.add(boxGeo(V(x + 3.2, y + 0.35, z - 0.6), V(x + 7.6, y + 1.35, z + 1.4), 2), mCruiser);
      b.add(boxGeo(V(x + 4.2, y + 1.35, z - 0.45), V(x + 6.6, y + 2.1, z + 1.25), 2), mCruiserDoor);
      const rLight = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.36), this.sirenRed);
      rLight.position.set(x + 5.05, y + 2.24, z + 0.4);
      const bLight = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.36), this.sirenBlue);
      bLight.position.set(x + 5.75, y + 2.24, z + 0.4);
      this.root.add(rLight, bLight);
    }

    // ================= STAGE 5: Dunning-Kruger Golden Finale (SET_FINALE) =================
    {
      const [x, y, z] = SET_FINALE;
      b.add(quadUp(x - 18, x + 18, z - 12, z + 14, 10, 8, y), mMarble);
      b.add(boxGeo(V(x - 2.6, y, z - 1.8), V(x + 2.6, y + 0.32, z + 1.8), 1.5), mGoldPodium);
      b.add(boxGeo(V(x - 4.6, y, z - 3.2), V(x + 4.6, y + 5.8, z - 2.6), 2.2), mStone);
    }

    b.build(this.root);

    // Foreground framing Kenney props
    for (const fg of FOREGROUND) {
      const obj = kitClone(kit, fg.kit, (fg.s ?? 1) * 1.4);
      if (!obj) continue;
      obj.position.set(...fg.pos);
      if (fg.yaw) obj.rotation.y = fg.yaw;
      this.root.add(obj);
      this.fgNodes.push({ a: fg.a, b: fg.b, obj });
    }
  }

  private applyLight(shot: ShotDef, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const p: LightPreset = LIGHTS[shot.light];
    const lk = LOOK[shot.light];
    const az = ((shot.sunAz ?? p.az) * Math.PI) / 180;
    const el = ((shot.sunEl ?? p.el) * Math.PI) / 180;
    const sunDir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();

    this.sun.position.copy(cam.position).addScaledVector(sunDir, 55);
    this.sun.target.position.copy(cam.position);
    this.sun.target.updateMatrixWorld();
    this.sun.color.set(p.sunCol);
    this.sun.intensity = p.sunI;
    this.sun.shadow.bias = p.bias;
    this.sun.shadow.normalBias = p.normalBias;

    this.hemi.color.set(p.sky);
    this.hemi.groundColor.set(p.ground);
    this.hemi.intensity = p.hemiI;

    TONE.uLitCol.value.set(...p.lit);
    TONE.uShadeCol.value.set(...p.shade);
    TONE.uShadeLift.value.set(...p.lift);
    TONE.uLambert.value = p.lambert;
    TONE.uSideK.value = p.sideK;
    TONE.uTerm.value = p.term;
    TONE.uBounce.value.set(...lk.bounce);
    TONE.uSat.value = lk.sat;
    CHAR.uCharTint.value.set(...p.charTint);
    CHAR.uCharShade.value = p.charShade;
    CHAR.uGrad.value = p.charGrad;
    CHAR.uBodyGrad.value = p.bodyGrad;
    CHAR.uSideTint.value.set(...p.sideTint);

    const cols = this.skyMat.uniforms.uC.value as THREE.Color[];
    lk.sky.c.forEach((hex, i) => cols[i].set(hex));
    this.skyMat.uniforms.uE.value = lk.sky.e;
    scene.fog = new THREE.Fog(p.fog, p.fogNear, p.fogFar);

    this.sunSprite.position.copy(cam.position).addScaledVector(sunDir, 420);
    (this.sunSprite.material as THREE.SpriteMaterial).color.set(p.sunDisc);
    this.sunSprite.visible = p.sunDisc !== "#000000";
    this.clouds.position.set(cam.position.x, 0, cam.position.z);
  }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene): THREE.Vector3 {
    const shot = SHOTS[id - 1];
    const c = camAt(id, f);
    cam.position.set(...c.pos);
    cam.fov = c.fov;
    cam.updateProjectionMatrix();
    cam.up.set(Math.sin(c.roll), Math.cos(c.roll), 0);
    const target = new THREE.Vector3(...c.look);
    cam.lookAt(target);
    cam.updateMatrixWorld();

    if (this.lastShot !== id) {
      this.applyLight(shot, cam, scene);
      this.lastShot = id;
    }

    const st = sceneState(f);
    this.cctvLed.color.setRGB(st.cctvBlink ? 3.2 : 0.3, 0.15, 0.15);
    const redOn = st.sirenPhase >= 0;
    this.sirenRed.color.setRGB(redOn ? 3.8 : 0.25, 0.15, 0.2);
    this.sirenBlue.color.setRGB(0.15, redOn ? 0.2 : 0.9, redOn ? 0.35 : 4.0);

    for (const fg of this.fgNodes) fg.obj.visible = f >= fg.a && f < fg.b;

    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).normalize();
    const stg = stage(id, f, { pos: cam.position, right });
    const camYaw = Math.atan2(cam.position.x - target.x, cam.position.z - target.z);

    while (this.actors.length < stg.places.length) this.actors.push(new Actor(this.root));
    while (this.fxs.length < stg.fx.length) this.fxs.push(new Fx(this.root));

    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i], pl = stg.places[i];
      if (!pl) { a.mesh.visible = false; continue; }
      a.r = this.pool.req(pl.key, 600, 1000, 1, pl.draw);
      a.mesh.visible = true;
      a.mesh.position.set(pl.x, pl.y, pl.z);
      const sc = pl.scale ?? 1;
      a.mesh.scale.set(pl.mirror ? -sc : sc, sc, 1);
      a.mesh.rotation.set(0, pl.yaw ?? camYaw, pl.roll ?? 0);
    }

    for (let i = 0; i < this.fxs.length; i++) {
      const fx = this.fxs[i], pl = stg.fx[i];
      if (!pl) { fx.mesh.visible = false; continue; }
      fx.r = this.pool.req(pl.key, pl.cw, pl.ch, 1, pl.draw);
      fx.use(pl.add ? "add" : pl.soft ? "soft" : "cut");
      fx.mesh.visible = true;
      fx.mesh.position.set(pl.x, pl.y, pl.z);
      fx.mesh.scale.set(pl.w, pl.h, 1);
      if (pl.flat) {
        fx.mesh.rotation.set(-Math.PI / 2, 0, 0);
      } else {
        fx.mesh.rotation.set(0, camYaw, pl.rot ?? 0);
      }
    }

    this.pool.flush();
    for (const a of this.actors) if (a.mesh.visible) a.bind();
    for (const fx of this.fxs) if (fx.mesh.visible) fx.bind();

    return target;
  }
}
