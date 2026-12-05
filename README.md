# cartoon-short-kit

Remotion + Three.js + React Three Fiber 2D-on-3D cartoon story short studio scaffolded from `mromidev/claude-animated-shorts`.

## Root Source of Truth

Always treat `@references` (`/sdcard/references/*.mp4`, symlinked in [references/](file:///data/user/0/ai.antigem/files/home/projects/cartoon-short-kit/references/)) and [references/STYLE_BLUEPRINT.md](file:///data/user/0/ai.antigem/files/home/projects/cartoon-short-kit/references/STYLE_BLUEPRINT.md) as the mandatory root source of truth for every future render.

## Quick Commands

```bash
pnpm run typecheck
pnpm run studio                              # Remotion Studio preview (port 3000)
pnpm run new-short <slug>                    # Scaffold src/videos/<slug>/ + package.json stills:<slug>
python3 scripts/align_voice.py --voice voice.mp3 --script script.txt --outdir out/<slug>
pnpm run stills:bridge                       # Render stills + SBS sheet (or bundle for Termux WebView)
python3 scripts/mix_short.py --shots out/<slug>/shots.json --music-db -6.0
pnpm run qa out/<slug>/final.mp4 out/<slug>/qa out/<slug>/shots.json
```

Both `pnpm run ...` and `npm run ...` work with `package.json` (`pnpm` is the default workspace manager).

## Termux WebView Still Capture (via `browser_mcp`)

```bash
node scripts/still-server.mjs 8789 out/bridge
# Open http://127.0.0.1:8789/capture.html and evaluate:
# await window.__renderRemotionStill(0)
```

On desktop/CI with Chromium installed:
```bash
node scripts/bridge-stills.mjs out/bridge/still_ 0,180,1038,1450 0.5
pnpm run render
```
