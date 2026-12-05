// Cast & 2D VFX choreography for "lemon-robber" (600x1000 lit character billboards + grounded contact blobs + 2D VFX sprites).
import * as THREE from "three";
import {
  Pen, bodyFront, WHEELER, TELLER, POLICE,
  fxLemonDrip, fxLightbulb, fxPolaroid, fxCashBag, fxCctvRec,
  fxMugshot, fxSweat, fxDunningKruger, fxPaperCrown, fxSirenGlow,
  fxBurst, fxContact, fxShadow, Expr,
} from "./toon";
import {
  FPS, SET_EXT, SET_KITCH, SET_LOBBY, SET_PORCH, SET_FINALE,
  POLAROID_FLASH_F, HEIST_WAVE_F, ARREST_KNOCK_F,
  SHOTS, sceneState,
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
  scale?: number; mirror?: boolean; yaw?: number; roll?: number;
};
export type FxPlace = {
  key: string; cw: number; ch: number; draw: (p: Pen) => void;
  x: number; y: number; z: number; w: number; h: number;
  flat?: boolean; rot?: number; soft?: boolean; add?: boolean;
};
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };
export type Stage = { places: Place[]; fx: FxPlace[] };

const q = (v: number, n = 20) => Math.round(v * n) / n;
const blinkAt = (f: number, seed: number) => {
  const cyc = (f + seed * 37) % 92;
  return cyc === 0 || cyc === 1 ? 1 : cyc === 2 ? 0.4 : 0;
};

const addBlob = (fx: FxPlace[], x: number, y: number, z: number, light: LightName, r = 1.1) => {
  const col = light === "night" ? "#3b4266" : light === "golden_climax" ? "#6c6078" : "#5e5a62";
  fx.push({
    key: `blob|${col}`, cw: 128, ch: 128,
    draw: (p) => (light === "day" ? fxContact(p, col) : fxShadow(p, col)),
    x, y: y + 0.02, z, w: r, h: r * 0.72, flat: true,
  });
};

export function stage(id: number, f: number, _cam: CamInfo): Stage {
  const places: Place[] = [];
  const fx: FxPlace[] = [];
  const st = sceneState(f);
  const shot = SHOTS[id - 1];
  const light = shot.light;
  const t = f / FPS;

  const drawChar = (
    who: "wheeler" | "teller" | "police1" | "police2",
    expr: Expr, x: number, y: number, z: number,
    opts: { scale?: number; mirror?: boolean; tilt?: number; bob?: number; phase?: number; wave?: number; mode?: "stand" | "stroll" } = {}
  ) => {
    const outfit = who === "wheeler" ? WHEELER : who === "teller" ? TELLER : POLICE;
    const seed = who === "wheeler" ? 7 : who === "teller" ? 19 : who === "police1" ? 31 : 43;
    const blink = blinkAt(f, seed);
    const tilt = q(opts.tilt ?? 0, 15);
    const phase = q(opts.phase ?? 0, 12);
    const wave = opts.wave !== undefined ? q(opts.wave, 12) : undefined;
    const mode = opts.mode ?? "stand";
    const bob = opts.bob ?? 0;
    const scale = opts.scale ?? 1.05;
    places.push({
      key: `ch|${who}|${expr}|${mode}|b${q(blink, 4)}|t${tilt}|p${phase}|w${wave ?? "n"}`,
      draw: (p) => bodyFront(p, outfit, { seed, expr, mode, blink, tilt, phase, wave }),
      x, y: y + bob, z, scale, mirror: opts.mirror,
    });
    addBlob(fx, x, y, z, light, 1.15 * scale);
  };

  // ---------------- Beat 1: Hook (Bank Exterior — Lemon Squeeze) ----------------
  if (id === 1) {
    const [bx, by, bz] = SET_EXT;
    const bob = 0.04 * Math.sin(f * 0.22);
    drawChar("wheeler", "grin", bx, by, bz, { scale: 1.15, bob, tilt: 0.06 * Math.sin(f * 0.14) });
    fx.push({
      key: `lemon|${q(st.lemonSqueeze, 10)}`, cw: 280, ch: 280,
      draw: (p) => fxLemonDrip(p, t),
      x: bx + 0.56, y: by + 1.65 + bob, z: bz + 0.25, w: 0.92, h: 0.92,
    });
    fx.push({
      key: "cashbag", cw: 260, ch: 280, draw: fxCashBag,
      x: bx - 0.85, y: by + 0.48, z: bz + 0.3, w: 0.82, h: 0.88,
    });
  }

  // ---------------- Beat 2: Setting / Idea (1995 Kitchen Table) ----------------
  if (id === 2) {
    const [kx, ky, kz] = SET_KITCH;
    const expr: Expr = f < 245 ? "neutral" : "grin";
    const bob = 0.03 * Math.sin(f * 0.16);
    drawChar("wheeler", expr, kx - 0.2, ky, kz - 0.35, { scale: 1.12, bob, tilt: f > 245 ? -0.05 : 0.04 });
    fx.push({
      key: `lemon|k${q(t % 1, 8)}`, cw: 280, ch: 280,
      draw: (p) => fxLemonDrip(p, t * 0.5),
      x: kx + 0.72, y: ky + 1.15, z: kz + 0.45, w: 0.76, h: 0.76,
    });
    if (st.ideaGlow > 0.02) {
      const s = 0.85 * st.ideaGlow;
      fx.push({
        key: `bulb|${q(st.ideaGlow, 10)}`, cw: 240, ch: 260,
        draw: (p) => fxLightbulb(p, st.ideaGlow),
        x: kx - 0.15, y: ky + 2.55 + 0.06 * Math.sin(f * 0.25), z: kz - 0.2, w: s, h: s * 1.08,
      });
    }
  }

  // ---------------- Beat 3: Escalation (Polaroid Test & Blank Photo) ----------------
  if (id === 3) {
    const [kx, ky, kz] = SET_KITCH;
    const afterFlash = f >= POLAROID_FLASH_F;
    const expr: Expr = afterFlash ? "laugh" : "grin";
    const bob = afterFlash ? Math.abs(Math.sin(f * 0.35)) * 0.12 : 0.02 * Math.sin(f * 0.18);
    drawChar("wheeler", expr, kx - 0.25, ky, kz - 0.3, { scale: 1.14, bob, tilt: afterFlash ? -0.06 : 0.08 });
    fx.push({
      key: `polaroid|${q(st.polaroidPop, 12)}`, cw: 340, ch: 300,
      draw: (p) => fxPolaroid(p, st.polaroidPop),
      x: kx + 0.65, y: ky + 1.48 + bob * 0.5, z: kz + 0.35, w: 1.15, h: 1.02,
      rot: afterFlash ? 0.08 : -0.22,
    });
    if (f >= POLAROID_FLASH_F && f < POLAROID_FLASH_F + 16) {
      const bt = (f - POLAROID_FLASH_F) / 16;
      fx.push({
        key: `burst|${q(bt, 12)}`, cw: 300, ch: 300,
        draw: (p) => fxBurst(p, bt, "#fff7cc", 12, 30, 145),
        x: kx + 0.68, y: ky + 1.56, z: kz + 0.55, w: 1.8, h: 1.8, soft: true,
      });
    }
  }

  // ---------------- Beat 4: Bank Lobby Heist (Waving at CCTV) ----------------
  if (id === 4) {
    const [lx, ly, lz] = SET_LOBBY;
    const waving = f >= HEIST_WAVE_F;
    const walkX = waving ? 0.15 : -0.9 + ((f - 608) / (HEIST_WAVE_F - 608)) * 1.05;
    const bob = Math.abs(Math.sin(f * 0.32)) * 0.08;
    drawChar("wheeler", "laugh", lx + walkX, ly, lz + 0.2, {
      scale: 1.14, bob, mode: waving ? "stand" : "stroll",
      phase: waving ? 0 : f * 0.28, wave: waving ? f * 0.35 : undefined,
    });
    drawChar("teller", "shock", lx - 1.55, ly, lz - 1.5, { scale: 1.04, wave: 0.5 });
    fx.push({
      key: "cashbag", cw: 260, ch: 280, draw: fxCashBag,
      x: lx + walkX + 0.72, y: ly + 0.92 + bob, z: lz + 0.45, w: 0.82, h: 0.88,
    });
    fx.push({
      key: `cctv|${st.cctvBlink}`, cw: 320, ch: 140,
      draw: (p) => fxCctvRec(p, st.cctvBlink > 0),
      x: lx + 1.05, y: ly + 2.85, z: lz - 0.6, w: 1.25, h: 0.55,
    });
  }

  // ---------------- Beat 5: Arrest & Pre-Twist Shock (Night Porch) ----------------
  if (id === 5) {
    const [px, py, pz] = SET_PORCH;
    const shocked = f >= ARREST_KNOCK_F;
    drawChar("wheeler", shocked ? "shock" : "nervous", px - 0.55, py, pz, {
      scale: 1.12, wave: shocked ? 0.4 : undefined, tilt: shocked ? -0.08 : 0,
    });
    drawChar("police1", "stern", px + 0.95, py, pz + 0.2, { scale: 1.1, mirror: true });
    drawChar("police2", "neutral", px + 1.95, py, pz - 0.3, { scale: 1.06, mirror: true });
    fx.push({
      key: "mugshot", cw: 260, ch: 300, draw: fxMugshot,
      x: px + 0.22, y: py + 1.48, z: pz + 0.48, w: 0.96, h: 1.10, rot: -0.06,
    });
    if (shocked) {
      fx.push({
        key: `sweat|${q((f * 0.08) % 1, 8)}`, cw: 180, ch: 180,
        draw: (p) => fxSweat(p, (f * 0.08) % 1),
        x: px - 0.58, y: py + 2.38, z: pz + 0.22, w: 0.72, h: 0.72,
      });
    }
    const isRed = st.sirenPhase >= 0;
    fx.push({
      key: isRed ? "siren|r" : "siren|b", cw: 256, ch: 256,
      draw: (p) => fxSirenGlow(p, isRed ? "#ff293b" : "#247bff"),
      x: px + (isRed ? -1.4 : 1.6), y: py + 2.1, z: pz - 1.1, w: 3.4, h: 3.4, add: true,
    });
  }

  // ---------------- Beat 6: Twist Finale (Dunning-Kruger Peak Curve) ----------------
  if (id === 6) {
    const [fx0, fy0, fz0] = SET_FINALE;
    const bob = 0.04 * Math.sin(f * 0.18);
    fx.push({
      key: `dk|${q(st.graphRise, 20)}`, cw: 520, ch: 360,
      draw: (p) => fxDunningKruger(p, st.graphRise),
      x: fx0, y: fy0 + 2.35, z: fz0 - 1.25, w: 3.6, h: 2.5,
    });
    drawChar("wheeler", "grin", fx0 - 0.1, fy0, fz0 + 0.2, { scale: 1.16, bob, tilt: 0.04 });
    fx.push({
      key: "crown", cw: 200, ch: 140, draw: fxPaperCrown,
      x: fx0 - 0.1, y: fy0 + 2.36 + bob, z: fz0 + 0.34, w: 0.68, h: 0.48, rot: 0.08,
    });
    fx.push({
      key: `lemon|fin${q(t % 1, 8)}`, cw: 280, ch: 280,
      draw: (p) => fxLemonDrip(p, t * 0.4),
      x: fx0 + 0.66, y: fy0 + 1.38 + bob, z: fz0 + 0.42, w: 0.76, h: 0.76,
    });
  }

  return { places, fx };
}
