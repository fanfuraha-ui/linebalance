# LineBalance Lite

A tablet app for mid-size garment factories: supervisors scan a QR coupon when an operator finishes a bundle (or type in paper sheets), the line board shows output per operator per hour against target, and every hour a rule-based engine suggests the move that lifts the line most. At the end of the shift a day report shows where time was lost and shares itself as a WhatsApp image or PDF.

The full design (architecture, schema, screen flow, maths, paper-study protocol, manager dashboard) is in `LineBalance-Lite-MVP.pdf`.

## What's in the box

```
app/                        Installable PWA, no build step
  index.html                Shell + SVG icon sprite
  css/app.css               Large-target, high-contrast tablet styles (+ print styles for PDF, tickets, badges)
  js/engine.js              Efficiency maths, bottleneck detection, rebalance rules, day report (pure functions)
  js/app.js                 Screens: Scan, Line board, Rebalance, Day report, Paper entry, Tickets, Setup
  js/seed.js                Demo line: 20 operators, PL-100 polo, 15 operations + shift simulator
  js/codes.js               QR formats for bundle coupons and operator badges
  js/scanner.js             Camera scanning (BarcodeDetector, jsQR fallback), beep + vibrate
  js/report-image.js        1080x1350 PNG day report for WhatsApp
  js/store.js, js/sync.js   IndexedDB + outbox; Supabase REST sync
  js/i18n.js                English / Swahili
  js/config.js              Supabase URL, anon key, factory join code
  vendor/                   qrcode-generator (MIT), jsQR (Apache-2.0)
  sw.js                     Offline app shell
supabase/migrations/001_schema.sql   Tables, RLS, join_factory(), reporting views
supabase/seed.sql                    Generated from app/js/seed.js
scripts/                    build-seed-sql.mjs, figs.mjs + build_pdf.py (report), build_icons.py
tests/                      engine + codes unit tests, browser end-to-end, db/ RLS check
docs/screenshots/           Captured by the end-to-end run
```

## Run it

```bash
python3 -m http.server 8090 --directory app     # any static server
# open http://localhost:8090 in Chrome (tablet or DevTools tablet mode) → Setup → Load demo shift
npm test                                          # 14 unit tests, Node 20+
CHROME_PATH=/usr/bin/google-chrome npm run e2e    # needs playwright or playwright-core
```

With `SUPABASE_URL` empty everything runs on the tablet. The demo pins the clock to 12:10 today; Setup → "Jump to end of shift" shows the full day report, "Back to real time" returns to the real clock.

## Connect the backend (Supabase)

1. Create a project; in Authentication turn on **anonymous sign-ins**.
2. Run `supabase/migrations/001_schema.sql`, then `supabase/seed.sql` (demo factory join code `DEMO01`).
3. Put the URL, anon key and join code in `app/js/config.js`.
4. Managers edit names, skills and SAMs in the Supabase table editor for now.

After changing `app/js/seed.js`, run `npm run seed:sql`.

## Deploy

`.github/workflows/pages.yml` runs the unit tests and publishes `app/` to GitHub Pages on every push to `main` (repo Settings → Pages → Source: GitHub Actions, once). Live address: https://fanfuraha-ui.github.io/linebalance/

Bump `VERSION` in `app/sw.js` on every release so installed tablets pick up the new files.

## Before a real pilot

- Replace the seed SAMs with the factory's own time-study values.
- Have a supervisor review every Swahili string.
- Print a test sheet of coupons and check scanning under the factory's lighting; a Bluetooth hand scanner is the fallback.
