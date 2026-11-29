-- =====================================================================
-- NEXORA Smart Campus - simplified PostgreSQL schema: 7 tables  (PostgreSQL 14+)
-- Run order: schema.sql -> seed.sql
--
--   users          who can log in (admin / technician / student)
--   rooms          one row per classroom: info + live state + desired modes + lecture schedule
--   telemetry      every sensor reading (time series)
--   decision_log   why a light / fan / door switched
--   energy_daily   measured seconds of device ON-time per room per day  (the savings engine)
--   alerts         problems found by the automation engine
--   settings       prices, thresholds and automation switches
-- =====================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_role      AS ENUM ('admin', 'technician', 'student');
CREATE TYPE device_kind    AS ENUM ('light', 'fan', 'door');
CREATE TYPE control_mode   AS ENUM ('auto', 'on', 'off');
CREATE TYPE alert_status   AS ENUM ('open', 'resolved');
CREATE TYPE alert_severity AS ENUM ('info', 'warning', 'critical');
CREATE TYPE data_source    AS ENUM ('device', 'simulator');

-- 1) users -------------------------------------------------------------
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE CHECK (email = lower(email)),
  name          text NOT NULL,
  password_hash text NOT NULL,                 -- bcrypt via pgcrypto crypt()
  role          user_role NOT NULL DEFAULT 'student',
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- 2) rooms ---------------------------------------------------------------
CREATE TABLE rooms (
  id          text PRIMARY KEY,                -- slug, e.g. 'room-01'
  name        text NOT NULL,
  building    text NOT NULL,                   -- faculty / building name
  floor       smallint NOT NULL DEFAULT 0,
  capacity    integer NOT NULL DEFAULT 40 CHECK (capacity > 0),
  is_simulated boolean NOT NULL DEFAULT true,

  -- loads, in watts: real-classroom equivalent (for savings estimates) ...
  light_watts integer NOT NULL CHECK (light_watts >= 0),
  fan_watts   integer NOT NULL CHECK (fan_watts >= 0),
  -- ... and the real wattage of the small prototype (only the physical model room)
  proto_light_watts numeric(6,2),
  proto_fan_watts   numeric(6,2),

  -- device authentication: SHA-256 hex of the device API key (the key itself is never stored)
  device_key_hash text UNIQUE,
  last_seen_at    timestamptz,                 -- time of the last reading (live or simulated)

  -- LIVE STATE: what the room reported in its last reading
  temp      real,
  humidity  real,
  lux       integer,
  occupied  boolean NOT NULL DEFAULT false,
  occupancy_changed_at timestamptz NOT NULL DEFAULT now(),
  light_on  boolean NOT NULL DEFAULT false,
  fan_on    boolean NOT NULL DEFAULT false,
  door_open boolean NOT NULL DEFAULT false,

  -- DESIRED MODES: what the dashboard / automation wants (the device reads these)
  mode_light control_mode NOT NULL DEFAULT 'auto',
  mode_fan   control_mode NOT NULL DEFAULT 'auto',
  mode_door  control_mode NOT NULL DEFAULT 'auto',
  controlled_by text NOT NULL DEFAULT 'system',     -- 'user:<email>' | 'automation' | 'system'
  controlled_at timestamptz NOT NULL DEFAULT now(),

  -- LECTURE SCHEDULE: [{"weekday":7,"start_time":"09:00","end_time":"10:30","course":"..."}]  (ISO weekday 1=Mon..7=Sun)
  schedule jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(schedule) = 'array'),

  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3) telemetry -------------------------------------------------------------
CREATE TABLE telemetry (
  id        bigserial PRIMARY KEY,
  room_id   text NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  ts        timestamptz NOT NULL DEFAULT now(),
  temp      real,
  humidity  real,
  lux       integer,
  occupied  boolean NOT NULL,
  light_on  boolean NOT NULL,
  fan_on    boolean NOT NULL,
  door_open boolean NOT NULL,
  source    data_source NOT NULL DEFAULT 'device'
);
CREATE INDEX telemetry_room_ts_idx ON telemetry(room_id, ts DESC);
CREATE INDEX telemetry_ts_idx      ON telemetry(ts);

-- 4) decision_log ------------------------------------------------------------
CREATE TABLE decision_log (
  id          bigserial PRIMARY KEY,
  room_id     text NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  ts          timestamptz NOT NULL DEFAULT now(),
  device      device_kind NOT NULL,
  action      text NOT NULL CHECK (action IN ('on', 'off', 'open', 'close')),
  reason_code text NOT NULL,   -- occupied_dark | daylight_sufficient | vacant | temp_high | temp_ok | manual | motion | pre_cooling
  details     jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX decision_log_room_ts_idx ON decision_log(room_id, ts DESC);

-- 5) energy_daily ----------------------------------------------------------------
-- We store SECONDS of ON-time (measured). kWh / EGP / CO2 are derived in v_energy_daily, so the same
-- measurement can be shown at prototype scale or as a real-classroom estimate.
--   *_base_s   = seconds the device WOULD have been on without NEXORA (always on in the working window)
--   *_actual_s = seconds it was really on
CREATE TABLE energy_daily (
  room_id        text NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  day            date NOT NULL,
  light_base_s   bigint NOT NULL DEFAULT 0,
  light_actual_s bigint NOT NULL DEFAULT 0,
  fan_base_s     bigint NOT NULL DEFAULT 0,
  fan_actual_s   bigint NOT NULL DEFAULT 0,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, day)
);

-- 6) alerts -------------------------------------------------------------------------
CREATE TABLE alerts (
  id          bigserial PRIMARY KEY,
  room_id     text NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  type        text NOT NULL CHECK (type IN ('temp_high', 'idle_waste', 'device_offline')),
  severity    alert_severity NOT NULL DEFAULT 'warning',
  message     text NOT NULL,
  status      alert_status NOT NULL DEFAULT 'open',
  created_at  timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by text
);
-- At most ONE open alert per room per type (prevents alert spam).
CREATE UNIQUE INDEX alerts_one_open_idx ON alerts(room_id, type) WHERE status = 'open';
CREATE INDEX alerts_status_idx ON alerts(status, created_at DESC);

-- 7) settings -------------------------------------------------------------------------
CREATE TABLE settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- views ------------------------------------------------------------------------------------
-- Energy in kWh / EGP / CO2 per room per day: est_* = real-classroom watts, proto_* = prototype watts.
CREATE VIEW v_energy_daily AS
SELECT
  e.room_id, e.day,
  ROUND((e.light_base_s   * r.light_watts + e.fan_base_s   * r.fan_watts) / 3600000.0, 4) AS est_kwh_baseline,
  ROUND((e.light_actual_s * r.light_watts + e.fan_actual_s * r.fan_watts) / 3600000.0, 4) AS est_kwh_actual,
  ROUND(((e.light_base_s - e.light_actual_s) * r.light_watts
       + (e.fan_base_s   - e.fan_actual_s)   * r.fan_watts) / 3600000.0, 4)               AS est_kwh_saved,
  ROUND(((e.light_base_s - e.light_actual_s) * r.light_watts
       + (e.fan_base_s   - e.fan_actual_s)   * r.fan_watts) / 3600000.0
       * (SELECT (value #>> '{}')::numeric FROM settings WHERE key = 'tariff_egp_per_kwh'), 3) AS est_egp_saved,
  ROUND(((e.light_base_s - e.light_actual_s) * r.light_watts
       + (e.fan_base_s   - e.fan_actual_s)   * r.fan_watts) / 3600000.0
       * (SELECT (value #>> '{}')::numeric FROM settings WHERE key = 'co2_kg_per_kwh'), 3)    AS est_co2_kg,
  CASE WHEN r.proto_light_watts IS NULL THEN NULL ELSE
    ROUND(((e.light_base_s - e.light_actual_s) * r.proto_light_watts
         + (e.fan_base_s   - e.fan_actual_s)   * COALESCE(r.proto_fan_watts, 0)) / 3600000.0, 6) END AS proto_kwh_saved,
  (e.light_base_s - e.light_actual_s) AS light_saved_s,
  (e.fan_base_s   - e.fan_actual_s)   AS fan_saved_s
FROM energy_daily e
JOIN rooms r ON r.id = e.room_id;

-- Occupancy heatmap: % of samples occupied by ISO weekday x hour (last 28 days).
CREATE VIEW v_occupancy_heatmap AS
SELECT
  t.room_id,
  EXTRACT(ISODOW FROM t.ts AT TIME ZONE s.tz)::int AS isodow,
  EXTRACT(HOUR   FROM t.ts AT TIME ZONE s.tz)::int AS hour,
  ROUND(100.0 * AVG(t.occupied::int), 1)           AS occupancy_pct,
  COUNT(*)                                         AS samples
FROM telemetry t
CROSS JOIN (SELECT value #>> '{}' AS tz FROM settings WHERE key = 'timezone') s
WHERE t.ts > now() - interval '28 days'
GROUP BY 1, 2, 3;

-- maintenance: delete old readings
CREATE OR REPLACE FUNCTION purge_old_telemetry(keep_days integer DEFAULT 90)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
  DELETE FROM telemetry WHERE ts < now() - make_interval(days => keep_days);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
