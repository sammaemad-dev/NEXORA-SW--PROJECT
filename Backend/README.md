# NEXORA Backend

REST API, device ingest, automation engine and room simulator for **NEXORA**, an IoT Smart Campus system that switches classroom lights, fans and doors automatically and **measures the electricity it saves** (kWh, EGP, CO₂).

---

## Contents

1. [What it does](#1-what-it-does)
2. [Architecture](#2-architecture)
3. [Quick start](#3-quick-start)
4. [Configuration](#4-configuration)
5. [Scripts](#5-scripts)
6. [Project structure](#6-project-structure)
7. [How it works](#7-how-it-works)
8. [Database](#8-database)
9. [API reference](#9-api-reference)
10. [Connecting a device (ESP32)](#10-connecting-a-device-esp32)
11. [Security](#11-security)
12. [Testing](#12-testing)
13. [Deployment](#13-deployment)
14. [Troubleshooting](#14-troubleshooting)
15. [Limitations and honest notes](#15-limitations-and-honest-notes)

---

## 1. What it does

| Job | Details |
|---|---|
| **Serves the dashboard** | JSON API with login (JWT) and three roles: `admin`, `technician`, `student`. |
| **Receives device readings** | `POST /api/ingest` with a per-device API key. The reply carries the desired control modes and thresholds back to the device, so one request does both jobs. |
| **Measures savings** | Accumulates *seconds of device ON-time* (actual vs. what would have run without NEXORA). kWh, EGP and CO₂ are derived from that at read time. |
| **Explains decisions** | Every light/fan/door change is written to a decision log with its reason (`occupied_dark`, `vacant`, `temp_high`, `manual`…). |
| **Runs cloud automation** | Alerts (device offline, overheating, devices on in an empty room), pre-cooling before a lecture, expiry of forgotten manual overrides. |
| **Simulates rooms** | Rooms flagged `is_simulated` get realistic live data from a built-in simulator that uses the **same** ingest path and rules as a real device. |

## 2. Architecture

```
 ESP32 + sensors ──POST /api/ingest──►┌─────────────────────────────┐        ┌──────────────┐
        ▲                             │  Express API  (this project) │◄──────►│  PostgreSQL  │
        └──── modes + thresholds ◄────│  • auth / roles (JWT)        │  SQL   │  (separate   │
                                      │  • ingest + energy accounting│        │   server)    │
 Dashboard (React) ──REST + JWT──────►│  • automation engine (30 s)  │        └──────────────┘
                                      │  • room simulator            │
                                      └─────────────────────────────┘
```

**Design principle:** the real-time rules (light, fan, door) run *on the ESP32* so the room keeps working without internet. The backend monitors, measures, and overrides.

One request cycle (every ~5 s per device):

1. Device reads sensors → applies the rules locally → switches relays.
2. Device `POST`s its reading.
3. Backend validates it, stores it, adds the elapsed seconds to the daily energy counters, logs any state change, updates the room.
4. Backend replies with the desired modes (`auto`/`on`/`off` per device) and thresholds.
5. Dashboard polls the API and shows state, savings and alerts; operator commands become the desired modes in step 4.

## 3. Quick start

**Requirements:** Node.js 20+ (developed on 22), PostgreSQL 14+ (developed on 16). PostgreSQL 14 is the minimum because the telemetry charts use `date_bin()`.

```bash
# 1) a PostgreSQL database (pick ONE)
#    a. local PostgreSQL:   createdb nexora
#    b. Docker:             docker compose up -d db        (compose file is in the full package; not tested by the author)
#    c. hosted:             a free Supabase / Neon project, then use its connection string

# 2) install
npm install
cp .env.example .env            # then edit DATABASE_URL and JWT_SECRET

# 3) create tables + seed data (12 rooms, 3 users, schedules, settings)
npm run db:setup

# 4) optional: 14 days of simulated history so charts and the heatmap are not empty
npm run simulate:backfill -- --days 14

# 5) run
npm start                       # http://localhost:4000
```

Verify: open <http://localhost:4000/api/health>. It must return `{"ok":true,"db":true,...}`. Then run `npm run check` (see [Testing](#12-testing)).

**Development logins** (from `db/seed.sql`, for local use only — **change them before any real deployment**):

| Role | Email | Password |
|---|---|---|
| admin | `admin@nexora.local` | `admin123` |
| technician | `tech@nexora.local` | `tech123` |
| student | `student@nexora.local` | `student123` |

Development device key for `room-01`: `nexora-dev-room01-key`.

## 4. Configuration

Set in `.env` (see `.env.example`). Everything has a development default except you should always set `DATABASE_URL` and `JWT_SECRET`.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4000` | HTTP port |
| `DATABASE_URL` | `postgres://nexora:nexora@localhost:5432/nexora` | PostgreSQL connection string |
| `JWT_SECRET` | `dev-only-secret-change-me` | Signing key for login tokens. **The server refuses to start in production (`NODE_ENV=production`) with the default.** |
| `JWT_EXPIRES` | `12h` | Token lifetime |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed browser origin(s), comma-separated. Must contain your deployed dashboard URL. |
| `SIMULATOR_ENABLED` | `true` | Generate live data for rooms flagged `is_simulated` |
| `SIMULATOR_INTERVAL_S` | `5` | Simulator tick |
| `AUTOMATION_ENABLED` | `true` | Run the cloud automation engine |
| `AUTOMATION_INTERVAL_S` | `30` | Automation interval |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | empty | Optional alert notifications (code present, not tested by the author) |
| `DB_DIR` | auto | Folder containing `schema.sql` + `seed.sql` for `db:setup` |

Business settings (tariff, thresholds, automation switches) live **in the database** (`settings` table) and are edited from the dashboard or `PUT /api/settings`; see [Database](#8-database).

## 5. Scripts

| Command | What it does |
|---|---|
| `npm start` | Start API + simulator + automation |
| `npm run dev` | Same with auto-restart on file changes |
| `npm run db:setup` | Create tables and seed data. Safe to re-run: it does nothing if the database is already initialised. `-- --reset` drops everything first (**development only**). |
| `npm run simulate:backfill -- --days N` | Generate N days of simulated history for simulated rooms |
| `npm test` | Full suite (52 tests) on a **separate throwaway database** `<yourdb>_test`; your data is never touched |
| `npm run test:raw` | Same tests directly on `DATABASE_URL` (use only on a disposable database) |
| `npm run check` | Black-box check of a *running* server, prints PASS/FAIL per point |

## 6. Project structure

```
04_Backend/
├─ src/
│  ├─ index.js              start: API + simulator + automation, graceful shutdown
│  ├─ app.js                express app: helmet, CORS, body limits, routes, error handler
│  ├─ config.js  db.js  auth.js      env, pg pool + transactions, JWT / roles / rate limiter
│  ├─ routes/               auth · rooms · device · energy · analytics · alerts · schedules · settings · public
│  ├─ services/             ingest (the heart) · controls · alerts · notify · settings · roomView
│  ├─ automation/engine.js  applies the pure rules in shared/automation.js to the database
│  ├─ simulator/            model.js (room physics) · simulator.js (live ticks)
│  └─ shared/               decide.js · energy.js · schedule.js · automation.js   ← pure functions, no I/O
├─ scripts/                 db-setup · backfill · run-tests · self-check
├─ test/                    decide · energy · api · properties · strong
├─ db/                      schema.sql · seed.sql  (copies, so this folder works alone)
├─ .env.example   TESTING_AR.md   README.md
```

`src/shared/` holds the control rules, the energy maths and the automation rules as **pure functions**. The same files are used by the ESP32 logic (mirrored in C++), the simulator, and the dashboard's demo mode, so the hardware, the backend and the UI cannot disagree. Keep these files identical in the frontend project (`src/shared/`).

## 7. How it works

### 7.1 Control rules (`shared/decide.js`)

Each device has a mode: `auto`, `on`, or `off`. In `auto`:

| Device | Rule |
|---|---|
| Light | empty → OFF · occupied and `lux < lux_on` (300) → ON · `lux > lux_off` (400) → OFF · in between → keep previous state (hysteresis, prevents flicker) |
| Fan | empty → OFF · occupied and `temp ≥ fan_on_c` (28) → ON · `temp ≤ fan_off_c` (26) → OFF · in between → keep |
| Door | open while the room is occupied |

"Occupied" = motion seen within the last `vacancy_timeout_min` (5) minutes. `on`/`off` modes override the sensors. Thresholds come from the `settings` table and are sent to devices in every ingest reply.

### 7.2 Energy accounting

For every reading the backend adds the time since the previous reading (capped at **120 s**, so an offline device cannot invent savings):

```
actual_s   += interval   if the device was ON in the previous reading
baseline_s += interval   if the moment is inside the working window (default Sun–Thu, 08:00–18:00, Africa/Cairo)

kWh_saved = (baseline_s − actual_s) × watts / 3.6e6
EGP       = kWh_saved × tariff_egp_per_kwh
CO₂ (kg)  = kWh_saved × co2_kg_per_kwh
```

Counters are stored per room per day in `energy_daily`. Watts come from `rooms.light_watts`/`fan_watts` (the real-classroom equivalent) or `proto_*_watts` (the small prototype), so one measurement can be shown at either scale.

### 7.3 Cloud automation (every `AUTOMATION_INTERVAL_S`)

| Rule | Condition | Action |
|---|---|---|
| Device offline | no reading for `offline_after_s` (60 s) | critical alert; other rules skipped for that room |
| Overheating | `temp ≥ temp_high_c` (32) | warning; auto-resolves 1 °C below the limit |
| Idle waste | empty for more than `idle_minutes` (10) while a light/fan is on | warning |
| Pre-cooling | lecture starts within `pre_cool_min` (10), room empty and `temp ≥ fan_on_c` | fan mode → `on` (by `automation`), back to `auto` when the lecture starts |
| Override expiry | manual On/Off older than `idle_minutes`, room empty, no lecture | mode → `auto` |

Alerts never duplicate: a unique partial index allows **one open alert per room and type**. Every rule can be switched off in `settings.automation`.

### 7.4 Simulator

Every `SIMULATOR_INTERVAL_S`, each room with `is_simulated = true` gets a new reading generated from its lecture schedule, a hot-season day temperature curve (outside 19–33 °C), a daylight curve and occasional stray occupants, then passed through the **same ingest path** as a real device. When a real device first reports for a room, the room is flipped to `is_simulated = false` and the simulator stops touching it.

## 8. Database

PostgreSQL, **7 tables** (full diagram: `database-erd.html` in the design package):

| Table | Purpose |
|---|---|
| `users` | accounts, bcrypt hashes (via `pgcrypto`), role |
| `rooms` | one row per room: info, watts, device key hash, **live state**, **desired modes**, **lecture schedule** (`jsonb`) |
| `telemetry` | every reading (time series, indexed by room + time) |
| `decision_log` | why a device switched (`device`, `action`, `reason_code`, `details`) |
| `energy_daily` | measured ON/baseline seconds per room per day (PK `room_id, day`) |
| `alerts` | alerts; unique open alert per `(room_id, type)` |
| `settings` | key/value (`jsonb`): tariff, CO₂ factor, baseline window, thresholds, automation switches |

Plus views `v_energy_daily` (kWh/EGP/CO₂ per room per day) and `v_occupancy_heatmap` (occupancy by weekday × hour, last 28 days), and `purge_old_telemetry(keep_days)` to delete old readings.

**The database is not in this folder.** PostgreSQL is a separate server; `db/schema.sql` + `db/seed.sql` only create the tables inside it (`npm run db:setup`).

**Settings keys** (defaults from `seed.sql`; the tariff and CO₂ factor are **placeholders** — use your real values):

`org_name`, `timezone` (`Africa/Cairo`), `tariff_egp_per_kwh` (2.0), `co2_kg_per_kwh` (0.45), `baseline_start` (`08:00`), `baseline_end` (`18:00`), `baseline_days` (`[7,1,2,3,4]`, ISO weekdays), `vacancy_timeout_min` (5), `lux_on` (300), `lux_off` (400), `fan_on_c` (28), `fan_off_c` (26), `temp_high_c` (32), `idle_minutes` (10), `offline_after_s` (60), `automation` (object of switches).

Data size: one reading every 5 s from 12 rooms is about 207k rows/day. Run `SELECT purge_old_telemetry(90);` periodically or report less often in production.

## 9. API reference

Base path `/api`. JSON in/out. Authenticated routes need `Authorization: Bearer <token>`. Roles: **A** admin, **T** technician, **S** student.

### Auth
| Method & path | Access | Description |
|---|---|---|
| `POST /auth/login` | public (10 attempts/min/IP) | `{email, password}` → `{token, user}` |
| `GET /auth/me` | any role | current user |

### Rooms
| Method & path | Access | Description |
|---|---|---|
| `GET /rooms` | A T S | all rooms: status, state, modes, current lecture, today's savings |
| `GET /rooms/:id` | A T S | room + schedule + last 20 decisions |
| `GET /rooms/:id/telemetry?range=1h\|24h\|7d` | A T S | aggregated series (1 min / 10 min / 1 h buckets) |
| `GET /rooms/:id/decisions?limit=` | A T S | decision log (max 200) |
| `POST /rooms/:id/controls` | A T | `{device: light\|fan\|door, mode: auto\|on\|off}` |
| `PUT /rooms/:id/schedule` | A | replace the room's lecture schedule (array) |
| `POST /rooms/:id/rotate-key` | A | new device API key, shown **once**; marks the room as real |

### Device
| Method & path | Access | Description |
|---|---|---|
| `POST /ingest` | `x-api-key` (20 req/10 s per key) | send a reading; reply has `modes` + `config` |
| `GET /device/config` | `x-api-key` | modes and thresholds only |

### Energy, analytics, alerts
| Method & path | Access | Description |
|---|---|---|
| `GET /energy/summary?range=today\|week\|month` | A T S | totals, daily series, per room, per faculty, prototype measurements |
| `GET /analytics/heatmap?room_id=` | A T S | occupancy % by weekday × hour |
| `GET /analytics/utilization` | A T | average occupancy in working hours per room; `underused` if < 30 % |
| `GET /alerts?status=open\|resolved&limit=` | A T | alerts |
| `POST /alerts/:id/resolve` | A T | resolve an open alert |

### Schedules, settings, public
| Method & path | Access | Description |
|---|---|---|
| `GET /schedules?room_id=` | A T S | all lectures, flattened |
| `POST /schedules/import[?replace=true]` | A | body `text/csv`: `room_id,weekday,start,end,course` (weekday `1-7` or `Sun..Sat`); header line optional; **all-or-nothing** (one bad row or unknown room imports nothing); `replace=true` first clears the schedule of the rooms in the file |
| `GET /settings` | A T | all settings |
| `PUT /settings` | A | partial update; strict validation (e.g. `lux_on < lux_off`, `fan_on_c > fan_off_c`, unknown keys rejected) |
| `GET /public/stats` | public | totals for a landing page |
| `GET /health` | public | `{ok, db, time}`; HTTP 503 if the database is down |

### Examples

```http
POST /api/auth/login
{ "email": "admin@nexora.local", "password": "admin123" }
→ 200 { "token": "eyJ...", "user": { "id": "...", "email": "...", "name": "...", "role": "admin" } }
```

```http
POST /api/ingest          x-api-key: <device key>
{ "temp": 29.5, "humidity": 48, "lux": 120,
  "occupied": true, "light_on": true, "fan_on": true, "door_open": true }
→ 200 { "ok": true,
        "modes":  { "light": "auto", "fan": "on", "door": "auto" },
        "config": { "lux_on": 300, "lux_off": 400, "fan_on_c": 28, "fan_off_c": 26, "vacancy_timeout_min": 5 },
        "server_time": "2026-11-22T08:30:00.000Z" }
```
`temp`, `humidity`, `lux` may be `null` (a failed sensor read). Ranges: temp −20…80, humidity 0…100, lux integer 0…100000. Unknown fields are ignored.

```http
POST /api/rooms/room-02/controls      Authorization: Bearer <token>
{ "device": "fan", "mode": "on" }
→ 200 { "controls": { "room_id": "room-02", "mode_fan": "on", "controlled_by": "user:admin@nexora.local", ... } }
```

```http
GET /api/energy/summary?range=week
→ 200 { "range": "week",
        "settings": { "tariff_egp_per_kwh": 2, "co2_kg_per_kwh": 0.45 },
        "totals":   { "kwh_baseline": 0, "kwh_actual": 0, "kwh_saved": 0, "egp_saved": 0, "co2_kg": 0, "pct": 0 },
        "daily": [ { "day": "2026-11-22", ...same fields } ], "by_room": [...], "by_building": [...],
        "prototype": { "kwh_saved": 0, "light_hours_saved": 0, "fan_hours_saved": 0 } }
```

### Errors

Every error is `{ "error": "<code>" }` with a matching HTTP status.

| Status | Codes |
|---|---|
| 400 | `invalid_body`, `invalid_rows`, `bad_device`, `invalid_reference` |
| 401 | `auth_required`, `invalid_token`, `bad_credentials`, `api_key_required`, `invalid_api_key` |
| 403 | `forbidden` |
| 404 | `room_not_found`, `not_found`, `not_found_or_resolved` |
| 413 | request body too large (JSON limit 100 KB, CSV 500 KB) |
| 429 | `too_many_requests` |
| 500 | `internal_error` (details only in the server log) |

## 10. Connecting a device (ESP32)

The device only needs to do one thing every ~5 s: `POST /api/ingest` with its API key, then obey the `modes` and `config` in the reply.

1. Get a key: dashboard → Settings → Device provisioning, or `POST /api/rooms/room-01/rotate-key` (admin). The seed also provides `nexora-dev-room01-key` for `room-01` (development only).
2. Use the reference sketch `nexora_esp32.ino` (in the full package, folder `05_Hardware_Flow`). Set `SERVER_URL` to `http://<computer-ip>:4000/api/ingest` (same Wi-Fi) and `API_KEY`.
3. No hardware yet? Run `node fake_device.js` from the same folder: a fake ESP32 that sends fake numbers (or type your own) using the identical HTTP contract and rules.

Replies: `401` wrong key · `400` impossible values · `429` more than 20 requests per 10 s.

## 11. Security

- Passwords: bcrypt inside PostgreSQL (`crypt()`); plain text never stored or returned.
- JWT (HS256), 12 h by default; the server refuses to start in production with the default secret.
- **Authorization is enforced server-side** per route and role (a student cannot control devices even with a valid token).
- Device keys: only the SHA-256 hash is stored; the key is shown once on creation; rotating invalidates the old key.
- `helmet` security headers, CORS restricted to `CORS_ORIGIN`, body size limits, `zod` validation on every write endpoint, parameterised SQL for all user input (the one dynamic column name, in the control update, comes from a fixed whitelist).
- In-memory rate limiting: login 10/min per IP, ingest 20/10 s per key.
- **Before any real deployment:** change all seed passwords and the dev device key, set a long random `JWT_SECRET`, serve over HTTPS, never commit `.env`.

## 12. Testing

```bash
npm test          # 52 tests on a throwaway "<db>_test" database
npm run check     # black-box check of the running server
```

`npm test` creates/resets `<yourdb>_test` automatically (needs `CREATE DATABASE` permission; otherwise create it yourself or use `npm run test:raw` on a disposable database). Expected ending: `# pass 52`, `# fail 0`.

Coverage: control rules (including 20,000 random inputs and a no-flicker property), exact energy accounting in seconds, offline gap capping, baseline window, decision log, alert de-duplication, pre-cooling and override expiry, CSV import atomicity, settings validation, login/JWT attacks (tampered, expired, wrong-secret tokens, SQL injection attempts), role matrix on every protected route, device-key rotation, ingest validation and rate limiting, 30 concurrent readings, database constraints and cascades, the simulator, and the `db:setup` safety. These tests found and fixed two real bugs (CSV header detection and commas in course names).

Black-box check, with options:

```bash
npm run check -- --url http://localhost:4000 --email admin@nexora.local --password admin123
npm run check -- --device-key nexora-dev-room01-key --room room-01 --control   # also tests the board path and a control round trip
```

Step-by-step manual testing (curl, browser, SQL queries) is in [`TESTING_AR.md`](TESTING_AR.md).

## 13. Deployment

The backend is a long-running Node process (simulator + automation timers), so it needs a host that keeps a process alive: **Render, Railway, Fly.io, a VPS**. It does **not** fit serverless platforms such as Vercel (use those for the dashboard only).

Typical setup (*the author has not deployed it on these services; adjust as needed*):

1. Create a hosted PostgreSQL (Supabase, Neon, Render Postgres) and copy its connection string.
2. From your computer, with `DATABASE_URL` set to that string in `.env`, run `npm run db:setup` once. (`pgcrypto` must be allowed; hosted providers generally allow it. Some providers need `?sslmode=require` on the URL.)
3. Create the web service: build `npm install`, start `npm start`, health check `/api/health`.
4. Environment variables: `NODE_ENV=production`, `DATABASE_URL`, a long random `JWT_SECRET`, `CORS_ORIGIN=https://your-dashboard.vercel.app`, and optionally `SIMULATOR_ENABLED=false` once a real fleet reports.
5. Dashboard: set `VITE_API_URL` to the backend URL **before building** it.
6. Devices need HTTP(S) reachability to the backend; the reference ESP32 sketch uses plain HTTP, so switch it to HTTPS (`WiFiClientSecure`) for internet deployment.

## 14. Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| `ECONNREFUSED` / `/api/health` returns 503 | PostgreSQL is not running or `DATABASE_URL` is wrong |
| `npm run db:setup`: "schema.sql not found" | put the SQL files in `db/` or set `DB_DIR` |
| `db:setup` says "already initialised" | tables exist; this is fine. Use `-- --reset` only on a development database |
| `npm test`: cannot create test database | give the DB user `CREATE DATABASE`, create `<db>_test` yourself, or use `npm run test:raw` on a disposable DB |
| Login returns 401 for the seed users | the database was not seeded; run `npm run db:setup` |
| Browser shows a CORS error | add the dashboard origin (exact URL, no trailing slash) to `CORS_ORIGIN` and restart |
| Device gets 401 | wrong/rotated API key |
| Device gets 400 | a value out of range (e.g. temperature 999); a failed sensor read should be sent as `null` |
| Device gets 429 | reporting more than 20 times per 10 s; use ~5 s |
| Room shows "Offline" | no reading for 60 s: check the device, or enable the simulator for simulated rooms |
| Savings are 0 or negative | the moment is outside the baseline window (check `baseline_days`/hours and the time zone), or devices ran outside working hours |
| Many open temperature alerts in the afternoon | the simulator models a hot season (outside up to 33 °C); this is expected for simulated rooms |

## 15. Limitations and honest notes

- **Not yet tested with a physical ESP32.** The API contract and control rules were verified with a fake device and 52 automated tests, not with real hardware.
- **Not deployed/tested on Render, Railway, Supabase or Vercel.** The deployment section is guidance.
- Savings from **simulated rooms are estimates** driven by modelling assumptions, not measurements. Only rooms with `is_simulated = false` are physical measurements.
- `tariff_egp_per_kwh` (2.0) and `co2_kg_per_kwh` (0.45) are **placeholders**; use your university's bill and a cited emission factor.
- Devices running **outside** the baseline window (e.g. on Friday) count as extra consumption, so daily savings can be negative.
- A PIR sensor detects *motion*, not presence: a still student may let the lights switch off. Mitigate with a longer `vacancy_timeout_min` or an extra sensor.
- Rate limiting is in-memory (fine for one server instance, not for a cluster).
- The lecture schedule is stored as JSON inside each room: simple and fine for a campus, not designed for millions of lectures; there is no full audit trail of every control command (only the last `controlled_by`).
- Plain-HTTP device traffic is acceptable on a trusted local network only.
