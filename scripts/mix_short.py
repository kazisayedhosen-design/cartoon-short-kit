#!/usr/bin/env python3
"""Generalized short-film synthesizer, -6.0 dB music/SFX mixer, pre-twist silent drop, and MP4 muxer.

Reuses audio/dsp.py (ITU-R BS.1770-4 loudness + filters + WAV I/O) and audio/sfx_gen.py without altering
the caller's voiceover recording. Reads out/<slug>/shots.json + voice_48k.wav + words.json.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage, signal

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "audio"))

import dsp as D  # noqa: E402
import sfx_gen as SG  # noqa: E402


def limiter(x: np.ndarray, ceil_db: float = -1.5, look: float = 0.003, rel: float = 0.08) -> tuple[np.ndarray, np.ndarray]:
    """4x-oversampled look-ahead true-peak limiter matching audio/mix.py."""
    c = D.dbg(ceil_db)
    n = x.shape[1]
    up = np.abs(signal.resample_poly(x, 4, 1, axis=-1)).max(0)
    pk = np.pad(up, (0, max(0, 4 * n - len(up))))[: 4 * n].reshape(n, 4).max(1)
    gr = np.minimum(1.0, c / np.maximum(pk, 1e-12))
    la = max(1, D.ns(look))
    g1 = ndimage.minimum_filter1d(gr, 2 * la + 1, mode="nearest")
    g2 = g1.copy()
    idx = np.flatnonzero(g1 < 1.0)
    if len(idx):
        kr = 1.0 - np.exp(-1.0 / (rel * D.SR))
        gap = D.ns(rel * 8)
        brk = np.flatnonzero(np.diff(idx) > gap)
        starts = np.concatenate([[idx[0]], idx[brk + 1]])
        ends = np.concatenate([idx[brk], [idx[-1]]])
        for a, b_ in zip(starts, ends):
            e = min(n, b_ + gap)
            seg = g1[a:e]
            out = np.empty(len(seg))
            g = 1.0
            for k in range(len(seg)):
                g = min(seg[k], g + (1.0 - g) * kr)
                out[k] = g
            g2[a:e] = out
    g3 = np.minimum(1.0, ndimage.uniform_filter1d(g2, 2 * la + 1, mode="nearest"))
    return x * g3[None, :], g3


def synthesize_story_score(shots_meta: dict, bpm: float = 84.0) -> np.ndarray:
    """Synthesize beat-reactive rhythmic score (escalation climb, explanation thin-out, pre-twist pause, twist drop)."""
    dur = float(shots_meta["durationS"])
    n = D.ns(dur)
    buf = np.zeros((2, n), dtype=np.float64)
    step = 60.0 / bpm / 2.0  # eighth-note grid
    pre_a, pre_b = shots_meta.get("preTwistSilence") or [dur * 0.84, dur * 0.85]
    twist_t = float(shots_meta.get("twistDropFrame", int(dur * 30 * 0.85))) / 30.0

    # Chords: minor tension -> mysterious suspension -> payoff lift (MIDI roots)
    roots = [45, 45, 48, 43]  # Am, Am, C, G
    r = D.rng(2026)

    def note_hz(m: float) -> float:
        return 440.0 * (2.0 ** ((m - 69.0) / 12.0))

    # Map each eighth note to story intensity
    shots = shots_meta.get("shots", [])
    def beat_at(t: float) -> str:
        for s in shots:
            if s["a"] / 30.0 <= t < s["b"] / 30.0:
                return str(s.get("beat", "escalation"))
        return "escalation"

    k = 0
    while True:
        t = k * step
        if t >= dur - 0.05:
            break
        # Pre-twist silence dip: hard mute new music attacks inside [pre_a - 0.08, pre_b]
        if (pre_a - 0.08) <= t < pre_b:
            k += 1
            continue
        bname = beat_at(t)
        bar_idx = (k // 8) % len(roots)
        root = roots[bar_idx]
        if bname in ("explanation",):
            root += 5  # harmonic lift during explanation/analogy

        # Sub kick on quarter notes (skip thin explanation bed)
        if k % 2 == 0 and bname not in ("explanation",):
            f0 = note_hz(root) * (1.0 if t < twist_t else 1.0)
            kd = 0.28 if t < twist_t else 0.42
            tk = D.tt(kd)
            pitch = f0 * (1.0 + 1.8 * np.exp(-tk / 0.025))
            kick = np.sin(D.phase(pitch)) * np.exp(-tk / (0.14 if t >= twist_t else 0.09))
            kick_gain = 0.25 if bname in ("hook", "escalation") else (0.32 if bname in ("mystery", "pre_twist_payoff") else 0.48)
            D.place(buf, D.pan(D.fades(kick * kick_gain, 0.002, 0.03), 0.0), t)

        # Mid marimba/pizzicato plucks for playful motion
        if (k % 2 == 1 or bname in ("hook", "explanation", "twist_finale")) and bname != "pre_twist_payoff":
            intervals = [12, 15, 19, 24]
            m = root + intervals[(k + bar_idx) % len(intervals)]
            pl = D.modal(0.24, [(note_hz(m), 0.7, 0.08), (note_hz(m) * 2.0, 0.25, 0.035)], r)
            D.place(buf, D.pan(D.fades(pl * 0.14, 0.002, 0.04), -0.35 if k % 2 else 0.35), t)

        # Sustained low pad swells
        if k % 8 == 0:
            pd = min(step * 8.0, dur - t)
            tp = D.tt(pd)
            fh = note_hz(root + 12)
            pad = (np.sin(D.TAU * fh * tp) + 0.45 * np.sin(D.TAU * fh * 1.5 * tp)) * 0.09
            pad = D.fades(pad, 0.08, 0.15)
            D.place(buf, D.pan(pad, 0.15 if bar_idx % 2 else -0.15), t)

        k += 1

    # Twist impact sub-drop boom at twist_t
    if 0.5 < twist_t < dur - 0.1:
        bd = min(1.3, dur - twist_t)
        tb = D.tt(bd)
        boom = np.sin(D.phase(95.0 * np.exp(-tb / 0.18) + 42.0)) * np.exp(-tb / 0.45) * 0.55
        boom += D.lp(D.colored(len(tb), r, 1.0), 320.0) * np.exp(-tb / 0.22) * 0.18
        D.place(buf, D.st(D.fades(boom, 0.002, 0.12)), twist_t)

    return buf


def synthesize_story_sfx(shots_meta: dict) -> np.ndarray:
    """Synthesize subtle transition whooshes at shot boundaries + impact accent at twist."""
    dur = float(shots_meta["durationS"])
    n = D.ns(dur)
    buf = np.zeros((2, n), dtype=np.float64)
    r = D.rng(909)
    twist_t = float(shots_meta.get("twistDropFrame", int(dur * 30 * 0.85))) / 30.0

    for a, b in shots_meta.get("xfade", []):
        tc = (a + b) * 0.5 / 30.0
        wd = 0.22
        tw = D.tt(wd)
        env = np.sin(np.pi * np.linspace(0, 1, len(tw))) ** 2
        w_snd = D.bp(D.colored(len(tw), r, 0.5), 250.0, 2200.0) * env * 0.14
        D.place(buf, D.pan(w_snd, 0.2), max(0.0, tc - wd * 0.5))

    # Crisp metallic/percussive sting right on twist drop
    if 0.5 < twist_t < dur - 0.1:
        impact = SG.clink(r, f0=1400.0, dur=0.18, bright=1.2) * 0.35
        D.place(buf, D.pan(impact, -0.15), twist_t)
        thud = D.modal(0.25, [(68.0, 1.0, 0.12), (125.0, 0.6, 0.06)], r) * 0.35
        D.place(buf, D.st(D.fades(thud, 0.001, 0.05)), twist_t)

    return buf


def speech_duck_curve(words: list[dict], dur: float, depth_db: float = -2.5) -> np.ndarray:
    """Smooth ducking envelope keyed directly to word timings."""
    n = D.ns(dur)
    ctrl = 1000
    nc = int(dur * ctrl) + 2
    va = np.zeros(nc)
    for w in words:
        s, e = float(w["s"]), float(w["e"])
        va[max(0, int((s - 0.06) * ctrl)) : min(nc, int((e + 0.10) * ctrl))] = 1.0
    ka = 1.0 - np.exp(-1.0 / (0.05 * ctrl))
    kr = 1.0 - np.exp(-1.0 / (0.35 * ctrl))
    env = np.zeros(nc)
    cur = 0.0
    for i in range(nc):
        t_val = va[i]
        cur += (t_val - cur) * (ka if t_val > cur else kr)
        env[i] = cur
    return np.interp(np.arange(n) / D.SR, np.arange(nc) / ctrl, depth_db * env)


def apply_pre_twist_silence_drop(bed: np.ndarray, shots_meta: dict, drop_db: float = -18.0) -> np.ndarray:
    """Enforce crisp ~200ms suction silence drop immediately before twistDropFrame."""
    pre = shots_meta.get("preTwistSilence")
    if not pre or len(pre) != 2:
        return bed
    n = bed.shape[1]
    curve = np.ones(n, dtype=np.float64)
    a, b = max(0, D.ns(float(pre[0]))), min(n, D.ns(float(pre[1])))
    if b > a + D.ns(0.04):
        att = min((b - a) // 3, D.ns(0.03))
        curve[a:b] = D.dbg(drop_db)
        if att > 0:
            curve[a : a + att] = np.linspace(1.0, D.dbg(drop_db), att)
            curve[b - att : b] = np.linspace(D.dbg(drop_db), 1.0, att)
    return bed * curve[None, :]


def load_or_decode_stem(path: str | None, n: int) -> np.ndarray | None:
    if not path:
        return None
    p = Path(path)
    if p.suffix.lower() != ".wav":
        tmp_w = p.with_suffix(".tmp48k.wav")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(p), "-ar", "48000", "-ac", "2", "-c:a", "pcm_s24le", str(tmp_w)], check=True)
        x, _ = D.read_wav(str(tmp_w))
        tmp_w.unlink(missing_ok=True)
    else:
        x, _ = D.read_wav(str(p))
    x = D.st(x)
    out = np.zeros((2, n), dtype=np.float64)
    out[:, : min(n, x.shape[1])] = x[:, :n]
    return out


def resolve_shot_file(raw: str, base_dir: Path) -> Path:
    """Resolve file referenced in shots.json across machines by falling back to sibling filename."""
    p = Path(raw)
    if p.exists():
        return p.resolve()
    sib = base_dir / p.name
    if sib.exists():
        return sib.resolve()
    return p


def main() -> None:
    ap = argparse.ArgumentParser(description="Synthesize/mix music + SFX at -6.0 dB under unaltered voiceover + twist silence drop.")
    ap.add_argument("--shots", required=True, help="Path to out/<slug>/shots.json")
    ap.add_argument("--voice", help="Override path to voice_48k.wav (defaults to shots.json voiceWav)")
    ap.add_argument("--music", default=None, help="Optional custom music track wav/mp3")
    ap.add_argument("--sfx", default=None, help="Optional custom SFX stem wav/mp3")
    ap.add_argument("--music-db", type=float, default=-6.0, help="Music+SFX bed dB relative to voiceover (default -6.0)")
    ap.add_argument("--lufs", type=float, default=-14.0, help="Target integrated LUFS (default -14.0 per STYLE_BLUEPRINT)")
    ap.add_argument("--bpm", type=float, default=84.0)
    ap.add_argument("--video", default=None, help="Optional silent rendered video mp4 to mux final audio into")
    ap.add_argument("--out-wav", default=None, help="Output mix wav path (defaults beside shots.json)")
    ap.add_argument("--out-mp4", default=None, help="Output muxed mp4 path (when --video is passed)")
    args = ap.parse_args()

    shots_path = Path(args.shots).resolve()
    shots_meta = json.loads(shots_path.read_text(encoding="utf-8"))
    dur = float(shots_meta["durationS"])
    n = D.ns(dur)

    v_path = Path(args.voice).resolve() if args.voice else resolve_shot_file(shots_meta["voiceWav"], shots_path.parent)
    v_raw, sr = D.read_wav(str(v_path))
    assert sr == D.SR, f"Expected 48kHz voice wav, got {sr}"
    v = np.zeros((2, n), dtype=np.float64)
    v_st = D.st(v_raw)
    v[:, : min(n, v_st.shape[1])] = v_st[:, :n]
    v_lufs = D.integrated(v)

    words = json.loads(resolve_shot_file(shots_meta["wordsFile"], shots_path.parent).read_text(encoding="utf-8"))

    m_raw = load_or_decode_stem(args.music, n)
    if m_raw is None:
        m_raw = synthesize_story_score(shots_meta, bpm=args.bpm)
    s_raw = load_or_decode_stem(args.sfx, n)
    if s_raw is None:
        s_raw = synthesize_story_sfx(shots_meta)

    # Combine music + sfx bed, duck mildly under active speech, apply -18 dB pre-twist silence drop, place at music-db below voice
    bed = m_raw + s_raw
    dk = speech_duck_curve(words, dur, depth_db=-2.0)
    bed = bed * D.dbg(dk)[None, :]
    bed = apply_pre_twist_silence_drop(bed, shots_meta, drop_db=-18.0)

    bed_lufs = D.integrated(bed)
    if np.isfinite(bed_lufs) and np.isfinite(v_lufs):
        target_bed_lufs = v_lufs + args.music_db
        bed = bed * D.dbg(target_bed_lufs - bed_lufs)

    # Master to target LUFS cleanly with look-ahead limiter
    raw_mix = v + bed
    raw_lufs = D.integrated(raw_mix)
    gain = (args.lufs - raw_lufs) if np.isfinite(raw_lufs) else 0.0
    for _ in range(5):
        y, _g = limiter(raw_mix * D.dbg(gain), ceil_db=-1.5)
        cur = D.integrated(y)
        if abs(cur - args.lufs) < 0.05:
            break
        gain += args.lufs - cur

    y = D.fades(y, 0.0, 0.03)
    out_wav = Path(args.out_wav) if args.out_wav else (shots_path.parent / "mix.wav")
    D.write_wav(str(out_wav), y, bits=24)
    print(f"Wrote {out_wav} | voice={v_lufs:.2f} LUFS | final={D.integrated(y):.2f} LUFS | LRA={D.lra(y):.2f} LU | TP={D.true_peak(y):.2f} dBTP | bed={args.music_db:+.1f} dB rel voice")

    if args.video:
        out_mp4 = Path(args.out_mp4) if args.out_mp4 else (shots_path.parent / "final.mp4")
        subprocess.run([
            "ffmpeg", "-v", "error", "-y",
            "-i", str(args.video), "-i", str(out_wav),
            "-map", "0:v:0", "-map", "1:a:0",
            "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest",
            str(out_mp4),
        ], check=True)
        print(f"Muxed final video -> {out_mp4}")


if __name__ == "__main__":
    main()
