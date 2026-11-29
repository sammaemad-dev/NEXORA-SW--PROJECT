-- =====================================================================
-- NEXORA seed data (development / demo). Run after schema.sql.
-- !! Change the passwords and the device key before any real deployment !!
-- =====================================================================

-- ---------- settings -------------------------------------------------
INSERT INTO settings (key, value) VALUES
  ('org_name',            '"Nahda University - Beni Suef"'),
  ('timezone',            '"Africa/Cairo"'),
  -- !! PLACEHOLDERS: take the real tariff from your university bill, and a
  -- !! cited grid emission factor, before publishing any number.
  ('tariff_egp_per_kwh',  '2.0'),
  ('co2_kg_per_kwh',      '0.45'),
  -- Baseline = "what would be consumed WITHOUT NEXORA": devices always on in this window
  ('baseline_start',      '"08:00"'),
  ('baseline_end',        '"18:00"'),
  ('baseline_days',       '[7,1,2,3,4]'),
  -- Control thresholds (also pushed to the ESP32 via /api/device/config)
  ('vacancy_timeout_min', '5'),
  ('lux_on',              '300'),
  ('lux_off',             '400'),
  ('fan_on_c',            '28'),
  ('fan_off_c',           '26'),
  -- Alert thresholds
  ('temp_high_c',         '32'),
  ('idle_minutes',        '10'),
  ('offline_after_s',     '60'),
  -- Cloud automation rules
  ('automation',          '{"enabled":true,"idle_alert":true,"overheat_alert":true,"offline_alert":true,"override_expiry":true,"pre_cooling":true,"pre_cool_min":10}')
ON CONFLICT (key) DO NOTHING;

-- ---------- users ----------------------------------------------------
INSERT INTO users (email, name, password_hash, role) VALUES
  ('admin@nexora.local',   'NEXORA Admin',      crypt('admin123',   gen_salt('bf', 10)), 'admin'),
  ('tech@nexora.local',    'Lab Technician',    crypt('tech123',    gen_salt('bf', 10)), 'technician'),
  ('student@nexora.local', 'Student Viewer',    crypt('student123', gen_salt('bf', 10)), 'student')
ON CONFLICT (email) DO NOTHING;

-- ---------- rooms -------------------------------------------------------
-- room-01 is the physical prototype room. It starts as simulated (so the dashboard works before the
-- hardware is connected) and flips to is_simulated=false automatically on the first real device reading.
-- light_watts = lamps x watts, fan_watts = fans x watts  (real classroom equivalent)
INSERT INTO rooms (id, name, building, floor, capacity, is_simulated, light_watts, fan_watts, proto_light_watts, proto_fan_watts, device_key_hash) VALUES
  ('room-01', 'CS Lab 101 (NEXORA prototype)', 'Faculty of Computer Science', 1,  40, true,  216,  300, 1.00, 2.50, encode(digest('nexora-dev-room01-key', 'sha256'), 'hex')),
  ('room-02', 'CS Hall 102',          'Faculty of Computer Science', 1,  60, true,  324,  450, NULL, NULL, NULL),
  ('room-03', 'CS Lab 201',           'Faculty of Computer Science', 2,  30, true,  216,  300, NULL, NULL, NULL),
  ('room-04', 'CS Hall 202',          'Faculty of Computer Science', 2,  60, true,  324,  450, NULL, NULL, NULL),
  ('room-05', 'ENG Hall A',           'Faculty of Engineering',      1, 120, true,  540,  750, NULL, NULL, NULL),
  ('room-06', 'ENG Hall B',           'Faculty of Engineering',      1, 100, true,  468,  600, NULL, NULL, NULL),
  ('room-07', 'ENG Lab 1',            'Faculty of Engineering',      2,  40, true,  252,  300, NULL, NULL, NULL),
  ('room-08', 'ENG Drawing Studio',   'Faculty of Engineering',      2,  50, true,  306,  375, NULL, NULL, NULL),
  ('room-09', 'BUS Hall 1',           'Faculty of Business',         1,  80, true,  396,  525, NULL, NULL, NULL),
  ('room-10', 'BUS Hall 2',           'Faculty of Business',         1,  80, true,  396,  525, NULL, NULL, NULL),
  ('room-11', 'BUS Seminar Room',     'Faculty of Business',         2,  30, true,  216,  300, NULL, NULL, NULL),
  ('room-12', 'BUS Study Library',    'Faculty of Business',         2,  60, true,  324,  450, NULL, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- ---------- lecture schedule stored inside each room (deterministic pseudo-random, Sun-Thu) ----
UPDATE rooms r SET schedule = COALESCE((
  SELECT jsonb_agg(jsonb_build_object('weekday', d.wd, 'start_time', s.st, 'end_time', s.en,
                                      'course', 'Course ' || (1 + abs(hashtext(r.id || d.wd || s.st)) % 40))
                   ORDER BY d.wd, s.st)
  FROM (VALUES (7), (1), (2), (3), (4)) AS d(wd)
  CROSS JOIN (VALUES ('09:00', '10:30'), ('10:45', '12:15'), ('12:30', '14:00'), ('14:15', '15:45')) AS s(st, en)
  WHERE abs(hashtext(r.id || d.wd::text || s.st)) % 100 <
        CASE WHEN r.id = 'room-01' THEN 85 ELSE 25 + abs(hashtext(r.id)) % 55 END
), '[]'::jsonb);
