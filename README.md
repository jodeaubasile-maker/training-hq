# TRAINING HQ

> One place. All your training. Your health. Your progress.

A personal, local-first fitness and performance app for one athlete, built for the iPhone as an installable web app (PWA). Dark, fast and usable one-handed in the middle of a set.

- **Overview**: today's training and recovery, weight trend, steps, nutrition ring, weekly load, data-backed insights, next 7 days, and the countdown to the Barcelona Half Marathon (14 Feb 2027, goal 1:40).
- **Training**: a gym logger with last performance, steppers, RIR, an auto rest timer, PRs, a finish summary and progression *suggestions*. Also a run log (outdoor min/km and treadmill km/h), structured interval sessions, a cycling log, and an 11-week half-marathon plan built on an editable weekly structure.
- **Health**: body composition with trend averages, daily metrics, a morning check-in with rule-based recovery suggestions, and Apple Health import via an iOS Shortcut.
- **Nutrition**: day-type calorie targets, macros (170 g protein), meals, saved foods, water, a weekly summary, an optional Open Food Facts search, and accept-or-ignore calorie suggestions.
- **Progress**: week, month and start-vs-now comparisons; charts for weight, body fat, muscle, pace, volume, strength (e1RM), steps, calories, protein and sleep; PRs and milestones.
- **Settings**: JSON export and restore (merge or replace), backup reminders, per-category deletion, and a permissions and privacy page.

Principles: no invented numbers (missing stays "—"), manual data is never overwritten, no account, no backend, no analytics, no paid APIs.

## Docs

- [Install on iPhone](docs/install-iphone.md)
- [Apple Health import, and the future native HealthKit option](docs/apple-health.md)
- Design: [docs/superpowers/specs/2026-12-01-training-hq-design.md](docs/superpowers/specs/2026-12-01-training-hq-design.md)

## Development

```bash
npm install
npm run dev        # local dev server
npm test           # unit tests (Vitest)
npm run e2e        # end-to-end tests (Playwright, iPhone 15 viewport)
npm run build      # production build to dist/
```

Stack: Vite, TypeScript, Preact, Dexie (IndexedDB) and vite-plugin-pwa (Workbox). Charts are hand-written SVG.

```
src/domain/    pure logic: dates, pace, gym, trend, plan, nutrition, recovery, insights, milestones (unit-tested)
src/data/      Dexie schema and migrations, repositories, seed, backup, Apple Health import, food API
src/screens/   overview, training, health, nutrition, progress, settings
src/ui/        design tokens, components, charts
```

### Data safety

- Schemas are versioned in `src/data/db.ts`. Add a new version; never edit an old one. Before any upgrade, a full JSON snapshot is written (the last 3 are kept).
- The seed runs only on an empty database.

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`: tests, then build, then GitHub Pages. In the repo settings, set **Pages → Source: GitHub Actions**.

## Privacy note

At the owner's request, the starting baseline is part of the app code and is therefore public in this repository: age, height, starting weight, body composition, goals and the 30 Nov 2026 workout. Everything logged after install stays on the device.
