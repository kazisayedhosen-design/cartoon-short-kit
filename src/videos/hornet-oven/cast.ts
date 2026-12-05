// Cast & 2D VFX choreography for "hornet-oven" (600x1000 lit character billboards + grounded contact blobs + 2D VFX sprites).
import * as THREE from "three";
import {
  Pen, bodyFront, townsfolk, hornetChar, beeChar, fxThermometer, fxRoomGauge,
  fxHeatShimmer, fxSteam, fxSweat, fxAlert, fxSparkle, fxGlow, fxBurst, fxStars, fxContact, fxShadow,
  Outfit, Expr, HornetPose, BeePose,
} from "./toon";
import {
  FPS, HIVE_Y, CUT_ROOM, CUT_BALL, TWIST_FRAME, IMPACT_STINGER_F, SWARM_LOCK_F,
  SHOTS, SceneState, clamp01, smooth,
} from "./story";
import type { LightName } from "./lights";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216;
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);

export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false;
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}

export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; add: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.add = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(mode: "cut" | "soft" | "add") {
    this.mesh.material = mode === "add" ? this.add : mode === "soft" ? this.soft : this.mat;
  }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    } else {
      this.mat.map = t; this.soft.map = t; this.add.map = t;
      this.mesh.renderOrder = this.mesh.material === this.mat ? 0 : 2;
    }
  }
}

export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; roll?: number; size?: [number, number, number];
};
export type FxPlace = {
  key: string; cw: number; ch: number; draw: (p: Pen) => void;
  x: number; y: number; z: number; w: number; h: number;
  flat?: boolean; rot?: number; soft?: boolean; add?: boolean;
};
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };
export type Stage = { places: Place[]; fx: FxPlace[] };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 60) => Math.round(v * n) / n;
const tmp = new THREE.Vector3();
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
let LNAME: LightName = "day";

const tier = (d: number): [number, number, number] =>
  d < 4.5 ? [1440, 2400, 2.4] : d < 8.5 ? [900, 1500, 1.5] : d < 18 ? [480, 800, 0.8] : [270, 450, 0.45];

const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

// 1-3f natural blinks + 1f expression swap hides (STYLE_BLUEPRINT.md Section 4.1)
const LID = [0.5, 1, 1, 0.5];
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const fs of swaps) { const k = f - fs + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-48 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 3) return LID[k];
    s += Math.round(14 + 42 * hh(i * 31 + n, 13));
  }
  return 0;
};

const CONTACT: Record<LightName, [number, number, number]> = {
  day: [0.22, 0.21, 0.34],
  dusk: [0.22, 0.18, 0.32],
  night: [0.14, 0.15, 0.28],
  cutaway: [0.26, 0.18, 0.24],
  storm: [0.18, 0.12, 0.22],
  golden_climax: [0.24, 0.20, 0.34],
};
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");

const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day" || LNAME === "cutaway") {
    const el = Math.asin(Math.min(0.99, Math.max(0.15, SUN.y)));
    const len = Math.min(1.6, Math.max(0.4, 1.1 / Math.tan(el))) * sc, h = len + 0.45 * sc, c = 0.28 * h;
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.015, z: z + oz * c, w: 0.62 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.02 * sc, y: y + 0.02, z: z + oz * 0.02 * sc, w: 0.56 * sc, h: 0.42 * sc, flat: true, rot });
};

const addHornet = (
  out: Stage, cam: CamInfo, x: number, y: number, z: number, scale: number,
  opts: { expr: Expr; pose: HornetPose; phase: number; blink: number; heatFlush?: number; hatPop?: number; mirror?: boolean; facing?: -1 | 0 | 1 },
  groundY?: number,
) => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2 * scale, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = !!opts.mirror;
  const light = light2D(cam, mirror);
  const ph = q(opts.phase, 24), hf = q(opts.heatFlush ?? 0, 20), hp = q(opts.hatPop ?? 0, 24);
  const key = `H|${opts.pose}|${opts.expr}|${ph}|${opts.blink}|${hf}|${hp}|${opts.facing ?? 0}|${q(light, 12)}`;
  out.places.push({
    key, x, y, z, scale, mirror, size: [w, h, k],
    draw: (p) => hornetChar(p, { ...opts, phase: ph, heatFlush: hf, hatPop: hp, light }),
  });
  if (groundY !== undefined) blob(out, x, groundY, z, scale * 1.15);
};

const addBee = (
  out: Stage, cam: CamInfo, i: number, x: number, y: number, z: number, scale: number,
  opts: { expr: Expr; pose: BeePose; phase: number; blink: number; stingerBent?: number; mirror?: boolean; facing?: -1 | 0 | 1 },
  groundY?: number,
) => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 0.8 * scale, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = !!opts.mirror;
  const light = light2D(cam, mirror);
  const seed = ((i * 5 + 3) % 7) + 1;
  const ph = q(opts.phase, 24), sb = q(opts.stingerBent ?? 0, 20);
  const key = `B|${seed}|${opts.pose}|${opts.expr}|${ph}|${opts.blink}|${sb}|${opts.facing ?? 0}|${q(light, 12)}`;
  out.places.push({
    key, x, y, z, scale, mirror, size: [w, h, k],
    draw: (p) => beeChar(p, { ...opts, phase: ph, stingerBent: sb, light, seed }),
  });
  if (groundY !== undefined) blob(out, x, groundY, z, scale * 0.95);
};

const FOLK = [0, 1, 2, 3, 4, 5].map((v) => townsfolk(v, ));
const addPerson = (out: Stage, cam: CamInfo, i: number, o: Outfit, x: number, y: number, z: number, scale: number, phase: number, expr: Expr, blink: number) => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.0, z)) / scale;
  const [w, h, k] = tier(d);
  const light = light2D(cam, false);
  const ph = q(phase, 24), seed = ((i * 5 + 3) % 7) + 1;
  const key = `P|${i % 6}|${ph}|${expr}|${blink}|${q(light, 12)}`;
  out.places.push({
    key, x, y, z, scale, size: [w, h, k],
    draw: (p) => bodyFront(p, o, { mode: "jump", phase: ph, expr, blink, light, seed }),
  });
  blob(out, x, y, z, scale);
};

// ---------------- per-shot choreography ----------------
const SWARM_SPOTS: [number, number, number][] = Array.from({ length: 26 }, (_, i) => {
  const phi = Math.acos(1 - (2 * (i + 0.5)) / 26);
  const th = i * 2.39996;
  return [Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th)];
});

const renderBeeBall = (out: Stage, cam: CamInfo, f: number, t: number, cx: number, cy: number, cz: number, tight: number, heat: number, cutaway = false) => {
  const rad = 2.6 - 1.48 * tight;
  // Subtle warm furnace aura strictly behind characters (never an opaque circle covering faces)
  if (heat > 0.05) {
    const pulse = 1 + 0.06 * Math.sin(t * 16);
    out.fx.push({
      key: `glow|${q(heat, 10)}`, cw: 256, ch: 256,
      draw: (p) => fxGlow(p, `rgba(255, ${Math.round(135 - 55 * heat)}, 24, ${(0.22 + 0.28 * heat).toFixed(2)})`),
      x: cx, y: cy + 0.15, z: cutaway ? cz - 0.35 : cz - 0.12, w: 2.45 * pulse, h: 2.45 * pulse, add: true,
    });
    const hs = q((t * 1.1) % 1, 20);
    for (const dx of [-0.62, 0.62]) {
      out.fx.push({
        key: `shimmer|${hs}`, cw: 360, ch: 480, draw: (p) => fxHeatShimmer(p, hs),
        x: cx + dx, y: cy + 0.95, z: cz + 0.35, w: 0.95, h: 1.35, soft: true,
      });
    }
  }
  const nBees = cutaway ? 16 : 24;
  for (let i = 0; i < nBees; i++) {
    const [sx, sy, sz] = SWARM_SPOTS[i];
    if (cutaway && sz > 0.2 && Math.abs(sx) < 0.78) continue;
    const buzz = 0.06 * Math.sin(t * 32 + i * 1.7);
    const r = (cutaway ? 1.32 : rad) + buzz;
    const bx = cx + sx * r * 1.1;
    const by = Math.max(HIVE_Y + 0.02, cy + sy * r * 0.86 - 0.35);
    const bz = cz + sz * r * 0.82;
    const facing: -1 | 1 = sx < 0 ? 1 : -1;
    const expr: Expr = cutaway && f >= 1294 && f < 1402 ? (i % 2 ? "smile_closed" : "relief") : "stern";
    addBee(out, cam, 30 + i, bx, by, bz, 0.48, {
      expr, pose: "shiver", phase: (t * 2.2 + i * 0.13) % 1, blink: lidAt(t, 30 + i), facing,
    });
  }
};

export const stage = (id: number, f: number, st: SceneState, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  const t = f / FPS;
  LNAME = s.light;
  if (cam.sun) SUN.copy(cam.sun).normalize();

  // ---- Shot 1: Hook (f0..194) — Hornet lands on cedar porch; 12 bees rush to hug ----
  if (id === 1) {
    const landU = smooth(f / 22);
    const hx = 0.05, hy = HIVE_Y + (1 - landU) * 0.38, hz = 0.45 - 0.1 * landU;
    const shocked = f >= 68;
    addHornet(out, cam, hx, hy, hz, 1.24, {
      expr: shocked ? "shock" : "grin",
      pose: f < 22 ? "hover" : shocked ? "hugged" : "strut",
      phase: (t * 1.3) % 1,
      blink: lidAt(t, 99, [68]),
      facing: 0,
    }, HIVE_Y);
    if (shocked && f < 145) {
      const au = q(((f - 68) % 24) / 24, 16);
      out.fx.push({ key: `alert|${au}`, cw: 300, ch: 300, draw: (p) => fxAlert(p, au), x: hx, y: HIVE_Y + 2.75, z: hz + 0.1, w: 0.9, h: 0.9 });
    }
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tierIdx = i >> 1;
      const rushU = smooth((f - 18 - tierIdx * 6) / 42);
      const startX = side * (0.28 + tierIdx * 0.12), startZ = -1.35;
      const targetX = side * (0.48 + (tierIdx % 3) * 0.24), targetZ = 0.38 + (tierIdx % 2) * 0.28;
      const bx = startX + (targetX - startX) * rushU;
      const bz = startZ + (targetZ - startZ) * rushU;
      const by = HIVE_Y + (tierIdx >= 4 ? 0.55 : 0);
      addBee(out, cam, i, bx, by, bz, 0.52, {
        expr: rushU > 0.85 ? "smile_closed" : "stern",
        pose: rushU > 0.85 ? "hug" : "rush",
        phase: (t * 1.8 + i * 0.17) % 1,
        blink: lidAt(t, i),
        facing: side < 0 ? 1 : -1,
      }, by === HIVE_Y ? HIVE_Y : undefined);
    }
  }

  // ---- Shot 2: Setting (f194..395) — Wide cedar tree vs giant Hornet threat ----
  else if (id === 2) {
    const hoverX = 0.35 + 0.25 * Math.sin(t * 1.4);
    addHornet(out, cam, hoverX, HIVE_Y + 0.18, 0.55, 1.36, {
      expr: f > 315 ? "grin" : "stern",
      pose: "hover",
      phase: (t * 1.5) % 1,
      blink: lidAt(t, 99, [315]),
      facing: -1,
    }, HIVE_Y);
    const guards: [number, number, number][] = [[-1.35, HIVE_Y, -0.5], [-0.95, HIVE_Y, -0.9], [-2.15, HIVE_Y + 1.15, -1.2], [2.15, HIVE_Y + 1.15, -1.2], [-0.45, HIVE_Y, -1.1]];
    guards.forEach(([bx, by, bz], i) => {
      addBee(out, cam, i + 10, bx, by, bz, 0.50, {
        expr: "nervous", pose: "stand", phase: (t + i * 0.2) % 1, blink: lidAt(t, i + 10), facing: bx < hoverX ? 1 : -1,
      }, by === HIVE_Y ? HIVE_Y : undefined);
    });
  }

  // ---- Shot 3: Escalation (f395..782) — Stinger bends -> Hornet laughs -> 500 bees swarm into ball ----
  else if (id === 3) {
    if (f < SWARM_LOCK_F) {
      // Hornet on right, Guard Bee charges left -> right, stinger bends on impact at f492
      const hLaugh = f >= 540;
      addHornet(out, cam, 0.78, HIVE_Y, 0.4, 1.32, {
        expr: hLaugh ? "laugh" : f >= IMPACT_STINGER_F ? "grin" : "stern",
        pose: hLaugh ? "laugh" : "strut",
        phase: (t * 1.4) % 1,
        blink: lidAt(t, 99, [540]),
        facing: -1,
      }, HIVE_Y);

      const atkU = smooth((f - 405) / 86);
      const bounceU = f < IMPACT_STINGER_F ? 0 : smooth((f - IMPACT_STINGER_F) / 38);
      const bx = -1.35 + 1.45 * atkU - 1.38 * bounceU;
      const by = HIVE_Y + 0.18 * atkU * (1 - bounceU) + (f >= IMPACT_STINGER_F && f < 535 ? 0.52 * Math.sin(bounceU * Math.PI) : 0);
      const beeFall = f >= IMPACT_STINGER_F + 8 && f < 565;
      addBee(out, cam, 1, bx, by, 0.42, 0.65, {
        expr: f >= IMPACT_STINGER_F ? (f >= 530 ? "dazed" : "shock") : "stern",
        pose: beeFall ? "fall" : "lance",
        phase: (t * 2.1) % 1,
        blink: lidAt(t, 1, [IMPACT_STINGER_F]),
        stingerBent: st.stingerBent,
        facing: 1,
      }, HIVE_Y);

      if (f >= IMPACT_STINGER_F && f < IMPACT_STINGER_F + 14) {
        const bu = q((f - IMPACT_STINGER_F) / 14, 14);
        out.fx.push({ key: `burst|${bu}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, bu), x: 0.25, y: HIVE_Y + 1.12, z: 0.48, w: 1.5, h: 1.5 });
      }
      if (f >= 530 && f < 590) {
        const su = q(((f - 530) % 24) / 24, 16);
        out.fx.push({ key: `stars|${su}`, cw: 420, ch: 210, draw: (p) => fxStars(p, su), x: bx, y: HIVE_Y + 1.28, z: 0.48, w: 0.72, h: 0.36 });
      }
    } else {
      // Swarm convergence into Bee-Ball!
      addHornet(out, cam, 0.0, HIVE_Y, 0.35, 1.30, {
        expr: "shock", pose: "trapped", phase: (t * 2.0) % 1, blink: lidAt(t, 99, [SWARM_LOCK_F]), facing: 0,
      }, HIVE_Y);
      if (f < 720) {
        const au = q(((f - SWARM_LOCK_F) % 20) / 20, 16);
        out.fx.push({ key: `alert|${au}`, cw: 300, ch: 300, draw: (p) => fxAlert(p, au), x: 0, y: HIVE_Y + 2.85, z: 0.5, w: 1.0, h: 1.0 });
      }
      renderBeeBall(out, cam, f, t, 0, HIVE_Y + 0.95, 0.35, st.ballTight, st.ballHeat, false);
    }
  }

  // ---- Shot 4: Mystery (f782..902) — Night abyss glowing trembling bee-ball ----
  else if (id === 4) {
    renderBeeBall(out, cam, f, t, 0, HIVE_Y + 0.95, 0.35, 1.0, st.ballHeat, false);
    const swu = q((t * 1.4) % 1, 16);
    out.fx.push({ key: `sweat|${swu}`, cw: 240, ch: 240, draw: (p) => fxSweat(p, swu), x: -0.9, y: HIVE_Y + 1.75, z: 1.1, w: 0.55, h: 0.55 });
    out.fx.push({ key: `sweat|${q((swu + 0.5) % 1, 16)}`, cw: 240, ch: 240, draw: (p) => fxSweat(p, q((swu + 0.5) % 1, 16)), x: 0.95, y: HIVE_Y + 1.65, z: 1.05, w: 0.55, h: 0.55 });
  }

  // ---- Shot 5: Explanation (f902..1294) — 5A Exercise Room -> 5B Thermal Bee-Ball Cutaway + Thermometer ----
  else if (id === 5) {
    if (f < 1096) {
      // 5A: 6 villagers exercising frantically inside miniature room + dial gauge + heat shimmer
      const [rx, ry, rz] = CUT_ROOM;
      const spots: [number, number][] = [[-1.15, -0.55], [0.0, -0.65], [1.15, -0.55], [-0.72, 0.42], [0.1, 0.52], [0.95, 0.42]];
      spots.forEach(([dx, dz], i) => {
        const ph = (t * 2.1 + i * 0.14) % 1;
        addPerson(out, cam, i + 50, FOLK[i], rx + dx, ry, rz + dz, 0.78, ph, st.roomHeat > 0.55 ? "pained" : "grin", lidAt(t, i + 50));
      });
      // Wall Oven Gauge mounted cleanly in front of back wall (-81.45)
      const gh = q(st.roomHeat, 24);
      out.fx.push({
        key: `gauge|${gh}`, cw: 420, ch: 260, draw: (p) => fxRoomGauge(p, gh),
        x: rx, y: ry + 2.68, z: rz - 1.38, w: 1.24, h: 0.76,
      });
      if (st.roomHeat > 0.25) {
        const hs = q((t * 1.2) % 1, 20);
        for (const dx of [-0.95, 0.0, 0.95]) {
          out.fx.push({ key: `shimmer|${hs}`, cw: 360, ch: 480, draw: (p) => fxHeatShimmer(p, hs), x: rx + dx, y: ry + 2.0, z: rz - 0.1, w: 0.85, h: 1.1, soft: true });
        }
      }
    } else {
      // 5B: Thermal Bee-Ball Cutaway + giant 47C Thermometer grounded cleanly on stand
      const [vx, vy, vz] = CUT_BALL;
      const cx = vx - 0.55, cy = vy, cz = vz;
      addHornet(out, cam, cx, cy, cz, 1.22, {
        expr: "nervous", pose: "trapped", phase: (t * 2.2) % 1, blink: lidAt(t, 99), heatFlush: st.ballHeat * 0.65, facing: 0,
      }, vy);
      renderBeeBall(out, cam, f, t, cx, cy + 0.95, cz, 1.0, st.ballHeat, true);
      const swu = q((t * 1.5) % 1, 16);
      out.fx.push({ key: `sweat|${swu}`, cw: 240, ch: 240, draw: (p) => fxSweat(p, swu), x: cx, y: cy + 2.4, z: cz + 0.2, w: 0.6, h: 0.6 });
      const tc = q(st.tempC, 4);
      out.fx.push({
        key: `therm|${tc}|0`, cw: 400, ch: 1100, draw: (p) => fxThermometer(p, tc, 0),
        x: vx + 1.25, y: vy + 1.46, z: vz + 0.15, w: 0.98, h: 2.82,
      });
    }
  }

  // ---- Shot 6: Pre-Twist Payoff (f1294..1463) — 50C calm bees -> tight snap on Hornet at 46C silent pause ----
  else if (id === 6) {
    const [vx, vy, vz] = CUT_BALL;
    const cx = vx - 0.55, cy = vy, cz = vz;
    const hornetFocus = f >= 1402;
    addHornet(out, cam, cx, cy, cz, 1.22, {
      expr: hornetFocus ? "shock" : "nervous",
      pose: "trapped",
      phase: (t * (f >= 1446 ? 0.5 : 2.4)) % 1,
      blink: f >= 1446 ? 0 : lidAt(t, 99, [1402]),
      heatFlush: f >= 1402 ? 1.0 : 0.78,
      facing: 0,
    }, vy);
    renderBeeBall(out, cam, f, t, cx, cy + 0.95, cz, 1.0, st.ballHeat, true);
    const swu = q((t * 1.6) % 1, 16);
    out.fx.push({ key: `sweat|${swu}`, cw: 240, ch: 240, draw: (p) => fxSweat(p, swu), x: cx, y: cy + 2.45, z: cz + 0.2, w: 0.62, h: 0.62 });
    const tc = q(st.tempC, 4), pulse = hornetFocus ? q(0.5 + 0.5 * Math.sin(t * 18), 10) : 0;
    out.fx.push({
      key: `therm|${tc}|${pulse}`, cw: 400, ch: 1100, draw: (p) => fxThermometer(p, tc, pulse),
      x: vx + 1.25, y: vy + 1.46, z: vz + 0.15, w: 0.98, h: 2.82,
    });
  }

  // ---- Shot 7: Twist Finale (f1463..1716) — Steam burst KO + helmet pop + golden triumphant bees ----
  else if (id === 7) {
    const hatPop = smooth((f - TWIST_FRAME) / 38);
    addHornet(out, cam, 0.0, HIVE_Y, 0.35, 1.30, {
      expr: "dazed", pose: "ko", phase: (t * 1.2) % 1, blink: 0, heatFlush: 0.85, hatPop: hatPop < 0.98 ? hatPop : 0, facing: 0,
    }, HIVE_Y);
    const su = q((t * 0.9) % 1, 20);
    out.fx.push({ key: `stars|${su}`, cw: 420, ch: 210, draw: (p) => fxStars(p, su), x: 0.25, y: HIVE_Y + 0.95, z: 0.5, w: 1.05, h: 0.52 });
    if (f < TWIST_FRAME + 72) {
      const stu = q((f - TWIST_FRAME) / 72, 24);
      for (const dx of [-0.4, 0.2, 0.7]) {
        out.fx.push({ key: `steam|${stu}`, cw: 360, ch: 360, draw: (p) => fxSteam(p, stu), x: dx, y: HIVE_Y + 0.95 + stu * 0.85, z: 0.55, w: 1.15, h: 1.15, soft: true });
      }
    }
    // Balcony onlookers stay fixed on side balconies; porch bees fan cleanly around the KO hornet!
    const balconyBees: [number, number, number][] = [[-2.15, HIVE_Y + 1.15, -1.2], [2.15, HIVE_Y + 1.15, -1.2]];
    balconyBees.forEach(([bx, by, bz], i) => {
      addBee(out, cam, i + 90, bx, by, bz, 0.50, {
        expr: "grin", pose: "cheer", phase: (t * 1.8 + i * 0.25) % 1, blink: lidAt(t, i + 90), facing: bx < 0 ? 1 : -1,
      });
    });
    const cheerSpots: [number, number, number][] = [
      [-1.55, HIVE_Y, 0.15], [-1.25, HIVE_Y, 0.65], [-0.95, HIVE_Y, -0.35], [1.15, HIVE_Y, 0.7], [1.52, HIVE_Y, 0.2],
      [-1.75, HIVE_Y, -0.6], [1.72, HIVE_Y, -0.55], [-0.55, HIVE_Y, -0.95], [0.55, HIVE_Y, -0.95],
      [-1.05, HIVE_Y, -0.85], [1.05, HIVE_Y, -0.85], [0.0, HIVE_Y, -1.1],
    ];
    const spread = 0.72 + 0.28 * smooth((f - TWIST_FRAME) / 14);
    cheerSpots.forEach(([bx, by, bz], i) => {
      const sx = bx * spread, sz = bz;
      addBee(out, cam, i + 70, sx, by, sz, 0.52, {
        expr: i % 2 ? "laugh" : "grin",
        pose: "cheer",
        phase: (t * 1.9 + i * 0.19) % 1,
        blink: lidAt(t, i + 70),
        facing: sx < 0 ? 1 : -1,
      }, HIVE_Y);
    });
    const spk = q((t * 1.1) % 1, 20);
    for (const [sx, sy] of [[-1.1, HIVE_Y + 1.25], [1.15, HIVE_Y + 1.3], [0.05, HIVE_Y + 1.75]] as const) {
      out.fx.push({ key: `sparkle|${spk}`, cw: 240, ch: 240, draw: (p) => fxSparkle(p, spk), x: sx, y: sy, z: 0.6, w: 0.65, h: 0.65 });
    }
  }

  return out;
};
