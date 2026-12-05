// Local HTTP server for capturing WebGL stills from the compiled Remotion bundle (`build/`)
// via Android WebView (browser_mcp) or any Chromium browser without needing glibc headless Chrome.
// Usage: node scripts/still-server.mjs [port=8789] [outdir=out/bridge]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const PORT = Number(process.argv[2] || process.env.PORT || 8789);
const BUILD_DIR = path.resolve("build");
const OUT_DIR = path.resolve(process.argv[3] || "out/bridge");
fs.mkdirSync(OUT_DIR, { recursive: true });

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
  ".wasm": "application/wasm",
  ".map": "application/json; charset=utf-8",
};

const PREBOOT_SCRIPT = `<script>
(function() {
  window.__logs = [];
  const origWarn = console.warn.bind(console);
  const origErr = console.error.bind(console);
  console.warn = function(...a) { window.__logs.push("WARN: " + a.map(String).join(" ")); origWarn(...a); };
  console.error = function(...a) { window.__logs.push("ERR: " + a.map(String).join(" ")); origErr(...a); };
  window.addEventListener("error", (e) => window.__logs.push("WINERR: " + e.message));

  window.process = window.process || { env: {} };
  window.process.env = window.process.env || {};
  window.process.env.NODE_ENV = "production";
  window.remotion_isMainTab = true;
  window.remotion_audioEnabled = false;
  window.remotion_videoEnabled = true;
  window.remotion_inputProps = window.remotion_inputProps || JSON.stringify({ post: { dpr: 1 } });
  window.remotion_initialFrame = Number(new URLSearchParams(location.search).get("frame") || 0);
  window.remotion_attempt = 1;
  window.remotion_puppeteerTimeout = 180000;
  window.remotion_logLevel = "info";
  window.remotion_broadcastChannel = new BroadcastChannel("remotion-video-frame-extraction");

  // Android WebView pauses native vsync/rAF and ResizeObserver when the browser pane is backgrounded;
  // drive requestAnimationFrame and initial ResizeObserver delivery via timers so Remotion + R3F mount and render.
  window.requestAnimationFrame = function(cb) {
    return setTimeout(function() { cb(performance.now()); }, 16);
  };
  window.cancelAnimationFrame = function(id) {
    clearTimeout(id);
  };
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
          if (w > 0 || h > 0) {
            cb([{ target, contentRect: { x: 0, y: 0, left: 0, top: 0, width: w, height: h, right: w, bottom: h } }], this);
          }
        };
        timers.add(setTimeout(fire, 16));
        timers.add(setTimeout(fire, 120));
      },
      unobserve: function(target) {
        if (inner) try { inner.unobserve(target); } catch {}
      },
      disconnect: function() {
        for (const t of timers) clearTimeout(t);
        timers.clear();
        if (inner) try { inner.disconnect(); } catch {}
      },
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

  async function waitUntil(pred, timeoutMs = 120000) {
    const t0 = Date.now();
    while (!pred()) {
      if (window.remotion_cancelledError) throw new Error(String(window.remotion_cancelledError));
      if (Date.now() - t0 > timeoutMs) throw new Error("Timed out waiting for Remotion render ready");
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  window.__renderRemotionStill = async function(frame, compId = "BridgeShort", quality = 0.92) {
    await waitUntil(() => typeof window.remotion_setBundleMode === "function");
    if (!mounted) {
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
      // Prime one seek so EffectComposer passes are bound before reading frame 0.
      if (frame === 0) {
        window.remotion_setFrame(1, compId, ++attemptCounter);
        await waitUntil(() => window.remotion_renderReady === true);
      }
    }
    window.remotion_setMediaEnabled(true, false);
    window.remotion_setFrame(frame, compId, ++attemptCounter);
    await waitUntil(() => window.remotion_renderReady === true);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const canvases = Array.from(document.querySelectorAll("canvas")).filter((c) => c.width > 0 && c.height > 0);
    if (!canvases.length) throw new Error("No WebGL canvas rendered");
    const canvas = canvases[canvases.length - 1];
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    const bin = atob(dataUrl.split(",")[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const name = "still_" + frame + ".jpg";
    const res = await fetch("/save-still?name=" + encodeURIComponent(name), { method: "POST", body: bytes });
    if (!res.ok) throw new Error("Save failed: " + res.status);
    return { ok: true, name, width: canvas.width, height: canvas.height, bytes: bytes.length };
  };
})();
</script>`;

const srv = http.createServer((req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (req.method === "POST" && u.pathname === "/save-still") {
    const name = path.basename(u.searchParams.get("name") || "still_0.jpg");
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const buf = Buffer.concat(chunks);
      const outPath = path.join(OUT_DIR, name);
      fs.writeFileSync(outPath, buf);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, outPath, bytes: buf.length }));
    });
    return;
  }

  if (u.pathname === "/capture.html") {
    const html = fs.readFileSync(path.join(BUILD_DIR, "index.html"), "utf8");
    const patched = html.replace("<head>", `<head>\n${PREBOOT_SCRIPT}`);
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(patched);
    return;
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

srv.listen(PORT, "127.0.0.1", () => {
  console.log(`STILL_SERVER_READY http://127.0.0.1:${PORT}/capture.html -> ${OUT_DIR}`);
});
