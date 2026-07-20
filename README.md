# Nocturne 🌘

*Your subscriptions, after dark.*

A single-user, offline-first PWA that tracks every recurring subscription you pay for — each in its own currency, all rolled up into one RON total. No login, no backend, no analytics. The data never leaves your phone.

## Run it locally

Any static file server works — there is no build step:

```
cd nocturne
python -m http.server 8080
# open http://localhost:8080
```

## Host it (GitHub Pages)

1. Push this folder to a GitHub repository.
2. Settings → Pages → Deploy from branch → `main` / root.
3. Open the `https://<you>.github.io/<repo>/` URL on your phone.

All paths are relative, so it works from a sub-path out of the box. **HTTPS is required** for the service worker and install prompt (GitHub Pages is HTTPS by default).

## Install to your home screen

**Android (Chrome):**
1. Open the app's URL in Chrome.
2. Either tap the **"Add Nocturne to home screen"** button that appears in Settings → Install, or open the ⋮ menu → **Add to Home screen** → **Install**.
3. Launch it from the icon — it opens full-screen, no browser chrome.

**iPhone / iPad (Safari):**
1. Open the app's URL in Safari (must be Safari).
2. Tap the **Share** button (square with arrow).
3. Scroll and tap **Add to Home Screen** → **Add**.
4. Launch from the crescent-moon icon — standalone, offline-capable.

After the first visit the entire app (fonts included) is cached; it opens and works with no internet at all.

## First run

The app is pre-seeded with **3 example subscriptions** (Claude Pro, Netflix, Spotify) so the dashboard is alive immediately. Tap any of them → **Delete** (tap twice to confirm) when you're ready to make it yours.

## Things worth knowing

- **Exchange rates** live in Settings, pre-filled with sensible defaults, and are fully editable. If you're online, "Refresh online" pulls current rates (open.er-api.com); offline, the last saved rates are used and nothing breaks. Rates also refresh silently at most once a day when online.
- **Totals** normalize every cycle to monthly: yearly ÷ 12, quarterly ÷ 3, weekly × 52 ÷ 12, every-N-days × 365.25 ÷ N ÷ 12.
- **Paused** subscriptions stay in the ledger but are excluded from all totals.
- **Backups**: Settings → Export downloads a plain JSON file; Import restores it (replacing current data, with confirmation). Keep a backup somewhere safe — the data lives only in this browser's storage.
- **Renewal alerts** are visual and in-app only: coral glow ≤ 3 days, amber ≤ 7 days, plus the "Coming up" section on the dashboard.
- **Calm mode** (Settings → Motion) disables the grain, sheen, count-ups and reveals; `prefers-reduced-motion` is respected automatically.

## Design notes

- **Palette**: deep ink sky (`#06080f`), candle-gold for money (`#e7c56d`), ion-cyan for actions, coral/amber for urgency. Film-grain overlay + two drifting sky glows for the cinematic depth.
- **Type**: Fraunces (a characterful serif, used oversized for the hero number) + Inter with tabular figures for data.
- **The one aesthetic risk**: money is set in a *serif* — Fraunces at ~88px for the monthly total, gold gradient sheen sweeping through it. Finance apps set numbers in cold grotesks; Nocturne treats the monthly total like the opening title of a film. It stays legible because everything around it (list rows, dates, rates) drops back to Inter tabular figures.
- **The signature moment**: the entrance — the sky fades up, the hero number counts up under a moving gold sheen, and the chapters of the dashboard arrive staggered, like titles. Repeated nightly, it should still feel good in month six.
- **Motion honesty**: scrolling is native (momentum is better than any JS hijack on a phone), reveals are IntersectionObserver + CSS transforms only, the donut sweeps with a single dasharray transition. Nothing animates on the compositor's critical path; no libraries, no jank.

## Stack

Zero dependencies. Vanilla HTML/CSS/JS, `localStorage` for data, a hand-rolled service worker for offline, a proper web manifest for install. ~40 KB of code total (before the fonts).
