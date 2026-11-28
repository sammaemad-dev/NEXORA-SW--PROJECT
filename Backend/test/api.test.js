// Integration test: needs a seeded PostgreSQL (see README). Skipped when the DB is unreachable.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/db.js';
import { createApp } from '../src/app.js';
import { runAutomation } from '../src/automation/engine.js';

let server, base, up = true;
const j = async (path, opts = {}) => {
  const res = await fetch(base + path, { ...opts, headers: { 'content-type': 'application/json', ...(opts.headers ?? {}) } });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const login = async (email, password) => (await j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })).body?.token;
const auth = (t) => ({ authorization: `Bearer ${t}` });

before(async () => {
  try { await pool.query('SELECT 1 FROM rooms LIMIT 1'); } catch { up = false; return; }
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server?.close(); await pool.end(); });

test('health + login + roles', async (t) => {
  if (!up) return t.skip('database not available');
  assert.equal((await j('/api/health')).status, 200);
  assert.equal((await j('/api/rooms')).status, 401);
  assert.equal((await j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'admin@nexora.local', password: 'wrong' }) })).status, 401);
  const admin = await login('admin@nexora.local', 'admin123');
  const student = await login('student@nexora.local', 'student123');
  const rooms = await j('/api/rooms', { headers: auth(admin) });
  assert.equal(rooms.body.rooms.length, 12);
  // students can read but not control
  const denied = await j('/api/rooms/room-02/controls', { method: 'POST', headers: auth(student), body: JSON.stringify({ device: 'fan', mode: 'on' }) });
  assert.equal(denied.status, 403);
});

test('device ingest authenticates, stores, flips room to real, returns desired modes', async (t) => {
  if (!up) return t.skip('database not available');
  const noKey = await j('/api/ingest', { method: 'POST', body: '{}' });
  assert.equal(noKey.status, 401);
  const sample = { temp: 29.5, humidity: 48, lux: 120, occupied: true, light_on: true, fan_on: true, door_open: true };
  const ok = await j('/api/ingest', { method: 'POST', headers: { 'x-api-key': 'nexora-dev-room01-key' }, body: JSON.stringify(sample) });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.modes && ok.body.config.lux_on);
  const bad = await j('/api/ingest', { method: 'POST', headers: { 'x-api-key': 'nexora-dev-room01-key' }, body: JSON.stringify({ ...sample, temp: 999 }) });
  assert.equal(bad.status, 400);
  const admin = await login('admin@nexora.local', 'admin123');
  const room = await j('/api/rooms/room-01', { headers: auth(admin) });
  assert.equal(room.body.room.is_simulated, false);
  assert.ok(Array.isArray(room.body.schedule));
  assert.equal(room.body.room.state.temp, 29.5);
});

test('control command is stored and automation expires a forgotten override', async (t) => {
  if (!up) return t.skip('database not available');
  const tech = await login('tech@nexora.local', 'tech123');
  const r = await j('/api/rooms/room-05/controls', { method: 'POST', headers: auth(tech), body: JSON.stringify({ device: 'light', mode: 'on' }) });
  assert.equal(r.status, 200);
  assert.equal(r.body.controls.mode_light, 'on');
  // simulate: room empty for a long time, the override is old, and no lecture is scheduled
  await pool.query(`UPDATE rooms SET occupied=false, occupancy_changed_at = now() - interval '1 hour', last_seen_at = now(),
                    controlled_at = now() - interval '1 hour', schedule = '[]' WHERE id='room-05'`);
  await runAutomation(Date.now());
  const { rows: [c] } = await pool.query(`SELECT mode_light, controlled_by FROM rooms WHERE id='room-05'`);
  assert.equal(c.mode_light, 'auto');
  assert.equal(c.controlled_by, 'automation');
});

test('energy summary + heatmap + settings validation', async (t) => {
  if (!up) return t.skip('database not available');
  // make the test independent of any backfilled history
  await pool.query(`INSERT INTO energy_daily (room_id, day, light_base_s, light_actual_s, fan_base_s, fan_actual_s)
    VALUES ('room-02', (now() AT TIME ZONE 'Africa/Cairo')::date, 3600, 1800, 3600, 0)
    ON CONFLICT (room_id, day) DO UPDATE SET light_base_s = 3600, light_actual_s = 1800, fan_base_s = 3600, fan_actual_s = 0`);
  await pool.query(`INSERT INTO telemetry (room_id, ts, occupied, light_on, fan_on, door_open) VALUES ('room-02', now(), true, false, false, false)`);
  const admin = await login('admin@nexora.local', 'admin123');
  const e = await j('/api/energy/summary?range=week', { headers: auth(admin) });
  assert.equal(e.status, 200);
  assert.equal(e.body.daily.length, 7);
  assert.ok(e.body.totals.kwh_saved > 0);
  assert.ok(e.body.by_room.length > 0 && e.body.by_building.length >= 1);
  const h = await j('/api/analytics/heatmap', { headers: auth(admin) });
  assert.ok(h.body.cells.length > 0);
  const bad = await j('/api/settings', { method: 'PUT', headers: auth(admin), body: JSON.stringify({ lux_on: 500, lux_off: 400 }) });
  assert.equal(bad.status, 400);
  const good = await j('/api/settings', { method: 'PUT', headers: auth(admin), body: JSON.stringify({ tariff_egp_per_kwh: 2.5 }) });
  assert.equal(good.body.settings.tariff_egp_per_kwh, 2.5);
  await j('/api/settings', { method: 'PUT', headers: auth(admin), body: JSON.stringify({ tariff_egp_per_kwh: 2 }) });
});

test('schedule CSV import validates rows', async (t) => {
  if (!up) return t.skip('database not available');
  const admin = await login('admin@nexora.local', 'admin123');
  const res = await fetch(`${base}/api/schedules/import`, { method: 'POST', headers: { 'content-type': 'text/csv', ...auth(admin) }, body: 'room_id,weekday,start,end,course\nroom-02,Sun,09:00,10:30,Math\nroom-02,Mon,10:00,09:00,Bad' });
  assert.equal(res.status, 400);
  const ok = await fetch(`${base}/api/schedules/import?replace=true`, { method: 'POST', headers: { 'content-type': 'text/csv', ...auth(admin) }, body: 'room_id,weekday,start_time,end_time,course\nroom-02,Sun,09:00,10:30,Math\nroom-02,Mon,11:00,12:30,Physics' });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).imported, 2);
  const list = await j('/api/schedules?room_id=room-02', { headers: auth(admin) });
  assert.deepEqual(list.body.schedules.map((x) => x.course), ['Physics', 'Math']); // ordered by weekday: Mon(1), Sun(7)
  const put = await j('/api/rooms/room-02/schedule', { method: 'PUT', headers: auth(admin), body: JSON.stringify([{ weekday: 7, start_time: '09:00', end_time: '08:00', course: 'x' }]) });
  assert.equal(put.status, 400);
});
