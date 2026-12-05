# Cartoon 2D-on-3D Vertical Short — Reusable Style Blueprint (`STYLE_BLUEPRINT.md`)

> **Root Source of Truth**: This blueprint and the linked `@references` corpus (`/sdcard/references/`, symlinked inside `references/`) MUST be treated as the authoritative visual, camera, lighting, acting, pacing, and audio specification for all future renders in `cartoon-short-kit`.

---

## Corpus Audit Provenance (True 30 fps Frame-by-Frame Inspection)

Extracted via Watch + REA Video + Shot Director forensic methodology at native **30.0 fps** (zero 1 fps subsampling) across all **7,620 frames** (`129` complete 2-second 10x6 contact sheets + native `576x1024` keyframes + 30 Hz pixel/flow/FFT/audio analysis):

| Ref | Subject | Resolution / FPS | Video Frames (`N/30s`) | Audio `ebur128` (`I` / `LRA` / `TP`) | Spoken Words (`Rate`) | Source Link |
|---|---|---|---|---|---|---|
| **Ref-1** | Zhang Heng 8-Dragon Seismoscope | `576x1024`, `30.0` | `1,945f` (`64.833s`) | `-14.1 LUFS` / `2.1 LU` / `-2.2 dBTP` | `218w` (`3.36 w/s`) | [Ref-1.mp4](file:///sdcard/references/Ref-1.mp4) |
| **Ref-2** | 39ft Railroad Thermal Expansion Race | `576x1024`, `30.0` | `1,955f` (`65.167s`) | `-14.1 LUFS` / `3.2 LU` / `-2.2 dBTP` | `218w` (`3.35 w/s`) | [Ref-2.mp4](file:///sdcard/references/Ref-2.mp4) |
| **Ref-3** | Lone Highway Tree / Target Fixation | `576x1024`, `30.0` | `1,783f` (`59.433s`) | `-14.0 LUFS` / `2.5 LU` / `-2.1 dBTP` | `217w` (`3.65 w/s`) | [Ref-3.mp4](file:///sdcard/references/Ref-3.mp4) |
| **Ref-5** | Gravy Boat Storm Oil vs Pirates | `576x1024`, `30.0` | `1,937f` (`64.567s`) | `-14.0 LUFS` / `2.4 LU` / `-2.1 dBTP` | `245w` (`3.80 w/s`) | [Ref-5.mp4](file:///sdcard/references/Ref-5.mp4) |

> Master export standard for our studio (`video-quality-over-speed.md` + `cartoon-short-kit`): **`1080x1920` @ `30.0 fps`** (or `1440x2560` `--scale 1.3333` when 2K upscale is desired), full Three.js `InkPass` + thin-lens `LensBlur` + `BloomEffect`, H.264 `-preset slow -crf 17` (never degrade render passes or frame rate).

---

## 1. 3D World Geometry, Cel-Shading, Ink Outlines & 2D Character Rules

### 1.1 3D World Architecture, Terrain & Surface Texturing
- **Clean Stylized Polyhedral Geometry**: Use solid mid/low-poly 3D sets built from articulated modular parts—masonry arch voussoirs, crenellations, balustrades (`Ref-1`), striated cliff faces and bevelled timber rail ties with pebble ballast (`Ref-2`), crowned asphalt planes with road markings and surface crack decals (`Ref-3`), and cambered planked ship hulls with brass portholes, masts, shrouds, and spoked helm (`Ref-5`).
- **Painted Structural Seams Inside Textures**: Never leave large surfaces as flat plastic colors. Bake painted joints directly into surface maps:
  - Stone blocks & castle bricks (`Ref-1 f0846`), red/brown ship strakes & deck planks (`Ref-5 f0025–f0059`, `f1375`), tiled concourse floors (`Ref-2 f0940+`), striated sedimentary canyon strata (`Ref-2 f0000`, `f0850` wood ceiling slats).
- **2D Cutout Foliage & Atmospheric Props in 3D Space**: Pair 3D terrain with dense foreground 2D alpha-cutout grass blades, wildflowers, distant cacti (`Ref-2 f0000`), sea stacks, and puff-clump tree canopies (`Ref-3 f0025–f0059`).
- **Diegetic Hero Mechanism Upgrades**: Important narrative physics objects receive richer metallic/glass material contrast (faceted specular gold dragons in `Ref-1 f0028`, reflective liquid/copper sheen in `Ref-5 f0000–f0035`, glowing steel rails encoding thermal expansion in `Ref-2 f1156–f1319` & `f1677–f1735`, cutaway strata/mechanism vaults in `Ref-1 f1463–f1664` & `f1853–f1944`).

### 1.2 Cel-Shading & Non-Black Shadow Tinting
- **Two-Tone Stylized Shading (Never Muddy Black Shadows)**:
  - Measured across `Ref-1/2/3/5`: median Rec.709 luminance sits at **`0.398–0.444`**, shadow black floor **`p2 = 0.076–0.135`**, highlight ceiling **`p98 = 0.866–0.965`**, luminance spread **`std = 0.167–0.240`**.
  - Shadows always carry **chromatic color lift**: cool **slate-indigo / violet-blue** on daylight and stone scenes (`Ref-1`, `Ref-2`, `Ref-3`, `Ref-5`), **warm plum / burgundy** in red canyons and sunset sequences (`Ref-2 f0000`, `Ref-1 f0895`).
- **Studio Mapping (`shade.ts` + `lights.ts`)**: Keep `twoTone()` soft terminator (`uTerm` `0.07–0.20`), directional sun visibility `sunVis`, non-zero cool shadow lift (`uShadeLift`), and specular highlights masked by shadow (`copper pots`, `water ripples`, `brass portholes`, `steel rails`, `wet night asphalt`).

### 1.3 Distance-Scaled Ink Outlines (`world` vs `NOINK`)
- **Crisp Selective Inking**: Measured near-black dark-pixel ink fraction spans **`0.11%–1.48%`** of frame area (`Ref-1 0.0011`, `Ref-2 0.0013`, `Ref-5 0.0082`, `Ref-3 0.0148`).
- **World Geometry Outlines (`InkPass` Layer 0)**:
  - Apply crisp dark-charcoal/near-black (`#030303` / deep plum-brown) silhouettes and internal structural crease lines (**~`1.5–3.0 px` at `576p` = ~`3.0–5.5 px` at `1080p`**) on foreground props, railings, masonry edges, door/window trims, ships, vehicles, and furniture.
  - **Mandatory Distance Attenuation & Exclusion**: Thin and fade world outlines progressively across distance and **drop outlines entirely on distant mountain horizons, wide terrain backdrops, sky domes, clouds, atmospheric fog planes, rain/particle cards, and 2D character sprites** (so background clutter never aliases into black noise and 2D cards never get rectangular box outlines).
- **Studio Mapping (`ink.ts`)**: Keep 2D character billboards, clouds, FX cards, and sky on `NOINK` (`layer 3`); run `InkPass` **before** `LensBlur` so foreground/background outlines defocus naturally with scene depth.

### 1.4 2D Character Construction & Scene Integration Rules
- **Canonical Proportions (`~2.2–2.5 heads tall`)**:
  - **Head**: Oversized clean white/light-cream (`#FFFFFF`–`#FFF5EC`) circle or subtle superellipse/oval, framed with uniform bold dark charcoal/plum-black ink contours (**~2–3 px at MCU @ `576p`**, **~4–6 px @ `1080p`**).
  - **Facial Rig**: Minimalist high-readability features—oval dark ink pupils/eyes (or half-lidded baseline / white-sclera wide eyes with tiny pinprick pupils in close-up reactions), clean single-arc brow ridges, expressive simple mouth lines (`-`, `o`, jagged shout, toothed grin).
  - **Torso & Limbs**: Tapered cone/pill body with costume seams (`X` lapels, vest buttons, aprons, belts, hats/caps/crowns with ink creases) paired with **thin single-stroke black/dark-brown stick arms and legs** ending in small rounded dot/pill hands and shoes.
- **Lit 2D Billboards (NEVER Flat Unlit Stickers)**:
  - Characters must receive directional scene tint, rim lighting, and soft cheek-side gradient shading matching the shot's key light (`Ref-1 f0846` warm key / cool shadow cheek; `Ref-1 f1380` cool night blue tint + orange gate/lantern bounce; `Ref-3 f1589–f1637` warm marquee face glow + cab vignette; `Ref-5 f1375` warm galley amber fill).
  - Characters always **billboard smoothly toward the active camera** during 3D orbits (`Ref-2 f0054–f0083`, `Ref-5 f0610–f0628`) without tilting weirdly into the ground plane.
- **Grounded Contact Shadows**: Every standing character and prop **must cast a soft dark grounded contact blob or directional shadow** onto the 3D ground plane directly beneath its feet/base (`Ref-2 f0940+`, `Ref-3 f0000`, `Ref-5 f0185`, `Ref-1 f0846`).

---

## 2. Camera Moves, Shot Pacing, Easing Curves & Depth of Field

### 2.1 Continuous Choreographed Motion Over Hard Cutting
- **Two Editing Dialects Observed**:
  1. **Zero/Near-Zero Hard Cut Mode (`Ref-1`, `Ref-2`, `Ref-5`)**:
     - `Ref-2`: **0 hard cuts**, `11` short crossfades (`4–7 frames` / `0.13s–0.23s`).
     - `Ref-5`: **0 hard cuts**, `13` crossfades (`4–8 frames` / `0.13s–0.27s`, including portal/bowl match dissolves).
     - `Ref-1`: **1 hard cut** (`f0092`), `18` tight crossfades (`2–6 frames` / `0.07s–0.20s`).
  2. **Rapid Comic/POV Intercut Mode (`Ref-3`)**:
     - Uses **~12 hard cuts** across high-pace vehicular/POV chases + **`3–4f` crossfades** early (`f0283, f0363, f0516, f0658`) + **diegetic wipe transitions** (pupil-iris zoom wipe `f1300–f1306`; windshield wiper geometry-swap `f1742–f1744`).
- **Strobe / White Flash Usage**: Almost zero across `@references` (only `1` brief lightning sky flash peak at `Ref-5 f1219` and lightning bolts in `Ref-3 f0927, f0947` + axe impact flash `f0953`). Do **not** overuse post-hook white flashes unless matching a literal lightning/impact beat.

### 2.2 Shot Hold vs Move Rhythm (`50–70%` Readable Stability)
Across all 4 videos (`7,620` frames measured):
- **Static Holds (`<1.2 px/fr`) + Gentle Creeping Drift (`1.2–6.0 px/fr`)** account for **`49.9%–69.6%`** of runtime (`Ref-1 69.6%`, `Ref-3 63.5%`, `Ref-5 59.2%`, `Ref-2 49.9%`).
- **Medium Glides (`6–25 px/fr`)**: `24.1%–34.9%` (aerial pull-backs, parallel car/train tracks, slow orbits, crane reveals).
- **Fast Whip/Snap Bursts (`>=25 px/fr`)**: `6.3%–15.2%` — reserved deliberately for spatial transitions, object-follow handoffs, or punchline reveals.
- **Shot Director Rule**: Hold long enough (`0.7s–5.5s`) for acting, facial snaps, and diegetic props to land cleanly; **never float aimlessly on every frame**.

### 2.3 Measured Camera Move Patterns & Exact Easing Curves
- **Object-Follow & Environmental Seamless Transitions** (preferred over teleport cuts):
  - *Falling Stream / Projectile Track*: Oil stream down hull into ocean (`Ref-5 f0021–f0064`), thrown grappling hook across waves (`Ref-5 f0575–f0612`), dropped ball to toad (`Ref-1 f1720–f1739`), loose bouncing car tire to flip sign (`Ref-3 f0329–f0345`), snapped brass pendulum rod into dragon portal (`Ref-1 f1629–f1664`).
  - *Physical Pass-Through / Portal Moves*: Camera flies straight through train window glass (`Ref-2 f0806–f0812`), pushes through brass ship porthole (`Ref-5 f1283–f1295`), or dissolves cleanly top-down from soup bowl oil spots to ocean oil slick (`Ref-5 f1561–f1576`).
  - *Staged Multi-Part Oners*: Hold -> Snap Burst -> Hold -> Crane Up/Dive (`Ref-1 Shot 1 & 4`, `Ref-2 Shot 1`, `Ref-3 Shot 1`).
- **Measured Velocity Curve (`peak_pos_ratio = 0.38–0.46`)**:
  - Camera transition bursts (`25–42` major bursts per video; median duration **`16–34 frames` / `0.53s–1.13s`**, short snaps **`7–12f`**) are **asymmetric ease-in-out leaning toward ease-out**: fast launch peaking around **38%–46%** of burst duration (typical median peak speed **`24–45 px/f` at `576p`**, extreme whips **`85–200 px/f`**), followed by a longer, velvety **55%–65% deceleration cushion** into lock (`example: Ref-1 f0020–f0029 [13.8, 27.5, 55.1, 84.5, 55.4, 61.8, 33.3, 26.8, 16.4, 10.4]`).
  - **Studio Scaling Note (`1080x1920`)**: Multiply measured `576p` pixel speeds by **`1.875x`** for `1080p` targets (so `24–45 px/f` @ `576p` = **`45–85 px/f` @ `1080p`**; `85–130 px/f` whip = **`160–245 px/f` @ `1080p`**).
  - **Impacts & Vibration**: Explosion/collision/rattle impacts use crisp damped alternating frame kicks (e.g. `~10 Hz` 3-frame vertical rail rattle `Ref-2 f0880–f0933`; axe/tree-drop/explosion shakes `Ref-3 f0024`, `Ref-2 f1928–f1937`, `Ref-1 f1860+`).

### 2.4 Depth of Field (DOF) & Foreground/Midground/Background Layering
- **Three-Layer Vertical Staging**: Always compose 9:16 frames with (1) an anchoring foreground edge (`grass blades`, `ship gunwale`, `railing`, `ballast`, `dashboard`, `iron gate bars`), (2) crisp mid-plane action subject, and (3) atmospheric/blurred depth background (`castle drapes`, `canyon cliffs`, `city skyline`, `storm swell`).
- **Measured Background-to-Midground Sharpness Ratio**: Consistent across all 4 videos:
  - `Ref-1`: **`0.632`** | `Ref-2`: **`0.531`** | `Ref-3`: **`0.510`** | `Ref-5`: **`0.478`**
- **Rule by Shot Size (`lensblur.ts` `cInf` at `1080p`)**:
  - *Close-up / Macro / Interior Two-Shot*: Heavy background softness (`ratio ~0.45–0.55`, `cInf ~12–16 px`), needle-sharp eyes/prop at focal distance (`Ref-1 f0028` dragon CU, `Ref-1 f0614` goblet ECU, `Ref-2 f1156` macro rail gap, `Ref-5 f0098` figurehead).
  - *Medium Shot*: Moderate background softness (`cInf ~8–11 px`), foreground grass/rail gently soft or crisp.
  - *Wide / Aerial / Cutaway Diagram*: Near-deep focus (`cInf ~0–5 px`), preserving skyline/horizon/mechanism clarity while using subtle **atmospheric horizon fog** for depth (`Ref-1 Shot 4 & 19`, `Ref-2 f0266`, `Ref-3 f0190`, `Ref-5 f1045`).

---

## 3. Dynamic Lighting & Color Shifts Per Beat (Never Monotone)

**Cardinal Rule**: Every narrative turn MUST visibly shift palette, luminance, color temperature, or contrast. A short stays alive because its world reacts visually to rising danger and explanatory beats.

### Measured Dynamic Ranges Across Beat Timelines
- **Ref-1 (`8-beat range`)**: Luminance `0.342 -> 0.541` (`Δ 0.199`) · Warmth `R-B` **`-0.190 -> +0.261` (`Δ 0.451`)** · Saturation `0.303 -> 0.522`
- **Ref-2 (`8-beat range`)**: Luminance `0.323 -> 0.556` (`Δ 0.233`) · Warmth `R-B` **`-0.103 -> +0.308` (`Δ 0.411`)** · Saturation `0.386 -> 0.563`
- **Ref-3 (`8-beat range`)**: Luminance `0.212 -> 0.518` (`Δ 0.306`) · Warmth `R-B` `-0.023 -> +0.088` · Saturation `0.225 -> 0.333`
- **Ref-5 (`8-beat range`)**: Luminance `0.266 -> 0.502` (`Δ 0.236`) · Warmth `R-B` **`-0.545 -> +0.117` (`Δ 0.662`)** · Saturation `0.531 -> 0.759`

### Reusable Per-Beat Lighting Grammar
1. **Act 1 Hook / Setting Contrast**: Establish vibrant clarity (`bright daylight cyan sky`, `crimson canyon rock`, or `warm palace braziers against cool stone`).
2. **Dusk / Storm Build (Escalation)**: Progressively darken sky and ambient fill (`Ref-3 f0446–f0476` daylight -> twilight red marquee; `Ref-5 f0335–f0381` sunny horizon splits into indigo storm wall; `Ref-1 f0895–f0953` sunset silhouette hill).
3. **Cool Night / Storm Abyss + Warm Practical Light Pools (Darkest Point Before Pivot)**:
   - Shift master fill deeply cool (`lum ~0.21–0.32`, `warmth -0.20..-0.55`), then punch **high-contrast warm amber/orange/red localized sources** directly onto story anchors: torches/gate fires & hand lantern (`Ref-1 f1119–f1380`), glowing red marquee & headlights/taillights (`Ref-3 f1306–f1782`), warm ship lanterns (`Ref-5 f0820–f0923`), or dramatic single-frame lightning flash (`Ref-5 f1219`).
4. **Explanatory / Cutaway Palette Flip**:
   - Physically separate explanation/analogy from the climax darks via an abrupt palette flip: cozy amber galley (`Ref-5 f1283–f1494`, `warmth +0.34`, `lum 0.54`), golden backlit sun/heat haze (`Ref-2 f1086–f1735`, `warmth +0.38..+0.42`, neon violet->gold glowing rails), crisp white-lit interior vault with glowing portals (`Ref-1 f1463–f1664`), or overcast storm light break (`Ref-3 f0972–f1068` sunbeams bursting through dark storm clouds).
5. **Climax / Twist Radiance**: Pair extreme cool/dark tension with one luminous visual focal event—diagonal storm god-rays (`Ref-5 f1788+`, `Ref-3 f0972+`), blazing sunset backlight + explosion fireball (`Ref-2 f1928–f1954`, `Ref-5 f1900–f1936`), or glowing magma fissure slicing deep strata (`Ref-1 f1864–f1944`).

---

## 4. Character Acting, Idle Motion, 2D VFX Sprites & Diegetic Close-Up Props

### 4.1 Blink Cadence & Facial State Grammar
- **Exact Blink Timing**: Standard character blinks run **1–3 frames (`0.03s–0.10s`)** at **30 fps** (`1f` quick blink, `2f` clean closed `--` or `^ ^` arc, or `3–4f` `half -> closed -> widen`) spaced every **`0.4s–1.8s`** (`12–55 frames`) during dialogue/holds so characters never look like frozen cardboard cutouts. Extended `4–5f` slow blinks convey exhaustion, trance, or smug dismissal (`Ref-3 f1622–f1626`, `Ref-5 f0430–f0492`).
- **Instant Semantic Snap Transitions (`1 frame`)**: Punch emotional flips instantaneously in **1 frame** on exact caption syllables:
  - Calm frown -> wide screaming `O` (`Ref-1 f0144`, `Ref-5 f1150`)
  - Deadpan -> `^^` curved roaring laughter (`Ref-1 f0180`, `Ref-1 f1297`)
  - `^^` smug laugh -> cold scowl (`Ref-1 f0738–f0739`)
  - Cheeky **1-frame 180° head-spin** (`Ref-2 f1421`) or **hat pop-launch into slow mid-air tumble** (`Ref-2 f1618`, `Ref-2 f1944`).
- **Progressive Emotional Modifiers**: Bottom-to-top **7-frame violet/crimson rage flush** on face (`Ref-2 f0515–f0521` & drain `f0602–f0608`; `Ref-3 f0882–f0937` red flush + glowing eyes + shaking fists) or wavy-mouth green seasickness/rattle (`Ref-2 f0886–f0933`).

### 4.2 Idle Motion & Physical Loop Cycles
- Never freeze a character completely during holds: maintain tiny rhythmic cycles matched to `30 fps`:
  - **Tool/Work Loops**: `~6–8` frame sawing stroke (`Ref-2 f0000–f0053`), stirring pot (`Ref-5 f1295–f1367`), leaning/patting dirt (`Ref-3 f0006–f0017`), `5f backswing / 10f downswing` hammer strike (`Ref-2 f0756–f0770`).
  - **Locomotion & Chaos**: Brisk bobbing walk/sprint cycles (`Ref-1 f1119–f1165`, `Ref-3 f0732–f0769`), `3-frame` periodic rail rattle (`Ref-2 f0880–f0933`), puffed-cheek breath loops (`Ref-5 f1457–f1494`), sleeping `Z Z` floats (`Ref-1 f0995–f1027`, `Ref-3 f0658–f0661`), banquet bench tumble (`Ref-1 f0700–f0719`), lawn-chair collapse (`Ref-3 f1047–f1068`).

### 4.3 2D Composited Sprite VFX (Hand-Drawn Layer Inside 3D World)
Always composite stylized flat 2D effect sprites directly into 3D space at reaction moments:
- **Kinetic Impacts & Sparks**: Saw sparks (`Ref-2 f0000–f0047`), hammer sparks (`Ref-2 f0376–f0381`, `f0770–f0777`), rail/thermal stress sparks (`Ref-2 f1520–f1526`, `f1854–f1863`), radial chop/explosion slash smears & star bursts (`Ref-3 f0951–f0960`, `Ref-5 f1899–f1902`).
- **Smoke, Dust & Water**: Symmetric impact dust rings (`Ref-3 f0024–f0035`), tire skids & crash puffs (`Ref-3 f0088+`, `f0110+`), collapse billowing plumes (`Ref-1 f1403–f1456`), ear steam puffs (`Ref-2 f0525–f0600`), 2D droplet splashes & concentric ripple rings (`Ref-5 f0036–f0069`, `f1918–f1936`).
- **Comic Emotion & Focus Overlays**: Sweat teardrop (`Ref-1 f0136–f0157`, `Ref-5 f0407–f0428`), radial alert/shock ticks (`Ref-1 f0569`, `f1082`), rage sparks/lightning bolts (`Ref-3 f0887–f0952`), raining `$` bills (`Ref-3 f0611–f0657`), 4-point hero sparkles (`Ref-5 f1388–f1402`, `Ref-1 f0126`), wavy heat-shimmer (`Ref-2 f1636–f1705`), diagonal 2D storm rain (`Ref-3 f1306+`, `Ref-5 f0805+`).

### 4.4 Diegetic Close-Up Props Carry Both Proof & Jokes
Never explain an abstract concept verbally if a concrete tactile foreground prop can prove it:
1. **Scale / Metric Props**: Stenciled `39 FT` timber tie (`Ref-2 f1107`), `DAYS SINCE LAST CRASH: 7 -> 0` flip-card (`Ref-3 f0340–f0341`), `YOUR SPEED 15` radar sign passed by a walking pedestrian (`Ref-3 f0732–f0768`), sliding thermometer + tearing `MAY -> JULY` calendar + silver coin + sheet of paper (`Ref-2 f1085–f1319`).
2. **Comparison / Proof Props**: Red ball stationary on train table & teacup (`Ref-2 f0795–f0853`) vs rattling smoking pipe (`Ref-2 f0879–f0933`); mirror-still red wine reflection inside Emperor's tiny goblet (`Ref-1 f0614–f0640`).
3. **Self-Contained Plot Props**: Giant `"DON'T HIT THIS TREE"` marquee arrow (`Ref-3 f0389–f0443`), `STORM OIL` tin beside steaming soup bowl (`Ref-5 f1379–f1576`), bronze ball + dragon + frog + spider inside pendulum vault (`Ref-1 f0026`, `f1599–f1664`), steering wheel slowly rotating toward obstacle (`Ref-3 f1698–f1739`).

---

## 5. Hook Timing, Escalation Rhythm & Twist Music Drop

### 5.1 Frame-0 Hook & Narrative Beat Architecture (`~59–65 s`, `3.35–3.80 words/sec`)
- **Zero Warm-Up / Zero Title Card**: Narration begins at **`f0000`–`f0004` (`0.00s–0.13s`)** directly *in media res* on an absurd visual action + paradox (`Ref-1` `0.00s` loading dragon ball; `Ref-2` `0.00s` sawing gaps in train track; `Ref-3` `0.00s` planting tree on empty road; `Ref-5` `0.00s` pouring cooking oil off ship).
- **Hook Lock (`3.2s–5.5s`)**: Complete the provocative premise + visual punch within the first **3.2–5.5 seconds** (`Ref-2 3.23s`, `Ref-3 4.07s`, `Ref-1 5.10s`, `Ref-5 5.47s`), punctuated immediately by a dynamic camera move/reveal (`f0020–f0100`).
- **Standard 6-Part Escalation Arc**:
  1. **Hook (`0–5s`)**: Absurd action + ticking visual hazard.
  2. **Setting & Stakes (`5–13s`)**: Pivot phrase (`"You see..."` / spatial zoom-out) sets geography & winner-take-all stakes.
  3. **Escalation Chain (`13–36s`, `3–4` rising beats)**: Doubters laugh/rage (`court`, `boss`, `pirates`, `guards`), rival/opportunist thrives (`tow truck`, `smooth railroad`), protagonist stands humiliated or defiant.
  4. **Mystery / Pivot (`33–48s`)**: Something paradoxical hits (`all 8 balls drop & palace turns to rubble`, `gaps shrink to paper width`, `sheriff chops tree then hits the stump`, `rogue wave rises out of the dark`).
  5. **Explanation + Everyday Analogy (`43–58s`)**: Visual mechanism + everyday physical intuition (`pendulum + spider`, `thermal rail glow + paper`, `lighthouse + target fixation`, `blowing on oily broth`).
  6. **Ironic Consequence & Twist (`54–65s`)**: Mechanism strikes back—protagonist vindicated/spared while hubristic opponent suffers exact poetic payoff, ending cleanly right on the final spoken word (`f1782 / f1936 / f1944 / f1954`).

### 5.2 Audio Mix, Loudness & Twist Music Drop Blueprint
Measured 30 Hz synchronized audio across all 4 videos:
- **Broadcast-Locked Mastering**: Integrated loudness **`-14.0 to -14.1 LUFS`**, tight loudness range **`2.1–3.2 LU`**, true peak **`-2.1 to -2.2 dBTP`**.
- **Narration Bed & Pacing**: Continuous voice (`-20.8 to -21.5 dBFS` median mid-band energy), almost zero dead air—only **`7–16` short pauses `>= 167 ms`** across 65 seconds (max ~`233–333 ms`), placed strictly at narrative turn boundaries.
- **Music Bed Tempo**: Anchored pulse **`60–95 BPM`** (`Ref-2 60`, `Ref-1 75`, `Ref-5 85.7`, `Ref-3 94.7 BPM`).
- **Three-Stage Dynamic Music Drop Curve (Critical for Climax Impact)**:
  1. **Explanation Tension Thin-Out (`~43–58s`)**: Pull heavy bass/percussion back during mechanism/analogy exposition (`Ref-3 f1302–f1319` `-25.7 dB` RMS / `-42.7 dB` sub for `"target fixation"`; `Ref-2 f1080–f1200` lower sub bed `-35 dB` while gaps shrink; `Ref-1 f1200–f1260` `-38.3 dB` sub outside city gates).
  2. **The Pre-Twist Silence / Suction Dip (`133–267 ms` before payoff)**: Drop total RMS & sub-bass by **`-10 to -18 dB`** right on the pause/reveal transition frame before the twist hits:
     - `Ref-1 f1806–f1811` (`60.2s`, before `"All eight meant..."`): `200ms` dip to **`-28.8 dB` RMS / `-33.7 dB` sub** (`f1370–f1375` `200ms` `-34.4 dB` before palace collapse; `f1448–f1453` before jar cutaway).
     - `Ref-2 f1776–f1781` (`59.2s`, after `"Rail touching rail."` on cut to arch bridge): `200ms` dip to **`-29.7 dB` RMS / `-40.0 dB` sub**.
     - `Ref-3 f1749–f1754` (`58.3s`, wiper-swap onto bare stump): `200ms` dip to **`-21.6 dB` RMS / `-42.7 dB` sub**.
     - `Ref-5 f1676–f1681` (`55.87s`, right before `"So when the wave..."`): `200ms` dip to **`-29.7 dB` RMS / `-42.2 dB` sub**, plus `f1850–f1855` (`61.67s`, right before `"curls over"`): `200ms` dip to **`-25.3 dB` RMS / `-36.3 dB` sub**.
  3. **Twist Music Drop & Sub-Bass Detonation (`+14 to +20 dB` Surge)**: Slam sub-bass (`20–140 Hz`) + full-band energy back cleanly on the physical impact/twist phrase:
     - `Ref-1 f1854–f1871` (`61.8–62.2s`, fissure cutaway `"the biggest earthquake..."`): sub rockets **`-33.0 -> -14.5 dB`** (`+18.5 dB`), overall final-8s sub average jumps **`+7 dB`** over video baseline.
     - `Ref-2 f1926–f1943` (`64.2–64.6s`, train explosion): RMS peaks **`-10.4 dB`**, sub **`-19.5 dB`** (`+20.5 dB` above dip).
     - `Ref-3 f1761–f1766` (`58.7s`, final stump crash): high-freq crash transient **`-19.7 dB`** + sub surge **`-24.4 dB`** (`+18.3 dB` over wiper dip).
     - `Ref-5 f1898–f1909` (`63.27–63.47s`, wave crushes pirates): sub slams **`-38.1 -> -18.0 dB`** (`+20.1 dB`), RMS hits **`-11.3 dB`**.

---

## 6. On-Screen Captions (Observed Reference Format vs Kit Default)

- **As Observed in All 4 `@references` Videos**: Centered lower-third (`~67–72%` Y), white bold sans-serif (`1–3` words per pop-on cue, `0` gaps, thick dark black outline/shadow, `~3.35–3.80 words/s`).
- **Studio Rule Check**: Render captions strictly using these measured specifications **when captions are requested/enabled** for a short; keep clean caption-free output if a specific project rule/brief requests no captions.

---

## 7. Quick Implementation Checklist for `cartoon-short-kit` (`src/videos/<slug>/`)

| Pillar | Target Files | Non-Negotiable Blueprint Settings |
|---|---|---|
| **Format & Export** | `Root.tsx`, render CLI | `1080x1920` (or `1440x2560`), `30.0 fps`, H.264 `-preset slow -crf 17` |
| **3D + Ink + Shading** | `ink.ts`, `shade.ts`, `paint.ts`, `world.ts` | Baked dark plank/brick seams; `#030303` world ink fading cleanly over distance; `NOINK` (`layer 3`) on characters/sky/clouds/VFX; chromatic cool/plum shadow lift (never pure black); `InkPass` before `LensBlur` |
| **2D Cast & Acting** | `toon.ts`, `cast.ts`, `cardshade.ts` | Camera-billboarded 2D cards, `#241726` / dark charcoal outlines, `cardShade()` lighting + contact ground shadows, `1–3f` blinks every `0.4–1.8s`, `1f` expression snaps, continuous work/idle loops + 2D VFX sprites |
| **Camera & DOF** | `story.ts`, `lensblur.ts` | `50–65%` static/creep holds; `4–8f` crossfades or purposeful cuts; `16–34f` asymmetric ease-out bursts (`peak ~0.40`); 3-layer FG/MG/BG depth; DOF background sharpness ~`0.48–0.63x` subject (`cInf 0–16 px` @ `1080p`) |
| **Lighting Per Beat** | `lights.ts`, `grade.ts`, `story.ts` | Minimum `3–5` distinct beat palettes per 60s short (`Lum Δ >= 0.20`, `Warmth Δ >= 0.40`)—cool night + warm point lights -> cutaway flip -> radiant climax |
| **Hook & Audio Drop** | `SCRIPT.md`, `audio/*.py` | Frame-`0` hook locked by `3.2–5.5s`; `3.35–3.80 w/s`; `-14.0 LUFS` / `LRA 2.1–3.2` / `-2.1 dBTP`; thin bass in explanation -> **`200ms` `-10 to -18 dB` suction dip** -> **`+14 to +20 dB` sub-bass twist drop** |
