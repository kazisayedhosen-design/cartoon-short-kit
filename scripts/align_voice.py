#!/usr/bin/env python3
"""Align a script + unaltered voice.mp3/wav at 30 fps -> voice_48k.wav, words.json, captions.srt, and shots.json.

Supports:
  - --provider groq   (uses GROQ_API_KEY Whisper word timestamps aligned to exact script spelling)
  - --provider gemini (uses GEMINI_API_KEY generateContent audio-to-word-timestamp alignment)
  - --provider local  (offline zero-dep scipy speech-island & pause forced alignment)
  - --provider auto   (tries groq -> gemini -> local)

Never modifies voice.mp3; decodes losslessly to 48kHz PCM WAV for Remotion & audio DSP mixing.
"""
from __future__ import annotations

import argparse
import base64
import difflib
import json
import math
import mimetypes
import os
import re
import subprocess
import uuid
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import numpy as np
from scipy import signal

FPS = 30


def load_env_candidates() -> None:
    candidates = [
        Path.cwd() / ".env",
        Path.home() / ".config" / "watch" / ".env",
        Path.home() / ".gemini" / ".env",
    ]
    for p in candidates:
        if not p.is_file():
            continue
        for line in p.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k and k not in os.environ and v:
                os.environ[k] = v


def decode_voice_lossless(src_audio: Path, out_wav: Path) -> tuple[float, np.ndarray]:
    """Decode voice.mp3/wav strictly without altering pitch, tempo, gain, or dynamics."""
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-i", str(src_audio),
        "-ar", "48000", "-ac", "2", "-c:a", "pcm_s24le", str(out_wav),
    ], check=True)
    probe = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", str(out_wav),
    ], text=True))
    dur = float(probe["format"]["duration"])
    raw = subprocess.run([
        "ffmpeg", "-v", "error", "-i", str(out_wav),
        "-ac", "1", "-ar", "48000", "-f", "f32le", "pipe:1",
    ], capture_output=True, check=True).stdout
    pcm = np.frombuffer(raw, dtype=np.float32)
    return dur, pcm


def split_script_words(script_text: str) -> list[str]:
    clean = re.sub(r"\[[^\]]*\]", " ", script_text)  # strip accidental [tags] if any
    tokens = [t.strip() for t in re.split(r"\s+", clean.strip()) if t.strip()]
    return tokens


def align_asr_tokens_to_script(script_words: list[str], asr_words: list[dict]) -> list[dict]:
    """Map ASR timestamps cleanly onto exact user script words (preserving Bangla/Hindi/English orthography)."""
    if not asr_words:
        return []
    if not script_words:
        return [
            {
                "w": w["w"].strip(),
                "s": round(float(w["s"]), 3),
                "e": round(max(float(w["s"]) + 0.05, float(w["e"])), 3),
            }
            for w in asr_words
            if w["w"].strip()
        ]

    norm = lambda s: re.sub(r"[^\w\u0980-\u09FF\u0900-\u097F]+", "", s.lower())
    sw_norm = [norm(w) or w.lower() for w in script_words]
    aw_norm = [norm(w["w"]) or w["w"].lower() for w in asr_words]

    sm = difflib.SequenceMatcher(None, sw_norm, aw_norm)
    mapped: list[tuple[float, float] | None] = [None] * len(script_words)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                mapped[i1 + k] = (float(asr_words[j1 + k]["s"]), float(asr_words[j1 + k]["e"]))
        elif tag == "replace" and (j2 - j1) > 0 and (i2 - i1) > 0:
            t0 = float(asr_words[j1]["s"])
            t1 = float(asr_words[j2 - 1]["e"])
            weights = np.array([max(1, len(script_words[idx])) for idx in range(i1, i2)], dtype=float)
            fracs = np.concatenate([[0.0], np.cumsum(weights) / weights.sum()])
            for k, idx in enumerate(range(i1, i2)):
                mapped[idx] = (t0 + (t1 - t0) * fracs[k], t0 + (t1 - t0) * fracs[k + 1])

    # Interpolate any unmatched script words between nearest matched neighbors
    last_end = float(asr_words[0]["s"])
    total_end = float(asr_words[-1]["e"])
    idx = 0
    while idx < len(mapped):
        if mapped[idx] is not None:
            last_end = mapped[idx][1]
            idx += 1
            continue
        j = idx
        while j < len(mapped) and mapped[j] is None:
            j += 1
        next_start = mapped[j][0] if j < len(mapped) else total_end
        if next_start <= last_end:
            next_start = min(total_end, last_end + 0.08 * (j - idx))
        weights = np.array([max(1, len(script_words[k])) for k in range(idx, j)], dtype=float)
        fracs = np.concatenate([[0.0], np.cumsum(weights) / weights.sum()])
        for k, m_idx in enumerate(range(idx, j)):
            s = last_end + (next_start - last_end) * fracs[k]
            e = last_end + (next_start - last_end) * fracs[k + 1]
            mapped[m_idx] = (s, max(s + 0.04, e))
        idx = j

    out = []
    for w, (s, e) in zip(script_words, mapped):  # type: ignore[misc]
        out.append({"w": w, "s": round(float(s), 3), "e": round(max(float(s) + 0.04, float(e)), 3)})
    return out


def align_with_groq(src_audio: Path, script_words: list[str], language: str | None) -> list[dict]:
    key = os.environ["GROQ_API_KEY"]
    boundary = f"----WebKitFormBoundary{uuid.uuid4().hex}"
    mime = mimetypes.guess_type(src_audio.name)[0] or "audio/mpeg"
    parts: list[bytes] = []

    def add_field(name: str, val: str) -> None:
        parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{val}\r\n".encode())

    add_field("model", os.environ.get("GROQ_WHISPER_MODEL", "whisper-large-v3-turbo"))
    add_field("response_format", "verbose_json")
    add_field("timestamp_granularities[]", "word")
    if language:
        add_field("language", language)
    if script_words:
        add_field("prompt", " ".join(script_words[:120]))

    audio_bytes = src_audio.read_bytes()
    parts.append(
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{src_audio.name}\"\r\n"
        f"Content-Type: {mime}\r\n\r\n".encode() + audio_bytes + f"\r\n--{boundary}--\r\n".encode()
    )
    body = b"".join(parts)
    req = Request(
        "https://api.groq.com/openai/v1/audio/transcriptions",
        data=body,
        method="POST",
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
    )
    with urlopen(req, timeout=180) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    raw_words = data.get("words") or []
    asr = [{"w": x["word"].strip(), "s": float(x["start"]), "e": float(x["end"])} for x in raw_words if x.get("word")]
    return align_asr_tokens_to_script(script_words, asr)


def align_with_gemini(src_audio: Path, script_words: list[str], dur: float) -> list[dict]:
    key = os.environ["GEMINI_API_KEY"]
    model = os.environ.get("ALIGN_GEMINI_MODEL", "gemini-2.5-flash")
    mime = mimetypes.guess_type(src_audio.name)[0] or "audio/mpeg"
    audio_b64 = base64.b64encode(src_audio.read_bytes()).decode("ascii")

    if script_words:
        indexed = " ".join(f"[{i}]{w}" for i, w in enumerate(script_words))
        prompt = (
            f"This voiceover audio is {dur:.3f}s long. Align EVERY indexed word below to the EXACT spoken "
            f"start time `s` and end time `e` in seconds (0.000 to {dur:.3f}). "
            f"Return ONLY a JSON array of objects `{{\"i\": int, \"w\": str, \"s\": float, \"e\": float}}` with exact length {len(script_words)}.\n\n"
            f"WORDS:\n{indexed}"
        )
    else:
        prompt = (
            f"This voiceover audio is {dur:.3f}s long. Transcribe every spoken word with exact start `s` and end `e` in seconds. "
            f"Return ONLY a JSON array of objects `{{\"w\": str, \"s\": float, \"e\": float}}`."
        )

    payload = {
        "contents": [{
            "parts": [
                {"inline_data": {"mime_type": mime, "data": audio_b64}},
                {"text": prompt},
            ]
        }],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.0},
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    req = Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers={"x-goog-api-key": key, "Content-Type": "application/json"},
    )
    with urlopen(req, timeout=240) as resp:
        res = json.loads(resp.read().decode("utf-8"))
    txt = res["candidates"][0]["content"]["parts"][0]["text"]
    items = json.loads(txt)
    if script_words and len(items) != len(script_words):
        asr = [{"w": str(x["w"]), "s": float(x["s"]), "e": float(x["e"])} for x in items]
        return align_asr_tokens_to_script(script_words, asr)
    out = []
    for idx, x in enumerate(items):
        w = script_words[idx] if script_words else str(x["w"]).strip()
        s = max(0.0, min(dur, float(x["s"])))
        e = max(s + 0.04, min(dur, float(x["e"])))
        out.append({"w": w, "s": round(s, 3), "e": round(e, 3)})
    return out


def align_local_energy(pcm: np.ndarray, dur: float, script_words: list[str]) -> list[dict]:
    """Offline forced-alignment via 300-3500 Hz speech activity islands + pause gaps."""
    if not script_words:
        raise SystemExit("Local alignment requires --script when neither GROQ_API_KEY nor GEMINI_API_KEY is available.")
    sr = 48000
    sos = signal.butter(4, [300, 3500], btype="bandpass", fs=sr, output="sos")
    vf = signal.sosfilt(sos, pcm)
    win = 480  # 10 ms bins
    n_bins = len(vf) // win
    env = np.sqrt(np.mean(vf[: n_bins * win].reshape(n_bins, win) ** 2, axis=1) + 1e-12)
    nz = env[env > 1e-5]
    thresh = max(1e-4, float(np.percentile(nz, 18)) * 1.45 if len(nz) else 1e-3)
    active = env > thresh

    # Morphological bridge short micro-gaps <= 90 ms (9 bins) inside words
    bridge = 9
    act = active.copy()
    i = 0
    while i < len(act):
        if not act[i]:
            j = i
            while j < len(act) and not act[j]:
                j += 1
            if (j - i) <= bridge and i > 0 and j < len(act):
                act[i:j] = True
            i = j
        else:
            i += 1

    islands: list[tuple[float, float]] = []
    i = 0
    while i < len(act):
        if act[i]:
            j = i
            while j < len(act) and act[j]:
                j += 1
            if (j - i) >= 4:  # >= 40 ms
                islands.append((i * 0.01, min(dur, j * 0.01)))
            i = j
        else:
            i += 1

    if not islands:
        islands = [(0.0, dur)]

    # Split script into sentence-groups if punctuation exists, or distribute proportionally across active speech time
    total_active = sum(b - a for a, b in islands)
    word_weights = np.array([max(1.5, len(w) + (1.2 if re.search(r"[.,!?।]$", w) else 0.0)) for w in script_words], dtype=float)
    cum = np.concatenate([[0.0], np.cumsum(word_weights) / word_weights.sum()])

    def active_time_to_wall(u: float) -> float:
        target = u * total_active
        acc = 0.0
        for a, b in islands:
            span = b - a
            if acc + span >= target - 1e-9:
                return a + (target - acc)
            acc += span
        return islands[-1][1]

    out = []
    for k, w in enumerate(script_words):
        s = active_time_to_wall(cum[k])
        e = active_time_to_wall(cum[k + 1])
        if e <= s + 0.04:
            e = min(dur, s + 0.04)
        out.append({"w": w, "s": round(s, 3), "e": round(e, 3)})
    return out


def snap_words_to_30fps(words: list[dict], dur: float) -> list[dict]:
    snapped = []
    prev_f1 = 0
    total_f = max(1, int(math.ceil(dur * FPS)))
    for i, w in enumerate(words):
        f0 = max(prev_f1 if i > 0 else 0, int(round(float(w["s"]) * FPS)))
        f1 = max(f0 + 1, int(round(float(w["e"]) * FPS)))
        if i == 0 and f0 <= 3:
            f0 = 0  # Frame-0 lock if voice enters immediately
        f1 = min(total_f, f1)
        f0 = min(f0, max(0, f1 - 1))
        snapped.append({
            "w": w["w"],
            "s": round(f0 / FPS, 3),
            "e": round(f1 / FPS, 3),
            "f0": f0,
            "f1": f1,
        })
        prev_f1 = f1
    return snapped


def format_srt_tc(sec: float) -> str:
    ms = int(round(sec * 1000))
    h, rem = divmod(ms, 3600000)
    m, rem = divmod(rem, 60000)
    s, ms = divmod(rem, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def build_srt(words: list[dict], max_words: int = 3, max_chars: int = 18) -> str:
    cues = []
    buf: list[dict] = []

    def flush(next_s: float | None = None) -> None:
        if not buf:
            return
        s = float(buf[0]["s"])
        e = float(buf[-1]["e"])
        if next_s is not None and next_s > e and (next_s - e) <= 0.14:
            e = next_s
        cues.append((s, e, " ".join(x["w"] for x in buf)))
        buf.clear()

    for i, w in enumerate(words):
        next_s = float(words[i + 1]["s"]) if i + 1 < len(words) else None
        cand_len = sum(len(x["w"]) + 1 for x in buf) + len(w["w"])
        if buf and (len(buf) >= max_words or cand_len > max_chars):
            flush(float(w["s"]))
        buf.append(w)
        if re.search(r"[.!?।]$", w["w"]):
            flush(next_s)
    flush(None)

    lines = []
    for idx, (s, e, txt) in enumerate(cues, 1):
        lines.append(f"{idx}\n{format_srt_tc(s)} --> {format_srt_tc(e)}\n{txt}\n")
    return "\n".join(lines)


def build_shots_json(words: list[dict], dur: float, wav_path: Path, srt_path: Path, words_path: Path, twist_phrase: str | None) -> dict:
    total_f = int(math.ceil(dur * FPS))
    # Find sentence ends & pauses
    pauses = []
    for i in range(len(words) - 1):
        gap = float(words[i + 1]["s"]) - float(words[i]["e"])
        is_sent = bool(re.search(r"[.!?।]$", words[i]["w"]))
        if gap >= 0.12 or is_sent:
            pauses.append((int(words[i]["f1"]), int(words[i + 1]["f0"]), gap, i))

    def snap_near(target_frac: float) -> int:
        tf = int(round(target_frac * total_f))
        if not pauses:
            return tf
        best = min(pauses, key=lambda p: abs(p[1] - tf) - (25 if p[2] >= 0.14 else 0))
        return best[1] if abs(best[1] - tf) <= int(0.10 * total_f) else tf

    twist_f = None
    pre_silence = None
    if twist_phrase:
        needle = re.sub(r"[^\w\u0980-\u09FF\u0900-\u097F]+", "", twist_phrase.lower())
        for i, w in enumerate(words):
            if needle and needle in re.sub(r"[^\w\u0980-\u09FF\u0900-\u097F]+", "", w["w"].lower()):
                twist_f = int(w["f0"])
                s_sil = max(0.0, float(words[i - 1]["e"]) if i > 0 else float(w["s"]) - 0.2)
                e_sil = float(w["s"])
                if (e_sil - s_sil) < 0.18:
                    s_sil = max(0.0, e_sil - 0.20)
                pre_silence = [round(s_sil, 3), round(e_sil, 3)]
                break

    if twist_f is None:
        twist_f = snap_near(0.85)
        twist_f = max(int(0.55 * total_f), min(total_f - max(10, total_f // 15), twist_f))
        e_sil = twist_f / FPS
        pre_silence = [round(max(0.0, e_sil - 0.20), 3), round(e_sil, 3)]

    # Partition [0 .. twist_f] strictly monotonically (scales smoothly for any short length)
    min_seg = max(6, min(45, twist_f // 12))
    targets = [0.085, 0.22, 0.54, 0.70, 0.85]  # ratios of total_f before twist_f
    cuts = [0]
    for idx_t, tf_ratio in enumerate(targets):
        prev = cuts[-1]
        rem = len(targets) - idx_t
        lo = prev + min_seg
        hi = twist_f - rem * min_seg
        if hi <= lo:
            cuts.append(min(twist_f - rem, prev + max(1, (twist_f - prev) // (rem + 1))))
            continue
        raw_t = min(hi, max(lo, int(round(tf_ratio * total_f))))
        # Snap to pause inside [lo, hi] if close to raw_t
        cands = [p[1] for p in pauses if lo <= p[1] <= hi and abs(p[1] - raw_t) <= max(12, total_f // 12)]
        snapped = min(cands, key=lambda x: abs(x - raw_t)) if cands else raw_t
        cuts.append(snapped)
    b1 = cuts[1]
    cuts.extend([twist_f, total_f])

    beats = [
        ("hook", "day", "Frame-0 in-media-res hold -> ease-out burst reveal"),
        ("setting", "day", "Wide geographic push/pull establishing stakes"),
        ("escalation", "dusk", "Stepping tension holds + rhythmic comic acting"),
        ("mystery", "night", "Cool night abyss + warm practical light pools"),
        ("explanation", "cutaway", "Clean explanatory palette flip + everyday analogy prop"),
        ("pre_twist_payoff", "storm", "Slow push-in holding tension before silent dip"),
        ("twist_finale", "golden_climax", "Twist impact drop + radiant payoff holding last frame"),
    ]
    shots = []
    xfades = []
    for idx in range(len(beats)):
        a, b = cuts[idx], cuts[idx + 1]
        if b <= a:
            continue
        name, light, hint = beats[idx]
        shots.append({"id": len(shots) + 1, "beat": name, "a": a, "b": b, "light": light, "camHint": hint})
        if idx > 0 and name != "twist_finale" and (b - a) >= 8:
            xa, xb = max(0, a - 3), min(total_f, a + 3)
            if xb > xa:
                xfades.append([xa, xb])

    return {
        "fps": FPS,
        "durationS": round(dur, 3),
        "totalFrames": total_f,
        "hookEndFrame": b1,
        "preTwistSilence": pre_silence,
        "twistDropFrame": twist_f,
        "voiceWav": str(wav_path),
        "wordsFile": str(words_path),
        "srtFile": str(srt_path),
        "shots": shots,
        "xfade": xfades,
        "planned": [[twist_f, min(total_f, twist_f + 8)]],
    }


def main() -> None:
    ap = argparse.ArgumentParser(description="Align script & voice.mp3 at 30fps without altering voiceover.")
    ap.add_argument("--voice", required=True, help="Input voice.mp3 or voice.wav")
    ap.add_argument("--script", required=True, help="Path to plain-text TTS script file")
    ap.add_argument("--outdir", required=True, help="Output directory (e.g. out/<slug>)")
    ap.add_argument("--provider", choices=["auto", "groq", "gemini", "local"], default="auto")
    ap.add_argument("--lang", default=None, help="ISO language hint for Groq Whisper (bn, en, hi)")
    ap.add_argument("--twist-word", default=None, help="Exact spoken word where the twist music drop hits")
    args = ap.parse_args()

    load_env_candidates()
    src = Path(args.voice).expanduser().resolve()
    outdir = Path(args.outdir).expanduser().resolve()
    outdir.mkdir(parents=True, exist_ok=True)
    script_text = Path(args.script).expanduser().read_text(encoding="utf-8")
    script_words = split_script_words(script_text)

    wav_out = outdir / "voice_48k.wav"
    dur, pcm = decode_voice_lossless(src, wav_out)
    print(f"Decoded unaltered {src.name} -> {wav_out} ({dur:.3f}s, {int(math.ceil(dur*FPS))}f @ 30fps)")

    provider = args.provider
    if provider == "auto":
        if os.environ.get("GROQ_API_KEY"):
            provider = "groq"
        elif os.environ.get("GEMINI_API_KEY"):
            provider = "gemini"
        else:
            provider = "local"

    words_raw = None
    if provider == "groq":
        try:
            print("Aligning words via Groq Whisper...")
            words_raw = align_with_groq(src, script_words, args.lang)
        except (HTTPError, URLError, KeyError, json.JSONDecodeError) as e:
            print(f"Groq alignment failed ({e}); falling back...")
            provider = "gemini" if os.environ.get("GEMINI_API_KEY") else "local"

    if provider == "gemini" and words_raw is None:
        try:
            print("Aligning words via Gemini audio multimodal...")
            words_raw = align_with_gemini(src, script_words, dur)
        except (HTTPError, URLError, KeyError, json.JSONDecodeError) as e:
            print(f"Gemini alignment failed ({e}); falling back to local energy alignment...")
            provider = "local"

    if words_raw is None:
        print("Aligning words locally via 300-3500 Hz speech/pause detection...")
        words_raw = align_local_energy(pcm, dur, script_words)

    words_30 = snap_words_to_30fps(words_raw, dur)
    words_path = outdir / "words.json"
    srt_path = outdir / "captions.srt"
    shots_path = outdir / "shots.json"

    words_path.write_text(json.dumps(words_30, ensure_ascii=False, indent=2), encoding="utf-8")
    srt_path.write_text(build_srt(words_30), encoding="utf-8")
    shots = build_shots_json(words_30, dur, wav_out, srt_path, words_path, args.twist_word)
    shots_path.write_text(json.dumps(shots, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"Provider used: {provider}")
    print(f"Wrote {words_path} ({len(words_30)} words), {srt_path}, {shots_path} ({len(shots['shots'])} beats, twist@f{shots['twistDropFrame']})")


if __name__ == "__main__":
    main()
