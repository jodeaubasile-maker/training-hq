# Apple Health import (via Shortcut)

TRAINING HQ is a web app installed on your Home Screen (a PWA). **iOS does not let web apps read Apple Health.** Only native apps, and Apple's own **Shortcuts** app, can read it.

This version therefore imports Apple Health data through a Shortcut you build once:

```
Apple Health ──(you grant permission per category)──▶ Shortcut "TRAINING HQ Sync"
      └─ builds a small JSON payload and copies it to the clipboard
TRAINING HQ ──(you tap "Sync from Apple Health")──▶ reads the clipboard ▶ preview ▶ import
```

## What this is and isn't

| | |
|---|---|
| ✅ Reads real Apple Health data | Steps, walking/running distance, active and resting energy, weight, body fat %, lean mass, resting heart rate, HRV, sleep, workouts |
| ✅ Explicit permission | iOS asks you, per category, the first time the Shortcut runs. You can change it in *Settings → Privacy & Security → Health → Shortcuts*. |
| ✅ Stays on your phone | The data moves through the clipboard into the app's local storage. Nothing is uploaded. |
| ✅ Safe to repeat | Importing the same data twice changes nothing. Manual entries are never overwritten. |
| ❌ Not HealthKit | The app itself never talks to HealthKit, so there is no background sync. |
| ❌ Not automatic | Data arrives when you run the Shortcut **and** tap *Sync* in the app. A daily automation can do the first half for you. |

Smart scales that write to Apple Health (Withings, Eufy, Renpho, Garmin Index and others) are covered automatically. Their weight, body-fat and lean-mass readings come through the same Shortcut. Metrics Apple Health doesn't store, such as visceral fat, water % and bone mass from most scales, can be added manually in **Health → Add measurement**.

> **Honesty note:** the app side (parser, preview, de-duplication, import) is fully tested. The Shortcut can only be built and tested on an iPhone, and Shortcuts' menus vary slightly between iOS versions. If an action is named differently on your phone, look for the closest match. If something doesn't import, see *Troubleshooting*.

---

## Build the Shortcut (about 10 minutes, once)

Open **Shortcuts** → **+** → name it **TRAINING HQ Sync**.

### 1. Start an empty list

1. Add **Text**, leave it empty.
2. Add **Set Variable**, name it `Samples`. (This collects every sample.)

### 2. Daily totals and averages (repeat this block per metric)

For each row in the table, add these actions:

1. **Find Health Samples**
   - *Type*: from the table
   - *Start Date* **is in the last** `7` **days**
   - *Group By*: **Day**
   - *Fill Missing*: **off**
2. **Repeat with Each** (item in *Health Samples*)
   1. **Format Date**: *Start Date* of *Repeat Item* → **ISO 8601**, include time
   2. **Format Date**: *End Date* of *Repeat Item* → **ISO 8601**, include time
   3. **Dictionary** with these keys:
      - `type` (Text): the name from the table
      - `start` (Text): first *Formatted Date*
      - `end` (Text): second *Formatted Date*
      - `value` (**Number**): *Value* of *Repeat Item* (as a Number field, so regional formats like "12.011" can't be misread)
      - `unit` (Text): *Unit* of *Repeat Item*
   4. **Add to Variable** `Samples`
3. **End Repeat**

| Health type (in Shortcuts) | `type` value | Group by |
|---|---|---|
| Steps | `steps` | Day |
| Walking + Running Distance | `walkRunDistance` | Day |
| Active Energy | `activeEnergy` | Day |
| Resting Energy | `restingEnergy` | Day |
| Resting Heart Rate | `restingHR` | Day |
| Heart Rate Variability | `hrv` | Day |

Tip: build the block once for Steps, then long-press **Find Health Samples** → **Duplicate** to copy it, and change the type and name.

### 3. Body measurements (individual readings)

Same block, but **Group By: None**, for:

| Health type | `type` value |
|---|---|
| Weight (Body Mass) | `weight` |
| Body Fat Percentage | `bodyFat` |
| Lean Body Mass | `leanMass` |

### 4. Sleep

1. **Find Health Samples** where *Type* is **Sleep Analysis**, *Start Date* is in the last `7` days, and *Value* **is any of** the asleep stages: **Asleep**, **Core**, **Deep**, **REM** (exclude **In Bed** and **Awake**; otherwise awake time counts as sleep).
2. **Repeat with Each** → **Dictionary**: `type` = `sleep`, `start` and `end` = formatted dates, `value` = *Duration* of *Repeat Item* **in minutes**, `unit` = `min` → **Add to Variable** `Samples`.

TRAINING HQ adds up the asleep segments that end on each date to get that night's sleep.

### 5. Workouts (runs and rides)

1. **Find Workouts** where *Start Date* is in the last `7` days.
2. **Repeat with Each** → **Dictionary**:
   - `type` = `workout`, `start` and `end` = formatted dates, `value` = `0`
   - `meta` (Dictionary):
     - `activity` = *Type* of *Repeat Item* (e.g. "Running", "Cycling", "Indoor Cycling")
     - `distanceKm` = *Total Distance* in **kilometres**
     - `avgHr` = average heart rate if your iOS version offers it, otherwise leave it out
   - **Add to Variable** `Samples`

Imported runs and rides show in Training as **"Imported run — Add details"**. Tap one to set the run type and effort. Distance and time are already filled in.

### 6. Wrap up and copy

1. **Dictionary**:
   - `source` (Text) = `thq-shortcut`
   - `version` (Number) = `1`
   - `exportedAt` (Text) = **Current Date**, formatted ISO 8601
   - `samples` (Array) = variable `Samples`
2. **Text** containing just the *Dictionary* (this produces JSON).
3. **Copy to Clipboard**.
4. **Show Notification**: "Open TRAINING HQ and tap Sync".

### 7. First run

Run the Shortcut once from the Shortcuts app. iOS asks for permission for each Health category. **Allow the ones you want**. Anything you deny simply won't appear in the app; nothing is estimated in its place.

**First sync tip:** temporarily change every "in the last 7 days" to **30 days** for the first run. Recovery suggestions start using resting HR and HRV once 7 days of history exist. Change them back to 7 afterwards to keep the payload small.

### 8. In TRAINING HQ

**Health → Sync → Sync from Apple Health**. Safari asks to paste: tap **Paste**. Check the preview, then tap **Import**.

If clipboard access fails, open **Paste manually** and paste the text in, or save the payload to Files and use **Import file**.

## Optional: run it every morning

Shortcuts → **Automation** → **+** → **Time of Day** (e.g. 07:00, daily) → *Run Immediately* → **Run Shortcut: TRAINING HQ Sync**.

The payload is then waiting on the clipboard. Open TRAINING HQ and tap **Sync**. iOS doesn't let the web app pick it up on its own.

## Payload format (version 1)

```json
{
  "source": "thq-shortcut",
  "version": 1,
  "exportedAt": "2026-12-07T07:30:00+01:00",
  "samples": [
    { "type": "steps", "start": "2026-12-06T00:00:00+01:00", "end": "2026-12-06T23:59:59+01:00", "value": "15880", "unit": "count" },
    { "type": "weight", "start": "2026-12-07T07:05:00+01:00", "end": "2026-12-07T07:05:00+01:00", "value": "85,0", "unit": "kg" },
    { "type": "workout", "start": "2026-12-06T09:15:00+01:00", "end": "2026-12-06T09:59:10+01:00", "value": 0,
      "meta": { "activity": "Running", "distanceKm": "8,2", "avgHr": 148 } }
  ]
}
```

The app tolerates what Shortcuts produces:
- **Number formats:** decimal commas ("85,4") and thin spaces ("8 412").
- **Units in values:** "85,4 kg", "412 min".
- **Date formats:** "7 Dec 2026 at 07:02" and "07/12/2026, 07:02" (day first).
- **Unit conversion:** lb→kg, mi→km, kJ→kcal, and body fat sent as a fraction (0.208 → 20.8 %).

## Troubleshooting

| Symptom | Fix |
|---|---|
| "That isn't a TRAINING HQ Sync payload" | Check step 6. The outer dictionary needs `source` = `thq-shortcut` and `version` = `1`, and the clipboard must hold the **Text** of that dictionary. |
| "made by a newer version" | Update TRAINING HQ (open it while online; it updates itself). |
| A metric never appears | iOS permission was denied, or your devices don't record it. Check *Settings → Health → Data Access & Devices → Shortcuts*. |
| Sleep looks too long | Make sure the sleep step keeps only the asleep stages (not **In Bed** or **Awake**). |
| Paste prompt doesn't appear | Use **Paste manually** or **Import file**. |

---

## Future option: real HealthKit (native wrapper)

Direct, background HealthKit access needs a small native iOS app. The planned route keeps all of TRAINING HQ's web code and wraps it with **Capacitor** plus a HealthKit plugin. The import already goes through a single function (`applyImport` in `src/data/healthImport.ts`), so the native side only needs to produce the same payload.

What it would take:

| Requirement | Detail |
|---|---|
| A Mac with Xcode | Native iOS apps can only be built on macOS. |
| Apple ID (free) | You can install your own build on your iPhone, but it **stops opening after 7 days** until you rebuild and reinstall from Xcode. |
| Apple Developer Program ($99/year) | Builds last a year, and TestFlight becomes available. |
| HealthKit entitlement | Enabled in Xcode → Signing & Capabilities, with usage descriptions shown in iOS's permission sheet. |
| Steps | `npm i @capacitor/core @capacitor/ios`, `npx cap add ios`, add a HealthKit plugin, map its queries to the version 1 payload above, `npx cap open ios`, run on device. |

It was not built in this version because it can't be compiled or tested without a Mac, and its 7-day free signing limit conflicts with "no subscriptions". The Shortcut route gives the same data today at no cost.
