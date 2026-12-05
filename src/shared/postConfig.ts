import React, { useEffect, useState } from "react";
import { useThree } from "@react-three/fiber";
import { getInputProps, useDelayRender, useRemotionEnvironment } from "remotion";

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

/**
 * Ensures R3F EffectComposer (InkPass + LensBlur + Bloom + Grade) completes at least one
 * full WebGL draw after mounting in each headless Chrome worker tab before Remotion snapshots
 * that tab's very first frame (prevents blank #cfe3f2 frames at chunk boundaries).
 */
export const ThreeFirstPaintGate: React.FC = () => {
  const { advance, gl } = useThree();
  const { isRendering } = useRemotionEnvironment();
  const { delayRender, continueRender } = useDelayRender();
  const [handle] = useState(() => (isRendering ? delayRender("Waiting for Three.js EffectComposer first paint") : null));

  useEffect(() => {
    if (handle === null) return;
    let alive = true;
    let raf1 = 0;
    let raf2 = 0;
    const finish = () => {
      if (handle !== null) continueRender(handle);
    };
    raf1 = requestAnimationFrame(() => {
      if (!alive) return;
      advance(performance.now());
      gl.getContext().finish?.();
      raf2 = requestAnimationFrame(() => {
        if (!alive) return;
        advance(performance.now());
        gl.getContext().finish?.();
        finish();
      });
    });
    return () => {
      alive = false;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      finish();
    };
  }, [advance, gl, handle, continueRender]);

  return null;
};
