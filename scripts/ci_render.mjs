#!/usr/bin/env node
/**
 * Cloud / PC / GitHub Actions render & finalization helper for cartoon-short-kit.
 *
 * Subcommands:
 *   node scripts/ci_render.mjs matrix <slug> [chunks=4] [compOverride]
 *   node scripts/ci_render.mjs chunk <slug> <compId> <a> <b> <outMp4> [--scale=1] [--gl=swangle] [--msaa=4] [--concurrency=2] [--crf=10] [--preset=veryfast]
 *   node scripts/ci_render.mjs finalize <slug> [--crf=17] [--preset=slow] [--qa=true]
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const [cmd, ...rest] = process.argv.slice(2);

function flagVal(args, name, def) {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : def;
}

function posArgs(args) {
  return args.filter((a) => !a.startsWith("--"));
}

function resolveCompId(slug, override = "") {
  if (override) return override;
  const rootSrc = fs.readFileSync(path.resolve("src/Root.tsx"), "utf8");
  const norm = slug.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const m of rootSrc.matchAll(/id="([^"]+)"/g)) {
    if (m[1].toLowerCase().replace(/[^a-z0-9]/g, "").startsWith(norm)) return m[1];
  }
  const camel = slug
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join("");
  return camel.endsWith("Short") ? camel : `${camel}Short`;
}

function resolveTotalFrames(slug) {
  const shotsPath = path.resolve("out", slug, "shots.json");
  if (fs.existsSync(shotsPath)) {
    const meta = JSON.parse(fs.readFileSync(shotsPath, "utf8"));
    if (Number(meta.totalFrames) > 0) return Number(meta.totalFrames);
  }
  const storyPath = path.resolve("src", "videos", slug, "story.ts");
  if (fs.existsSync(storyPath)) {
    const m = fs.readFileSync(storyPath, "utf8").match(/export\s+const\s+TOTAL\s*=\s*(\d+)/);
    if (m) return Number(m[1]);
  }
  return 1800;
}

function runOrDie(bin, args, opts = {}) {
  const res = spawnSync(bin, args, { stdio: "inherit", ...opts });
  if (res.status !== 0) {
    throw new Error(`${bin} ${args.join(" ")} failed with exit code ${res.status}`);
  }
}

if (cmd === "matrix") {
  const pos = posArgs(rest);
  const slug = pos[0] || "hornet-oven";
  const reqChunks = Math.max(1, Number(pos[1] || 4));
  const compOverride = pos[2] || "";
  const rangeArg = flagVal(rest, "range", "");
  const compId = resolveCompId(slug, compOverride);
  const totalFrames = resolveTotalFrames(slug);
  let rangeA = 0;
  let rangeB = totalFrames - 1;
  if (rangeArg && /^\d+-\d+$/.test(rangeArg)) {
    const [ra, rb] = rangeArg.split("-").map(Number);
    rangeA = Math.max(0, Math.min(totalFrames - 1, ra));
    rangeB = Math.max(rangeA, Math.min(totalFrames - 1, rb));
  }
  const span = rangeB - rangeA + 1;
  const n = Math.min(reqChunks, span);
  const chunks = [];
  for (let i = 0; i < n; i++) {
    const a = rangeA + Math.floor((i * span) / n);
    const b = rangeA + Math.floor(((i + 1) * span) / n) - 1;
    if (b >= a) {
      chunks.push({ idx: String(i).padStart(3, "0"), a, b });
    }
  }
  process.stdout.write(JSON.stringify({ slug, compId, totalFrames, rangeA, rangeB, isPartial: span < totalFrames, chunks }) + "\n");
} else if (cmd === "chunk") {
  const pos = posArgs(rest);
  const [slug, compId, aStr, bStr, outMp4] = pos;
  if (!slug || !compId || aStr === undefined || bStr === undefined || !outMp4) {
    throw new Error("Usage: node scripts/ci_render.mjs chunk <slug> <compId> <a> <b> <outMp4>");
  }
  const scale = flagVal(rest, "scale", "1");
  const gl = flagVal(rest, "gl", "swangle");
  const msaa = Number(flagVal(rest, "msaa", "4"));
  const concurrency = flagVal(rest, "concurrency", "2");
  const crf = flagVal(rest, "crf", "10");
  const preset = flagVal(rest, "preset", "veryfast");

  const entry = fs.existsSync(path.resolve("build/index.html")) ? "build" : "src/index.ts";
  fs.mkdirSync(path.dirname(path.resolve(outMp4)), { recursive: true });

  const renderArgs = [
    "exec",
    "remotion",
    "render",
    entry,
    compId,
    outMp4,
    `--frames=${aStr}-${bStr}`,
    "--image-format=png",
    "--codec=h264",
    `--crf=${crf}`,
    `--x264-preset=${preset}`,
    "--pixel-format=yuv420p",
    `--gl=${gl}`,
    `--scale=${scale}`,
    `--concurrency=${concurrency}`,
    "--timeout=180000",
    "--muted",
    `--props=${JSON.stringify({ post: { msaa } })}`,
  ];
  console.log(`[ci_render] Rendering chunk ${aStr}-${bStr} (${compId}) -> ${outMp4}`);
  runOrDie("pnpm", renderArgs);
} else if (cmd === "finalize") {
  const pos = posArgs(rest);
  const slug = pos[0] || "hornet-oven";
  const crf = flagVal(rest, "crf", "17");
  const preset = flagVal(rest, "preset", "slow");
  const runQa = flagVal(rest, "qa", "true") !== "false";
  const isPartial = flagVal(rest, "partial", "false") === "true";

  const outDir = path.resolve("out", slug);
  const chunksDir = path.join(outDir, "ci_chunks");
  const files = fs
    .readdirSync(chunksDir)
    .filter((f) => /^chunk_\d+\.mp4$/.test(f))
    .sort();
  if (!files.length) throw new Error(`No chunk_*.mp4 files found in ${chunksDir}`);

  const concatPath = path.join(chunksDir, "concat.txt");
  fs.writeFileSync(concatPath, files.map((f) => `file '${f}'`).join("\n") + "\n", "utf8");

  const totalFrames = resolveTotalFrames(slug);
  const rawMp4 = path.join(outDir, "raw_video.mp4");
  const finalMp4 = path.join(outDir, "final.mp4");
  const shotsPath = path.join(outDir, "shots.json");
  const voicePath = path.join(outDir, "voice_48k.wav");
  const qaDir = path.join(outDir, "qa");

  console.log(`[ci_render] Concatenating ${files.length} chunks -> ${rawMp4} (-preset ${preset} -crf ${crf}, partial=${isPartial})...`);
  runOrDie("ffmpeg", [
    "-v",
    "warning",
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    concatPath,
    ...(isPartial ? [] : ["-frames:v", String(totalFrames)]),
    "-c:v",
    "libx264",
    "-preset",
    preset,
    "-crf",
    crf,
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    rawMp4,
  ]);

  if (!isPartial && fs.existsSync(shotsPath) && fs.existsSync(voicePath)) {
    console.log(`[ci_render] Mixing -14.0 LUFS audio -> ${finalMp4}...`);
    runOrDie("python3", [
      "scripts/mix_short.py",
      "--shots",
      shotsPath,
      "--video",
      rawMp4,
      "--out-mp4",
      finalMp4,
    ]);
  } else {
    console.log(`[ci_render] Copying silent video -> ${finalMp4}`);
    fs.copyFileSync(rawMp4, finalMp4);
  }

  if (runQa) {
    console.log(`[ci_render] Running short_qa.py -> ${qaDir}/report.md...`);
    const qaArgs = ["scripts/short_qa.py", finalMp4, qaDir];
    if (!isPartial && fs.existsSync(shotsPath)) qaArgs.push(shotsPath);
    runOrDie("python3", qaArgs);

    const reportPath = path.join(qaDir, "report.md");
    const report = fs.readFileSync(reportPath, "utf8");
    console.log("\n=== QA REPORT ===\n" + report);
    if (!report.includes("black []")) {
      throw new Error("QA check failed: unexpected black frames detected in " + reportPath);
    }
    const npzPath = path.join(qaDir, "perframe.npz");
    const pyCheck = `
import json, numpy as np
d = np.load(${JSON.stringify(npzPath)})
std = d["std"]
shots = json.load(open(${JSON.stringify(shotsPath)})) if ${!isPartial && fs.existsSync(shotsPath) ? "True" : "False"} else {}
planned = set()
for a, b in shots.get("xfade", []) + shots.get("planned", []) + ([shots["flash"]] if "flash" in shots else []):
    planned.update(range(a - 1, b + 1))
flat = [i for i, v in enumerate(std) if float(v) < 0.08 and i not in planned]
print("FLAT_OR_BLANK_FRAMES", flat[:20])
assert not flat, f"Blank/flat WebGL frames detected: {flat[:20]}"
`;
    runOrDie("python3", ["-c", pyCheck]);
  }
} else if (cmd === "cloud") {
  const pos = posArgs(rest);
  const slug = pos[0] || "hornet-oven";
  const chunks = flagVal(rest, "chunks", "4");
  const scale = flagVal(rest, "scale", "1");
  const crf = flagVal(rest, "crf", "17");
  const preset = flagVal(rest, "preset", "slow");
  const msaa = flagVal(rest, "msaa", "4");
  const gl = flagVal(rest, "gl", "swangle");
  const comp = flagVal(rest, "comp", "");
  const noWait = flagVal(rest, "wait", "true") === "false";
  const skipPush = flagVal(rest, "push", "true") === "false";

  const compId = resolveCompId(slug, comp);

  if (!skipPush) {
    console.log(`[ci_render] Syncing ${slug} (${compId}) to git remote...`);
    runOrDie("git", ["add", "-A"]);
    const diff = spawnSync("git", ["diff", "--cached", "--quiet"]);
    if (diff.status !== 0) {
      runOrDie("git", ["commit", "-m", `Render ready: ${slug}`]);
    }
    runOrDie("git", ["push", "-u", "origin", "HEAD"]);
  }

  const wfArgs = [
    "workflow",
    "run",
    "render.yml",
    "-f",
    `slug=${slug}`,
    "-f",
    `composition=${compId}`,
    "-f",
    `chunks=${chunks}`,
    "-f",
    `scale=${scale}`,
    "-f",
    `crf=${crf}`,
    "-f",
    `preset=${preset}`,
    "-f",
    `msaa=${msaa}`,
    "-f",
    `gl=${gl}`,
  ];
  console.log(`[ci_render] Dispatching GitHub Actions render for ${slug}...`);
  runOrDie("gh", wfArgs);

  if (!noWait) {
    // Poll briefly until GitHub registers the newly dispatched workflow run
    let runId = "";
    const sab = new Int32Array(new SharedArrayBuffer(4));
    for (let i = 0; i < 6 && !runId; i++) {
      Atomics.wait(sab, 0, 0, 3000);
      const latest = spawnSync(
        "gh",
        ["run", "list", "--workflow=render.yml", "--limit=1", "--json", "databaseId", "-q", ".[0].databaseId"],
        { encoding: "utf8" }
      );
      runId = (latest.stdout || "").trim();
    }
    if (!runId) throw new Error("Could not find dispatched GitHub Actions run ID");
    console.log(`[ci_render] Watching run ${runId}...`);
    runOrDie("gh", ["run", "watch", runId, "--exit-status"]);
    const outDir = path.resolve("out", slug);
    fs.mkdirSync(outDir, { recursive: true });
    console.log(`[ci_render] Downloading ${slug}-final -> ${outDir}...`);
    runOrDie("gh", ["run", "download", runId, "-n", `${slug}-final`, "-D", outDir]);
  }
} else {
  console.error("Unknown command. Use: matrix | chunk | finalize | cloud");
  process.exit(1);
}
