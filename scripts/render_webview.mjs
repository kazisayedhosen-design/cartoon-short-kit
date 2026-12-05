// Full-quality 1080x1920 30fps Remotion WebGL + DOM Captions renderer via Android WebView (browser_mcp).
// Streams raw 32-bit RGBA frames via getImageData() -> resumable lossless libx264rgb (-crf 0) MKV segments
// (eliminating 4-6s/frame PNG compression stalls while keeping 100% lossless Three.js InkPass + LensBlur + Bloom + Grade),
// then encodes final H.264 (-preset slow -crf 17), mixes -14.0 LUFS audio, and runs frame-by-frame QA.
//
// Usage: node scripts/render_webview.mjs <slug> [compId] [port=8790] [--msaa=0] [--preset=medium] [--crf=17] [--encoder=libx264]
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const rawArgs = process.argv.slice(2);
const flagVal = (name, def) => {
  const hit = rawArgs.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : def;
};
const posArgs = rawArgs.filter((a) => !a.startsWith("--"));

const SLUG = posArgs[0] || "hornet-oven";
const COMP = posArgs[1] || "";
const PORT = Number(posArgs[2] || 8790);
const MSAA = Number(flagVal("msaa", "0"));
const PRESET = flagVal("preset", "medium");
const CRF = flagVal("crf", "17");
const ENCODER = flagVal("encoder", "libx264");
const BUILD_DIR = path.resolve("build");
const OUT_DIR = path.resolve("out", SLUG);
const SEGS_DIR = path.join(OUT_DIR, "segs");
const PATCH_DIR = path.join(process.env.TMPDIR || os.tmpdir(), `${SLUG}-patch`);
fs.mkdirSync(SEGS_DIR, { recursive: true });

const shotsPath = path.join(OUT_DIR, "shots.json");
const shotsMeta = fs.existsSync(shotsPath) ? JSON.parse(fs.readFileSync(shotsPath, "utf8")) : { totalFrames: 1716 };
const TOTAL_FRAMES = Number(shotsMeta.totalFrames || 1716);
const CHUNK = 120; // 4s per resumable lossless segment
const RGBA_BYTES = 1080 * 1920 * 4;

function resolveCompId() {
  if (COMP) return COMP;
  const rootSrc = fs.readFileSync(path.resolve("src/Root.tsx"), "utf8");
  const s = SLUG.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const m of rootSrc.matchAll(/id="([^"]+)"/g)) {
    if (m[1].toLowerCase().replace(/[^a-z0-9]/g, "").startsWith(s)) return m[1];
  }
  return "HornetOvenShort";
}
const COMP_ID = resolveCompId();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".map": "application/json; charset=utf-8",
};

const pad3 = (k) => String(k).padStart(3, "0");
const segPath = (k) => path.join(SEGS_DIR, `seg_${pad3(k)}.mkv`);
const numSegs = Math.ceil(TOTAL_FRAMES / CHUNK);

function listSegments() {
  const all = [];
  for (let k = 0; k < numSegs; k++) {
    const a = k * CHUNK;
    const b = Math.min(TOTAL_FRAMES, (k + 1) * CHUNK);
    const p = segPath(k);
    const done = fs.existsSync(p) && fs.statSync(p).size > 4096;
    all.push({ seg: k, a, b, done, path: p });
  }
  return all;
}

const PREBOOT_SCRIPT = `<script>
(function() {
  window.__logs = [];
  const origErr = console.error.bind(console);
  console.error = function(...a) { window.__logs.push("ERR: " + a.map(String).join(" ")); origErr(...a); };
  window.addEventListener("error", (e) => window.__logs.push("WINERR: " + e.message));

  window.process = window.process || { env: {} };
  window.process.env = window.process.env || {};
  window.process.env.NODE_ENV = "production";
  window.remotion_isMainTab = true;
  window.remotion_audioEnabled = false;
  window.remotion_videoEnabled = true;
  try { Object.defineProperty(window, "devicePixelRatio", { configurable: true, get: () => 1 }); } catch {}
  window.__POST_OVERRIDE = { dpr: 1, msaa: ${MSAA} };
  window.remotion_inputProps = JSON.stringify({ post: { dpr: 1, msaa: ${MSAA} } });
  window.remotion_initialFrame = 0;
  window.remotion_attempt = 1;
  window.remotion_puppeteerTimeout = 180000;
  window.remotion_logLevel = "warn";
  window.remotion_broadcastChannel = new BroadcastChannel("remotion-video-frame-extraction");

  window.requestAnimationFrame = function(cb) {
    return setTimeout(function() { cb(performance.now()); }, 1);
  };
  window.cancelAnimationFrame = function(id) { clearTimeout(id); };
  const NativeResizeObserver = window.ResizeObserver;
  window.ResizeObserver = function(cb) {
    const inner = NativeResizeObserver ? new NativeResizeObserver(cb) : null;
    const timers = new Set();
    return {
      observe: function(target, opts) {
        if (inner) try { inner.observe(target, opts); } catch {}
        const fire = () => {
          const w = target.offsetWidth || target.clientWidth || 0;
          const h = target.offsetHeight || target.clientHeight || 0;
          if (w > 0 || h > 0) cb([{ target, contentRect: { x: 0, y: 0, left: 0, top: 0, width: w, height: h, right: w, bottom: h } }], this);
        };
        timers.add(setTimeout(fire, 16));
        timers.add(setTimeout(fire, 120));
      },
      unobserve: function(target) { if (inner) try { inner.unobserve(target); } catch {} },
      disconnect: function() { for (const t of timers) clearTimeout(t); timers.clear(); if (inner) try { inner.disconnect(); } catch {} },
    };
  };

  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, attrs) {
    if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") {
      attrs = Object.assign({}, attrs || {}, { preserveDrawingBuffer: true });
    }
    return origGetContext.call(this, type, attrs);
  };

  let mounted = false;
  let attemptCounter = 1;
  let activeComp = ${JSON.stringify(COMP_ID)};
  const compCanvas = document.createElement("canvas");
  compCanvas.width = 1080;
  compCanvas.height = 1920;
  const ctx = compCanvas.getContext("2d", { willReadFrequently: true });

  async function waitUntil(pred, timeoutMs = 120000) {
    const t0 = Date.now();
    while (!pred()) {
      if (window.remotion_cancelledError) throw new Error(String(window.remotion_cancelledError));
      if (Date.now() - t0 > timeoutMs) throw new Error("Timed out waiting for Remotion render ready");
      await new Promise((r) => setTimeout(r, 4));
    }
  }

  async function ensureMounted(compId = activeComp) {
    activeComp = compId;
    if (mounted) return;
    await waitUntil(() => typeof window.remotion_setBundleMode === "function");
    window.remotion_setBundleMode({ type: "evaluation" });
    await waitUntil(() => {
      try { return (window.remotion_getCompositionNames?.() || []).length > 0; }
      catch { return false; }
    });
    const meta = await window.remotion_calculateComposition(compId);
    window.remotion_setBundleMode({
      type: "composition",
      compositionName: compId,
      serializedResolvedPropsWithSchema: meta.serializedResolvedPropsWithCustomSchema,
      compositionDurationInFrames: meta.durationInFrames,
      compositionFps: meta.fps,
      compositionHeight: meta.height,
      compositionWidth: meta.width,
      compositionDefaultCodec: meta.defaultCodec ?? null,
      compositionDefaultOutName: meta.defaultOutName ?? null,
      compositionDefaultVideoImageFormat: meta.defaultVideoImageFormat ?? null,
      compositionDefaultPixelFormat: meta.defaultPixelFormat ?? null,
      compositionDefaultProResProfile: meta.defaultProResProfile ?? null,
      compositionDefaultSampleRate: meta.defaultSampleRate ?? 48000,
    });
    await waitUntil(() => window.remotion_renderReady === true);
    mounted = true;
    window.remotion_setFrame(1, compId, ++attemptCounter);
    await waitUntil(() => window.remotion_renderReady === true);
    await document.fonts.ready;
  }

  const capCanvas = document.createElement("canvas");
  capCanvas.width = 1080;
  capCanvas.height = 480;
  const capCtx = capCanvas.getContext("2d");
  let lastCapKey = "";
  let lastCapTop = 0;

  function wrapLines(text, maxWidth, mCtx) {
    const words = text.split(/\\s+/).filter(Boolean);
    const lines = [];
    let cur = "";
    for (const w of words) {
      const cand = cur ? cur + " " + w : w;
      if (cur && mCtx.measureText(cand).width > maxWidth) {
        lines.push(cur);
        cur = w;
      } else {
        cur = cand;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function drawDomCaptions() {
    const capDiv = document.querySelector('[data-captions="1"]') || Array.from(document.querySelectorAll("div")).find(
      (d) => d.style.top === "69%" && d.style.textAlign === "center"
    );
    if (!capDiv) return;
    const text = (capDiv.textContent || "").trim();
    if (!text) return;

    const topPct = parseFloat(capDiv.style.top || "69") || 69;
    const mScale = (capDiv.style.transform || "").match(/scale\\(([0-9.]+)\\)/);
    const popScale = mScale ? parseFloat(mScale[1]) : 1.0;
    const fontSize = parseFloat(capDiv.style.fontSize || "70") || 70;
    const key = text + "|" + popScale.toFixed(3) + "|" + fontSize + "|" + topPct;

    if (key !== lastCapKey) {
      lastCapKey = key;
      const strokePx = Math.max(8, Math.round(fontSize * 0.16));
      const centerY = Math.round(1920 * (topPct / 100));
      lastCapTop = Math.max(0, Math.min(1920 - capCanvas.height, centerY - capCanvas.height / 2));

      capCtx.clearRect(0, 0, capCanvas.width, capCanvas.height);
      capCtx.save();
      capCtx.translate(540, centerY - lastCapTop);
      capCtx.scale(popScale, popScale);
      capCtx.font = "800 " + fontSize + 'px "Hind Siliguri", "Noto Sans Bengali", "Inter", system-ui, sans-serif';
      capCtx.textAlign = "center";
      capCtx.textBaseline = "middle";
      capCtx.lineJoin = "round";
      capCtx.miterLimit = 2;

      const maxW = 1080 * 0.88;
      const lines = wrapLines(text, maxW, capCtx);
      const lh = fontSize * 1.15;
      const y0 = -((lines.length - 1) * lh) / 2;

      for (let i = 0; i < lines.length; i++) {
        const y = y0 + i * lh;
        capCtx.save();
        capCtx.shadowColor = "rgba(0, 0, 0, 0.78)";
        capCtx.shadowBlur = 10;
        capCtx.shadowOffsetX = 0;
        capCtx.shadowOffsetY = 4;
        capCtx.strokeStyle = "#050507";
        capCtx.lineWidth = strokePx;
        capCtx.strokeText(lines[i], 0, y);
        capCtx.restore();

        capCtx.fillStyle = "#FFFFFF";
        capCtx.fillText(lines[i], 0, y);
      }
      capCtx.restore();
    }

    ctx.drawImage(capCanvas, 0, lastCapTop);
  }

  function getLayerOpacity(canvas) {
    let el = canvas.parentElement;
    let op = 1;
    while (el && el !== document.body) {
      if (el.style && el.style.opacity !== "") {
        const v = parseFloat(el.style.opacity);
        if (!Number.isNaN(v)) op *= v;
      }
      el = el.parentElement;
    }
    return op;
  }

  async function waitFrames(n) {
    for (let i = 0; i < n; i++) {
      await new Promise((r) => requestAnimationFrame(r));
    }
  }

  function measureUpperScene(rgba) {
    let sum = 0;
    let nonBlack = 0;
    let count = 0;
    for (let y = 60; y <= 1140; y += 54) {
      for (let x = 60; x <= 1020; x += 48) {
        const idx = (y * 1080 + x) * 4;
        const rgb = (rgba[idx] + rgba[idx + 1] + rgba[idx + 2]) / 3;
        sum += rgb;
        if (rgb > 4) nonBlack++;
        count++;
      }
    }
    return {
      topMeanRgb: Number((sum / count).toFixed(2)),
      nonBlackRatio: Number((nonBlack / count).toFixed(3)),
    };
  }

  async function renderAndCaptureRgba(f) {
    await ensureMounted(activeComp);
    window.remotion_setMediaEnabled(true, false);

    let lastRgba = null;
    let lastStats = { topMeanRgb: 0, nonBlackRatio: 0, attempts: 0 };

    for (let attempt = 0; attempt < 5; attempt++) {
      if (attempt > 0) {
        const prevF = f > 0 ? f - 1 : 1;
        window.remotion_setFrame(prevF, activeComp, ++attemptCounter);
        await waitUntil(() => window.remotion_renderReady === true);
        await waitFrames(2);
        await new Promise((r) => setTimeout(r, 25 * attempt));
      }

      window.remotion_setFrame(f, activeComp, ++attemptCounter);
      await waitUntil(() => window.remotion_renderReady === true);
      await waitFrames(attempt === 0 ? 1 : 2 + attempt);
      if (attempt > 0) {
        await new Promise((r) => setTimeout(r, 20 * attempt));
      }

      const canvases = Array.from(document.querySelectorAll("canvas")).filter((c) => c.width > 0 && c.height > 0);
      if (!canvases.length) throw new Error("No WebGL canvas rendered at frame " + f);

      ctx.clearRect(0, 0, 1080, 1920);
      ctx.fillStyle = "#cfe3f2";
      ctx.fillRect(0, 0, 1080, 1920);
      for (const c of canvases) {
        const op = getLayerOpacity(c);
        if (op <= 0.001) continue;
        ctx.save();
        ctx.globalAlpha = Math.min(1, op);
        ctx.drawImage(c, 0, 0, 1080, 1920);
        ctx.restore();
      }
      drawDomCaptions();
      lastRgba = ctx.getImageData(0, 0, 1080, 1920).data;
      const stats = measureUpperScene(lastRgba);
      lastStats = { ...stats, attempts: attempt + 1 };
      window.__lastCaptureStats = lastStats;
      if (stats.topMeanRgb >= 3 && stats.nonBlackRatio >= 0.03) {
        return lastRgba;
      }
    }

    throw new Error("Black WebGL frame persisted at f=" + f + " stats=" + JSON.stringify(lastStats));
  }

  window.__capturePatchPng = async function(f) {
    await renderAndCaptureRgba(f);
    const blob = await new Promise((resolve, reject) => {
      compCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed at f=" + f))), "image/png");
    });
    const res = await fetch("/save-patch-png?f=" + f, {
      method: "POST",
      headers: { "Content-Type": "image/png" },
      body: blob,
    });
    if (!res.ok) throw new Error("save-patch-png failed f=" + f + ": " + res.status);
    const json = await res.json();
    return { ...json, stats: window.__lastCaptureStats };
  };

  window.__benchFrames = async function(startF = 0, count = 20) {
    await ensureMounted(activeComp);
    const t0 = performance.now();
    for (let i = 0; i < count; i++) {
      await renderAndCaptureRgba(Math.min(${TOTAL_FRAMES - 1}, startF + i));
    }
    const elapsedMs = Math.round(performance.now() - t0);
    return {
      count,
      elapsedMs,
      msPerFrame: Math.round(elapsedMs / count),
      dpr: window.devicePixelRatio,
      postOverride: window.__POST_OVERRIDE,
      lastStats: window.__lastCaptureStats,
    };
  };

  window.__stopAuto = false;
  window.__autoStatus = { running: false, doneFrames: 0, total: ${TOTAL_FRAMES}, curSeg: -1, lastFrame: -1, elapsedMs: 0, msPerFrame: 0, error: null };

  window.__startAutoRender = async function(opts = {}) {
    if (window.__autoStatus.running) return window.__autoStatus;
    const qp = new URLSearchParams(location.search);
    const worker = Number(opts.worker ?? qp.get("worker") ?? 0);
    const workers = Math.max(1, Number(opts.workers ?? qp.get("workers") ?? 1));
    window.__stopAuto = false;
    const t0 = performance.now();
    window.__autoStatus = { running: true, doneFrames: 0, total: ${TOTAL_FRAMES}, curSeg: -1, lastFrame: -1, elapsedMs: 0, msPerFrame: 0, worker, workers, error: null };
    try {
      const segs = await fetch("/segs").then((r) => r.json());
      let done = 0;
      for (const s of segs) if (s.done) done += (s.b - s.a);
      window.__autoStatus.doneFrames = done;

      let renderedThisRun = 0;
      for (const s of segs) {
        if (s.done || window.__stopAuto) continue;
        if (s.seg % workers !== worker) continue;
        window.__autoStatus.curSeg = s.seg;
        await fetch("/seg-begin?seg=" + s.seg, { method: "POST" });
        let pendingPost = null;
        for (let f = s.a; f < s.b; f++) {
          if (window.__stopAuto) break;
          const rgba = await renderAndCaptureRgba(f);
          if (pendingPost) await pendingPost;
          pendingPost = fetch("/seg-frame?seg=" + s.seg + "&f=" + f, {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body: rgba,
          }).then((r) => {
            if (!r.ok) throw new Error("seg-frame failed f=" + f + ": " + r.status);
          });
          renderedThisRun++;
          window.__autoStatus.doneFrames++;
          window.__autoStatus.lastFrame = f;
          const dt = performance.now() - t0;
          window.__autoStatus.elapsedMs = Math.round(dt);
          window.__autoStatus.msPerFrame = Math.round(dt / renderedThisRun);
        }
        if (pendingPost) await pendingPost;
        if (!window.__stopAuto) {
          const fin = await fetch("/seg-end?seg=" + s.seg, { method: "POST" });
          if (!fin.ok) throw new Error("seg-end failed seg=" + s.seg);
        }
      }
      window.__autoStatus.running = false;
      if (!window.__stopAuto) {
        await fetch("/done", { method: "POST" });
      }
    } catch (e) {
      window.__autoStatus.running = false;
      window.__autoStatus.error = String(e && e.message ? e.message : e);
    }
    return window.__autoStatus;
  };
})();
</script>`;

// Active ffmpeg processes keyed by segment index (supports parallel multi-tab workers)
const openSegs = new Map();

function openSegment(seg) {
  const a = seg * CHUNK;
  const b = Math.min(TOTAL_FRAMES, (seg + 1) * CHUNK);
  const finalPath = segPath(seg);
  const tmpPath = finalPath + ".tmp.mkv";
  const prev = openSegs.get(seg);
  if (prev && prev.proc && !prev.closed) {
    try { prev.proc.kill("SIGKILL"); } catch {}
  }
  try { fs.unlinkSync(tmpPath); } catch {}
  const proc = spawn("ffmpeg", [
    "-v", "warning", "-y",
    "-f", "rawvideo", "-pix_fmt", "rgba", "-s", "1080x1920", "-r", "30",
    "-i", "pipe:0",
    "-vf", "format=rgb24",
    "-c:v", "libx264rgb", "-preset", "ultrafast", "-crf", "0",
    tmpPath,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  const entry = {
    seg, tmpPath, finalPath, proc,
    expectedF: a, endF: b, closed: false,
    donePromise: new Promise((resolve, reject) => {
      proc.on("exit", (code) => {
        openSegs.delete(seg);
        if (code === 0 && fs.existsSync(tmpPath)) {
          fs.renameSync(tmpPath, finalPath);
          resolve();
        } else {
          reject(new Error(`Segment ${seg} ffmpeg exited with code ${code}`));
        }
      });
      proc.on("error", reject);
    }),
  };
  openSegs.set(seg, entry);
  return entry;
}

let encoded = false;
function runEncodeAndQa() {
  if (encoded) return { ok: true, alreadyEncoded: true };
  const segs = listSegments();
  const miss = segs.filter((s) => !s.done);
  if (miss.length > 0) throw new Error(`Missing segments: ${miss.map((x) => x.seg).join(",")}`);
  encoded = true;

  const concatFile = path.join(SEGS_DIR, "segs.txt");
  fs.writeFileSync(concatFile, segs.map((s) => `file '${path.basename(s.path)}'`).join("\n") + "\n", "utf8");

  const rawMp4 = path.join(OUT_DIR, "raw_video.mp4");
  const finalMp4 = path.join(OUT_DIR, "final.mp4");
  const qaDir = path.join(OUT_DIR, "qa");

  const vCodecArgs =
    ENCODER === "h264_mediacodec"
      ? ["-c:v", "h264_mediacodec", "-b:v", "12M", "-maxrate", "16M", "-pix_fmt", "yuv420p"]
      : ["-c:v", "libx264", "-preset", PRESET, "-crf", CRF, "-pix_fmt", "yuv420p"];
  console.log(`[render_webview] Encoding ${TOTAL_FRAMES} frames -> ${rawMp4} (${vCodecArgs.join(" ")})...`);
  const enc = spawnSync("ffmpeg", [
    "-v", "warning", "-y",
    "-f", "concat", "-safe", "0", "-i", concatFile,
    "-frames:v", String(TOTAL_FRAMES),
    ...vCodecArgs,
    "-movflags", "+faststart",
    rawMp4,
  ], { stdio: "inherit" });
  if (enc.status !== 0) throw new Error(`ffmpeg final encode failed (${enc.status})`);

  console.log(`[render_webview] Mixing -14.0 LUFS audio & muxing -> ${finalMp4}...`);
  const mix = spawnSync("python3", [
    "scripts/mix_short.py",
    "--shots", shotsPath,
    "--video", rawMp4,
    "--out-mp4", finalMp4,
  ], { stdio: "inherit" });
  if (mix.status !== 0) throw new Error(`mix_short.py failed (${mix.status})`);

  console.log(`[render_webview] Running frame-by-frame QA -> ${qaDir}/report.md...`);
  const qa = spawnSync("python3", [
    "scripts/short_qa.py",
    finalMp4,
    qaDir,
    shotsPath,
  ], { stdio: "inherit" });
  if (qa.status !== 0) throw new Error(`short_qa.py failed (${qa.status})`);

  return { ok: true, rawMp4, finalMp4, qaDir };
}

const tStart = Date.now();
let framesSavedThisSession = 0;

const srv = http.createServer((req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${PORT}`);

  if (u.pathname === "/segs") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify(listSegments()));
  }

  if (req.method === "POST" && u.pathname === "/seg-begin") {
    const seg = Number(u.searchParams.get("seg"));
    if (!Number.isInteger(seg) || seg < 0 || seg >= numSegs) {
      res.writeHead(400); return res.end("Bad seg");
    }
    openSegment(seg);
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true, seg }));
  }

  if (req.method === "POST" && u.pathname === "/seg-frame") {
    const seg = Number(u.searchParams.get("seg"));
    const f = Number(u.searchParams.get("f"));
    const s = openSegs.get(seg);
    if (!s || f !== s.expectedF) {
      res.writeHead(409); return res.end(`Unexpected frame f=${f} for seg=${seg} (expected ${s?.expectedF})`);
    }
    const chunks = [];
    let total = 0;
    req.on("data", (c) => { chunks.push(c); total += c.length; });
    req.on("end", () => {
      if (total !== RGBA_BYTES) {
        res.writeHead(400); return res.end(`Bad RGBA length ${total} != ${RGBA_BYTES}`);
      }
      const buf = Buffer.concat(chunks, total);
      s.expectedF++;
      framesSavedThisSession++;
      const ok = s.proc.stdin.write(buf);
      const reply = () => {
        if (f % 30 === 0 || f === s.endF - 1) {
          const dt = (Date.now() - tStart) / 1000;
          console.log(`[render_webview] seg=${seg}/${numSegs - 1} f=${f}/${TOTAL_FRAMES - 1} (${(dt / framesSavedThisSession).toFixed(2)}s/f avg)`);
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, f }));
      };
      if (ok) reply();
      else s.proc.stdin.once("drain", reply);
    });
    return;
  }

  if (req.method === "POST" && u.pathname === "/seg-end") {
    const seg = Number(u.searchParams.get("seg"));
    const s = openSegs.get(seg);
    if (!s || s.expectedF !== s.endF) {
      res.writeHead(409); return res.end("Incomplete segment");
    }
    s.closed = true;
    s.proc.stdin.end();
    s.donePromise
      .then(() => {
        console.log(`[render_webview] Saved lossless segment ${pad3(seg)} (${fs.statSync(s.finalPath).size} bytes)`);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, seg }));
      })
      .catch((err) => {
        res.writeHead(500);
        res.end(String(err));
      });
    return;
  }

  if (req.method === "POST" && u.pathname === "/save-patch-png") {
    const f = Number(u.searchParams.get("f"));
    if (!Number.isInteger(f) || f < 0 || f >= TOTAL_FRAMES) {
      res.writeHead(400); return res.end("Bad frame f=" + f);
    }
    const chunks = [];
    let total = 0;
    req.on("data", (c) => {
      chunks.push(c);
      total += c.length;
    });
    req.on("end", () => {
      const buf = Buffer.concat(chunks, total);
      if (buf.length < 100 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
        res.writeHead(400); return res.end("Invalid PNG payload");
      }
      fs.mkdirSync(PATCH_DIR, { recursive: true });
      const outPath = path.join(PATCH_DIR, `frame_${String(f).padStart(4, "0")}.png`);
      fs.writeFileSync(outPath, buf);
      console.log(`[render_webview] Saved patch PNG f=${f} (${buf.length} bytes) -> ${outPath}`);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, f, bytes: buf.length, path: outPath }));
    });
    return;
  }

  if (req.method === "POST" && u.pathname === "/done") {
    const remaining = listSegments().filter((s) => !s.done);
    if (remaining.length > 0 || openSegs.size > 0) {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: true, waiting: remaining.map((s) => s.seg) }));
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, encoding: true }));
    setTimeout(() => {
      try {
        const result = runEncodeAndQa();
        console.log("[render_webview] ALL_COMPLETE", JSON.stringify(result));
        srv.close(() => process.exit(0));
      } catch (err) {
        console.error("[render_webview] ENCODE_ERROR", err);
        process.exit(1);
      }
    }, 50);
    return;
  }

  if (u.pathname === "/render.html") {
    const html = fs.readFileSync(path.join(BUILD_DIR, "index.html"), "utf8");
    const patched = html.replace("<head>", `<head>\n${PREBOOT_SCRIPT}`);
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(patched);
  }

  const rel = decodeURIComponent(u.pathname === "/" ? "/index.html" : u.pathname);
  const p = path.normalize(path.join(BUILD_DIR, rel));
  if (!p.startsWith(BUILD_DIR) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
    res.writeHead(404);
    return res.end("Not found");
  }
  res.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
});

const existingDone = listSegments().filter((s) => s.done).length;
srv.listen(PORT, "127.0.0.1", () => {
  console.log(`RENDER_WEBVIEW_READY http://127.0.0.1:${PORT}/render.html comp=${COMP_ID} total=${TOTAL_FRAMES} segs=${existingDone}/${numSegs}`);
});
