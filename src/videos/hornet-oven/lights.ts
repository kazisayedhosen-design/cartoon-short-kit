// Dynamic per-beat lighting presets for "hornet-oven" (STYLE_BLUEPRINT.md Section 3):
// 6 distinct beat palettes spanning bright cedar morning -> dusk siege -> night bee-ball abyss ->
// bright warm cutaway room/vault -> crimson furnace tension -> radiant golden climax.
// Every preset keeps non-zero cool/plum shadow lift (never muddy black).
export type C3 = [number, number, number];
export type LightName = "day" | "dusk" | "night" | "cutaway" | "storm" | "golden_climax";

export type LightPreset = {
  az: number; el: number;
  lit: C3; shade: C3; lift: C3; lambert: number; sideK: number; term: number;
  charTint: C3; charShade: number; charGrad: number; bodyGrad: number; sideTint: C3;
  blob: C3; actorShadow: boolean;
  top: string; hor: string; skyCurve: C3; fog: string; fogNear: number; fogFar: number; sunDisc: string;
  sunCol: string; sunI: number; sky: string; ground: string; hemiI: number;
  bias: number; normalBias: number;
};

export const LIGHTS: Record<LightName, LightPreset> = {
  day: {
    az: 68, el: 46,
    lit: [1.56, 1.48, 1.32], shade: [0.30, 0.31, 0.40], lift: [0.05, 0.06, 0.12], lambert: 0.35, sideK: 0.84, term: 0.18,
    charTint: [1.0, 0.95, 0.92], charShade: 0.86, charGrad: 0.07, bodyGrad: 0.20, sideTint: [0.90, 0.91, 0.97],
    blob: [0.60, 0.58, 0.62], actorShadow: false,
    top: "#3e7fd2", hor: "#b8d0ec", skyCurve: [0.0, 0.5, 0.6], fog: "#b8d0ec", fogNear: 26, fogFar: 260, sunDisc: "#000000",
    sunCol: "#fff3e0", sunI: 2.8, sky: "#dcecff", ground: "#9eb37c", hemiI: 0.55,
    bias: -0.00025, normalBias: 0.015,
  },
  dusk: {
    az: 64, el: 26,
    lit: [1.62, 1.12, 0.72], shade: [0.28, 0.25, 0.40], lift: [0.06, 0.05, 0.14], lambert: 0.34, sideK: 0.85, term: 0.14,
    charTint: [1.0, 0.88, 0.76], charShade: 0.86, charGrad: 0.09, bodyGrad: 0.22, sideTint: [0.85, 0.82, 0.96],
    blob: [0.66, 0.62, 0.78], actorShadow: true,
    top: "#4b417c", hor: "#f09f74", skyCurve: [0.03, 0.55, 0.9], fog: "#d8907c", fogNear: 28, fogFar: 240, sunDisc: "#ffb880",
    sunCol: "#ffaa68", sunI: 3.6, sky: "#b890b4", ground: "#785858", hemiI: 0.48,
    bias: -0.0004, normalBias: 0.02,
  },
  night: {
    az: 46, el: 32,
    lit: [0.76, 0.86, 1.18], shade: [0.18, 0.21, 0.36], lift: [0.05, 0.07, 0.16], lambert: 0.36, sideK: 0.80, term: 0.16,
    charTint: [0.86, 0.90, 1.05], charShade: 0.84, charGrad: 0.08, bodyGrad: 0.22, sideTint: [0.78, 0.84, 0.98],
    blob: [0.48, 0.52, 0.72], actorShadow: false,
    top: "#141c38", hor: "#2e416e", skyCurve: [0.05, 0.5, 0.85], fog: "#26365e", fogNear: 18, fogFar: 180, sunDisc: "#9ab4f0",
    sunCol: "#90b0f8", sunI: 2.1, sky: "#425894", ground: "#2a2e4c", hemiI: 0.38,
    bias: -0.0003, normalBias: 0.02,
  },
  cutaway: {
    az: 130, el: 44,
    lit: [1.58, 1.36, 1.08], shade: [0.48, 0.36, 0.34], lift: [0.09, 0.06, 0.08], lambert: 0.30, sideK: 0.88, term: 0.22,
    charTint: [1.0, 0.94, 0.86], charShade: 0.90, charGrad: 0.06, bodyGrad: 0.18, sideTint: [0.95, 0.86, 0.88],
    blob: [0.66, 0.56, 0.56], actorShadow: false,
    top: "#e8a878", hor: "#fff0d8", skyCurve: [0.0, 0.5, 0.7], fog: "#f6dfbf", fogNear: 40, fogFar: 280, sunDisc: "#000000",
    sunCol: "#ffe4be", sunI: 2.9, sky: "#ffe9cc", ground: "#d09e78", hemiI: 0.62,
    bias: -0.00025, normalBias: 0.015,
  },
  storm: {
    az: 56, el: 28,
    lit: [1.48, 0.68, 0.46], shade: [0.26, 0.15, 0.28], lift: [0.08, 0.04, 0.10], lambert: 0.36, sideK: 0.82, term: 0.15,
    charTint: [1.0, 0.80, 0.72], charShade: 0.84, charGrad: 0.10, bodyGrad: 0.24, sideTint: [0.88, 0.70, 0.86],
    blob: [0.56, 0.42, 0.54], actorShadow: false,
    top: "#221024", hor: "#6e2438", skyCurve: [0.04, 0.5, 0.88], fog: "#4e1b2c", fogNear: 16, fogFar: 140, sunDisc: "#ff7242",
    sunCol: "#ff7a4c", sunI: 2.8, sky: "#7e344a", ground: "#401a28", hemiI: 0.40,
    bias: -0.0003, normalBias: 0.02,
  },
  golden_climax: {
    az: 52, el: 18,
    lit: [1.66, 0.96, 0.42], shade: [0.27, 0.22, 0.36], lift: [0.07, 0.06, 0.15], lambert: 0.34, sideK: 0.85, term: 0.11,
    charTint: [1.0, 0.86, 0.66], charShade: 0.90, charGrad: 0.09, bodyGrad: 0.22, sideTint: [0.88, 0.84, 0.96],
    blob: [0.74, 0.72, 0.88], actorShadow: true,
    top: "#6b508d", hor: "#ffd18c", skyCurve: [0.05, 0.6, 1.0], fog: "#f0b68a", fogNear: 42, fogFar: 320, sunDisc: "#ffd29e",
    sunCol: "#ffb062", sunI: 5.0, sky: "#d8b2ba", ground: "#8a6d5e", hemiI: 0.55,
    bias: -0.00055, normalBias: 0.028,
  },
};

export type WorldLook = {
  sky: { c: string[]; e: number[] };
  bounce: C3;
  sat: number;
  cloud: { lit: string; mid: string; shade: string };
};

export const LOOK: Record<LightName, WorldLook> = {
  day: {
    sky: { c: ["#b8d0ec", "#9cbfea", "#6a9fe0", "#4f8cdb", "#3373cc"], e: [0, 3, 8, 16, 40] },
    cloud: { lit: "#fbf8f1", mid: "#e1e5f3", shade: "#c3cbe9" },
    bounce: [0, 0, 0],
    sat: 1.08,
  },
  dusk: {
    sky: { c: ["#f4a678", "#e88a7a", "#b46c88", "#745288", "#44386c"], e: [0, 4, 10, 20, 40] },
    cloud: { lit: "#ffcba6", mid: "#d89296", shade: "#826ca8" },
    bounce: [0.03, 0.015, 0.0],
    sat: 1.10,
  },
  night: {
    sky: { c: ["#304270", "#273760", "#1e2a4e", "#161f3d", "#10162c"], e: [0, 4, 10, 20, 40] },
    cloud: { lit: "#5a6ea0", mid: "#3b4c7a", shade: "#263258" },
    bounce: [0.02, 0.025, 0.05],
    sat: 0.92,
  },
  cutaway: {
    sky: { c: ["#fff2dd", "#f8e2c2", "#eec496", "#e0a876", "#cb8e5e"], e: [0, 4, 12, 24, 45] },
    cloud: { lit: "#fff8ec", mid: "#f4dec4", shade: "#dfbfa0" },
    bounce: [0.05, 0.03, 0.01],
    sat: 1.12,
  },
  storm: {
    sky: { c: ["#6e2438", "#581d32", "#40172b", "#2a1224", "#1a0d1c"], e: [0, 4, 10, 20, 40] },
    cloud: { lit: "#9e485a", mid: "#6c2e44", shade: "#401e32" },
    bounce: [0.06, 0.015, 0.01],
    sat: 1.14,
  },
  golden_climax: {
    sky: { c: ["#ffc880", "#f8b17b", "#e8987e", "#c4848e", "#886d8b"], e: [0, 4, 10, 20, 40] },
    cloud: { lit: "#ffd4ab", mid: "#f2a290", shade: "#a890c4" },
    bounce: [0.045, 0.02, 0.0],
    sat: 1.12,
  },
};
