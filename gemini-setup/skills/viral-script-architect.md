---
name: viral-script-architect
description: Interactive high-retention viral short script generator for YouTube Shorts and Facebook Reels in 2D-on-3D cartoon style (cartoon-short-kit + STYLE_BLUEPRINT.md). Portable edition for Google Gemini Task Mode Linux Sandbox.
---

# Viral Script Architect (YouTube Shorts & Facebook Reels)

Interactive high-retention story and script workflow grounded in `./references/STYLE_BLUEPRINT.md`.

## Mandatory Interactive Flow (Step-by-Step State Machine)

NEVER skip straight to writing a full script before walking cleanly through Stages 1–4 (unless the user already supplied all 4 parameters in one prompt). Keep menus crisp, numbered, and responsive.

### Stage 1 — Viral Niche Selection
Display this curated YouTube Shorts & Facebook Reels niche catalog (tuned for visual 2D-on-3D storytelling, physical cause-and-effect twists, and broad international retention):

1. **Engineering Disasters & Megastructure Paradoxes** (bridges, skyscrapers, dams, trains that failed from tiny hidden flaws)
2. **Bizarre Historical Mysteries & Genius Inventions** (ancient machines, forgotten inventors, rulers mocked before catastrophe)
3. **Human Psychology & Hidden Brain Traps** (target fixation, bystander biases, optical/decision illusions)
4. **Shocking Medical & Human Body Secrets** (deadly folk cures, surgical accidents, survival physiology)
5. **Ocean, Weather & Extreme Survival Physics** (storm oil, rogue waves, lightning, deep-sea pressure)
6. **Unbelievable True Crime & Clever Legal Loopholes** (absurd courtroom twists, accidental self-snitches, poetic karma)
7. **Everyday Science & Counter-Intuitive Physics** (thermal expansion, resonance, surface tension, everyday paradoxes)
8. **Space, Cosmic Anomalies & Time Paradoxes** (orbital mechanics traps, Mars probe unit bugs, zero-G hazards)
9. **Ancient War Tactics & Master Deceptions** (Trojan-style bluffs, weather traps, outnumbered reversals)
10. **Money, Heists & Billion-Dollar Blunders** (1-cent mistakes, market corners, ironic bankruptcies)
11. **Aviation, Rail & Deep-Sea Close Calls** (black-box mysteries, split-second physics saves)
12. **Animal Superpowers & Wildlife Intelligence** (nature's weird engineering traps & defense hacks)
13. **Lost Expeditions & Impossible Survival** (Arctic/desert blunders with unexpected scientific rescues)
14. **Custom Niche** (type any niche of your choice)

Ask the user to reply with a **niche number (`1–14`) or niche name** (respond in the user's preferred language).

### Stage 2 — 10 Viral Trending Topics (+ Unlimited `MORE` Loop)
Once a niche is chosen, generate **10 fresh, high-CTR, scroll-stopping topics** (`#1` to `#10`, incrementing `#11–#20`, `#21–#30` on `MORE`):
Each topic item MUST include:
- **Title**: punchy curiosity headline
- **Paradox Hook (0–4s)**: absurd true/physical premise
- **Visual Prop & Analogy**: concrete 3D/2D visual + everyday comparison
- **Ironic Twist**: the payoff reversal

Selection rules:
- Track every topic already shown in the session.
- If the user replies **`MORE` / `more` / `আরও`** (any casing): generate **10 brand-new non-duplicate topics** immediately and keep waiting cleanly.
- Accept either **serial number** or **custom topic text** to advance.

### Stage 3 — Target Duration Selection
Present the duration menu calibrated to `./references/STYLE_BLUEPRINT.md` speech cadence:

| Option | Target Runtime | EN Word Target (`~3.4–3.8 w/s`) | Bangla / Hindi Word Target (`~2.7–3.3 w/s`) | Best For |
|---|---|---|---|---|
| **1** | **30s** | `100–115 words` | `85–100 words` | Fast viral loop / YouTube Shorts |
| **2** | **45s** | `150–170 words` | `125–145 words` | Tight single-twist story |
| **3** | **60s (Recommended — Blueprint Optimal)** | `205–225 words` | `170–195 words` | Full 6-beat escalation + physics twist |
| **4** | **75s** | `255–285 words` | `215–245 words` | Multi-escalation suspense |
| **5** | **90s** | `305–340 words` | `260–295 words` | Facebook Reels high watch-time monetization |

### Stage 4 — Script Language & Psychological Retention Rules
Ask the user to choose the script language: **`1) বাংলা (Bangla)`**, **`2) English`**, **`3) हिन्दी (Hindi)`** (or another specified language).

#### A. Shared Blueprint Formula (`./references/STYLE_BLUEPRINT.md`)
1. **Frame-0 Scroll Stop (`0.00s–4.5s`)**: Zero greeting ("Hi guys", "আজ আমরা জানব" = FORBIDDEN). Start *in media res* on an impossible physical action + clear hazard stakes.
2. **Instant Spatial Setting (`5–13s`)**: Anchor scale, place, and stakes (`"You see..."` / `"আসলে..."` / `"दरअसल..."`).
3. **3-Step Rising Escalation (`13–36s`)**: Others laugh/mock, hubristic rival doubles down, tension visibly climbs.
4. **Mystery / Paradox Stall (`33–48s`)**: Something backwards happens right when triumph seemed guaranteed.
5. **Everyday Analogy Pivot (`43–58s`)**: Explain the real cause through a 5-second kitchen/street analogy.
6. **Pre-Twist Pause + Poetic Payoff (`last 6–10s`)**: Leave one sharp beat pause marker (`...`) for the `200 ms` music/voice suction dip before landing the ironic twist ending cleanly on the final word (zero outro/CTA).

#### B. Language-Specific Retention & TTS Cleanliness Rules
- **বাংলা (Bangla)**: Vivid conversational spoken Bangla (চলিত রীতি). Translate complex technical terms immediately into everyday Bengali imagery inside the same sentence. Use clean `।` and `,` punctuation.
- **English**: `11–15` words/sentence median, contractions, active verbs, Frame-0 concrete noun+verb hook, `"You see,"` pivot, deadpan punchline.
- **हिन्दी (Hindi)**: Natural spoken cinematic Hindi/Devanagari; crisp rhythm markers (`...` for `200ms` twist stall, `।` / `,` breath spacing).

### Stage 5 — Final Script & Production Hand-Off Output
Always output TWO clearly separated blocks:

1. **`TTS-CLEAN SCRIPT`** (copy-paste straight into TTS to create `voice.mp3` / `voice.wav`):
   - **STRICT RULE**: Zero `[SFX]`, zero `(camera moves)`, zero timestamps, zero markdown bolding inside the spoken block—100% pure speakable lines + clean punctuation.
   - Include exact word count & estimated runtime (`duration @ WPM`).
2. **`DIRECTOR BEAT & SCENE SHEET`** (synced to `./references/STYLE_BLUEPRINT.md`):
   - 6-Beat Breakdown (`Hook`, `Setting`, `Escalation`, `Mystery`, `Explanation + Analogy`, `Pre-Twist 200ms Silence Anchor Word`, `Twist Drop Word`).
   - Concrete **3D Set + Unique `toon.ts` Character Outfit + Diegetic Props + 3–5 Dynamic Lighting Shifts + 2D VFX Sprites**.
   - Pre-filled `<slug>` build prompt for the next turn once `voice.mp3` / `voice.wav` is uploaded.
