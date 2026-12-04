<div align="center">

# NEXORA

**Smart classroom energy saving: lights, fans and doors that switch themselves, and a dashboard that shows the money saved.**

ESP32 · Node.js · PostgreSQL · React · Arabic / English (RTL)

[Overview](#overview) · [How it works](#how-it-works) · [Features](#features) · [Architecture](#architecture) · [Getting started](#getting-started) · [API](#api) · [Project structure](#project-structure)

</div>

---

## Overview

Classrooms leave lights and fans running in empty rooms. NEXORA fixes that with a small ESP32 unit in each room and a cloud dashboard on top.

- The **device** reads motion (PIR), light level (LDR) and temperature, then decides locally whether the light, fan and door should be on.
- The **backend** stores every reading and every decision, runs cloud automation (alerts, pre-cooling, override expiry) and converts saved on-time into **kWh, EGP and CO₂**.
- The **dashboard** shows the result for admins, technicians and students, in English or Arabic.

> Energy is accumulated as **seconds of device on-time** and converted to kWh / EGP / CO₂ only when it is read. The same measurement can therefore be shown at prototype scale or as a real-classroom estimate.

## How it works

```
PIR  → occupied?  ┐
LDR  → lux        ├─►  decide()  ─►  light / fan / door  ─►  decision_log (why it switched)
Temp → °C         ┘
```

The control rules live in one pure function, `decide()`, and the same code runs in three places: the ESP32 firmware, the backend simulator and the dashboard demo mode.

| Device | Switches ON when | Switches OFF when |
|---|---|---|
| **Light** | room occupied and `lux < 300` | room vacant, or `lux > 400` |
| **Fan** | room occupied and `temp ≥ 28 °C` | room vacant, or `temp ≤ 26 °C` |
| **Door** | motion detected | vacant |

The gap between the ON and OFF thresholds (hysteresis) stops flickering. Each device also has a manual mode (`auto` / `on` / `off`). Occupancy means motion seen within the vacancy timeout (default 5 minutes). All thresholds can be changed from **Settings** and are pushed to the device on its next sync.

## Features

**Dashboard (React + Vite)**

- Three data modes:
  - **Demo**: in-browser simulator, no backend needed.
  - **Manual**: sliders to try scenarios by hand.
  - **Live**: the real REST API with JWT login.
- Pages: Overview, Room detail, Energy, Control, Alerts, Analytics (heatmap and utilization), Leaderboard, ROI calculator, Report, Settings, and a public landing page with live counters.
- Role-based access: `admin`, `technician` and `student`. Students get a Free Rooms page.
- Arabic and English UI with automatic RTL.
- A decision log that explains why each light, fan or door switched.

**Backend (Express + PostgreSQL)**

- Device endpoint where the ESP32 sends readings and receives its modes and thresholds in the same response.
- Per-room API keys, stored as SHA-256 hashes and rotatable by an admin.
- Cloud automation engine, every rule switchable from Settings:
  - **Alerts**: device offline, overheating, and lights or fan running in an empty room.
  - **Pre-cooling**: starts the fan a few minutes before a lecture if the room is hot.
  - **Override expiry**: a manual On/Off left in an empty room returns to Auto.
- Lecture schedule import from CSV.
- Built-in simulator that produces realistic rooms. A room switches from simulated to physical the first time a real device talks to it.
- Optional Telegram notifications.
- Helmet, CORS allow-list, request validation with Zod, rate limiting, JWT with role guards.

## Architecture

```mermaid
flowchart LR
  subgraph Room
    ESP[ESP32<br/>PIR · LDR · Temp]
  end
  ESP -- "POST /api/ingest<br/>x-api-key" --> API
  API -- "modes + thresholds" --> ESP
  subgraph Backend
    API[Express API]
    SIM[Simulator]
    AUTO[Automation engine]
    DB[(PostgreSQL)]
    API <--> DB
    SIM --> DB
    AUTO <--> DB
  end
  API -- "REST + JWT" --> UI[React dashboard]
  AUTO -. optional .-> TG[Telegram]
  UI -. "Demo mode" .-> DEMO[In-browser engine]
```

## Getting started

### Prerequisites

- Node.js 18+
- PostgreSQL 14+ (the `pgcrypto` extension is used for password hashing)

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env     # then edit the values
npm run dev
```

The API starts on `http://localhost:4000`. Check it with `GET /api/health`.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4000` | API port |
| `DATABASE_URL` | `postgres://nexora:nexora@localhost:5432/nexora` | PostgreSQL connection |
| `JWT_SECRET` | `dev-only-secret-change-me` | **Required in production**; the server refuses to start without it |
| `JWT_EXPIRES` | `12h` | Token lifetime |
| `CORS_ORIGIN` | `http://localhost:5173` | Comma-separated allowed origins |
| `SIMULATOR_ENABLED` | `true` | Generate data for simulated rooms |
| `SIMULATOR_INTERVAL_S` | `5` | Simulator tick |
| `AUTOMATION_ENABLED` | `true` | Run the cloud automation engine |
| `AUTOMATION_INTERVAL_S` | `30` | Automation tick |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | empty | Optional alert notifications |

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Pick a role to enter **Demo mode** instantly with no backend, or sign in against a running API.

To use Live mode, set the API address in `frontend/.env`:

```
VITE_API_URL=http://localhost:4000
```

### 3. Connect a real device

1. As admin, open the room and **rotate its API key**. Copy the new key into the firmware.
2. The ESP32 sends a reading every few seconds:

```bash
curl -X POST http://localhost:4000/api/ingest \
  -H "x-api-key: <ROOM_KEY>" \
  -H "content-type: application/json" \
  -d '{"temp":27.5,"humidity":55,"lux":240,"occupied":true,"light_on":true,"fan_on":false,"door_open":true}'
```

The response carries the room's desired modes and the current thresholds, so one request does both jobs. The device is limited to 20 requests per 10 seconds.

### Importing a lecture schedule

Send a CSV to `POST /api/schedules/import` (admin only). Add `?replace=true` to clear each listed room's existing schedule first.

```csv
room_id,weekday,start,end,course
room-04,Sun,09:00,10:30,Embedded Systems
room-04,Tue,11:00,12:30,Circuits
```

`weekday` accepts `1-7` (ISO) or `Mon`–`Sun`.

## API

All routes are under `/api`. Everything except `/health`, `/public/*` and the device endpoints needs `Authorization: Bearer <token>`.

| Method | Route | Access | Description |
|---|---|---|---|
| GET | `/health` | public | API and database status |
| POST | `/auth/login` | public | Email and password, returns JWT |
| GET | `/auth/me` | any user | Current user |
| GET | `/public/stats` | public | kWh, EGP and CO₂ saved for the landing page |
| GET | `/rooms` · `/rooms/:id` | any user | Rooms and live state |
| GET | `/rooms/:id/telemetry` · `/decisions` | any user | History and decision log |
| POST | `/rooms/:id/controls` | admin, technician | Set light, fan or door mode |
| PUT | `/rooms/:id/schedule` | admin | Replace a room's schedule |
| POST | `/rooms/:id/rotate-key` | admin | New device API key |
| GET | `/energy/summary?range=today\|week\|month` | any user | Savings in kWh, EGP and CO₂ |
| GET | `/analytics/heatmap` · `/utilization` | any user · admin, technician | Occupancy heatmap and room utilization |
| GET | `/alerts` · POST `/alerts/:id/resolve` | any user | List and resolve alerts |
| GET | `/schedules` · POST `/schedules/import` | any user · admin | Schedules and CSV import |
| GET · PUT | `/settings` | admin, technician · admin | Thresholds, tariff, automation switches |
| POST | `/ingest` | device key | Send readings, receive config |
| GET | `/device/config` | device key | Pull modes and thresholds only |

## Project structure

```
backend/src
├─ index.js · app.js · config.js · db.js · auth.js
├─ routes/        auth, rooms, energy, analytics, alerts, schedules, settings, public, device
├─ services/      ingest, alerts, controls, roomView, settings, notify
├─ automation/    cloud automation engine
├─ simulator/     simulated rooms
└─ shared/        pure logic: decide, energy, schedule, automation

frontend/src
├─ pages/         Overview, RoomDetail, Energy, Control, Alerts, Analytics,
│                 Leaderboard, Roi, Report, FreeRooms, Settings, Landing, Login
├─ components/    Layout, RoomCard, ui
├─ lib/           api (live client), demo/ (in-browser engine), i18n, data, format
└─ shared/        same pure logic as the backend
```

`shared/` is deliberately identical on both sides, so the dashboard's demo mode behaves like the real system.

## Notes on the numbers

- Savings compare actual on-time against a **baseline window** (by default Sunday to Thursday, 08:00–18:00, in the configured timezone) when lights and fans would normally be on.
- A gap longer than 2 minutes between readings is capped, so an offline device does not inflate the totals.
- `/public/stats` includes simulated rooms. Only rooms with `is_simulated = false` are physical measurements, and the API says so in its response.

---

<div dir="rtl">

## نبذة بالعربي

**NEXORA** نظام فصول ذكية بيوفّر الكهرباء: حساس حركة (PIR) وحساس إضاءة (LDR) وحساس حرارة على ESP32 بيقرروا يشغّلوا أو يطفّوا النور والمروحة والباب لوحدهم، والـ Backend بيسجّل كل قرار وبيحوّل الوقت اللي اتوفّر لـ **كيلوواط/ساعة وجنيه وكربون**، والداشبورد بتعرض كل ده بالعربي والإنجليزي (RTL).

التشغيل: شغّل الـ backend بعد ضبط `.env`، وبعدها الـ frontend. من غير backend تقدر تجرب **Demo mode** مباشرة من المتصفح.

</div>
