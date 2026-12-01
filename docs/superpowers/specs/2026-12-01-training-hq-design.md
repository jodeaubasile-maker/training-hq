# TRAINING HQ — Design

Date: 2026-12-01
Status: draft, awaiting approval

## 1. Intent

One person (male, 36, 180 cm, ~85.7 kg, ~21% BF) wants a single, private, premium iPhone app that tells him whether his training, nutrition, recovery and lifestyle are moving him toward two goals:

1. **Body recomposition**: ~82–83 kg at ~18% body fat while keeping ~45 kg muscle mass.
2. **Barcelona Half Marathon, 14 Feb 2027, target 1:40** (4:44 min/km).

It is a coach and command centre, not a log. It must be fast enough to use mid-set in the gym, honest (never invents numbers), and the user owns all data.

The full original brief (sections 1–17 in the conversation) is the requirements source. This document records how it gets built and the decisions made along the way.

## 2. Goals, non-goals, anti-goals

**User decision (2026-12-01):** alcohol tracking (brief §10) is out of scope.

**Goals**
- Installable iPhone PWA with five tabs: Overview, Training, Health, Nutrition, Progress.
- Functional gym logger, run log (incl. structured intervals, treadmill km/h + outdoor min/km), cycling log, body composition, nutrition, recovery check-in, weekly plan, half-marathon plan, analytics.
- Apple Health data comes in with explicit iOS permissions, without a Mac, native build or subscription (via iOS Shortcut, §6).
- Local-first: IndexedDB, offline, JSON export/restore, backup reminders, deletion controls.
- Code structured so a native Capacitor + HealthKit wrapper can be added later without a rewrite.

**Non-goals (this version)**
- Alcohol tracking (removed by user).
- Native iOS app / direct HealthKit API access (deferred to a later "option B").
- Cloud sync, accounts, multi-user.
- Paid APIs.
- Medical diagnosis or a composite "readiness score".

**Anti-goals: it failed if…**
- It shows a number the user never recorded or imported (no estimated body fat, no invented HRV, no filled-in gaps).
- It loses or overwrites data (upgrade, restore, import).
- Logging a set takes more than a tap or two.
- It looks like a generic template gym app.
- It claims HealthKit integration. Wording must be "Apple Health import via Shortcut".
- It nudges toward aggressive restriction, under-fuelling hard runs.

## 3. Constraints

- iPhone Safari / Home Screen web app. iOS gives a Home Screen web app **separate storage from Safari**, and may evict storage for non-installed sites → app must be used installed, request `navigator.storage.persist()`, and push backups.
- A PWA cannot call HealthKit. Only a Shortcut (or native app) can read Health.
- PWA install requires HTTPS → hosted free on GitHub Pages from a **public** GitHub repo (repo to be created with the user).
- **User decision (2026-12-01):** the personal baseline (profile, goals, 30 Nov workout) is built into the app code as seed data, accepting that these values are publicly readable in the repo and deployed bundle. All data recorded *after* install stays on-device only.
- Zero recurring cost. Only free, keyless external service considered: Open Food Facts (optional, see §8).
- Built and tested in a Linux container: no access to a real iPhone. Playwright with iPhone viewport/WebKit is the test proxy; the Shortcut flow must be verified by the user on device.
- Locale: en-GB wording, metric units, weeks start Monday, 24h time, Europe/Madrid timezone assumed for "today".

## 4. Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| **A** | PWA + Apple Health via iOS Shortcut | Works now, free, no Mac. Not live/background; user (or a scheduled automation) runs the Shortcut. | **Chosen by user** |
| B | PWA + Capacitor iOS project with HealthKit plugin | True HealthKit, background reads. Needs Mac + Xcode, $99/yr or 7-day re-signing; can't be built or tested here. | Deferred; architecture keeps the door open (§6.4) |
| C | Expo / React Native rewrite | Loses the web dashboard, most complexity, same HealthKit result as B. | Rejected |

## 5. Technical architecture (builder's calls, stated to the user)

- **Vite + TypeScript + Preact** (small, fast, component model). Hash-based router (works on GitHub Pages without server rewrites).
- **IndexedDB via Dexie** for storage. All reads/writes go through a `data/` repository layer (so a future native bridge or sync plugs in at one place).
- **Charts:** uPlot (tiny, fast) or lightweight custom SVG for sparklines/rings. Builder's choice between the two, keep bundle small.
- **Service worker** (vite-plugin-pwa / Workbox): precache app shell, fully offline. Web manifest with icons, `display: standalone`, dark theme colour, apple-touch-icon and iOS meta tags.
- **Tests:** Vitest for all calculation/rule logic; Playwright (WebKit, iPhone 15 viewport) for the main user flows.
- **Deploy:** GitHub Actions → GitHub Pages.

### Folder shape (indicative)
```
src/
  data/        db schema, migrations, repositories, export/restore, health-import
  domain/      pure logic: units, paces, UBE, volume, PRs, trends, targets, recovery rules, insights, HM plan
  ui/          design system: tokens, cards, rings, charts, sheets, steppers, nav
  screens/     overview, training/*, health/*, nutrition/*, progress/*, settings/*
  seed/        baseline profile + 30 Nov 2026 workout + default plan/templates
```

## 6. Apple Health import (option A)

### 6.1 Flow
1. User builds a **"TRAINING HQ Sync"** Shortcut following in-app, step-by-step instructions (unsigned `.shortcut` files cannot be shared/imported on modern iOS, so instructions + screenshots-in-words are the deliverable; a copyable JSON template is provided).
2. Shortcut uses *Find Health Samples* for each category (iOS asks permission per category on first run), formats a JSON payload, **copies it to the clipboard**, and shows "Open TRAINING HQ and tap Sync".
3. In the app, *Sync from Apple Health* button reads the clipboard (user gesture → Safari paste permission), validates, previews ("14 weight entries, 7 days of steps, 3 workouts — 2 new, 1 duplicate"), and imports on confirm.
4. **Fallback:** Shortcut saves the JSON to iCloud Drive / Files; app imports via file picker. Same parser.
5. Optional: user sets a Personal Automation (e.g. daily 07:00) to run the Shortcut; the app still needs the user to tap Sync.

Rationale for clipboard over URL params: a URL opened by Shortcuts lands in Safari, whose storage is separate from the installed Home Screen app, and URLs have length limits.

### 6.2 Payload (versioned)
```json
{ "source": "thq-shortcut", "version": 1, "exportedAt": "ISO",
  "samples": [ { "type": "steps|walkRunDistance|activeEnergy|restingEnergy|weight|bodyFat|leanMass|heartRate|restingHR|hrv|sleep|workout",
                 "start": "ISO", "end": "ISO", "value": 0, "unit": "...", "meta": {} } ] }
```
The parser is tolerant of Shortcuts' date/number formatting (locale commas, "kg" suffixes) and unit variants (kg/lb, km/mi, kcal/kJ, %, ms).

### 6.3 Rules
- Health data is stored with `source: "apple-health"`. Manual entries are never overwritten by imports. On same-day conflict both are kept and the UI shows the most recent, with source visible.
- Dedup by (type, start, end, value). Re-importing the same payload is a no-op.
- Daily aggregates (steps, energy, distance) are recomputed per day from the payload and replace earlier *imported* aggregates for that day only.
- Workouts from Health become pending items in Training ("Imported run, 8.2 km, 44:10. Add details?") so the user can add type/RPE without retyping distance/time.
- Missing categories stay blank. Nothing is estimated.
- **Detail & window (builder's call):** cumulative types (steps, distance, active/resting energy) and averaged types (resting HR, HRV, heart rate) are sent as **daily aggregates** using Shortcuts' "Group by Day". Sleep is sent as a per-night total. Weight, body fat and lean mass are sent as individual samples, and workouts individually. Default window is the last 7 days; the instructions include a one-time 30-day "first sync" variant so the recovery baseline (≥ 7 days) exists quickly. Raw heart-rate samples are never sent.

### 6.4 Future native path (option B, not built now)
`data/health-import` exposes `importHealthPayload(payload)`. A later Capacitor HealthKit plugin only needs to produce the same payload. Documented in `docs/apple-health.md` with build requirements (Mac, Xcode, Apple ID, 7-day free signing vs $99/yr).

## 7. Data model (IndexedDB)

All records: `id`, `createdAt`, `updatedAt`, `source` (`manual | apple-health | seed | import`). Optional fields are `null`/absent, never defaulted to guesses.

- `profile`: sex, birth year, height, goals (target weight range, target BF%, race date/target time), baseline (85.7 kg, 21%, 45.3 kg, 10k 51:00, all flagged *approximate, user-reported*).
- `settings`: units, rest timer default, food-DB toggle, last backup date, schema version.
- `exercises`: library (name, category, equipment, increment kg, unit: kg/bodyweight/seconds).
- `workoutTemplates`: named, ordered exercises with target sets × rep range (or seconds) and default rest.
- `gymSessions`: date, template ref, exercises[] → sets[] {weight, reps|seconds, rir|rpe, done}, notes, duration.
- `runs`: date, distance, duration, type (easy/long/intervals/tempo/recovery/race), avg/max HR, elevation, RPE, notes, `mode` (outdoor/treadmill), optional `intervals` {reps[] {targetPace, targetSpeed, distance|duration, recovery, actualPace, done}}.
- `rides`: date, duration, distance, avg speed, avg HR, power, intensity, calories, indoor flag.
- `bodyMetrics`: date/time, weight, BF%, muscle mass, lean mass, visceral fat, water %, bone mass (each optional).
- `dailyHealth`: date, steps, walk/run distance, active energy, resting energy, resting HR, HRV, sleep duration (each optional, with source).
- `meals` / `foods` / `water`: entries with kcal, P/C/F, time, meal slot; saved custom foods + favourites.
- `checkins`: date, sleep quality (1–5), fatigue, soreness, motivation (1–5), hunger (1–5), notes.
- `plan`: weekly template (day → session type + template ref + kcal target) + dated overrides.
- `importLog`, `migrationSnapshots`.

### Migrations & upgrades
- Versioned Dexie schema. Before any migration, a full JSON snapshot is written to `migrationSnapshots` (keep last 3). Migrations are additive; no destructive transforms.
- Seed runs **only** when the DB is empty; never re-seeds.

## 8. Feature design

### 8.1 Design system
- Background #0B0C0E, cards #15171A with 1px #23262B border, radius 20, soft shadow. Accent **electric lime #C6FF3D** used sparingly (primary actions, progress, "done"). Secondary data colours: cyan (running), violet (strength), amber (nutrition), sky (sleep).
- Type: system font stack (SF Pro on iPhone), tabular numerals for all metrics; large numeric display (40–56px) for hero values.
- Bottom nav, 5 tabs, safe-area aware, 56px+ targets. Primary actions in bottom sheets reachable one-handed. Respect `prefers-reduced-motion`.
- Empty states explain how to get the data ("No resting HR yet. Sync from Apple Health"), never show zeros as if measured.

### 8.2 Overview
Date header; hero row: weight (7-day trend avg + Δ vs previous week), steps, kcal ring (consumed / target, remaining), protein bar. Status chips: today's training (planned/done), recovery suggestion. Cards: activity (steps, active kcal, workout done, run km this week, weekly training volume), body composition, nutrition macros, today + next 7 days plan, insights (§8.9), race countdown with current predicted HM time vs 1:40.

### 8.3 Training: Gym
- Start from today's planned template or pick one. Exercise cards show: last performance ("70 × 8, 8, 8, 8"), target, PR, suggestion.
- Set row: weight stepper (± increment) and reps stepper prefilled from last session; tap ✓ completes the set and **auto-starts the rest timer** (persistent mini bar, vibration where supported, works with screen lock via timestamp maths). RIR picker (0/1/2/3+) optional, one tap.
- Add/remove sets and exercises, reorder, notes. Session auto-saves continuously (no data loss if the app is killed).
- Finish summary: total sets, reps, volume (kg × reps; bodyweight/timed excluded from volume and shown separately), vs previous session of same template, new PRs (heaviest weight for reps, best estimated 1RM via Epley, best volume set).
- **Progression is a suggestion, never auto-applied:** if all working sets hit the top of the rep range with RIR ≥ 2 (or RIR unrecorded and same reps as last time twice in a row) → suggest smallest increment. If reps fell short or RIR 0 → suggest hold. User accepts per exercise.
- Seed templates:
  - **Upper A (Mon)**: the 30 Nov workout exactly (bench 70×4×8, seated cable row 61×4×10, incline DB 18×3×10, lat pulldown 65×3×10–12, lateral raise 9×3×15, cable triceps 22×3×12, DB curl 23×3×12, plank BW 3×60 s). The 30 Nov session is seeded as a completed `gymSession` with note "Good feelings".
  - **Lower (Thu)**: back squat 3×6–8, Romanian deadlift 3×8, Bulgarian split squat 3×8/leg, leg curl 3×10–12, calf raise 3×12–15, dead bug 3×10. **No weights prefilled** (no history).
  - **Upper B + core (Sat)**: overhead press 3×6–8, pull-ups/assisted 3×6–10, DB bench 3×10, chest-supported row 3×10, face pull 3×15, hanging knee raise 3×12, side plank 3×40 s. No weights prefilled.
  - All editable. Exercise choices are the builder's proposal.

### 8.4 Training: Running & intervals
- Log form: distance + duration → pace and speed computed live; treadmill mode shows km/h-first, outdoor min/km-first; both always visible.
- Interval builder: reps × distance or time, target pace (or km/h), recovery. Run mode: big current-rep card, tap to mark done and enter actual pace/speed. Preset library: 5×800 m, 6×1 km, 3×2 km, 4×1 mile, tempo 20–30 min.
- Charts: weekly km, monthly km, avg pace by type over time, longest run, PRs (fastest 1k/5k/10k/HM *from logged whole runs*, no split guessing), HM progression (long-run distance vs plan, predicted time).
- **Race prediction:** Riegel (T2 = T1 × (D2/D1)^1.06) from best recent (≤ 6 weeks) run ≥ 5 km of type race/tempo, shown with "estimate" label. **Fallback (builder's call):** until such a run exists, use the user-reported baseline 10k 51:00, labelled "from your reported 10k (approx.)" (→ ~1:52:30). Once a qualifying logged run exists it replaces the baseline. If the newest qualifying run is > 6 weeks old, keep showing it, labelled with its date.

### 8.5 Training: Cycling
Log form per §7; indoor toggle; weekly minutes chart; counts toward weekly training load.

### 8.6 Half-marathon plan
- Generated from today → 14 Feb 2027 (~11 weeks): base (wk 1–3), build (4–7), race-specific (8–9), taper (10–11, volume −30–40% then race week). Long run progresses from ~12 km to 18–19 km peak, max +1.5–2 km/week, cutback every 3rd/4th week. Over the Christmas/New Year weeks, flexible.
- Paces derived from **current** fitness (latest 10k/predicted), not from the 1:40 target: easy ~5:50–6:20, tempo ~4:58–5:05, intervals ~4:40–4:50 at start, re-derived as new race/tempo data arrives. HM target pace 4:44 is shown as the goal line on charts. (Builder: compute with standard VDOT-style ratios; keep the formula in `domain/paces.ts` with tests.)
- Sessions fit the weekly structure (Tue intervals, Thu easy + legs, Sun long). Editable per day. Plan adjustments are suggestions driven by recovery (§8.8).
- **Regeneration (builder's call):** the plan is generated once on first launch (start = first launch date, end = race date) and stored as dated sessions. It never regenerates automatically. When paces are re-derived, only the *pace targets* of future sessions the user hasn't edited are updated. A manual "Rebuild plan from today" action exists; it keeps all user-edited and completed sessions and asks for confirmation.

### 8.7 Nutrition
- Daily target = day-type kcal from plan table (Mon 2500, Tue 2750, Wed 2350, Thu 2750, Fri 2300, Sat 2500, Sun 2900), protein 170 g, fat 75–85 g, carbs = remainder. Labelled "initial estimate".
- **Adaptation = weekly suggestion the user accepts or ignores:** from 14-day weight trend (EWMA) vs desired rate (−0.25 to −0.5 kg/week): too fast → +100–150 kcal; stalled ≥ 3 weeks with good adherence → −100 kcal on rest/recovery days only; high hunger / poor recovery check-ins → no reduction. Hard floor: never suggest below the rest-day base (2300) on any run day, never cut Tue/Thu/Sun.
- Logging: meal slots, quick-add kcal/macros, saved foods & favourites, recent foods, copy yesterday's meal, water quick-add (250/500 ml).
- **Food database:** Open Food Facts search + barcode (camera via `BarcodeDetector` where available, else manual barcode entry). Off by default; enabling shows "searches are sent to Open Food Facts; no health data is sent". Results can be saved to local foods (offline reuse).
- Weekly summary: avg kcal/protein, days protein target hit, kcal vs target per day.

### 8.8 Recovery
- Morning check-in (≤ 15 s): sleep quality, fatigue, soreness, motivation, hunger (1–5 taps). Sleep duration, RHR, HRV come from Health import if present.
- Rule-based suggestion: *Train as planned / Reduce intensity / Active recovery / Rest day*, always with the reasons listed ("Soreness 4/5 · 2 hard sessions in a row"). RHR/HRV only influence the rule when ≥ 7 days of personal baseline exist (e.g. RHR > baseline + 5 bpm, HRV < baseline −15%). No score, no diagnosis; disclaimer in About.

### 8.9 Insights engine
Pure functions, each with a minimum-data guard and the numbers it used. Examples: weekly run km change (needs 2 full weeks), weight trend stable/down/up over 14 days (needs ≥ 5 weigh-ins), protein target hit X/7, consecutive hard sessions (≥ 2 of intervals/tempo/long/heavy lower within 48 h), long run on track vs plan. Max 4 shown, ranked by relevance. No insight without data.

### 8.10 Health & Progress
- Health tab: body comp cards with trend (7-day EWMA) not single readings; charts weight / BF% / muscle, weight vs BF overlay; D/W/M/Y ranges; daily health metrics; BMI computed from weight + height (true calculation, not an estimate). Manual entry for any metric.
- Progress tab charts (from brief §13): weight, body fat %, muscle mass, running pace, weekly running volume, strength progression (per-exercise best set / e1RM), daily steps, calories, protein, sleep; comparisons this week vs last, this month vs last, now vs baseline; PRs & milestones list (first 15 km, new bench PR, etc.).

### 8.11 Data & privacy (Settings)
- Export full JSON (download / share sheet). Restore with preview and **merge (default) or replace** (replace requires typing DELETE and auto-exports first).
- Backup reminder banner if > 7 days since last export.
- Delete per category or everything (confirm + auto-export offer).
- Health permissions screen explaining what the Shortcut reads and that data never leaves the device. No analytics, no third-party scripts.

## 9. Testing & acceptance

- Unit (Vitest): pace/speed conversion, UBE/kcal, volume & PR detection, Epley, Riegel, EWMA trend, nutrition target suggestion, recovery rules, insight guards, HM plan generation, health-payload parser (incl. messy Shortcut formats, dedup, no-overwrite of manual).
- E2E (Playwright WebKit, iPhone viewport): first launch seeds correctly → log a gym session with set completion + rest timer → finish summary shows comparison to 30 Nov → log run, intervals, ride → add meal, water → check-in shows suggestion → import sample Health payload → export, wipe, restore → offline reload works.
- Lighthouse PWA/installability check.
- User verifies on device: install to Home Screen, Shortcut sync.

## 10. Deliverables
Source code; deployed app on GitHub Pages; `README.md` (run/build/deploy); `docs/install-iphone.md`; `docs/apple-health.md` (Shortcut step-by-step, limitations, future native path).

## 11. Left to the builder
Exact component structure, chart library choice (uPlot vs custom SVG), copy text, icon artwork, animation details, exact pace-ratio constants (documented + tested).
