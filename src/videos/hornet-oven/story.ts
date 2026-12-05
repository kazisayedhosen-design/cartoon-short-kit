// Timeline, beat physics, asymmetric ease-out camera choreography & DOF for "hornet-oven" (1,716 frames = 57.20s @ 30fps).
// Every shot boundary and key beat is locked to out/hornet-oven/shots.json & japanese_giant_hornet_subtitles.srt.
import type { LightName } from "./lights";

export const FPS = 30;
export const TOTAL = 1716;
export const HIVE_Y = 5.0;
export const CUT_ROOM: V3 = [120, HIVE_Y, -80];
export const CUT_BALL: V3 = [160, HIVE_Y, -80];
export const TWIST_FRAME = 1463; // 48.767s exact onset of "৪৬ ডিগ্রিতেই" after 540ms silent pause
export const IMPACT_STINGER_F = 492; // 16.40s stinger snaps on hornet armor
export const SWARM_LOCK_F = 678; // 22.60s 500 bees swarm into bee-ball
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
/** STYLE_BLUEPRINT.md asymmetric ease-out glide: fast launch peaking ~40% of move, velvety deceleration tail */
export const glide = (u: number) => {
  const x = clamp01(u);
  const w = 1 - (1 - x) ** 1.38;
  return w * w * (3 - 2 * w);
};

// ---------------- story simulation state ----------------
export type SceneState = {
  ballTight: number;   // 0 = open porch, 1 = full living bee-ball
  ballHeat: number;    // 0..1 glowing furnace heat inside bee-ball
  roomHeat: number;    // 0..1 heat buildup in cutaway exercise room
  tempC: number;       // 35..50 C thermometer reading
  stingerBent: number; // 0..1 bent/bounced guard bee lance
  hornetKO: number;    // 0..1 cooked knockout collapse after f1463
  steam: number;       // 0..1 steam release at twist drop
};

export const sceneState = (f: number): SceneState => {
  const ballTight =
    f < SWARM_LOCK_F ? 0 :
    f < 765 ? smooth((f - SWARM_LOCK_F) / 68) :
    f < TWIST_FRAME ? 1 :
    1 - smooth((f - TWIST_FRAME) / 52);

  const ballHeat =
    f < 750 ? 0 :
    f < 902 ? 0.25 + 0.20 * smooth((f - 750) / 140) :
    f < 1096 ? 0.35 :
    f < 1294 ? 0.45 + 0.40 * smooth((f - 1096) / 180) :
    f < TWIST_FRAME ? 0.85 + 0.15 * smooth((f - 1294) / 150) :
    Math.max(0, 1 - (f - TWIST_FRAME) / 45);

  const roomHeat = f < 902 ? 0 : f < 1096 ? smooth((f - 902) / 170) : 1;

  const tempC =
    f < 1096 ? 35 :
    f < 1260 ? 35 + 12 * smooth((f - 1096) / 155) :
    f < 1375 ? 47 + 3 * smooth((f - 1294) / 68) :
    f < 1418 ? 50 - 4 * smooth((f - 1375) / 38) :
    46 + 0.35 * Math.sin((f - 1418) * 0.35);

  const stingerBent = f < IMPACT_STINGER_F ? 0 : smooth((f - IMPACT_STINGER_F) / 8);
  const hornetKO = f < TWIST_FRAME ? 0 : smooth((f - TWIST_FRAME) / 28);
  const steam = f >= TWIST_FRAME && f < TWIST_FRAME + 75 ? Math.sin(((f - TWIST_FRAME) / 75) * Math.PI) : 0;

  return { ballTight, ballHeat, roomHeat, tempC, stingerBent, hornetKO, steam };
};

// ---------------- shots ----------------
export type ShotDef = { id: number; a: number; b: number; light: LightName; place: "forest" | "room" | "vault"; sunAz?: number; sunEl?: number };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0,    b: 194,   light: "day",           place: "forest", sunAz: 62,  sunEl: 46 },
  { id: 2, a: 194,  b: 395,   light: "day",           place: "forest", sunAz: 108, sunEl: 42 },
  { id: 3, a: 395,  b: 782,   light: "dusk",          place: "forest", sunAz: 68,  sunEl: 26 },
  { id: 4, a: 782,  b: 902,   light: "night",         place: "forest", sunAz: 46,  sunEl: 32 },
  { id: 5, a: 902,  b: 1294,  light: "cutaway",       place: "room",   sunAz: 138, sunEl: 46 },
  { id: 6, a: 1294, b: 1463,  light: "storm",         place: "vault",  sunAz: 56,  sunEl: 28 },
  { id: 7, a: 1463, b: TOTAL, light: "golden_climax", place: "forest", sunAz: 52,  sunEl: 18 },
];

export const XFADE: Record<number, number> = { 2: 6, 3: 6, 4: 6, 5: 6, 6: 6 };
export const FLASH_AT = -999; // no post-hook white flash per STYLE_BLUEPRINT (lightning/impact only)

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

const pushK = (f: number, f0: number, rate: number, punch = 0, n = 30) => {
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

// Shot 1: Hook (f0..194) — Hornet lands on cedar hive porch; bees rush to hug
const S1a = (f: number) => dolly([0.85, HIVE_Y + 1.85, 6.8], [0.05, HIVE_Y + 1.55, 0.35], pushK(f, 0, 0.0018), { fov: 44 });
const S1b = (f: number) => dolly([-0.35, HIVE_Y + 1.65, 7.2], [0.0, HIVE_Y + 1.32, 0.3], pushK(f, 48, 0.0014), { fov: 44, roll: -0.02 });

// Shot 2: Setting (f194..395) — Wide cedar forest glade showing massive hive trunk vs hornet threat
const S2a = (f: number) => dolly([3.6, HIVE_Y + 3.0, 15.8], [0.0, HIVE_Y + 1.5, -1.8], pushK(f, 194, 0.0018), { fov: 44 });
const S2b = (f: number) => dolly([1.4, HIVE_Y + 1.85, 8.6], [0.25, HIVE_Y + 1.35, 0.2], pushK(f, 295, 0.0022, 0.004, 24), { fov: 42, roll: 0.025 });

// Shot 3: Escalation (f395..782) — Guard bee charges & bends stinger -> hornet laughs -> 500 bees swarm into ball
const S3a = (f: number) => dolly([0.15, HIVE_Y + 1.35, 6.8], [-0.05, HIVE_Y + 1.1, 0.35], pushK(f, 395, 0.0015), { fov: 42 });
const S3b = (f: number) => dolly([0.95, HIVE_Y + 1.75, 4.6], [0.65, HIVE_Y + 1.55, 0.35], pushK(f, 575, 0.0026), { fov: 39, roll: -0.03 });
const S3c = (f: number) => dolly([0.2, HIVE_Y + 1.55, 6.9], [0.0, HIVE_Y + 1.2, 0.35], pushK(f, 665, 0.0012), { fov: 43, roll: 0.02 });

// Shot 4: Mystery (f782..902) — Night abyss creeping macro hold on glowing vibrating bee-ball
const S4a = (f: number) => dolly([0.3, HIVE_Y + 1.45, 5.1], [0.0, HIVE_Y + 1.2, 0.35], pushK(f, 782, 0.0018), { fov: 38 });

// Shot 5: Explanation (f902..1294) — 5A miniature exercise room cutaway -> 5B thermal bee-ball cutaway + thermometer
const S5a = (f: number) => dolly([CUT_ROOM[0], CUT_ROOM[1] + 1.65, CUT_ROOM[2] + 9.4], [CUT_ROOM[0], CUT_ROOM[1] + 1.4, CUT_ROOM[2] - 0.2], pushK(f, 902, 0.0016), { fov: 44 });
const S5b = (f: number) => dolly([CUT_BALL[0] + 0.05, CUT_BALL[1] + 1.75, CUT_BALL[2] + 9.4], [CUT_BALL[0] + 0.05, CUT_BALL[1] + 1.45, CUT_BALL[2]], pushK(f, 1096, 0.0018), { fov: 44 });

// Shot 6: Pre-Twist Payoff (f1294..1463) — Calm 50C outer bees -> snap tight on hornet sweating at 46C silent pause
const S6a = (f: number) => dolly([CUT_BALL[0] + 0.35, CUT_BALL[1] + 1.9, CUT_BALL[2] + 7.4], [CUT_BALL[0] + 0.25, CUT_BALL[1] + 1.65, CUT_BALL[2]], pushK(f, 1294, 0.0015), { fov: 40 });
const S6b = (f: number) => dolly([CUT_BALL[0] - 0.2, CUT_BALL[1] + 1.72, CUT_BALL[2] + 5.15], [CUT_BALL[0] - 0.25, CUT_BALL[1] + 1.55, CUT_BALL[2]], pushK(f, 1402, 0.0022), { fov: 35, roll: -0.025 });

// Shot 7: Twist Finale (f1463..1716) — Steam burst KO -> bees cheering -> golden forest crane pull-out
const S7a = (f: number) => dolly([0.35, HIVE_Y + 1.55, 5.25], [0.0, HIVE_Y + 1.15, 0.35], pushK(f, TWIST_FRAME, 0.0014), { fov: 40 });
const S7b = (f: number) => dolly([-0.2, HIVE_Y + 1.45, 6.8], [0.0, HIVE_Y + 1.05, 0.35], pushK(f, 1545, 0.0012), { fov: 42 });
const S7c = (f: number): Shot => {
  const a = S7b(1635), s = glide((f - 1635) / 80);
  const endPos: V3 = [3.6, HIVE_Y + 4.4, 15.2], endLook: V3 = [0.0, HIVE_Y + 1.35, -1.6];
  return {
    pos: [0, 1, 2].map((i) => a.pos[i] + (endPos[i] - a.pos[i]) * s) as V3,
    look: [0, 1, 2].map((i) => a.look[i] + (endLook[i] - a.look[i]) * s) as V3,
    fov: (a.fov ?? 42) + (44 - (a.fov ?? 42)) * s,
    roll: 0,
  };
};

const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: S1a }, { f: 42, dur: 32, s: S1b }],
  2: [{ f: 194, s: S2a }, { f: 295, dur: 28, s: S2b }],
  3: [{ f: 395, s: S3a }, { f: 575, dur: 22, s: S3b }, { f: 665, dur: 22, s: S3c }],
  4: [{ f: 782, s: S4a }],
  5: [{ f: 902, s: S5a }, { f: 1096, cut: true, s: S5b }],
  6: [{ f: 1294, s: S6a }, { f: 1402, dur: 16, s: S6b }],
  7: [{ f: TWIST_FRAME, s: S7a }, { f: 1545, dur: 24, s: S7b }, { f: 1635, dur: 76, s: S7c }],
};

const KICKS: [number, number][] = [
  [IMPACT_STINGER_F / FPS, 1.15],
  [SWARM_LOCK_F / FPS, 0.85],
  [TWIST_FRAME / FPS, 1.55],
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

// ---------------- DOF (STYLE_BLUEPRINT.md 0.48–0.63x background softness) ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0,    cInf: 12 },
  { f: 194,  cInf: 4 },
  { f: 395,  cInf: 10 },
  { f: 575,  dur: 20, cInf: 13 },
  { f: 665,  dur: 20, cInf: 11 },
  { f: 782,  cInf: 14 },
  { f: 902,  cInf: 6 },
  { f: 1096, cInf: 10 },
  { f: 1294, cInf: 12 },
  { f: 1402, dur: 16, cInf: 15 },
  { f: 1463, cInf: 10 },
  { f: 1635, dur: 45, cInf: 4 },
];

export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};

// ---------------- foreground framing foliage ----------------
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [
  { a: 0,    b: 194,   kit: "plant_bushDetailed", pos: [-1.8, HIVE_Y - 0.55, 2.5],  s: 0.72, yaw: 0.4 },
  { a: 194,  b: 395,   kit: "plant_bushLarge",    pos: [-2.6, 0, 10.2],             s: 1.5,  yaw: 0.8 },
  { a: 395,  b: 782,   kit: "plant_bush",         pos: [2.2, HIVE_Y - 0.5, 2.7],    s: 0.65, yaw: -0.5 },
  { a: 782,  b: 902,   kit: "plant_bushDetailed", pos: [-1.7, HIVE_Y - 0.55, 2.3],  s: 0.68, yaw: 0.3 },
  { a: 1463, b: TOTAL, kit: "plant_bushDetailed", pos: [2.1, HIVE_Y - 0.5, 2.5],    s: 0.65, yaw: -0.4 },
];
