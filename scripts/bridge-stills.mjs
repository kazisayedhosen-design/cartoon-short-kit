// usage: node scripts/bridge-stills.mjs <outPrefix> <frame,frame,...> [scale]
// BRIDGE_ENTRY=src/sandboxes/<name>/index.tsx renders a sandbox copy instead of the main project entry.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const tmpRoot = process.env.REMOTION_TMP || process.env.TMPDIR || path.resolve(".remotion-tmp");
fs.mkdirSync(tmpRoot, { recursive: true });
process.env.TEMP = process.env.TMP = tmpRoot;

import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";

const [prefix = "out/bridge/still_", frames = "0", scale = "0.5"] = process.argv.slice(2);
fs.mkdirSync(path.dirname(path.resolve(`${prefix}0.jpg`)), { recursive: true });

function findBrowser() {
  if (process.env.BROWSER_EXECUTABLE) return process.env.BROWSER_EXECUTABLE;
  if (process.platform === "win32") {
    const winChrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
    if (fs.existsSync(winChrome)) return winChrome;
  }
  for (const cmd of ["chromium", "chromium-browser", "google-chrome", "chrome"]) {
    try {
      const p = execFileSync("command", ["-v", cmd], { encoding: "utf8", shell: "/bin/sh" }).trim();
      if (p) return p;
    } catch {}
  }
  return undefined;
}

const browserExecutable = findBrowser();
const gl = process.env.REMOTION_GL || (process.platform === "win32" ? "angle" : "swiftshader");
const chromiumOptions = { gl };
const serveUrl = await bundle({
  entryPoint: path.resolve(process.env.BRIDGE_ENTRY || "src/index.ts"),
  publicDir: path.resolve("public"),
});
const composition = await selectComposition({
  serveUrl,
  id: process.env.REMOTION_COMP || "BridgeShort",
  ...(browserExecutable ? { browserExecutable } : {}),
  chromiumOptions,
});
const onBrowserLog = (l) => {
  if (l.type === "error" || l.type === "warning") console.log(`[${l.type}]`, l.text.slice(0, 300));
};

for (const f of frames.split(",").map(Number)) {
  const t0 = Date.now();
  await renderStill({
    composition,
    serveUrl,
    frame: f,
    output: `${prefix}${f}.jpg`,
    imageFormat: "jpeg",
    jpegQuality: 88,
    scale: Number(scale),
    ...(browserExecutable ? { browserExecutable } : {}),
    chromiumOptions,
    timeoutInMilliseconds: 180000,
    onBrowserLog,
  });
  console.log("still", f, ((Date.now() - t0) / 1000).toFixed(1) + "s");
}
