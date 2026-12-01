# Install TRAINING HQ on your iPhone

TRAINING HQ is a web app you install on your Home Screen. It then opens full-screen like a normal app and works offline. No App Store, no account, no subscription.

## 1. Install

1. On your iPhone, open **Safari** (it must be Safari) and go to the app's address:
   `https://<your-github-username>.github.io/training-hq/`
2. Tap the **Share** button (square with an arrow).
3. Scroll down and tap **Add to Home Screen** → **Add**.
4. From now on, open TRAINING HQ **from the Home Screen icon**.

> **Important:** iOS keeps a Home Screen app's data separate from Safari's. Anything you log in a Safari tab won't appear in the installed app, and vice versa. Always use the icon.

## 2. First launch

- The app starts with your baseline already loaded: profile, goals, the 30 November upper-body workout and the half-marathon plan to 14 February 2027.
- Everything is stored **only on your phone**.
- It works offline after the first launch (in the gym basement, on a run).

## 3. Keep your data safe

Your data lives in the app's storage on this iPhone. If you delete the app or clear website data, it's gone. So:

- **Settings → Export backup** saves a `.json` file. Choose **Save to Files** and pick iCloud Drive so it's backed up.
- The app shows a **"Back up your data"** reminder on the Overview when your last backup is more than 7 days old.
- To restore (new phone, reinstall): **Settings → Restore from backup** → pick the file → **Merge** (safe default) or **Replace**.

## 4. Apple Health

Set up the **TRAINING HQ Sync** Shortcut once. See [apple-health.md](apple-health.md). Then: run the Shortcut, open the app, and go to **Health → Sync**.

## 5. Updates

When a new version is published, the app updates itself the next time you open it online. Your data is never touched by updates. Before any change to the storage format, the app saves an internal snapshot of all data first.

## Troubleshooting

| Problem | Fix |
|---|---|
| No "Add to Home Screen" | Make sure you're in Safari, not Chrome or an in-app browser. |
| Data missing after install | You probably logged it in a Safari tab. Export from Safari (Settings → Export backup), then restore in the installed app. |
| App shows an old version | Close it fully (swipe up from the app switcher) and reopen while online. |
