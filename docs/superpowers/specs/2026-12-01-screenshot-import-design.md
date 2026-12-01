# Screenshot import — Design (approved 2026-12-01)

**Intent:** fill in body and daily health data by uploading screenshots (scale app "Poids" screen, Apple Health metric screens, French UI) instead of typing or building the Shortcut.

**Approach (user's choice):** on-device OCR with Tesseract (WASM), fully offline after a one-time ~4 MB download of the engine and French language data. Rejected: cloud vision (paid key, screenshots leave the phone).

**Flow:** Health → Import screenshots → pick 1+ images → OCR → review card per screenshot with every recognised value pre-filled and editable → Save. Nothing is stored before Save; images are never stored.

**Recognised:**
- Scale "Poids" screen: weight (kg), body fat %, water %, muscle %, measurement date and time. BMI ignored (calculated in-app).
- Apple Health metric screens: total/average and its date for Distance (marche et course), Pas, Sommeil, Fréquence cardiaque au repos, Variabilité de la fréquence cardiaque, Énergie active, Énergie au repos.
- Anything not recognised is shown as "couldn't read" — never guessed.

**Data:** new optional `musclePct` on body measurements (schema v2, additive; existing snapshot-before-upgrade applies). Muscle % is never converted to kg. Saved values are user-confirmed, stored with source "manual"; daily values merge into that day's manual row without clearing other fields.

**Privacy:** real screenshots are used only locally for tuning and are not committed (public repo); committed tests use OCR text samples with altered values.

**Anti-goals:** inventing values; saving without review; overwriting unrelated fields; sending images anywhere.
