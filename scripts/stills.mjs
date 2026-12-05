#!/usr/bin/env node
/**
 * Render test stills + side-by-side contact sheet for any short slug (`out/<slug>/`).
 * Usage: node scripts/stills.mjs <slug> [frame,frame,...] [scale=0.5] [--serve]
 *
 * Uses headless Chrome/Chromium when installed; on Termux Android without Chromium, bundles
 * the Remotion app with TEMP=$TMPDIR and prepares/starts `scripts/still-server.mjs` for browser_mcp.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const serveFlag = args.includes("--serve");
const pos = args.filter((a) => !a.startsWith("--"));

const slug = pos[0] || "bridge";
let framesCsv = pos[1] || "";
const scale = pos[2] || "0.5";

const outDir = path.resolve("out", slug);
fs.mkdirSync(outDir, { recursive: true });

// Derive CompId from Root.tsx or CamelCase fallback
function resolveCompId(s) {
  const rootSrc = fs.readFileSync(path.resolve("src/Root.tsx"), "utf8");
  const slugLower = s.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const m of rootSrc.matchAll(/id="([^"]+)"/g)) {
    if (m[1].toLowerCase().replace(/[^a-z0-9]/g, "").startsWith(slugLower)) return m[1];
  }
  const camel = s
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join("");
  return camel.endsWith("Short") ? camel : `${camel}Short`;
}

if (!framesCsv) {
  const shotsPath = path.join(outDir, "shots.json");
  if (fs.existsSync(shotsPath)) {
    const meta = JSON.parse(fs.readFileSync(shotsPath, "utf8"));
    const picked = new Set([0]);
    if (meta.hookEndFrame) picked.add(Math.max(1, meta.hookEndFrame - 10));
    for (const s of meta.shots || []) {
      picked.add(Math.round((s.a + s.b) / 2));
    }
    if (meta.twistDropFrame) picked.add(meta.twistDropFrame);
    if (meta.totalFrames) picked.add(Math.max(0, meta.totalFrames - 5));
    framesCsv = Array.from(picked).sort((a, b) => a - b).slice(0, 6).join(",");
  } else {
    framesCsv = "0,180,1038,1450";
  }
}

function findBrowser() {
  if (process.env.BROWSER_EXECUTABLE && fs.existsSync(process.env.BROWSER_EXECUTABLE)) {
    return process.env.BROWSER_EXECUTABLE;
  }
  if (process.platform === "win32") {
    const p = "C:/Program Files/Google/Chrome/Application/chrome.exe";
    if (fs.existsSync(p)) return p;
  }
  for (const cmd of ["chromium", "chromium-browser", "google-chrome", "chrome"]) {
    try {
      const p = execFileSync("command", ["-v", cmd], { encoding: "utf8", shell: "/bin/sh" }).trim();
      if (p) return p;
    } catch {}
  }
  return undefined;
}

const compId = resolveCompId(slug);
const browser = findBrowser();
const tmpRoot = process.env.REMOTION_TMP || process.env.TMPDIR || path.resolve(".remotion-tmp");
fs.mkdirSync(tmpRoot, { recursive: true });
const env = { ...process.env, TEMP: tmpRoot, TMP: tmpRoot, REMOTION_COMP: compId };

console.log(`[stills] slug=${slug} comp=${compId} frames=${framesCsv} out=out/${slug}/`);

if (browser) {
  const res = spawnSync("node", ["scripts/bridge-stills.mjs", `out/${slug}/still_`, framesCsv, scale], {
    stdio: "inherit",
    env: { ...env, BROWSER_EXECUTABLE: browser },
  });
  if (res.status !== 0) process.exit(res.status ?? 1);

  const ours = framesCsv.split(",").map((f) => `out/${slug}/still_${f.trim()}.jpg`).filter((p) => fs.existsSync(p));
  if (ours.length) {
    spawnSync("python3", ["scripts/sbs_sheet.py", `out/${slug}/test_stills_sheet.jpg`, "--ours", ...ours, "--h", "720"], {
      stdio: "inherit",
    });
  }
} else {
  console.log("[stills] No headless Chromium binary found (Termux WebView mode).");
  const bun = spawnSync("pnpm", ["exec", "remotion", "bundle", "src/index.ts", "build"], {
    stdio: "inherit",
    env,
  });
  if (bun.status !== 0) process.exit(bun.status ?? 1);
  console.log(`[stills] Bundle ready in build/. Frames to capture via window.__renderRemotionStill(f, "${compId}"): ${framesCsv}`);
  if (serveFlag) {
    const srv = spawnSync("node", ["scripts/still-server.mjs", "8789", `out/${slug}`], { stdio: "inherit", env });
    process.exit(srv.status ?? 0);
  } else {
    console.log(`[stills] Run: node scripts/still-server.mjs 8789 out/${slug}`);
  }
}
