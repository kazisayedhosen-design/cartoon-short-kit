#!/usr/bin/env node
/**
 * Scaffold a new short composition in `src/videos/<slug>/` from template (`bridge`),
 * register `<SlugShort>` in `src/Root.tsx`, and register `stills:<slug>` + `render:<slug>` in `package.json`.
 * Usage: node scripts/new_short.mjs <slug> [totalFrames]
 */
import fs from "node:fs";
import path from "node:path";

const slug = (process.argv[2] || "").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
if (!slug || slug === "bridge") {
  console.error("Usage: node scripts/new_short.mjs <slug> [totalFrames]");
  process.exit(1);
}

const rootDir = process.cwd();
const shotsJson = path.join(rootDir, "out", slug, "shots.json");
let totalFrames = Number(process.argv[3] || 0);
if (!totalFrames && fs.existsSync(shotsJson)) {
  const meta = JSON.parse(fs.readFileSync(shotsJson, "utf8"));
  totalFrames = Number(meta.totalFrames || 0);
}
if (!totalFrames) totalFrames = 1800; // 60s @ 30fps blueprint default

const pascal = slug.split("-").filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1)).join("");
const compName = pascal.endsWith("Short") ? pascal : `${pascal}Short`;
const framesConst = `${slug.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_FRAMES`;

const destDir = path.join(rootDir, "src", "videos", slug);
if (fs.existsSync(destDir)) {
  console.error(`Directory already exists: ${destDir}`);
  process.exit(1);
}
fs.cpSync(path.join(rootDir, "src", "videos", "bridge"), destDir, { recursive: true });

// Wire component + frame duration inside cloned entry Bridge.tsx -> <Pascal>.tsx
const oldEntry = path.join(destDir, "Bridge.tsx");
const newEntry = path.join(destDir, `${pascal}.tsx`);
let entryTxt = fs.readFileSync(oldEntry, "utf8");
entryTxt = entryTxt
  .replace(/\bBRIDGE_FRAMES\b/g, framesConst)
  .replace(/\bBridgeShort\b/g, compName);
fs.writeFileSync(newEntry, entryTxt, "utf8");
fs.unlinkSync(oldEntry);

// Update TOTAL inside story.ts if totalFrames provided
const storyPath = path.join(destDir, "story.ts");
let storyTxt = fs.readFileSync(storyPath, "utf8");
storyTxt = storyTxt.replace(/export const TOTAL = \d+;/, `export const TOTAL = ${totalFrames};`);
fs.writeFileSync(storyPath, storyTxt, "utf8");

// Register in src/Root.tsx
const rootPath = path.join(rootDir, "src", "Root.tsx");
let rootTxt = fs.readFileSync(rootPath, "utf8");
const impLine = `import { ${compName}, ${framesConst} } from "./videos/${slug}/${pascal}";\n`;
const compBlock = `      <Composition\n        id="${compName}"\n        component={${compName}}\n        durationInFrames={${framesConst}}\n        fps={30}\n        width={1080}\n        height={1920}\n      />\n`;

if (!rootTxt.includes(compName)) {
  rootTxt = rootTxt.replace(/(export const RemotionRoot)/, `${impLine}\n$1`);
  if (rootTxt.includes("</>")) {
    rootTxt = rootTxt.replace(/(\s*<\/>)/, `\n${compBlock}$1`);
  } else {
    rootTxt = rootTxt.replace(
      /(return\s*\(\s*\n)(\s*<Composition[\s\S]*?\/>)/,
      `$1    <>\n$2\n${compBlock}    </>`
    );
  }
  fs.writeFileSync(rootPath, rootTxt, "utf8");
}

// Register npm/pnpm convenience scripts in package.json
const pkgPath = path.join(rootDir, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
pkg.scripts[`stills:${slug}`] = `node scripts/stills.mjs ${slug}`;
pkg.scripts[`render:${slug}`] = `remotion render src/index.ts ${compName} out/${slug}/raw_video.mp4 --codec h264 --crf 17 --x264-preset slow --image-format png`;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");

console.log(`Scaffolded src/videos/${slug}/ (${compName}, ${totalFrames}f) + package.json stills:${slug} & render:${slug}`);
