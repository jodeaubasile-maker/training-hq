# TRAINING HQ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build TRAINING HQ, a local-first, installable iPhone PWA for one athlete covering gym, running, intervals, cycling, half-marathon plan, body composition, nutrition, recovery and Apple Health import via an iOS Shortcut.

**Architecture:** Vite + TypeScript + Preact single-page app with a hash router. All logic that computes a number lives in pure functions under `src/domain/` (unit-tested). All persistence goes through repositories in `src/data/` over Dexie/IndexedDB. Screens in `src/screens/` only compose domain + data + `src/ui/` components. Service worker via vite-plugin-pwa makes it fully offline. Deployed to GitHub Pages by GitHub Actions.

**Tech Stack:** Node 22, Vite 8, TypeScript, Preact 11 (`@preact/preset-vite`), Dexie 4, vite-plugin-pwa 2, Vitest 5 + fake-indexeddb 6 + @testing-library/preact, Playwright (pre-installed Chromium). Charts are hand-written SVG components (no chart library).

**Spec:** `docs/superpowers/specs/2026-12-01-training-hq-design.md`. Read it before any task. Section refs below (§) point into it.

## Global Constraints

- Never display a number the user didn't record or import, except values the spec marks as calculated (pace, speed, BMI, volume, e1RM, Riegel prediction, EWMA trend, kcal targets), which must carry an "estimate" label where the spec says so. Missing → "—" plus an empty-state hint, never `0`.
- Manual data is never overwritten by imports. Seed runs only when the DB is empty. Migrations are additive and snapshot first.
- No network calls except Open Food Facts, and only when the user enabled it in Settings (default off).
- No analytics, no third-party scripts, no fonts from CDNs (system font stack).
- en-GB copy, metric units, weeks start Monday, 24h time. "Today" = device local date (tests run with `TZ=Europe/Madrid`).
- Never use the word "HealthKit" for this version's feature; the feature is "Apple Health import (via Shortcut)".
- Design tokens (§8.1): bg `#0B0C0E`, card `#15171A`, border `#23262B`, radius 20px, accent `#C6FF3D`; running cyan `#3DD9FF`, strength violet `#A78BFA`, nutrition amber `#FFB547`, sleep sky `#7CB8FF`; text `#F2F3F5`, muted `#8A8F98`. Tabular numerals on every metric.
- Touch targets ≥ 48px; bottom nav ≥ 56px + `env(safe-area-inset-bottom)`.
- Progression and calorie changes are suggestions only; nothing changes a target without a user tap.
- Alcohol tracking is out of scope. Do not add it.
- Date keys are local `YYYY-MM-DD` strings (`DayKey`); timestamps are ISO strings.

## Review Focus

1. **Decimal comma input** ("72,5" from an iPhone set to a Spanish/European region) in any numeric field → parsed as 72.5, never NaN or 725. Test in Task 2 (`parseDecimal`).
2. **App killed mid-workout** (iOS evicts backgrounded PWAs) → reopening the Gym tab restores the in-progress session with all sets. Test in Task 5 (E2E reload mid-session).
3. **Entries just after midnight / week boundaries** → a meal at 00:30 on Monday belongs to Monday and to the new week (Monday start). Tests in Task 2 (`dayKey`, `weekStart`).
4. **Restoring a malformed or future-schema backup** → rejected with a clear message and zero changes to existing data. Test in Task 14.
5. **Rest timer while the phone is locked** → on return the timer shows true remaining time (timestamp maths, not interval ticks). Test in Task 4 (`restRemaining`).

---

## File Structure

```
index.html, vite.config.ts, tsconfig.json, playwright.config.ts, package.json
.github/workflows/deploy.yml
public/icons/ (icon-192.png, icon-512.png, apple-touch-icon.png, maskable-512.png)
src/main.tsx                     app bootstrap: open DB, seed, persist(), render
src/app.tsx                      router + layout + bottom nav
src/router.ts                    tiny hash router: useRoute(), navigate()
src/ui/tokens.css, base.css      design tokens, reset, typography
src/ui/{Card,Stat,Ring,ProgressBar,Sheet,Stepper,Chip,SegmentedControl,EmptyState,BottomNav,NumberField}.tsx
src/ui/charts/{LineChart,BarChart,Sparkline}.tsx
src/domain/dates.ts              dayKey, weekStart, addDays, range helpers
src/domain/numbers.ts            parseDecimal, round helpers
src/domain/pace.ts               pace/speed conversion, riegel, training paces
src/domain/gym.ts                volume, e1RM, PRs, progression, rest timer
src/domain/trend.ts              EWMA, weekly deltas, BMI
src/domain/hmPlan.ts             half-marathon plan generator
src/domain/nutrition.ts          day targets, macros, kcal suggestion
src/domain/recovery.ts           recovery rules
src/domain/insights.ts           insight generators
src/domain/milestones.ts         PRs & milestones list
src/data/types.ts                all record types
src/data/db.ts                   Dexie schema + migrations + snapshots
src/data/repos.ts                CRUD per store
src/data/seed.ts                 baseline profile, exercises, templates, 30 Nov session, plan
src/data/backup.ts               export / validate / restore (merge|replace) / delete
src/data/healthImport.ts         Shortcut payload parse + import
src/data/foodApi.ts              Open Food Facts (opt-in)
src/screens/overview/Overview.tsx
src/screens/training/{TrainingHome,GymSession,GymSummary,TemplateEditor,RunLog,IntervalRun,RideLog,PlanWeek}.tsx
src/screens/health/{HealthHome,BodyMetricForm,DailyHealthForm,CheckIn,HealthSync}.tsx
src/screens/nutrition/{NutritionHome,MealForm,FoodSearch}.tsx
src/screens/progress/Progress.tsx
src/screens/settings/{Settings,DataControls,Permissions}.tsx
tests/unit/*.test.ts             Vitest
tests/e2e/*.spec.ts              Playwright
tests/fixtures/health-payload.json
docs/install-iphone.md, docs/apple-health.md, README.md
```

---

### Task 1: Scaffold, app shell, design system, PWA, deploy workflow

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `playwright.config.ts`, `src/main.tsx`, `src/app.tsx`, `src/router.ts`, `src/ui/*`, `public/icons/*`, `.github/workflows/deploy.yml`, `.gitignore`
- Test: `tests/e2e/shell.spec.ts`

**Interfaces:**
- Produces: `useRoute(): { path: string; params: Record<string,string> }`, `navigate(path: string): void`. Routes: `#/overview` (default), `#/training`, `#/health`, `#/nutrition`, `#/progress`, `#/settings`, plus sub-routes added by later tasks.
- Produces UI components (props are the implementer's call, but names are fixed): `Card`, `Stat` (big number + unit + label + optional delta), `Ring`, `ProgressBar`, `Sheet` (bottom sheet), `Stepper` (± buttons around a `NumberField`), `NumberField` (uses `parseDecimal` from Task 2, `inputmode="decimal"`), `Chip`, `SegmentedControl`, `EmptyState`, `BottomNav`, `LineChart`, `BarChart`, `Sparkline`.

- [ ] **Step 1:** `git init`, `npm init`, install: `preact`, `dexie`; dev: `vite`, `@preact/preset-vite`, `typescript`, `vite-plugin-pwa`, `vitest`, `fake-indexeddb`, `@testing-library/preact`, `jsdom`, `@playwright/test` (version matching the pre-installed Playwright: check `node -e "console.log(require('playwright/package.json').version)"`). Scripts: `dev`, `build`, `preview`, `test` (vitest run), `e2e` (playwright test --trace off).
- [ ] **Step 2:** `vite.config.ts`: `base: './'`, Preact preset, VitePWA `registerType: 'autoUpdate'`, workbox precache all assets, manifest `{ name: 'TRAINING HQ', short_name: 'TRAINING HQ', display: 'standalone', background_color: '#0B0C0E', theme_color: '#0B0C0E', start_url: './#/overview', icons: 192/512/maskable }`. Vitest env `jsdom`, `setupFiles` imports `fake-indexeddb/auto`, `process.env.TZ = 'Europe/Madrid'` in config.
- [ ] **Step 3:** `index.html`: viewport `width=device-width, initial-scale=1, viewport-fit=cover`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style=black-translucent`, `apple-mobile-web-app-title=TRAINING HQ`, apple-touch-icon. Icons: generate PNGs (lime "HQ" monogram on #0B0C0E) with a small Node script using Playwright screenshot of an SVG; commit the PNGs.
- [ ] **Step 4: Write the failing E2E test** `tests/e2e/shell.spec.ts`:
  - `bottom nav switches between five sections`: visit `/`, expect heading "Overview"; tap each of Training/Health/Nutrition/Progress; expect URL hash and heading to match; active tab has `aria-current="page"`.
  - `manifest is linked and valid`: fetch `manifest.webmanifest`, expect `name === 'TRAINING HQ'`, `display === 'standalone'`.
  - Playwright config: `use: { ...devices['iPhone 15'], browserName: 'chromium' }` (WebKit isn't installed here), `webServer: npm run build && npm run preview -- --port 4173`, `TZ: 'Europe/Madrid'`.
- [ ] **Step 5:** Run `npm run e2e` → FAIL (no app).
- [ ] **Step 6:** Implement router, `app.tsx` layout (scrolling content + fixed `BottomNav` with five icon+label tabs, settings gear in the Overview header), tokens/base CSS, placeholder screens with headings, and the UI components listed above. Charts: SVG with `viewBox`, responsive width, axis labels in muted colour, no animation when `prefers-reduced-motion`.
- [ ] **Step 7:** `npm run e2e` → PASS. `npm run build` → no TS errors.
- [ ] **Step 8:** `.github/workflows/deploy.yml`: on push to `main`, Node 22, `npm ci`, `npm test`, `npm run build`, `actions/upload-pages-artifact` from `dist`, `actions/deploy-pages`. Commit: `feat: app shell, design system, PWA manifest, deploy workflow`.

---

### Task 2: Domain primitives — dates, numbers, pace

**Files:**
- Create: `src/domain/dates.ts`, `src/domain/numbers.ts`, `src/domain/pace.ts`
- Test: `tests/unit/dates.test.ts`, `tests/unit/numbers.test.ts`, `tests/unit/pace.test.ts`

**Interfaces:**
- Produces:
  - `type DayKey = string` (`YYYY-MM-DD`)
  - `dayKey(d: Date | string): DayKey`, `today(): DayKey`, `addDays(k: DayKey, n: number): DayKey`, `weekStart(k: DayKey): DayKey` (Monday), `daysBetween(a: DayKey, b: DayKey): number`, `dayRange(from: DayKey, to: DayKey): DayKey[]`, `weekday(k: DayKey): 0..6` (0 = Monday)
  - `parseDecimal(s: string): number | null`, `parseDuration(s: string): number | null` (seconds; accepts `h:mm:ss`, `mm:ss`, plain minutes)
  - `paceSecPerKm(distanceKm: number, durationSec: number): number`, `speedKmh(distanceKm, durationSec): number`, `paceToKmh(secPerKm: number): number`, `kmhToPace(kmh: number): number`, `formatPace(secPerKm: number): string` (`"4:44"`), `formatDuration(sec: number): string` (`"1:52:32"` / `"51:00"`), `parsePace(s: string): number | null` (accepts `"4:44"`, `"4.44"` → 284)
  - `riegel(d1m: number, t1s: number, d2m: number): number`
  - `trainingPaces(ref10kSec: number): { easy: [number, number]; tempo: [number, number]; interval: [number, number]; hmGoalPredicted: number }` (sec/km)
  - Constants: `HM_METERS = 21097.5`, `RACE_DATE: DayKey = '2027-02-14'`, `TARGET_HM_SEC = 6000`, `TARGET_PACE_SEC = 284`

- [ ] **Step 1: Write failing tests**
  - `dayKey(new Date('2026-12-06T23:30:00Z')) === '2026-12-07'` (TZ Madrid, UTC+1).
  - `weekStart('2026-12-01') === '2026-11-30'`; `weekStart('2026-12-06') === '2026-11-30'`; `weekStart('2026-12-07') === '2026-12-07'`.
  - `parseDecimal('72,5') === 72.5`; `parseDecimal('72.5') === 72.5`; `parseDecimal(' 1 234,5 ') === 1234.5`; `parseDecimal('abc') === null`; `parseDecimal('') === null`.
  - `parseDuration('51:00') === 3060`; `parseDuration('1:40:00') === 6000`; `parseDuration('45') === 2700`.
  - `paceSecPerKm(10, 3060) === 306`; `formatPace(284) === '4:44'`; `formatPace(359.6) === '6:00'` (rounds to nearest second, never `5:60`).
  - `paceToKmh(284)` ≈ 12.68 (2 dp); `kmhToPace(12) === 300`.
  - `parsePace('4.44') === 284`; `parsePace('4:44') === 284`.
  - `Math.round(riegel(10000, 3060, HM_METERS)) === 6752` and `formatDuration(6752) === '1:52:32'`.
  - `trainingPaces(3060)` → easy `[350, 379]`, tempo `[298, 304]`, interval `[280, 289]` (each rounded), `hmGoalPredicted === 320` (6752 / 21.0975, rounded).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement. Paces from `p10 = ref10kSec / 10`: easy `[p10×1.145, p10×1.24]`, tempo `[p10×0.975, p10×0.995]`, interval `[p10×0.915, p10×0.945]`, rounded to whole seconds. Dates via local `Date` arithmetic at noon to dodge DST.
- [ ] **Step 4:** `npm test` → PASS. Commit `feat(domain): dates, numbers, pace`.

---

### Task 3: Data layer — types, Dexie schema, repositories, seed, migration snapshots

**Files:**
- Create: `src/data/types.ts`, `src/data/db.ts`, `src/data/repos.ts`, `src/data/seed.ts`; Modify: `src/main.tsx`
- Test: `tests/unit/db.test.ts`, `tests/unit/seed.test.ts`

**Interfaces:**
- Produces types (all records extend `Base { id: string; createdAt: string; updatedAt: string; source: 'manual' | 'apple-health' | 'seed' | 'import' }`):
  - `Profile`, `Settings { foodDbEnabled: boolean; lastBackupAt: string | null; restDefaultSec: number; schemaVersion: number }`
  - `Exercise { name; category: 'push'|'pull'|'legs'|'core'|'arms'|'shoulders'; unit: 'kg'|'bodyweight'|'seconds'; incrementKg: number }`
  - `TemplateExercise { exerciseId; sets: number; repMin: number; repMax: number; restSec: number }` (for `seconds` unit, rep fields are seconds); `WorkoutTemplate { name; day: 0..6 | null; exercises: TemplateExercise[] }`
  - `GymSet { weight: number | null; reps: number | null; rir: number | null; done: boolean; note?: string }`; `GymSession { date: DayKey; templateId: string | null; status: 'in-progress' | 'done'; startedAt; finishedAt: string | null; exercises: { exerciseId; sets: GymSet[] }[]; notes: string }`
  - `RunType = 'easy'|'long'|'intervals'|'tempo'|'recovery'|'race'`; `IntervalRep { distanceM: number | null; durationSec: number | null; targetPaceSec: number | null; recoverySec: number; actualPaceSec: number | null; done: boolean }`; `Run { date; distanceKm; durationSec; type: RunType; mode: 'outdoor'|'treadmill'; avgHr; maxHr; elevationM; rpe; notes; intervals: IntervalRep[] | null; pendingDetails: boolean }` (optional numerics `number | null`)
  - `Ride { date; durationSec; distanceKm; avgSpeedKmh; avgHr; powerW; intensity: 'easy'|'moderate'|'hard' | null; calories; indoor: boolean; notes }`
  - `BodyMetric { at: string; date: DayKey; weightKg; bodyFatPct; muscleKg; leanKg; visceral; waterPct; boneKg }` (all optional `number | null`)
  - `DailyHealth { date: DayKey; steps; walkRunKm; activeKcal; restingKcal; restingHr; hrvMs; sleepH }` (optional; `id = \`${date}:${source}\``)
  - `Food { name; kcal; protein; carbs; fat; per: 'serving' | '100g'; barcode: string | null; favourite: boolean }`; `Meal { date; time; slot: 'breakfast'|'lunch'|'dinner'|'snack'; name; kcal; protein; carbs; fat; foodId: string | null; grams: number | null }`; `Water { date; ml }`
  - `CheckIn { date; sleepQuality; fatigue; soreness; motivation; hunger; notes }` (1–5 or null; sleepQuality/motivation 5 = good, fatigue/soreness/hunger 5 = high)
  - `DayType = 'upper'|'intervals'|'recovery'|'run-legs'|'rest'|'long'`; `PlannedSession { date; dayType: DayType; title; templateId: string | null; run: { type: RunType; distanceKm: number | null; detail: string; targetPaceSec: [number, number] | null } | null; edited: boolean; completedRef: string | null }`; `WeeklyTemplate { days: { dayType: DayType; title: string; templateId: string | null; kcal: number }[] }` (7 entries, Monday first)
  - `ImportLog { at; kind: 'health' | 'restore'; summary: string }`; `MigrationSnapshot { at; fromVersion: number; json: string }`
- Produces from `db.ts`: `db` (Dexie instance) with stores `profile, settings, exercises, templates, gymSessions, runs, rides, bodyMetrics, dailyHealth, foods, meals, water, checkins, weeklyTemplate, plan, importLog, migrationSnapshots`; indices on `date` where present; `SCHEMA_VERSION = 1`; `openDb(): Promise<void>` (writes a snapshot before upgrading an existing DB, keeps last 3).
- Produces from `repos.ts`: generic `repo<T>(table)` with `get(id)`, `all()`, `byDate(k)`, `range(from, to)`, `put(partial)` (stamps id/createdAt/updatedAt, default `source: 'manual'`), `remove(id)`; and `useLive<T>(query: () => Promise<T>, deps): T | undefined` (Dexie `liveQuery` hook).
- Produces from `seed.ts`: `seedIfEmpty(): Promise<boolean>`, constants `SEED_DATE = '2026-11-30'`, template ids `'tpl-upper-a'`, `'tpl-lower'`, `'tpl-upper-b'`.

- [ ] **Step 1: Write failing tests** (`fake-indexeddb`, fresh DB per test)
  - `seedIfEmpty seeds once`: first call returns true; second returns false; `gymSessions.count() === 1`.
  - `30 Nov session matches the baseline`: session date `'2026-11-30'`, status `'done'`, notes `'Good feelings'`, 8 exercises in order Bench press, Seated cable row, Incline dumbbell press, Lat pulldown, Lateral raises, Cable triceps extension, Dumbbell biceps curl, Plank; bench = 4 sets of 70×8; lat pulldown = 3 sets of 65×10 each with `note: 'reported 10–12'`; plank = 3 sets `weight null, reps 60` with exercise unit `'seconds'`; all sets `done: true`, `rir: null`.
  - `profile baseline`: weight 85.7, bodyFat 21, muscle 45.3, height 180, birthYear 1990, ref10kSec 3060, raceDate `'2027-02-14'`, targetSec 6000, target weight 82–83, target BF 18; `source: 'seed'`.
  - `seeded body metric`: one `BodyMetric` on `'2026-11-30'` with 85.7 / 21 / 45.3, `source: 'seed'`.
  - `weekly template kcal`: Mon..Sun = 2500, 2750, 2350, 2750, 2300, 2500, 2900 with dayTypes upper, intervals, recovery, run-legs, rest, upper, long.
  - `Lower and Upper B templates have no seeded weights` (no `gymSessions` for them; template exercise lists per §8.3).
  - `migration snapshot`: create DB at version 1 with data, simulate upgrade to a test version 2 schema → `migrationSnapshots.count() === 1` and its JSON contains the existing session.
  - `put never changes source of existing record unless given`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement. Seed decision recorded: lat pulldown reps seeded as 10 (lower bound of the reported 10–12) with the set note. Upper A rep ranges for targets: bench 8–10, row 10–12, incline 10–12, pulldown 10–12, lateral 15–20, triceps 12–15, curl 12–15, plank 60 s. Increments: barbell/cable 2.5, dumbbells 2. Rest defaults: compounds 120 s, others 75 s, plank 60 s. `seedIfEmpty` also calls `generatePlan` (Task 7) — until Task 7 lands, leave a `TODO(task7)` call site stub that writes no plan; Task 7 wires it.
- [ ] **Step 4:** `main.tsx`: `await openDb(); await seedIfEmpty(); navigator.storage?.persist?.()` then render.
- [ ] **Step 5:** `npm test` → PASS. Commit `feat(data): schema, repositories, baseline seed`.

---

### Task 4: Gym domain logic

**Files:**
- Create: `src/domain/gym.ts`
- Test: `tests/unit/gym.test.ts`

**Interfaces:**
- Consumes: `GymSession`, `GymSet`, `Exercise`, `TemplateExercise` (Task 3)
- Produces:
  - `sessionStats(s: GymSession, exercises: Map<string, Exercise>): { sets: number; reps: number; volumeKg: number; timedSec: number }` — only `done` sets; volume excludes `bodyweight`/`seconds` exercises; timed sets sum into `timedSec`.
  - `e1rm(weight: number, reps: number): number` (Epley `w × (1 + reps/30)`, 1 dp; reps 1 → weight)
  - `type PR = { exerciseId; kind: 'weight' | 'e1rm' | 'set-volume'; value: number; date: DayKey }`
  - `personalRecords(history: GymSession[], exerciseId: string): PR[]` (best of each kind over done sessions)
  - `newPRs(session: GymSession, history: GymSession[]): PR[]` (beats every earlier session strictly)
  - `lastPerformance(history: GymSession[], exerciseId: string, before: DayKey): { date: DayKey; sets: GymSet[] } | null`
  - `progressionSuggestion(t: TemplateExercise, ex: Exercise, last: GymSet[], prev: GymSet[] | null): { action: 'increase' | 'hold'; toKg: number | null; reason: string }`
  - `compareToPrevious(curr, prev): { volumeDelta: number; repsDelta: number } | null`
  - `restRemaining(startedAtMs: number, durationSec: number, nowMs: number): number` (seconds, floor at 0)

- [ ] **Step 1: Write failing tests**
  - `sessionStats(seeded 30 Nov)` → `{ sets: 26, reps: 249, volumeKg: 9195, timedSec: 180 }`.
  - `e1rm(70, 8) === 88.7`; `e1rm(100, 1) === 100`.
  - `progressionSuggestion` bench (repMax 10) with last = 4×70×10 all `rir: 2` → `{ action: 'increase', toKg: 72.5 }`.
  - with last = 4×70×10, `rir: null`, prev = same → increase; with `rir: null` and prev null → hold, reason mentions "repeat once more".
  - with last = 70×8,8,7,6 → hold; with any set `rir: 0` → hold.
  - `newPRs` with a session bench 72.5×8 vs seeded history → includes `kind: 'weight'` and `'e1rm'`.
  - `restRemaining(0, 120, 45_000) === 75`; `restRemaining(0, 120, 600_000) === 0` (screen-lock case).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit `feat(domain): gym stats, PRs, progression, rest timer`.

---

### Task 5: Gym tracker UI

**Files:**
- Create: `src/screens/training/TrainingHome.tsx`, `GymSession.tsx`, `GymSummary.tsx`, `TemplateEditor.tsx`
- Test: `tests/e2e/gym.spec.ts`

**Interfaces:**
- Consumes: repos (Task 3), `gym.ts` (Task 4), UI kit (Task 1)
- Produces routes: `#/training` (segmented Gym / Run / Bike / Plan; Run, Bike, Plan panes filled by Tasks 6–7), `#/training/gym/:sessionId`, `#/training/gym/:sessionId/summary`, `#/training/templates/:templateId`.

Behaviour (§8.3): "Start today's workout" uses today's planned `templateId` (else template picker). Creating a session copies template exercises; each set prefilled from `lastPerformance` (weight, reps) or blank if none. Exercise card header shows name, "Last: 70 × 8 · 8 · 8 · 8 (30 Nov)", target "4 × 8–10", PR badge, suggestion chip (tap = apply weight to all undone sets). Set row: weight `Stepper` (± `incrementKg`), reps `Stepper`, RIR chips 0/1/2/3+, large ✓. ✓ marks done and starts rest timer (`restStartedAt` kept in component state + `localStorage` key `thq.rest`, rendered by `restRemaining`; `navigator.vibrate?.(200)` at 0). Add set (copies last set), remove set (swipe or ⋯ menu), add exercise (library sheet), reorder (up/down in ⋯ menu), notes. Every change writes the session (`status: 'in-progress'`) immediately. Finish → `status: 'done'`, `finishedAt`, route to summary: sets, reps, volume, timed, Δ vs previous session of same template, new PRs. Training home shows an "In progress" card resuming any `in-progress` session.

- [ ] **Step 1: Write failing E2E tests** (`gym.spec.ts`, fresh storage each test, clock fixed `2026-12-07T09:00` Monday via `page.clock.setFixedTime`)
  - `start upper A shows last performance`: Training → Start today's workout → Bench press card shows "Last: 70 × 8" and weight field value `70`.
  - `complete a set starts rest timer`: tap first set ✓ → rest bar visible with text matching `/^1:5\d|2:00$/`.
  - `session survives reload`: change bench set 1 weight to `72,5` (decimal comma), tick it, `page.reload()` → session resumes with `72.5` and the set done.
  - `finish shows summary vs 30 Nov`: tick all sets → Finish → summary shows "Total sets", volume, a comparison line, and "New PR" for Bench press.
  - `template edit persists`: edit Lower template, add exercise "Hip thrust", reload, still there.
- [ ] **Step 2:** `npm run e2e -- gym` → FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit `feat(training): gym logger with rest timer, PRs and summary`.

---

### Task 6: Running, intervals and cycling

**Files:**
- Create: `src/screens/training/RunLog.tsx`, `IntervalRun.tsx`, `RideLog.tsx`; `src/domain/running.ts`
- Test: `tests/unit/running.test.ts`, `tests/e2e/run.spec.ts`

**Interfaces:**
- Consumes: `pace.ts` (Task 2), `Run`, `Ride` (Task 3)
- Produces in `running.ts`:
  - `weeklyKm(runs: Run[], weeks: number, endDay: DayKey): { week: DayKey; km: number }[]` (Monday keys, zero weeks included as 0 — a week with no runs genuinely is 0 km)
  - `monthlyKm(runs, months, endDay): { month: string; km: number }[]`
  - `avgPaceByType(runs): Record<RunType, { date: DayKey; paceSec: number }[]>`
  - `longestRun(runs): Run | null`
  - `runPRs(runs): { label: '1 km'|'5 km'|'10 km'|'Half marathon'; durationSec: number; date: DayKey }[]` — whole runs only, distance ≥ label distance and within +3%, time scaled to exact distance by pace
  - `bestPrediction(runs, profile, today: DayKey): { sec: number; basis: 'run' | 'baseline'; date: DayKey | null }` — qualifying run: type `race` or `tempo`, ≥ 5 km, within 42 days; best Riegel result; else latest qualifying older run (date shown); else baseline 3060 s 10k
  - `INTERVAL_PRESETS: { id; name; reps: Omit<IntervalRep,'actualPaceSec'|'done'|'targetPaceSec'>[] }[]` — 5×800 m (rec 120 s), 6×1 km (rec 90 s), 3×2 km (rec 120 s), 4×1 mile (rec 120 s), Tempo 20 min, Tempo 30 min
- Routes: `#/training/run/new`, `#/training/run/:id`, `#/training/run/:id/intervals`, `#/training/ride/new`, `#/training/ride/:id`.

Behaviour (§8.4–8.5): Run form: date, type chips, mode toggle (outdoor/treadmill), distance + duration (`parseDuration`) → live pace AND km/h (treadmill shows km/h first). Optional HR avg/max, elevation, RPE 1–10, notes. Interval builder: choose preset or custom (reps, distance or time, recovery), target as pace (outdoor) or km/h (treadmill), defaulting to `trainingPaces(...).interval[0]`. Interval run mode: full-screen card "Rep 3 of 5 · 800 m @ 4:42 /km (12.8 km/h)", recovery countdown (`restRemaining`), actual pace/speed input, Done. Run pane of Training home: weekly km bar chart (12 weeks), monthly km (6 months), pace evolution line per type, longest run, PRs, prediction card ("1:52:32 · estimate from your reported 10k"). Ride form per §7 with indoor toggle; Bike pane shows weekly minutes bars and list.

- [ ] **Step 1: Unit tests:** `weeklyKm` over runs on 2026-11-30 (5 km) and 2026-12-06 (10 km) and 2026-12-07 (8 km) with endDay `2026-12-07`, 2 weeks → `[{week:'2026-11-30',km:15},{week:'2026-12-07',km:8}]`; `runPRs` 10.2 km in 51:00 → 10 km PR 50:00 (pace scaled); 9.9 km run gives no 10 km PR; `bestPrediction` with no runs → `{ sec: 6752, basis: 'baseline' }`; with a 5 km tempo in 23:00 dated today → basis `'run'`, sec = `riegel(5000,1380,HM)` rounded.
- [ ] **Step 2: E2E:** `log outdoor run shows pace and speed` (10 km, `51:00` → "5:06 /km" and "11.8 km/h"); `treadmill interval session` (preset 5×800 m, treadmill, target `12,8` km/h → rep card shows "4:41 /km"; complete 5 reps → saved run type intervals with 5 done reps); `log indoor ride` appears in Bike list.
- [ ] **Step 3:** FAIL → implement → PASS. Commit `feat(training): running, intervals, cycling`.

---

### Task 7: Weekly plan & half-marathon plan

**Files:**
- Create: `src/domain/hmPlan.ts`, `src/screens/training/PlanWeek.tsx`; Modify: `src/data/seed.ts` (wire plan generation)
- Test: `tests/unit/hmPlan.test.ts`, `tests/e2e/plan.spec.ts`

**Interfaces:**
- Consumes: `WeeklyTemplate`, `PlannedSession`, `trainingPaces`, dates
- Produces:
  - `generatePlan(start: DayKey, race: DayKey, wt: WeeklyTemplate, paces: ReturnType<typeof trainingPaces>): PlannedSession[]` — every day from `weekStart(start)` to `race` inclusive.
  - `rebuildPlan(existing: PlannedSession[], fresh: PlannedSession[], today: DayKey): PlannedSession[]` — keeps every session with `edited || completedRef` and every session before `today`; replaces the rest.
  - `repacePlan(existing: PlannedSession[], paces, today): PlannedSession[]` — updates `run.targetPaceSec` on future, non-edited sessions only.
  - `planForDate(k: DayKey): Promise<PlannedSession | undefined>` (in repos)

Plan content (§8.6), week n = 1..11 counted from `weekStart(start)` (`2026-11-30` for a 1 Dec start):
- Sunday long run km: `[12, 13, 14, 11, 15, 16, 17, 14, 18.5, 13]` for weeks 1–10; week 11 Sunday = race "Barcelona Half Marathon" 21.1 km, type `race`, target `[284, 284]`. If the plan is generated later and has fewer weeks, take the **last** N entries.
- Tuesday intervals: w1 6×400 m, w2 5×800 m, w3 6×800 m, w4 5×800 m, w5 5×1 km, w6 3×2 km, w7 6×1 km, w8 4×1 km, w9 3×3 km @ goal pace (284), w10 4×1 km, w11 4×400 m sharpener. Interval target = `paces.interval`, except w9 = `[284, 284]`.
- Thursday easy run km: `[6, 6, 7, 6, 7, 8, 8, 6, 8, 6, 5]`, easy pace; weeks 1–9 also lower body (`tpl-lower`); week 10 title "Easy run + light legs"; week 11 run only ("Easy 5 km + 4 strides").
- Long runs use easy pace; Mon & Sat use `tpl-upper-a` / `tpl-upper-b` (week 11 Saturday: "Rest or easy 20 min shakeout", no template); Wed recovery bike + mobility; Fri rest.

PlanWeek UI: week strip (Mon–Sun) with prev/next week, each day card shows title, detail, target pace range, status (done when a matching run/session exists on that date). Tap day → edit sheet (change day type, title, run distance, template) → saves `edited: true`. "Rebuild plan from today" button with confirm text "Keeps your edited and completed sessions." Weekly template editor (Settings or Plan pane) edits `WeeklyTemplate` (day types, titles, templates, kcal) — affects future rebuilds and nutrition targets.

- [ ] **Step 1: Unit tests:** `generatePlan('2026-12-01','2027-02-14', seededTemplate, trainingPaces(3060))` → first date `'2026-11-30'`, last `'2027-02-14'` with `run.type === 'race'`; length 77; Sunday 2026-12-06 long 12 km; Sunday 2027-01-31 long 18.5 km; Tuesday 2027-01-26 detail contains "3 × 3 km" and target `[284,284]`; no week's long run exceeds the previous non-cutback week by > 2 km (iterate); `rebuildPlan` keeps an edited future session and replaces an unedited one; `repacePlan` doesn't touch edited or past sessions.
- [ ] **Step 2: E2E:** Plan pane shows today's session; edit Thursday distance to 7 km → reload → still 7 km and shows "Edited".
- [ ] **Step 3:** FAIL → implement (+ wire `seedIfEmpty` to store `generatePlan(today(), RACE_DATE, ...)`) → PASS. Commit `feat(training): weekly and half-marathon plan`.

---

### Task 8: Body composition & daily health (Health tab)

**Files:**
- Create: `src/domain/trend.ts`, `src/screens/health/HealthHome.tsx`, `BodyMetricForm.tsx`, `DailyHealthForm.tsx`
- Test: `tests/unit/trend.test.ts`, `tests/e2e/health.spec.ts`

**Interfaces:**
- Produces:
  - `ewma(points: { date: DayKey; value: number }[], alpha = 0.25): { date: DayKey; value: number }[]` — one output per input point (no gap filling); daily duplicates averaged first.
  - `trendSummary(points, today, days = 14): { current: number | null; deltaWeek: number | null; direction: 'down'|'stable'|'up' | null; n: number }` — `current` null when < 3 points in window; `stable` when |slope| < 0.1 kg/week; `deltaWeek` = trend now vs trend 7 days ago (null if no point that old).
  - `bmi(weightKg: number, heightCm: number): number` (1 dp)
  - `mergeDaily(rows: DailyHealth[]): Record<DayKey, DailyHealth>` — per field: manual value wins over apple-health for the same date; else most recent `updatedAt`.
  - `bucket(points, range: 'D'|'W'|'M'|'Y')`: D = daily points (last 30 d), W = weekly averages (last 26 w), M = monthly averages (24 m), Y = yearly.

Behaviour (§8.10 Health part): body cards (weight trend + Δ week, BF %, muscle, BMI with "calculated" label) each with sparkline; range control D/W/M/Y; charts weight, BF %, muscle, weight-vs-BF overlay (two y-axes); daily health list (steps, active/resting kcal, RHR, HRV, sleep) with source badge; "+" sheet for body metric or daily metric (all fields optional). Missing → "—".

- [ ] **Step 1: Unit tests:** `ewma` of [85.7, 85.3, 85.9] dates consecutive → last = 85.68 (2 dp; alpha 0.25: 85.7 → 85.6 → 85.675); `trendSummary` with 2 points → `current: null`; 14 flat points → `stable`; `bmi(85.7,180) === 26.5`; `mergeDaily` manual steps 9000 + health steps 9500 same date → 9000, while health-only `hrvMs` survives.
- [ ] **Step 2: E2E:** add weight `84,9` today → weight card shows latest reading "84.9 kg" with caption "Trend after 3 weigh-ins" (only 2 readings exist); resting HR card shows "—" with hint "Sync from Apple Health or add manually".
- [ ] **Step 3:** FAIL → implement → PASS. Commit `feat(health): body composition and daily metrics`.

---

### Task 9: Nutrition

**Files:**
- Create: `src/domain/nutrition.ts`, `src/data/foodApi.ts`, `src/screens/nutrition/NutritionHome.tsx`, `MealForm.tsx`, `FoodSearch.tsx`
- Test: `tests/unit/nutrition.test.ts`, `tests/e2e/nutrition.spec.ts`

**Interfaces:**
- Produces:
  - `dayTargets(k: DayKey, wt: WeeklyTemplate, plan?: PlannedSession): { kcal: number; protein: 170; fatRange: [75, 85]; fat: 80; carbs: number }` — kcal from the planned session's `dayType` mapped through the weekly template kcal for that dayType (fallback: weekday entry); `carbs = round((kcal − 170×4 − 80×9) / 4)`.
  - `dayTotals(meals: Meal[]): { kcal; protein; carbs; fat }`
  - `kcalSuggestion(input: { weighIns: { date: DayKey; value: number }[]; today: DayKey; weeksStalled: number; adherence: number; hungerAvg: number | null; poorRecoveryDays: number }): { deltaKcal: number; dayTypes: DayType[]; reason: string } | null`
  - `weeklySummary(meals, wt, plan, weekStartKey): { avgKcal; avgProtein; proteinDaysHit: number; days: { date; kcal; target }[] }` (protein hit = ≥ 160 g, i.e. within 10 g of 170)
  - `foodApi.search(q: string): Promise<Food[]>`, `foodApi.byBarcode(code: string): Promise<Food | null>` — `https://world.openfoodfacts.org/cgi/search.pl?search_terms=…&json=1&page_size=20` and `/api/v2/product/{code}.json`; per 100 g from `nutriments` `energy-kcal_100g`, `proteins_100g`, `carbohydrates_100g`, `fat_100g`; throws `FoodDbDisabledError` when `settings.foodDbEnabled` is false.

kcalSuggestion rules (§8.7): `null` if < 5 weigh-ins in last 14 days. Weekly rate = EWMA slope over 14 days. Rate < −0.6 kg/wk → `+150` on all day types, reason "Losing faster than 0.5 kg/week". Rate > −0.1 and `weeksStalled ≥ 3` and `adherence ≥ 0.8` and (`hungerAvg` null or < 4) and `poorRecoveryDays === 0` → `−100` on `['recovery', 'rest']` only. Otherwise `{ deltaKcal: 0, … reason: 'On track — no change' }`. Never includes `intervals`, `run-legs`, `long`. Accepting writes the new kcal into `WeeklyTemplate`.

Behaviour: header ring (consumed / target, remaining), macro bars P/C/F vs targets, "initial estimate" label on targets; meal slots with entries; add sheet: quick add (name, kcal, P, C, F), from saved/favourite/recent foods (with grams for per-100 g), copy yesterday's slot; water quick-add 250/500 ml + total; weekly summary card; suggestion card when non-null and non-zero (Accept / Not now). Food search tab only visible when enabled; enabling in Settings shows "Searches are sent to Open Food Facts. No health data is sent." Barcode: `BarcodeDetector` if present, else manual code field.

- [ ] **Step 1: Unit tests:** `dayTargets('2026-12-01', seeded, tuesdayIntervals).kcal === 2750` and `carbs === 338`; Sunday long → 2900; `kcalSuggestion` with 4 weigh-ins → null; fast loss (−0.8/wk over 14 d, 7 points) → `+150`; stalled 3 weeks, adherence 0.9, hunger 2 → `−100` with `dayTypes` `['recovery','rest']`; same but hunger 4 → delta 0; `foodApi.search` throws when disabled (mock settings).
- [ ] **Step 2: E2E:** add meal "Chicken rice" 650 kcal 55 P 70 C 12 F → ring remaining = target − 650; protein bar shows "55 / 170 g"; water +500 → "500 ml".
- [ ] **Step 3:** FAIL → implement → PASS. Commit `feat(nutrition): targets, logging, water, weekly summary, optional food DB`.

---

### Task 10: Recovery check-in and suggestion

**Files:**
- Create: `src/domain/recovery.ts`, `src/screens/health/CheckIn.tsx`
- Test: `tests/unit/recovery.test.ts`

**Interfaces:**
- Produces: `recoverySuggestion(input: { checkin: CheckIn | null; daily: DailyHealth[] /* last 30 days merged */; recentHard: DayKey[] /* dates of intervals/tempo/long/race runs and Lower sessions */; today: DayKey; plannedToday: PlannedSession | undefined }): { level: 'as-planned' | 'reduce' | 'active-recovery' | 'rest'; reasons: string[] } | null`

Rules (§8.8): returns `null` if no check-in today and fewer than 7 days of RHR/HRV baseline. Flags: fatigue ≥ 4, soreness ≥ 4, sleepQuality ≤ 2, motivation ≤ 1, `sleepH` today < 6, RHR today > 7-day-prior mean + 5 (only with ≥ 7 prior values), HRV today < 0.85 × 7-day-prior mean (same guard), two hard sessions in the previous 48 h and today planned hard. Level: `rest` if fatigue = 5 or soreness = 5 or ≥ 4 flags; `active-recovery` if 2–3 flags; `reduce` if 1 flag; else `as-planned`. Each flag adds a human reason, e.g. "Soreness 4/5", "Resting HR 6 bpm above your 7-day average".

CheckIn UI: five rows of 1–5 tap chips (labels: Sleep quality, Fatigue, Soreness, Motivation, Hunger), notes, Save; result card with level + reasons. Shown on Health tab and as "Morning check-in" card on Overview until done today.

- [ ] **Step 1: Unit tests:** no check-in + no data → null; all good → `as-planned`; soreness 4 → `reduce` with reason "Soreness 4/5"; fatigue 4 + sleepQuality 2 → `active-recovery`; fatigue 5 → `rest`; RHR flag ignored with only 6 days of baseline; RHR flag applied with 7 days (baseline 52, today 58).
- [ ] **Step 2:** FAIL → implement → PASS. Commit `feat(recovery): check-in and rule-based suggestion`.

---

### Task 11: Apple Health import via Shortcut

**Files:**
- Create: `src/data/healthImport.ts`, `src/screens/health/HealthSync.tsx`, `tests/fixtures/health-payload.json`, `docs/apple-health.md`
- Test: `tests/unit/healthImport.test.ts`, `tests/e2e/healthSync.spec.ts`

**Interfaces:**
- Produces:
  - `type HealthSample = { type: 'steps'|'walkRunDistance'|'activeEnergy'|'restingEnergy'|'weight'|'bodyFat'|'leanMass'|'restingHR'|'hrv'|'sleep'|'workout'; start: string; end: string; value: number | string; unit?: string; meta?: Record<string, unknown> }`
  - `parseHealthPayload(text: string): { ok: true; samples: NormalizedSample[] } | { ok: false; error: string }` — requires `source === 'thq-shortcut'`, `version === 1`; normalizes numbers via `parseDecimal` (strips unit text), dates (ISO, or Shortcuts' `"1 Dec 2026 at 07:02"` / `"01/12/2026, 07:02"` formats), units (lb→kg ×0.45359237, mi→km ×1.609344, kJ→kcal ÷4.184, sleep `min`→h ÷60, body fat ≤ 1 → ×100).
  - `previewImport(samples): Promise<ImportSummary>` and `applyImport(samples): Promise<ImportSummary>`; `ImportSummary = { bodyNew: number; bodyDuplicate: number; daysUpdated: number; workoutsNew: number; workoutsDuplicate: number; skipped: { type: string; reason: string }[] }`

Import rules (§6.3): weight/bodyFat/leanMass samples with the same `start` (to the minute) merge into one `BodyMetric` (`source: 'apple-health'`); duplicate = same `at` and same values already present. Daily types write `DailyHealth` id `${date}:apple-health` (replacing only that imported row; manual rows untouched). Workouts (`meta.activity`: running/cycling/other, `meta.distanceKm`, duration from start/end, `meta.avgHr`) → `Run` or `Ride` with `pendingDetails: true`, `source: 'apple-health'`, type `easy` placeholder shown as "Add details"; dedup by start time ±2 min. Writes an `ImportLog`. Re-applying the same payload → all duplicates, nothing changed.

UI (`#/health/sync`): explainer, "Sync from Apple Health" button (`navigator.clipboard.readText()`; on failure show textarea paste fallback), "Import file" (`<input type=file accept=".json,.txt">`), preview card with counts, Import button, last sync time. Overview & Training show pending imported workouts ("Imported run · 8.2 km · 44:10 — Add details").

`docs/apple-health.md`: what it does and doesn't do (not HealthKit; Shortcut reads Health with per-category permission; manual tap to sync); step-by-step Shortcut build (actions: for each type *Find Health Samples* where Type is X, Start Date is in the last 7 days, Group By Day, Fill Missing: off; *Repeat with Each* → *Dictionary* {type,start,end,value,unit}; workouts via *Find Health Samples → Workouts*; *Dictionary* wrapper with source/version/exportedAt; *Get Dictionary*… → *Copy to Clipboard*; *Show Notification*); first-sync 30-day variant; Personal Automation setup; troubleshooting; payload schema; future native (Capacitor + HealthKit) path with Mac/Xcode/Apple ID/7-day vs $99/yr requirements.

- [ ] **Step 1: Unit tests:** fixture with 7 days steps, 3 weights (one `"85,4 kg"`), body fat `0.208`, sleep `"412 min"`, 1 running workout → `previewImport` = `{ bodyNew: 3, daysUpdated: 7, workoutsNew: 1 }`, body fat stored 20.8, sleep 6.87 h; apply twice → second summary all duplicates and `db.bodyMetrics.count()` unchanged; manual `DailyHealth` steps for the same day still 9000 after import; payload with `version: 2` → `{ ok: false }` with message mentioning "newer version"; garbage text → `{ ok: false }`.
- [ ] **Step 2: E2E:** grant clipboard permission (`context.grantPermissions(['clipboard-read','clipboard-write'])`), write fixture to clipboard, tap Sync → preview shows "3 body measurements"; Import → Health tab shows steps value from fixture with an "Apple Health" badge.
- [ ] **Step 3:** FAIL → implement → PASS. Commit `feat(health): Apple Health import via Shortcut`.

---

### Task 12: Insights engine and Overview dashboard

**Files:**
- Create: `src/domain/insights.ts`, `src/screens/overview/Overview.tsx`
- Test: `tests/unit/insights.test.ts`, `tests/e2e/overview.spec.ts`

**Interfaces:**
- Consumes: everything above
- Produces: `type Insight = { id: string; text: string; tone: 'positive' | 'neutral' | 'caution'; priority: number; basis: string }`; `buildInsights(ctx: InsightContext): Insight[]` (sorted, max 4) where `InsightContext = { today: DayKey; runs: Run[]; weighIns: {date;value}[]; meals: Meal[]; targets: (k: DayKey) => { protein: number }; plan: PlannedSession[]; gym: GymSession[] }`.

Generators (each returns null without its minimum data): `runVolumeChange` (needs 2 complete prior weeks with runs; text "Weekly running volume up 12% (17.0 → 19.0 km)"); `weightTrend` (≥ 5 weigh-ins in 14 d: "Weight stable over the last 14 days" / "Trend down 0.4 kg/week"); `proteinHits` (≥ 5 logged days in last 7: "Protein target hit on 5 of 7 days"); `consecutiveHard` (≥ 2 hard sessions within 48 h and next planned is hard: caution "Two hard sessions in 48 h — consider easing tomorrow's intervals"); `longRunOnTrack` (latest Sunday plan vs actual long run within 10%).

Overview layout (§8.2, top to bottom): header (date "Tuesday 1 December", settings gear, backup banner slot); hero row: weight trend + Δ week, steps; status chips: today's training (planned title / ✓ done), recovery level (or "Check in"); kcal ring + protein bar + P/C/F; activity card (steps, active kcal, workout done, run km this week, weekly training volume = gym kg + run km + bike min); body comp card; today + next 7 days list; insights card; race countdown ("75 days · predicted 1:52:32 (estimate) · goal 1:40:00"); pending imported workouts. Every metric without data shows "—".

- [ ] **Step 1: Unit tests:** empty context → `[]`; runs 17 km then 19 km in the two prior full weeks → text contains "up 12%"; 4 weigh-ins → no weight insight; protein 170,165,120,171,180,90,175 → "5 of 7"; `consecutiveHard`: Sun long (2026-12-06) then Tue intervals planned (Mon rest) → no insight; Sat tempo (2026-12-05) + Sun long (2026-12-06) with Mon 2026-12-07 planned intervals and today = 2026-12-07 → fires with tone `caution`.
- [ ] **Step 2: E2E (fresh seed, clock 2026-12-01 08:00):** Overview shows "85.7" weight (seed reading, caption "1 weigh-in"), steps "—", "Intervals" as today's training, race countdown "75 days", "1:52:32", no insights card (or its empty state "Insights appear as you log data").
- [ ] **Step 3:** FAIL → implement → PASS. Commit `feat(overview): dashboard and data-backed insights`.

---

### Task 13: Progress tab — charts, comparisons, PRs, milestones

**Files:**
- Create: `src/domain/milestones.ts`, `src/screens/progress/Progress.tsx`
- Test: `tests/unit/milestones.test.ts`

**Interfaces:**
- Produces:
  - `compare(period: 'week' | 'month' | 'baseline', today: DayKey, data): { metric: string; current: number | null; previous: number | null; delta: number | null; unit: string }[]` — metrics: weight trend, BF %, muscle, run km, avg easy pace, gym volume, avg steps, avg kcal, avg protein, avg sleep. Baseline = seed profile values (weight, BF, muscle, 10k reference).
  - `milestones(data): { id; title; date: DayKey }[]` — first run ≥ 15 km, first run ≥ 18 km, any new gym PR (latest per exercise), first week ≥ 30 km, first 5 consecutive days protein hit, first weigh-in ≤ 83 kg, BF ≤ 19 %, BF ≤ 18 %.

UI: segmented This week vs last / This month vs last / vs Baseline → comparison table with coloured deltas (colour follows goal direction: weight down = good). Chart carousel (each a Card with D/W/M/Y where meaningful): weight, BF %, muscle, running pace (easy & tempo, goal line 4:44 on HM chart), weekly km, strength (pick exercise → e1RM over time), steps, kcal vs target, protein vs 170, sleep. PR list (gym per exercise, running PRs) and milestones timeline.

- [ ] **Step 1: Unit tests:** `compare('baseline')` with one weigh-in 84.9 → weight current 84.9, previous 85.7, delta −0.8; `compare('week')` with no data → all `current: null`; `milestones` with a 15.2 km run on 2026-12-20 → includes "First 15 km run" dated 2026-12-20.
- [ ] **Step 2:** FAIL → implement → PASS. Commit `feat(progress): comparisons, charts, PRs, milestones`.

---

### Task 14: Data controls — export, restore, backup reminder, deletion, permissions page

**Files:**
- Create: `src/data/backup.ts`, `src/screens/settings/Settings.tsx`, `DataControls.tsx`, `Permissions.tsx`
- Test: `tests/unit/backup.test.ts`, `tests/e2e/backup.spec.ts`

**Interfaces:**
- Produces:
  - `exportAll(): Promise<{ app: 'training-hq'; schemaVersion: number; exportedAt: string; data: Record<StoreName, unknown[]> }>` (excludes `migrationSnapshots`) and sets `settings.lastBackupAt`
  - `validateBackup(json: unknown): { ok: true; backup } | { ok: false; error: string }` — rejects wrong `app`, `schemaVersion > SCHEMA_VERSION` ("made by a newer version"), missing/invalid stores
  - `restore(backup, mode: 'merge' | 'replace'): Promise<{ added: number; updated: number; skipped: number }>` — merge: insert missing ids; for existing ids keep the record with the later `updatedAt`. Replace: clear all stores then insert, in one Dexie transaction.
  - `deleteCategory(cat: 'gym' | 'runs' | 'rides' | 'body' | 'daily' | 'nutrition' | 'checkins' | 'plan'): Promise<void>`, `deleteEverything(): Promise<void>` (re-seeds on next launch — this is the only path that re-seeds)
  - `backupDue(settings, now): boolean` (true when `lastBackupAt` null and any non-seed record exists, or > 7 days ago)

UI: Settings (`#/settings`): Data → Export (download `training-hq-backup-YYYY-MM-DD.json`; use `navigator.share({ files })` when available), Restore (file picker → validation → preview counts → Merge (default) / Replace; Replace requires typing `DELETE` and auto-exports first), Delete by category / everything (confirm sheet, offers export first); Health & permissions page (what the Shortcut reads, data stays on device, Open Food Facts toggle with disclosure); About (version, disclaimer: "Not medical advice. Recovery suggestions are simple rules, not a diagnosis."); weekly template editor link. Overview shows backup banner when `backupDue`.

- [ ] **Step 1: Unit tests:** export → validate → `ok`; `validateBackup({ app: 'x' })` fails; `schemaVersion: 99` fails with "newer version"; merge restore into a DB with a newer local copy of a record keeps the local one; replace restore leaves exactly the backup's records; a failed restore (invalid store row mid-way, force via a bad record) leaves the DB unchanged (transaction); `backupDue` cases.
- [ ] **Step 2: E2E:** log a run → banner "Back up your data" visible → Export (download event, file parses) → Delete everything → Restore that file (Replace, type DELETE) → run is back; restoring a text file "hello" shows an error and the run count is unchanged.
- [ ] **Step 3:** FAIL → implement → PASS. Commit `feat(settings): export, restore, deletion, backup reminder, permissions`.

---

### Task 15: Offline, full-flow E2E, docs, deploy

**Files:**
- Create: `tests/e2e/fullflow.spec.ts`, `tests/e2e/offline.spec.ts`, `docs/install-iphone.md`, `README.md`

- [ ] **Step 1: E2E tests:**
  - `offline.spec.ts`: load app, wait for `navigator.serviceWorker.ready`, `context.setOffline(true)`, reload → Overview renders; log a meal offline → persists after another reload.
  - `fullflow.spec.ts` (clock 2026-12-07 Monday): first launch seed → check-in → gym session Upper A completed → summary → log run + interval session + ride → add meal + water → import fixture health payload → Progress "vs Baseline" shows weight row → export → delete everything → restore → session from today still there.
- [ ] **Step 2:** Run whole suite: `npm test && npm run e2e` → all PASS. Fix anything failing using superpowers:systematic-debugging.
- [ ] **Step 3:** Visual pass: Playwright screenshots (deviceScaleFactor 2, iPhone 15 viewport) of each tab with seeded + fixture data; check against §8.1 (no overflow at 375 px width, nav clear of home indicator, numbers tabular). Fix issues.
- [ ] **Step 4:** `docs/install-iphone.md`: open the Pages URL in Safari → Share → Add to Home Screen → open from Home Screen (data lives in the installed app, separate from Safari) → first-run notes (storage persistence, backups to Files/iCloud) → updating (auto on next launch) → Shortcut setup link to `apple-health.md`. `README.md`: what it is, dev commands, architecture map, privacy note (baseline in repo is public by user decision), deploy.
- [ ] **Step 5:** Commit `test: offline and full-flow e2e; docs`. Ask the user to create an empty **public** GitHub repo (suggested name `training-hq`) or confirm one; attach it with `add_repo` (push access), push `main`, enable Pages (Source: GitHub Actions) via `gh api` if permitted or give the user the one setting to flip; wait for the workflow; open the live URL in Playwright and confirm the manifest and service worker load over HTTPS.
