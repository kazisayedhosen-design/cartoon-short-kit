# Google Gemini App (Task Mode / Linux Sandbox) — সম্পূর্ণ সেটআপ ও ব্যবহার গাইড

Google Gemini অ্যাপের **Task Mode (Linux Sandbox)**-এ `cartoon-short-kit` দিয়ে আপনার সম্পূর্ণ ২ডি-অন-৩ডি কার্টুন শর্ট ওয়ার্কফ্লো চালানোর জন্য সব ফাইল ও নির্দেশনা এখানে সাজানো আছে।

---

## প্যাকেজে কী কী আছে?
1. `GEMINI_TASK_SYSTEM_PROMPT.md` — Gemini Task Mode-এর মূল নির্দেশনা (ইনস্ট্রাকশন)।
2. `skills/viral-script-architect.md` — ১৪টি ভাইরাল নিশ, আনলিমিটেড `MORE` টপিক, বাংলা/ইংরেজি/হিন্দি স্ক্রিপ্ট ও ডিরেক্টর বিট শিট তৈরির স্কিল।
3. `skills/cartoon-short-kit.md` — Linux Sandbox-এর উপযোগী স্টুডিও কমান্ড ও প্রজেক্ট স্কিল।
4. `skills/cartoon-3d-short.md` — ৩ডি ওয়ার্ল্ড + ২ডি বিন-হেড ক্যারেক্টার + InkPass + LensBlur + অডিও ডিজাইনের টেকনিক্যাল গাইড।
5. `skills/shot-director/` — ক্যামেরা মুভ, লেন্স, ফ্রেমিং ও ডিরেকশন রেফারেন্স।
6. স্টার্টার প্রজেক্ট (`src/`, `scripts/`, `audio/`, `public/fonts/HindSiliguri-Bold.ttf`, `references/STYLE_BLUEPRINT.md`, `.github/workflows/render.yml`, `package.json`, `pnpm-lock.yaml`)।

---

## সেটআপ করার ২টি সহজ পদ্ধতি

### পদ্ধতি ১ (সবচেয়ে সহজ — GitHub ক্লোন দিয়ে, যদি Gemini Sandbox-এ ইন্টারনেট থাকে)
Gemini Task Mode-এ নতুন একটি চ্যাট/টাস্ক খুলে **`GEMINI_TASK_SYSTEM_PROMPT.md`**-এর টেক্সটটি পেস্ট করুন এবং নিচে লিখুন:
> *"https://github.com/kazisayedhosen-design/cartoon-short-kit.git ক্লোন করে সেটআপ চেক করো। তারপর `gemini-setup/skills/viral-script-architect.md` অনুযায়ী নতুন শর্ট স্ক্রিপ্ট বানানোর ধাপ ১ (ভাইরাল নিশের তালিকা) দেখাও।"*

### পদ্ধতি ২ (অফলাইন/ডাইরেক্ট আপলোড — `cartoon-short-kit-gemini-kit.zip` দিয়ে)
1. Gemini Task Mode-এ **`cartoon-short-kit-gemini-kit.zip`** ফাইলটি আপলোড করুন।
2. সাথে **`GEMINI_TASK_SYSTEM_PROMPT.md`** কপি-পেস্ট করুন (অথবা বলুন: *"আপলোড করা জিপটি আনজিপ করে ভেতরের `GEMINI_TASK_SYSTEM_PROMPT.md` এবং `skills/` ফাইলগুলো পড়ে নাও, তারপর আমাকে ভাইরাল নিশের তালিকা দেখাও"*).

---

## Gemini Sandbox-এ প্রতিবার নতুন ভিডিও বানানোর কপি-পেস্ট প্রম্পট

### ধাপ ১: টপিক ও স্ক্রিপ্ট
> `নতুন শর্ট স্ক্রিপ্ট বানাবো। viral-script-architect স্কিল অনুযায়ী নিশের তালিকা দেখাও।`
*(নিশ নং -> টপিক নং বা `MORE` -> সময় -> বাংলা/ইংরেজি/হিন্দি নির্বাচন করলে Gemini আপনাকে `TTS-CLEAN SCRIPT` ও `DIRECTOR BEAT & SCENE SHEET` দেবে।)*

### ধাপ ২: ভয়েস দিয়ে কোড ও স্টিল QA
Cartesia/ElevenLabs দিয়ে ভয়েস `.mp3` বা `.wav` (ও `.srt` থাকলে সেটি) Gemini চ্যাটে আপলোড করে লিখুন:
> `এই ভয়েস ফাইল ও উপরের script.txt দিয়ে slug "<topic-slug>" নামে নতুন শর্ট তৈরি করো। STYLE_BLUEPRINT.md অনুযায়ী ৩ডি সিন, ক্যারেক্টার, লাইটিং, প্রপস ও বাংলা ক্যাপশন ইমপ্লিমেন্ট করে typecheck এবং stills QA চালিয়ে আমাকে ছবিগুলো দেখাও।`

### ধাপ ৩: ফাইনাল MP4 রেন্ডার
স্টিল ছবি দেখে ওকে বলার সময় লিখুন:
- **স্যান্ডবক্সেই রেন্ডার করতে চাইলে:**
  > `এখন Linux স্যান্ডবক্সে --gl=swangle দিয়ে 1080x1920 30fps রেন্ডার, -14 LUFS অডিও মিক্স এবং short_qa.py চালিয়ে final.mp4 দাও।`
- **GitHub Actions-এ ক্লাউড রেন্ডার চাইলে (যদি স্যান্ডবক্সে Chrome/রিসোর্স সীমিত থাকে বা বড় ভিডিও হয়):**
  *(আপনার GitHub PAT/token থাকলে `gh` দিয়ে অথবা তৈরি কোড ডাউনলোড করে লোকাল/GitHub Actions `render.yml` থেকে:)*
  > `প্রজেক্টটি প্রস্তুত হয়ে গেলে `out/<slug>/final.mp4` বা `src/videos/<slug>/` + `out/<slug>/` জিপ আকারে ডাউনলোডের জন্য দাও যাতে আমি GitHub Actions (`pnpm run render:cloud <slug> --chunks=8`) দিয়ে রেন্ডার করতে পারি।`

---

## Gemini Sandbox-এর জন্য গুরুত্বপূর্ণ সতর্কতা
1. **Chromium লাইব্রেরি:** x86_64 Linux স্যান্ডবক্সে সাধারণত `pnpm exec remotion browser ensure` + `--gl=swangle` দিয়ে সরাসরি হেডলেস রেন্ডার চলে। যদি স্যান্ডবক্সে root/apt না থাকে এবং Chrome চালু হতে `libnss3`/`libgbm1` মিসিং দেখায়, সেক্ষেত্রে স্যান্ডবক্সে স্ক্রিপ্ট, অ্যালাইনমেন্ট, কোড ও `-14 LUFS` অডিও মিক্স তৈরি করে ফাইনাল রেন্ডার অংশটি **GitHub Actions (`.github/workflows/render.yml`)** দিয়ে করবেন (যেখানে সব Linux লাইব্রেরি অটো ইন্সটল হয়)।
2. **মূল ফাইল অপরিবর্তিত:** আপলোড করা মূল `.mp3`/`.wav`/`.srt` কখনো মডিফাই করা হয় না—`align_voice.py` `out/<slug>/voice_48k.wav` হিসেবে আলাদা ডিকোড করে।
3. **বাংলা ফন্ট:** বাংলা ক্যাপশনের জন্য `public/fonts/HindSiliguri-Bold.ttf` ইতোমধ্যেই প্রজেক্টের ভেতর অন্তর্ভুক্ত আছে।
