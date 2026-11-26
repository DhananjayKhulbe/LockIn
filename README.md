# LockIn

A local-first daily habit tracker for food routines, workouts and deep work. Installable
as a Progressive Web App, works fully offline, free to host on GitHub Pages, and stores
everything on your own device in IndexedDB.

- **Today** — one calendar day at a time, with Food / Workout / Work tabs.
- **Routine** — an independent recurring routine for each day of the week.
- **Activity** — a GitHub-style 365-day heatmap, completion charts and streaks.
- **Settings** — scoring rules, JSON export/import, storage controls, install guide.

---

## 1. Install dependencies

Requires [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/DhananjayKhulbe/LockIn.git
cd LockIn
npm install
```

## 2. Run locally

```bash
npm run dev
```

Open the URL it prints — **http://localhost:5173/LockIn/**. The `/LockIn/` suffix matters:
the dev server uses the same base path as GitHub Pages so what you see locally matches
production.

Other useful commands:

```bash
npm test          # unit tests (streaks, dates, recurrence, persistence)
npm run typecheck # strict TypeScript, app + service worker
npm run icons     # regenerate the PWA icon set in public/icons
```

## 3. Build the application

```bash
npm run build     # type check, then build into dist/
npm run preview   # serve the production build at http://localhost:4173/LockIn/
```

Use `npm run preview` when you want to test the service worker, offline mode or
installation — none of that runs on the dev server.

If your repository is **not** named `LockIn`, set the base path when building:

```bash
VITE_BASE=/your-repo-name/ npm run build
```

The GitHub Actions workflow does this automatically from the repository name.

## 4. Create a GitHub repository

If you cloned this repository you can skip to step 5.

```bash
# in the project folder
git init
git add .
git commit -m "Initial commit"
git branch -M main
```

Create an empty repository on GitHub (no README, no .gitignore), then:

```bash
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

## 5. Deploy to GitHub Pages

1. Push to `main` (or `master`). The included workflow at
   `.github/workflows/deploy.yml` runs on every push.
2. In your repository, open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. Open the **Actions** tab and wait for the *Deploy to GitHub Pages* run to finish.

Your app is live at:

```
https://<your-username>.github.io/<your-repo>/
```

The workflow type checks, runs the tests and only then builds and deploys, so a broken
commit cannot replace a working deployment. To redeploy without pushing, use
**Actions → Deploy to GitHub Pages → Run workflow**.

Routing uses URL hashes (`#/activity`, `#/today/2026-11-25`) because GitHub Pages has no
server to rewrite deep links — this way refreshing or sharing any URL works.

## 6. Install the PWA on your phone

### iPhone / iPad

1. Open your Pages URL in **Safari** (iOS only installs from Safari).
2. Tap the **Share** button in the toolbar.
3. Scroll down and tap **Add to Home Screen**.
4. Tap **Add**.

LockIn now has its own icon and opens full screen with no browser chrome.

### Android

1. Open your Pages URL in **Chrome**.
2. Accept the install prompt, or open the **⋮** menu.
3. Tap **Install app**.

After the first successful load the app works with no internet connection at all. When a
new version is deployed, the app shows a "new version is ready" bar and reloads only when
you tap it.

## 7. Export and restore your data

Your data lives in this browser's IndexedDB on this device. It survives page refreshes,
browser restarts, closing and reopening the installed app, device restarts, offline use
and app updates.

It does **not** sync between devices, and it **is** deleted if you clear the site's data
or delete the installed app on iOS. Export a backup now and then.

**Export:** Settings → *Your data* → **Export everything as JSON**. You get a
`lockin-backup-YYYY-MM-DD.json` file containing your routine, every recorded day, your
categories and your settings.

**Restore or move to another device:** Settings → **Import from a backup file** and choose
the file. Before writing anything, LockIn shows you what the file contains and lets you
pick:

- **Merge** — keeps what is already there and overwrites only matching entries. Use this to
  pull history in from a second device.
- **Replace everything** — wipes the database and restores the backup exactly. Requires
  typing `replace` to confirm.

Invalid rows are reported and skipped rather than silently imported. LockIn also reminds
you to export on the interval you choose in Settings (default: every two weeks).

To reduce the chance of the browser evicting your data, Settings → *Where your data lives*
→ **Ask the browser to protect this data** calls `navigator.storage.persist()`. Installing
the app to your home screen makes the browser far more likely to grant it.

---

## How it works

### Architecture

```
src/
  types/            Domain model (templates, history, derived snapshots)
  lib/              Pure business logic — no React, no IndexedDB
    dates.ts        Local-calendar date keys, DST-safe arithmetic
    recurrence.ts   Weekly template -> concrete day plan
    scoring.ts      Completion scoring rules
    series.ts       Dense day-by-day series, fills untracked gaps
    streaks.ts      Streaks, consistency, per-habit stats
    analytics.ts    Heatmap levels, charts, category and habit breakdowns
  db/               Storage layer — the only code that touches IndexedDB
    database.ts     Dexie schema + versioned migration ladder
    repository.ts   Every read and write
    seed.ts         Starter routine
    backup.ts       JSON export, validation, import
    persist.ts      navigator.storage.persist()
  state/            React bindings: hash router, live queries, today's date
  components/       Reusable UI (ui/, layout/, tasks/, today/, routine/, activity/)
  pages/            TodayPage, RoutinePage, ActivityPage, SettingsPage
  sw.ts             Service worker (precache + navigation fallback)
```

Business logic is pure and unit tested; storage is isolated behind `db/repository.ts`;
components receive data and callbacks and hold no domain rules.

### Templates and history are separate

`routineSections` / `routineTasks` describe the *recurring* weekly routine.
`days` / `daySections` / `dayTasks` are an immutable-by-default snapshot of what actually
happened on a calendar date.

A day is **materialised** (the template is snapshotted into history) the first time you
open or edit it. Day rows use deterministic ids — `2026-11-25#tsk_leetcode` — so a day can
be previewed straight from the template before it exists in the database and still address
the right row afterwards. This is what makes all four of these true at once:

- Editing today never changes next Tuesday.
- Editing the weekly routine never rewrites days you already tracked.
- Future days keep following the routine until you actually change one.
- Deleting a recurring task leaves your history intact.

### Streaks are calculated, never counted

There is no stored streak counter to drift or double-count. Streaks are recomputed from the
day series every time, which means editing a day from last week immediately produces the
correct answer today.

A day keeps a streak alive when it is **satisfied**: it either met your completion
threshold (default 70% of planned, non-optional workout and work tasks) or was **excused**.
Excused covers rest days, sick days, planned days off, recovery days and days with nothing
scheduled. Today is never counted as a miss while it is still in progress, and days before
you started using the app are not counted at all.

Food is tracked but **never scored**: it does not affect completion, streaks, the heatmap or
any chart. Eating extra, swapping a meal or skipping an optional snack has no consequence.
There are no calorie budgets and no food streaks, by design.

### Dates are local, always

Every day record is keyed by a `YYYY-MM-DD` string built from the device's local calendar,
never from a UTC timestamp. Date arithmetic is anchored at noon so a daylight-saving
transition can never skip or duplicate a day, and today's date is recomputed from the clock
rather than incremented — so midnight rollover, a sleeping laptop and crossing timezones all
resolve correctly. The unit tests cover spring-forward, fall-back, leap years and
year boundaries.

### Offline and updates

The service worker (`src/sw.ts`) precaches the entire app at install time; nothing is
fetched from the network at runtime, so offline use is complete after the first load.
Navigations fall back to the precached `index.html`. A new deployment waits instead of
taking over, so an update never reloads the page while you are editing.

Schema changes go through the append-only ladder in `src/db/database.ts`. Dexie replays
every version in order for an existing database, so updating the app never recreates or
wipes your data.

### Tech stack

React 18, TypeScript (strict), Vite 6, Tailwind CSS 3, Dexie 4, lucide-react, Vitest.
No backend, no accounts, no analytics, no paid services.

## Licence

MIT
