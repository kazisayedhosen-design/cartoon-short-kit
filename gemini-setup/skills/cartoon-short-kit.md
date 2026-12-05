---
name: cartoon-short-kit
description: Reusable Remotion + Three.js + React Three Fiber 2D-on-3D cartoon story short studio for Google Gemini Task Mode Linux Sandbox (`1080x1920`, `30 fps`, headless Chromium `--gl=swangle` + GitHub Actions CI fallback).
---

# Cartoon Short Kit (Google Gemini Linux Sandbox Edition)

Reusable workspace for building, verifying, and rendering `1080x1920`, `30 fps` 2D-on-3D vertical animated shorts (painted 3D worlds + Canvas2D bean-head character cards + `InkPass` + thin-lens `LensBlur` + `BloomEffect` + `ToneMapping` + `GradeEffect`).

## Verified Stack (`pnpm`)

- `remotion@4.0.545`, `@remotion/cli@4.0.545`, `@remotion/bundler@4.0.545`, `@remotion/renderer@4.0.545`, `@remotion/three@4.0.545`
- `@react-three/fiber@^9.8.2`, `@react-three/postprocessing@^3.2.2`, `postprocessing@6.37.2`, `three@0.175.0`
- `react@19.3.1`, `react-dom@19.3.1`, `typescript@^5.9.3`
- Python 3 + `numpy`, `scipy`, `Pillow`, `ffmpeg`, `ffprobe`

> Keep `three@0.175.0` and `postprocessing@6.37.2`: `shade.ts` patches `THREE.ShaderChunk.lights_fragment_begin` and `grade.ts` targets `postprocessing@6.37.2`.

## Root Source of Truth (`./references/STYLE_BLUEPRINT.md`)

Always read `./references/STYLE_BLUEPRINT.md` in full before designing shots, lighting presets, character acting, props, or audio drops.

## Directory Layout

- `references/STYLE_BLUEPRINT.md`: Mandatory visual, camera, lighting, caption, and audio timing blueprint.
- `src/index.ts`, `src/Root.tsx`: Remotion entry registering `BridgeShort`, `HornetOvenShort`, and new `<SlugShort>` (`1080x1920`, `30 fps`).
- `src/shared/Captions.tsx`: Lower-third bold white captions with black stroke (`topPct = 69`, `Hind Siliguri` support).
- `src/shared/postConfig.ts`: Shared `getPostToggles()` and `ThreeFirstPaintGate` (prevents blank first-frame WebGL snapshots in headless Chrome workers).
- `src/videos/bridge/`: Clean template cloned by `scripts/new_short.mjs`.
- `src/videos/hornet-oven/`: Proven Bangla short reference implementation.
- `audio/`: DSP, synthesis, music, and SFX generator (`dsp.py`, `sfx_gen.py`, etc.).
- `public/fonts/HindSiliguri-Bold.ttf`: Bundled Bangla font loaded via `FontFace` in `useKit()`.
- `scripts/`:
  - `align_voice.py`: Decodes unaltered voice `.mp3`/`.wav` -> `voice_48k.wav`, `words.json`, `captions.srt`, and beat-synced `shots.json`.
  - `new_short.mjs`: Clones `src/videos/bridge/` to `src/videos/<slug>/`, registers `<SlugShort>` in `src/Root.tsx` and scripts in `package.json`.
  - `stills.mjs` & `bridge-stills.mjs`: Renders headless Chrome stills (`--gl=swangle`) + `sbs_sheet.py` contact sheet `out/<slug>/test_stills_sheet.jpg`.
  - `mix_short.py`: Mixes synthesized/custom music & SFX at `-6.0 dB` under voiceover with `~200ms` pre-twist silence drop + `-14.0 LUFS` limiter + MP4 muxer.
  - `short_qa.py`: Frame-by-frame black/white/frozen/pop/loudness QA + 2s contact sheets (`out/<slug>/qa/report.md`).
  - `ci_render.mjs` & `.github/workflows/render.yml`: Parallel GitHub Actions chunk rendering & finalization.

## Standard Linux Sandbox Workflow

1. **Install & Check**:
   ```bash
   pnpm install --frozen-lockfile
   pnpm exec remotion browser ensure
   pnpm run typecheck
   ```
2. **Align Voice & Scaffold New Short (`<slug>`)**:
   ```bash
   python3 scripts/align_voice.py --voice <voice_file> --script out/<slug>/script.txt --outdir out/<slug>
   node scripts/new_short.mjs <slug>
   ```
3. **Implement Scene & Visual QA Stills**:
   After implementing `src/videos/<slug>/`, run:
   ```bash
   pnpm run typecheck
   REMOTION_GL=swangle node scripts/stills.mjs <slug>
   ```
   Inspect `out/<slug>/test_stills_sheet.jpg` and individual `out/<slug>/still_*.jpg` visually before full render.
4. **Render Final Video (`1080x1920 @ 30fps`)**:
   ```bash
   pnpm exec remotion render src/index.ts <SlugShort> out/<slug>/raw_video.mp4 \
     --codec=h264 --crf=17 --x264-preset=slow --pixel-format=yuv420p \
     --image-format=png --gl=swangle --concurrency=2 --muted
   ```
5. **Audio Mix (-14.0 LUFS) & Frame-by-Frame QA**:
   ```bash
   python3 scripts/mix_short.py --shots out/<slug>/shots.json --video out/<slug>/raw_video.mp4 --out-mp4 out/<slug>/final.mp4
   python3 scripts/short_qa.py out/<slug>/final.mp4 out/<slug>/qa out/<slug>/shots.json
   ```
6. **Verify QA**:
   Ensure `out/<slug>/qa/report.md` shows `black []`, `unplanned white []`, `frozen spans >=12f []`, and `-14.0 LUFS`.
