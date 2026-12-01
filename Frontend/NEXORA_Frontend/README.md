# NEXORA Dashboard (frontend)

React 18 + Vite + Tailwind + Recharts. Arabic / English (RTL), roles: admin, technician, student.

## Run (works with NO backend and NO hardware)
```
npm install
npm run dev          # http://localhost:5173
```
Open the site, click **Open the live demo** (or Login -> Demo). The dashboard runs on an in-browser simulator
(12 rooms, simulated clock: pause, 1x / 60x / 300x). On a room page you can type your own sensor numbers.

## Connect to the real backend (Live mode)
1. Start the backend (`04_Backend`, port 4000) with its PostgreSQL.
2. `npm run dev` (Vite proxies `/api` to `http://localhost:4000`).
3. Login page -> **Live (connected API)** -> `admin@nexora.local` / `admin123`.

For a deployed site set `VITE_API_URL=https://your-backend` before `npm run build` (see `.env.example`), then host `dist/` (Vercel/Netlify).
Backend CORS_ORIGIN must contain the site URL.

## Pages
Landing, Login, Overview, Room detail (devices, charts, decision log, schedule, demo inputs), Energy & savings (EGP / kWh / CO2),
Control panel, Alerts, Analytics (heatmap, utilisation), Green leaderboard, ROI calculator, printable sustainability report,
Settings (prices, thresholds, automation rules, schedule CSV import, device keys), Free rooms (students).

## Structure
```
src/lib/data.jsx        data mode (demo | live), auth, polling hook
src/lib/api.js          REST client (live)
src/lib/demo/engine.js  in-browser simulator with the same API shapes
src/shared/             decide.js, energy.js, schedule.js, automation.js  (same files as the backend: keep in sync)
src/pages/  src/components/  src/lib/ar.js (Arabic dictionary)
test/app.test.jsx       17 tests (engine rules, every page, roles, Arabic/RTL, controls)
```

## Verified / not verified
- Verified: `npm test` (17 pass), `npm run build`, and every page rendering against the real backend in Live mode.
- NOT verified: how it looks in a real browser (no browser was available when it was built). Open every page once,
  on desktop and on a phone, and report anything that looks off.
- Demo numbers are simulated. Tariff (2 EGP/kWh) and CO2 factor (0.45) are placeholders: set real values in Settings.
