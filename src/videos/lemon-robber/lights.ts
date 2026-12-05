// Dynamic per-beat lighting presets for "lemon-robber" (STYLE_BLUEPRINT.md Section 3):
// 6 distinct beat palettes: bright Pittsburgh street day -> warm 1995 kitchen cutaway ->
// Polaroid dusk -> crisp bank lobby day -> night porch arrest with cool shadows -> golden Dunning-Kruger climax.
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
    az: 74, el: 48,
    lit: [1.58, 1.50, 1.33], shade: [0.30, 0.31, 0.40], lift: [0.05, 0.06, 0.12], lambert: 0.35, sideK: 0.84, term: 0.18,
    charTint: [1.0, 0.96, 0.92], charShade: 0.87, charGrad: 0.07, bodyGrad: 0.20, sideTint: [0.90, 0.91, 0.97],
    blob: [0.60, 0.58, 0.62], actorShadow: false,
    top: "#3e7fd2", hor: "#b8d0ec", skyCurve: [0.0, 0.5, 0.6], fog: "#b8d0ec", fogNear: 26, fogFar: 260, sunDisc: "#000000",
    sunCol: "#fff4e2", sunI: 2.9, sky: "#dcecff", ground: "#9eb37c", hemiI: 0.56,
    bias: -0.00025, normalBias: 0.015,
  },
  cutaway: {
    az: 126, el: 44,
    lit: [1.58, 1.38, 1.12], shade: [0.46, 0.37, 0.36], lift: [0.09, 0.06, 0.09], lambert: 0.30, sideK: 0.88, term: 0.22,
    charTint: [1.0, 0.95, 0.88], charShade: 0.90, charGrad: 0.06, bodyGrad: 0.18, sideTint: [0.95, 0.87, 0.90],
    blob: [0.66, 0.58, 0.58], actorShadow: false,
    top: "#e8b482", hor: "#fff2dc", skyCurve: [0.0, 0.5, 0.7], fog: "#f6e2c6", fogNear: 40, fogFar: 280, sunDisc: "#000000",
    sunCol: "#ffe6c4", sunI: 2.9, sky: "#ffebd0", ground: "#c8a07c", hemiI: 0.62,
    bias: -0.00025, normalBias: 0.015,
  },
  dusk: {
    az: 64, el: 28,
    lit: [1.60, 1.18, 0.78], shade: [0.28, 0.26, 0.42], lift: [0.06, 0.05, 0.14], lambert: 0.34, sideK: 0.85, term: 0.14,
    charTint: [1.0, 0.90, 0.80], charShade: 0.86, charGrad: 0.09, bodyGrad: 0.22, sideTint: [0.85, 0.83, 0.96],
    blob: [0.64, 0.60, 0.76], actorShadow: true,
    top: "#4c4380", hor: "#f0a47c", skyCurve: [0.03, 0.55, 0.9], fog: "#d89680", fogNear: 28, fogFar: 240, sunDisc: "#ffbe88",
    sunCol: "#ffb070", sunI: 3.5, sky: "#b894b8", ground: "#785c5c", hemiI: 0.50,
    bias: -0.0004, normalBias: 0.02,
  },
  night: {
    az: 46, el: 32,
    lit: [0.78, 0.88, 1.22], shade: [0.18, 0.21, 0.38], lift: [0.06, 0.07, 0.17], lambert: 0.36, sideK: 0.80, term: 0.16,
    charTint: [0.88, 0.92, 1.06], charShade: 0.85, charGrad: 0.08, bodyGrad: 0.22, sideTint: [0.80, 0.85, 1.0],
    blob: [0.46, 0.50, 0.72], actorShadow: false,
    top: "#141c38", hor: "#2e416e", skyCurve: [0.05, 0.5, 0.85], fog: "#26365e", fogNear: 18, fogFar: 180, sunDisc: "#9ab4f0",
    sunCol: "#90b2f8", sunI: 2.2, sky: "#425894", ground: "#2a2e4c", hemiI: 0.40,
    bias: -0.0003, normalBias: 0.02,
  },
  storm: {
    az: 56, el: 28,
    lit: [1.46, 0.72, 0.50], shade: [0.26, 0.16, 0.30], lift: [0.08, 0.04, 0.11], lambert: 0.36, sideK: 0.82, term: 0.15,
    charTint: [1.0, 0.82, 0.74], charShade: 0.84, charGrad: 0.10, bodyGrad: 0.24, sideTint: [0.88, 0.72, 0.86],
    blob: [0.56, 0.42, 0.54], actorShadow: false,
    top: "#221024", hor: "#6e2438", skyCurve: [0.04, 0.5, 0.88], fog: "#4e1b2c", fogNear: 16, fogFar: 140, sunDisc: "#ff7242",
    sunCol: "#ff7a4c", sunI: 2.8, sky: "#7e344a", ground: "#401a28", hemiI: 0.40,
    bias: -0.0003, normalBias: 0.02,
  },
  golden_climax: {
    az: 52, el: 22,
    lit: [1.66, 1.04, 0.48], shade: [0.28, 0.23, 0.38], lift: [0.07, 0.06, 0.15], lambert: 0.34, sideK: 0.85, term: 0.12,
    charTint: [1.0, 0.90, 0.72], charShade: 0.90, charGrad: 0.09, bodyGrad: 0.22, sideTint: [0.88, 0.84, 0.96],
    blob: [0.74, 0.72, 0.88], actorShadow: true,
    top: "#5c488a", hor: "#ffd488", skyCurve: [0.05, 0.6, 1.0], fog: "#f2ba8c", fogNear: 42, fogFar: 320, sunDisc: "#ffd69e",
    sunCol: "#ffb466", sunI: 4.8, sky: "#d8b2ba", ground: "#8a6d5e", hemiI: 0.56,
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
  cutaway: {
    sky: { c: ["#fff4e0", "#f8e4c6", "#eec89c", "#e0ac7c", "#cb9264"], e: [0, 4, 12, 24, 45] },
    cloud: { lit: "#fff8ec", mid: "#f4dec4", shade: "#dfbfa0" },
    bounce: [0.05, 0.03, 0.01],
    sat: 1.12,
  },
  dusk: {
    sky: { c: ["#f4a87a", "#e88e7c", "#b4708a", "#74548a", "#443a6e"], e: [0, 4, 10, 20, 40] },
    cloud: { lit: "#ffcda8", mid: "#d89498", shade: "#826ea8" },
    bounce: [0.03, 0.015, 0.0],
    sat: 1.10,
  },
  night: {
    sky: { c: ["#304270", "#273760", "#1e2a4e", "#161f3d", "#10162c"], e: [0, 4, 10, 20, 40] },
    cloud: { lit: "#5a6ea0", mid: "#3b4c7a", shade: "#263258" },
    bounce: [0.02, 0.025, 0.05],
    sat: 0.94,
  },
  storm: {
    sky: { c: ["#6e2438", "#581d32", "#40172b", "#2a1224", "#1a0d1c"], e: [0, 4, 10, 20, 40] },
    cloud: { lit: "#9e485a", mid: "#6c2e44", shade: "#401e32" },
    bounce: [0.06, 0.015, 0.01],
    sat: 1.14,
  },
  golden_climax: {
    sky: { c: ["#ffce84", "#f8b57e", "#e89c80", "#c48890", "#846c8e"], e: [0, 4, 10, 20, 40] },
    cloud: { lit: "#ffd6ae", mid: "#f2a692", shade: "#a892c6" },
    bounce: [0.045, 0.02, 0.0],
    sat: 1.12,
  },
};
