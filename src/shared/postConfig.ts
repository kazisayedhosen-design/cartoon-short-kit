import { getInputProps } from "remotion";

export type PostToggles = {
  ink: boolean;
  lens: boolean;
  pre: boolean;
  bloom: boolean;
  grade: boolean;
  grain: boolean;
  msaa: number;
  dpr?: number;
};

/**
 * Shared Three.js post-processing overrides merged from Remotion inputProps (`--props`)
 * and runtime `window.__POST_OVERRIDE` (used by `scripts/render_webview.mjs` on mobile).
 */
export const getPostToggles = (): PostToggles => {
  const input = (getInputProps() as { post?: Partial<PostToggles> }).post ?? {};
  const win =
    typeof window !== "undefined"
      ? ((window as unknown as { __POST_OVERRIDE?: Partial<PostToggles> }).__POST_OVERRIDE ?? {})
      : {};
  return {
    ink: true,
    lens: true,
    pre: true,
    bloom: true,
    grade: true,
    grain: false,
    msaa: 4,
    ...input,
    ...win,
  };
};
