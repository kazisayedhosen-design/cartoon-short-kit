import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

export type TimedWord = {
  w: string;
  s: number;
  e: number;
  f0?: number;
  f1?: number;
};

export type CaptionCue = {
  text: string;
  f0: number;
  f1: number;
};

/** Parse standard SubRip (.srt) text into 30fps-snapped CaptionCue intervals. */
export function parseSrt(srt: string, fps = 30): CaptionCue[] {
  const blocks = srt.trim().split(/\r?\n\r?\n+/);
  const toSec = (tc: string): number => {
    const m = tc.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    if (!m) return 0;
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
  };
  const cues: CaptionCue[] = [];
  for (const b of blocks) {
    const lines = b.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    const tcIdx = lines[1].includes("-->") ? 1 : 0;
    const parts = lines[tcIdx]?.split("-->");
    if (!parts || parts.length !== 2) continue;
    const s = toSec(parts[0]);
    const e = toSec(parts[1]);
    const text = lines.slice(tcIdx + 1).join(" ").trim();
    if (!text) continue;
    cues.push({
      text,
      f0: Math.max(0, Math.round(s * fps)),
      f1: Math.max(Math.round(s * fps) + 1, Math.round(e * fps)),
    });
  }
  return cues;
}

/** Group word-level timings into tight 1-3 word reference-style pop-on chunks with 0 inter-word dead gaps. */
export function groupCaptionWords(words: TimedWord[], fps = 30, maxWords = 3, maxChars = 18): CaptionCue[] {
  if (!words.length) return [];
  const cues: CaptionCue[] = [];
  let buf: TimedWord[] = [];

  const flush = (nextStartFrame?: number) => {
    if (!buf.length) return;
    const f0 = buf[0].f0 ?? Math.round(buf[0].s * fps);
    let f1 = buf[buf.length - 1].f1 ?? Math.max(f0 + 1, Math.round(buf[buf.length - 1].e * fps));
    // Bridge micro-gaps <= 4 frames (133ms) like Ref-1/2/3/5 continuous captions
    if (nextStartFrame !== undefined && nextStartFrame > f1 && nextStartFrame - f1 <= 4) {
      f1 = nextStartFrame;
    }
    cues.push({ text: buf.map((x) => x.w).join(" "), f0, f1 });
    buf = [];
  };

  for (let i = 0; i < words.length; i++) {
    const cur = words[i];
    const next = words[i + 1];
    const nextStart = next ? (next.f0 ?? Math.round(next.s * fps)) : undefined;
    const candidateLen = buf.map((x) => x.w).join(" ").length + (buf.length ? 1 : 0) + cur.w.length;
    if (buf.length && (buf.length >= maxWords || candidateLen > maxChars)) {
      const curStart = cur.f0 ?? Math.round(cur.s * fps);
      flush(curStart);
    }
    buf.push(cur);
    if (/[.!?।]$/.test(cur.w)) {
      flush(nextStart);
    }
  }
  flush();
  return cues;
}

export type CaptionsProps = {
  words?: TimedWord[];
  srt?: string;
  cues?: CaptionCue[];
  /** Vertical center in percent matching STYLE_BLUEPRINT (~67-72% frame height). Default 69%. */
  topPct?: number;
  fontSizePx?: number;
  fontFamily?: string;
};

/**
 * STYLE_BLUEPRINT.md compliant lower-third pop-on captions:
 * Centered 1-3 word chunks, bold white fill, outer black outline via paintOrder: "stroke fill"
 * (preserves crisp Bangla/Hindi/English glyphs), and subtle 2-frame entry pop.
 */
export const Captions: React.FC<CaptionsProps> = ({
  words,
  srt,
  cues: explicitCues,
  topPct = 69,
  fontSizePx = 72,
  fontFamily = '"Hind Siliguri", "Noto Sans Bengali", "Noto Sans Devanagari", "Inter", system-ui, -apple-system, sans-serif',
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cues = useMemo(() => {
    if (explicitCues) return explicitCues;
    if (srt) return parseSrt(srt, fps);
    if (words) return groupCaptionWords(words, fps);
    return [];
  }, [explicitCues, srt, words, fps]);

  const active = cues.find((c) => frame >= c.f0 && frame < c.f1);
  if (!active) return null;

  const age = frame - active.f0;
  const popScale = interpolate(age, [0, 2], [0.92, 1.0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        justifyContent: "flex-start",
        alignItems: "center",
      }}
    >
      <div
        data-captions="1"
        style={{
          position: "absolute",
          top: `${topPct}%`,
          left: "6%",
          right: "6%",
          transform: `translateY(-50%) scale(${popScale.toFixed(4)})`,
          textAlign: "center",
          fontFamily,
          fontWeight: 800,
          fontSize: fontSizePx,
          lineHeight: 1.15,
          color: "#FFFFFF",
          WebkitTextStroke: `${Math.max(8, Math.round(fontSizePx * 0.16))}px #050507`,
          paintOrder: "stroke fill",
          textShadow: "0 4px 10px rgba(0, 0, 0, 0.78)",
          userSelect: "none",
          letterSpacing: "-0.01em",
        }}
      >
        {active.text}
      </div>
    </AbsoluteFill>
  );
};
