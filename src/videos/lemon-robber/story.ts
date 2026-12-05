// Timeline, beat choreography, asymmetric ease-out camera moves & DOF for "lemon-robber" (1,150 frames = 38.32s @ 30fps).
// Every shot boundary and key beat is locked to out/lemon-robber/shots.json & lemon_juice_dunning_kruger_mobile.srt.
import type { LightName } from "./lights";

export const FPS = 30;
export const TOTAL = 1150;
export const HOOK_END = 162;       // 5.40s end of Hook ("করে বসলো।")
export const POLAROID_FLASH_F = 515; // 17.17s Polaroid flash pops ("ভুল দিকে ছবি তুললো")
export const HEIST_WAVE_F = 664;   // 22.13s waves straight at CCTV ("সিসিটিভির দিকে তাকিয়েই")
export const ARREST_KNOCK_F = 788; // 26.27s police confront Wheeler ("পুলিশ ধরতেই")
export const TWIST_FRAME = 940;    // 31.33s exact twist drop ("আর এই কাণ্ড থেকেই...") after pre-twist silence

export type V3 = [number, number, number];

// 5 distinct 3D set origins in world space so crossfades & cuts never overlap
export const SET_EXT: V3    = [0, 0, 0];
export const SET_KITCH: V3  = [80, 0, -60];
export const SET_LOBBY: V3  = [160, 0, -60];
export const SET_PORCH: V3  = [240, 0, -60];
export const SET_FINALE: V3 = [320, 0, -60];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
/** STYLE_BLUEPRINT.md asymmetric ease-out glide */
export const glide = (u: number) => {
  const x = clamp01(u);
  const w = 1 - (1 - x) ** 1.38;
  return w * w * (3 - 2 * w);
};

// ---------------- story simulation state ----------------
export type SceneState = {
  lemonSqueeze: number; // 0..1 active lemon squeeze in hook
  ideaGlow: number;     // 0..1 lightbulb glow in Beat 2
  polaroidPop: number;  // 0..1 after Polaroid flash at f515
  cctvBlink: number;    // 0 or 1 red REC blink in Beat 4
  sirenPhase: number;   // -1..1 alternating red/blue police strobe in Beat 5
  graphRise: number;    // 0..1 Dunning-Kruger peak curve draw in Beat 6
};

export const sceneState = (f: number): SceneState => {
  const lemonSqueeze = f < HOOK_END ? 0.5 + 0.5 * Math.sin(f * 0.24) : 0;
  const ideaGlow = f >= 245 && f < 438 ? smooth((f - 245) / 20) : 0;
  const polaroidPop = f < POLAROID_FLASH_F ? 0 : smooth((f - POLAROID_FLASH_F) / 14);
  const cctvBlink = Math.floor(f / 10) % 2 === 0 ? 1 : 0;
  const sirenPhase = Math.sin(f * 0.45);
  const graphRise = f < TWIST_FRAME ? 0 : smooth((f - TWIST_FRAME) / 55);
  return { lemonSqueeze, ideaGlow, polaroidPop, cctvBlink, sirenPhase, graphRise };
};

// ---------------- shots ----------------
export type Place = "ext" | "kitchen" | "lobby" | "porch" | "finale";
export type ShotDef = { id: number; a: number; b: number; light: LightName; place: Place; sunAz?: number; sunEl?: number };

export const SHOTS: ShotDef[] = [
  { id: 1, a: 0,           b: HOOK_END, light: "day",           place: "ext",     sunAz: 72,  sunEl: 48 },
  { id: 2, a: HOOK_END,    b: 438,      light: "cutaway",       place: "kitchen", sunAz: 126, sunEl: 44 },
  { id: 3, a: 438,         b: 608,      light: "dusk",          place: "kitchen", sunAz: 64,  sunEl: 28 },
  { id: 4, a: 608,         b: 760,      light: "day",           place: "lobby",   sunAz: 82,  sunEl: 46 },
  { id: 5, a: 760,         b: TWIST_FRAME, light: "night",      place: "porch",   sunAz: 46,  sunEl: 32 },
  { id: 6, a: TWIST_FRAME, b: TOTAL,    light: "golden_climax", place: "finale",  sunAz: 52,  sunEl: 22 },
];

export const XFADE: Record<number, number> = { 2: 6, 3: 6, 4: 6, 5: 6 };
export const FLASH_AT = POLAROID_FLASH_F; // 4-frame Polaroid camera flash pop at f515

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) {
      return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
    }
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- camera ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };

const mixCam = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3,
  look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k,
  roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 42, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mixCam(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};

const pushK = (f: number, f0: number, rate: number, punch = 0, n = 26) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot => ({
  pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k],
  look,
  ...rest,
});

// Beat 1 (Hook, f0..162): Tight CU on Wheeler squeezing lemon -> whip-pull revealing bank facade
const S1a = (f: number) => dolly([SET_EXT[0] + 0.45, 1.75, SET_EXT[2] + 4.8], [SET_EXT[0], 1.55, SET_EXT[2]], pushK(f, 0, 0.0022), { fov: 40, roll: 0.068 });
const S1b = (f: number) => dolly([SET_EXT[0] - 1.1, 2.35, SET_EXT[2] + 9.2], [SET_EXT[0], 2.1, SET_EXT[2] - 2.0], pushK(f, 82, 0.0016), { fov: 44, roll: -0.025 });

// Beat 2 (Setting/Idea, f162..438): 1995 kitchen table, lemon juice invisible-ink lightbulb moment
const S2a = (f: number) => dolly([SET_KITCH[0] + 0.8, 2.1, SET_KITCH[2] + 7.4], [SET_KITCH[0], 1.55, SET_KITCH[2]], pushK(f, 162, 0.0018), { fov: 42 });
const S2b = (f: number) => dolly([SET_KITCH[0] - 0.45, 1.85, SET_KITCH[2] + 5.2], [SET_KITCH[0], 1.65, SET_KITCH[2]], pushK(f, 290, 0.0020, 0.0045, 22), { fov: 39, roll: 0.04 });

// Beat 3 (Polaroid Test, f438..608): Wheeler aims Polaroid sideways -> flash pop -> blank photo triumph
const S3a = (f: number) => dolly([SET_KITCH[0] - 1.2, 1.85, SET_KITCH[2] + 6.0], [SET_KITCH[0] + 0.1, 1.6, SET_KITCH[2]], pushK(f, 438, 0.0024), { fov: 40, roll: -0.045 });
const S3b = (f: number) => dolly([SET_KITCH[0] + 0.35, 1.78, SET_KITCH[2] + 4.7], [SET_KITCH[0], 1.6, SET_KITCH[2]], pushK(f, POLAROID_FLASH_F, 0.0020), { fov: 38, roll: 0.035 });

// Beat 4 (Bank Heist, f608..760): Marble lobby dolly -> Wheeler waves straight into red CCTV dome
const S4a = (f: number) => dolly([SET_LOBBY[0] - 1.8, 2.4, SET_LOBBY[2] + 8.6], [SET_LOBBY[0] + 0.1, 1.65, SET_LOBBY[2] - 0.5], pushK(f, 608, 0.0018), { fov: 43, roll: -0.02 });
const S4b = (f: number) => dolly([SET_LOBBY[0] + 0.65, 2.15, SET_LOBBY[2] + 5.4], [SET_LOBBY[0], 1.7, SET_LOBBY[2]], pushK(f, HEIST_WAVE_F, 0.0026, 0.005, 20), { fov: 39, roll: 0.05 });

// Beat 5 (Arrest & Pre-Twist Silence, f760..940): Night porch arrest + red/blue strobes + mugshot shock
const S5a = (f: number) => dolly([SET_PORCH[0] + 1.4, 2.0, SET_PORCH[2] + 7.8], [SET_PORCH[0], 1.55, SET_PORCH[2]], pushK(f, 760, 0.0018), { fov: 42 });
const S5b = (f: number) => dolly([SET_PORCH[0] - 0.35, 1.78, SET_PORCH[2] + 4.6], [SET_PORCH[0] - 0.2, 1.62, SET_PORCH[2]], pushK(f, 858, 0.0026), { fov: 36, roll: -0.055 });

// Beat 6 (Twist Finale, f940..1150): Golden Dunning-Kruger peak curve + smug Wheeler wearing paper crown
const S6a = (f: number) => dolly([SET_FINALE[0] + 0.3, 2.05, SET_FINALE[2] + 6.8], [SET_FINALE[0], 1.85, SET_FINALE[2]], pushK(f, TWIST_FRAME, 0.0016), { fov: 42, roll: 0.02 });
const S6b = (f: number): Shot => {
  const a = S6a(1055), s = glide((f - 1055) / 90);
  const endPos: V3 = [SET_FINALE[0] - 0.8, 2.6, SET_FINALE[2] + 9.8];
  const endLook: V3 = [SET_FINALE[0], 1.95, SET_FINALE[2] - 0.4];
  return {
    pos: [0, 1, 2].map((i) => a.pos[i] + (endPos[i] - a.pos[i]) * s) as V3,
    look: [0, 1, 2].map((i) => a.look[i] + (endLook[i] - a.look[i]) * s) as V3,
    fov: (a.fov ?? 42) + (44 - (a.fov ?? 42)) * s,
    roll: 0,
  };
};

const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: S1a }, { f: 82, dur: 28, s: S1b }],
  2: [{ f: HOOK_END, s: S2a }, { f: 290, dur: 26, s: S2b }],
  3: [{ f: 438, s: S3a }, { f: POLAROID_FLASH_F, dur: 18, s: S3b }],
  4: [{ f: 608, s: S4a }, { f: HEIST_WAVE_F, dur: 22, s: S4b }],
  5: [{ f: 760, s: S5a }, { f: 858, dur: 20, s: S5b }],
  6: [{ f: TWIST_FRAME, s: S6a }, { f: 1055, dur: 85, s: S6b }],
};

const KICKS: [number, number][] = [
  [POLAROID_FLASH_F / FPS, 1.25],
  [ARREST_KNOCK_F / FPS, 0.95],
  [TWIST_FRAME / FPS, 1.45],
];

export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};

export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(f / FPS);
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.0045 };
};

// ---------------- DOF ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0,           cInf: 14 },
  { f: 82,  dur: 24, cInf: 6 },
  { f: HOOK_END,    cInf: 10 },
  { f: 290, dur: 20, cInf: 13 },
  { f: 438,         cInf: 12 },
  { f: 608,         cInf: 8 },
  { f: HEIST_WAVE_F, dur: 18, cInf: 13 },
  { f: 760,         cInf: 11 },
  { f: 858, dur: 18, cInf: 15 },
  { f: TWIST_FRAME, cInf: 9 },
  { f: 1055, dur: 45, cInf: 4 },
];

export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};

// ---------------- foreground framing props ----------------
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [
  { a: 0,   b: HOOK_END, kit: "plant_bushDetailed", pos: [SET_EXT[0] - 1.9, 0, SET_EXT[2] + 2.4], s: 0.9, yaw: 0.4 },
  { a: 760, b: TWIST_FRAME, kit: "plant_bush",      pos: [SET_PORCH[0] + 2.1, 0, SET_PORCH[2] + 2.8], s: 0.85, yaw: -0.5 },
];
