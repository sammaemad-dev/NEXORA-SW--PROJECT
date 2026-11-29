// Strong integration tests: security, validation, exact energy accounting, automation, concurrency, DB constraints.
// Needs a seeded PostgreSQL. `npm test` creates and uses a throwaway "<db>_test" database for you.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import jwt from 'jsonwebtoken';
import { pool } from '../src/db.js';
import { config } from '../src/config.js';
import { createApp } from '../src/app.js';
import { ingestTelemetry } from '../src/services/ingest.js';
import { runAutomation } from '../src/automation/engine.js';
import { setControl } from '../src/services/controls.js';
import { simulateOnce } from '../src/simulator/simulator.js';

let server, base, up = true;
const raw = async (path, opts = {}) => {
  const res = await fetch(base + path, opts);
  let body = null; try { body = await res.clone().json(); } catch { /* not json */ }
  return { status: res.status, body, headers: res.headers };
};
const j = (path, { method = 'GET', body, token, headers = {} } = {}) =>
  raw(path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
const login = async (email, password) => (await j('/api/auth/login', { method: 'POST', body: { email, password } })).body?.token;
const T = {}; // tokens
const q = (sql, p) => pool.query(sql, p);
const sample = (o = {}) => ({ temp: 25, humidity: 50, lux: 100, occupied: false, light_on: false, fan_on: false, door_open: false, ...o });
const resetRoom = async (id) => {
  for (const t of ['energy_daily', 'telemetry', 'decision_log', 'alerts']) await q(`DELETE FROM ${t} WHERE room_id = $1`, [id]);
  await q(`UPDATE rooms SET last_seen_at = NULL, temp = NULL, humidity = NULL, lux = NULL, occupied = false, occupancy_changed_at = now(),
           light_on = false, fan_on = false, door_open = false, mode_light = 'auto', mode_fan = 'auto', mode_door = 'auto',
           controlled_by = 'system', controlled_at = now(), schedule = '[]', is_simulated = true WHERE id = $1`, [id]);
};
const newKey = async (room) => (await j(`/api/rooms/${room}/rotate-key`, { method: 'POST', token: T.admin })).body.api_key;
const ingest = (key, body) => j('/api/ingest', { method: 'POST', body, headers: { 'x-api-key': key } });

before(async () => {
  try { await q('SELECT 1 FROM rooms LIMIT 1'); } catch { up = false; return; }
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  T.admin = await login('admin@nexora.local', 'admin123');
  T.tech = await login('tech@nexora.local', 'tech123');
  T.student = await login('student@nexora.local', 'student123');
});
after(async () => { server?.close(); await pool.end(); });
const need = (t) => { if (!up) { t.skip('database not available'); return false; } return true; };

// ------------------------------------------------------------------ AUTH & SECURITY
test('login: wrong password, unknown user, malformed body, SQL injection -> never a token, never a 500', async (t) => {
  if (!need(t)) return;
  const cases = [
    [{ email: 'admin@nexora.local', password: 'wrong' }, 401],
    [{ email: 'nobody@nexora.local', password: 'admin123' }, 401],
    [{ email: 'admin@nexora.local', password: "' OR '1'='1" }, 401],
    [{ email: "admin@nexora.local' OR 1=1 --", password: 'x' }, 400],
    [{ email: 'admin@nexora.local' }, 400],
    [{}, 400],
    ['{ not json', 400],
  ];
  for (const [body, want] of cases) {
    const r = await j('/api/auth/login', { method: 'POST', body });
    assert.equal(r.status, want, JSON.stringify(body));
    assert.equal(r.body?.token, undefined);
  }
  // email is case-insensitive on input
  assert.ok(await login('ADMIN@NEXORA.LOCAL', 'admin123'));
});

test('tokens: tampered, expired, wrong-secret and wrong-scheme tokens are all rejected', async (t) => {
  if (!need(t)) return;
  const bad = [
    T.admin.slice(0, -2) + (T.admin.endsWith('AA') ? 'BB' : 'AA'),
    jwt.sign({ sub: 'x', role: 'admin' }, 'another-secret'),
    jwt.sign({ sub: 'x', role: 'admin' }, config.jwtSecret, { expiresIn: -10 }),
    'garbage',
  ];
  for (const tok of bad) assert.equal((await j('/api/rooms', { token: tok })).status, 401);
  assert.equal((await j('/api/rooms', { headers: { authorization: `Basic ${T.admin}` } })).status, 401);
  // a valid token for a self-made role claim cannot escalate: role comes from the signed token only
  const forged = jwt.sign({ sub: 'x', email: 'e@x', role: 'admin' }, 'wrong');
  assert.equal((await j('/api/settings', { token: forged })).status, 401);
});

test('every protected route returns 401 without a token', async (t) => {
  if (!need(t)) return;
  const routes = [['GET', '/api/rooms'], ['GET', '/api/rooms/room-01'], ['GET', '/api/rooms/room-01/telemetry'], ['GET', '/api/rooms/room-01/decisions'],
    ['POST', '/api/rooms/room-01/controls'], ['POST', '/api/rooms/room-01/rotate-key'], ['PUT', '/api/rooms/room-01/schedule'],
    ['GET', '/api/energy/summary'], ['GET', '/api/analytics/heatmap'], ['GET', '/api/analytics/utilization'],
    ['GET', '/api/alerts'], ['POST', '/api/alerts/1/resolve'], ['GET', '/api/schedules'], ['POST', '/api/schedules/import'],
    ['GET', '/api/settings'], ['PUT', '/api/settings'], ['GET', '/api/auth/me']];
  for (const [m, p] of routes) assert.equal((await j(p, { method: m, body: m === 'GET' ? undefined : {} })).status, 401, `${m} ${p}`);
});

test('role matrix: admin / technician / student get exactly the right access', async (t) => {
  if (!need(t)) return;
  const matrix = [
    ['GET', '/api/rooms', undefined, [200, 200, 200]],
    ['GET', '/api/energy/summary', undefined, [200, 200, 200]],
    ['GET', '/api/analytics/heatmap', undefined, [200, 200, 200]],
    ['GET', '/api/analytics/utilization', undefined, [200, 200, 403]],
    ['GET', '/api/alerts', undefined, [200, 200, 403]],
    ['GET', '/api/settings', undefined, [200, 200, 403]],
    ['PUT', '/api/settings', {}, [200, 403, 403]],
    ['POST', '/api/rooms/room-03/controls', { device: 'fan', mode: 'auto' }, [200, 200, 403]],
    ['POST', '/api/rooms/room-03/rotate-key', undefined, [200, 403, 403]],
    ['PUT', '/api/rooms/room-03/schedule', [], [200, 403, 403]],
    ['POST', '/api/schedules/import', 'room_id,weekday,start,end,course', [200, 403, 403]],
  ];
  for (const [m, p, body, [a, te, s]] of matrix) {
    for (const [name, want] of [['admin', a], ['tech', te], ['student', s]]) {
      const isCsv = typeof body === 'string';
      const r = isCsv
        ? await raw(p, { method: m, headers: { 'content-type': 'text/csv', authorization: `Bearer ${T[name]}` }, body })
        : await j(p, { method: m, body, token: T[name] });
      assert.equal(r.status, want, `${name} ${m} ${p}`);
    }
  }
});

test('hardening: bad ids, injection in paths, huge/invalid bodies, CORS and security headers', async (t) => {
  if (!need(t)) return;
  assert.equal((await j(`/api/rooms/${encodeURIComponent("x'; DROP TABLE rooms;--")}`, { token: T.admin })).status, 404);
  assert.equal((await j(`/api/rooms/${encodeURIComponent('😀/../..')}`, { token: T.admin })).status, 404);
  assert.equal((await q('SELECT count(*)::int AS n FROM rooms')).rows[0].n, 12, 'rooms table must be intact');
  assert.equal((await j('/api/rooms/room-01/telemetry?range=%27%3B--', { token: T.admin })).status, 200); // unknown range falls back
  const dec = await j('/api/rooms/room-01/decisions?limit=99999999', { token: T.admin });
  assert.equal(dec.status, 200); assert.ok(dec.body.decisions.length <= 200);
  assert.equal((await j('/api/auth/login', { method: 'POST', body: 'x'.repeat(200_000) })).status, 413);
  assert.equal((await j('/api/nope', { token: T.admin })).status, 404);
  const ok = await raw('/api/health', { headers: { origin: config.corsOrigin[0] } });
  assert.equal(ok.headers.get('access-control-allow-origin'), config.corsOrigin[0]);
  const evil = await raw('/api/health', { headers: { origin: 'https://evil.example' } });
  assert.equal(evil.headers.get('access-control-allow-origin'), null);
  assert.equal(ok.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(ok.headers.get('x-powered-by'), null);
});

test('passwords are stored hashed (bcrypt), never in plain text', async (t) => {
  if (!need(t)) return;
  const { rows } = await q('SELECT email, password_hash FROM users');
  assert.ok(rows.length >= 3);
  for (const r of rows) { assert.match(r.password_hash, /^\$2[aby]\$/); assert.ok(!['admin123', 'tech123', 'student123'].includes(r.password_hash)); }
});

// ------------------------------------------------------------------ DEVICE INGEST
test('ingest: validation rejects bad payloads, accepts good ones, never stores garbage', async (t) => {
  if (!need(t)) return;
  const key = await newKey('room-03');
  const before = (await q("SELECT count(*)::int AS n FROM telemetry WHERE room_id='room-03'")).rows[0].n;
  const bad = [
    {}, sample({ temp: 999 }), sample({ temp: -50 }), sample({ humidity: 101 }), sample({ lux: -1 }), sample({ lux: 1.5 }),
    sample({ occupied: 'yes' }), { ...sample(), light_on: undefined }, sample({ temp: 'hot' }),
  ];
  for (const b of bad) assert.equal((await ingest(key, b)).status, 400, JSON.stringify(b));
  assert.equal((await ingest(key, '{broken')).status, 400);
  assert.equal((await q("SELECT count(*)::int AS n FROM telemetry WHERE room_id='room-03'")).rows[0].n, before, 'nothing stored for bad payloads');
  assert.equal((await ingest(key, sample({ temp: null, humidity: null, lux: null }))).status, 200, 'nullable sensor values are allowed (e.g. DHT11 NaN)');
  assert.equal((await ingest(key, { ...sample(), extra_field: 'ignored', mode: { light: 'auto' } })).status, 200);
  assert.equal((await ingest('', sample())).status, 401);
  assert.equal((await ingest('nxk_not-a-real-key', sample())).status, 401);
});

test('device keys: rotate replaces the old key, only the SHA-256 hash is stored, non-admin cannot rotate', async (t) => {
  if (!need(t)) return;
  const k1 = await newKey('room-07');
  assert.match(k1, /^nxk_[0-9a-f]{48}$/);
  assert.equal((await ingest(k1, sample())).status, 200);
  const k2 = await newKey('room-07');
  assert.notEqual(k1, k2);
  assert.equal((await ingest(k1, sample())).status, 401, 'old key is dead');
  assert.equal((await ingest(k2, sample())).status, 200);
  const { rows: [r] } = await q("SELECT device_key_hash, is_simulated FROM rooms WHERE id='room-07'");
  assert.equal(r.device_key_hash, createHash('sha256').update(k2).digest('hex'));
  assert.notEqual(r.device_key_hash, k2);
  assert.equal(r.is_simulated, false);
  assert.equal((await j('/api/rooms/room-07/rotate-key', { method: 'POST', token: T.tech })).status, 403);
  assert.equal((await j('/api/rooms/nope/rotate-key', { method: 'POST', token: T.admin })).status, 404);
});

test('ingest rate limit: a flood of requests gets 429, never a crash', async (t) => {
  if (!need(t)) return;
  const key = await newKey('room-04');
  const codes = [];
  for (let i = 0; i < 30; i++) codes.push((await ingest(key, sample())).status);
  assert.ok(codes.includes(429), `expected a 429 in ${codes.join(',')}`);
  assert.ok(codes.every((c) => c === 200 || c === 429));
  assert.equal(codes.slice(0, 20).every((c) => c === 200), true, 'first 20 requests pass');
});

test('concurrency: 30 simultaneous readings for one room are all stored, no deadlock, consistent state', async (t) => {
  if (!need(t)) return;
  await resetRoom('room-08');
  const T0 = Date.UTC(2026, 10, 22, 8, 0, 0);
  const res = await Promise.allSettled(Array.from({ length: 30 }, (_, i) => ingestTelemetry('room-08', sample({ temp: 20 + i % 5, light_on: i % 2 === 0 }), { nowMs: T0 + i * 1000 })));
  assert.equal(res.filter((r) => r.status === 'rejected').length, 0, res.find((r) => r.status === 'rejected')?.reason?.message);
  assert.equal((await q("SELECT count(*)::int AS n FROM telemetry WHERE room_id='room-08'")).rows[0].n, 30);
  const { rows: [e] } = await q("SELECT sum(light_base_s)::int AS b, sum(light_actual_s)::int AS a FROM energy_daily WHERE room_id='room-08'");
  assert.ok(e.a <= e.b, 'actual never exceeds baseline inside the window');
});

// ------------------------------------------------------------------ ENERGY ACCOUNTING (exact numbers)
test('energy: seconds of ON-time are accrued exactly, kWh/EGP/CO2 follow from watts and tariff', async (t) => {
  if (!need(t)) return;
  await resetRoom('room-12');
  await q("UPDATE settings SET value = '2.0' WHERE key = 'tariff_egp_per_kwh'");
  const T0 = Date.UTC(2026, 10, 22, 8, 0, 0); // Sunday 10:00 Cairo: inside the baseline window
  const at = (s, o) => ingestTelemetry('room-12', sample(o), { nowMs: T0 + s * 1000 });
  await at(0, {});                                         // first reading: nothing to accrue yet
  assert.equal((await q("SELECT count(*)::int AS n FROM energy_daily WHERE room_id='room-12'")).rows[0].n, 0);
  await at(10, { light_on: true });                        // +10 s, previous state off/off
  await at(20, { light_on: true });                        // +10 s, light was on
  await at(30, { fan_on: true });                          // +10 s, light was on, fan was off
  await at(40, { fan_on: true });                          // +10 s, fan was on
  const row = async () => (await q("SELECT light_base_s::int lb, light_actual_s::int la, fan_base_s::int fb, fan_actual_s::int fa FROM energy_daily WHERE room_id='room-12' AND day='2026-11-22'")).rows[0];
  assert.deepEqual(await row(), { lb: 40, la: 20, fb: 40, fa: 10 });
  const { rows: [v] } = await q("SELECT est_kwh_saved, est_egp_saved, est_co2_kg FROM v_energy_daily WHERE room_id='room-12'");
  // (40-20)s x 324 W + (40-10)s x 450 W = 19,980 Ws = 0.00555 kWh
  assert.ok(Math.abs(v.est_kwh_saved - 0.00555) < 0.0001, `kWh ${v.est_kwh_saved}`);
  assert.ok(Math.abs(v.est_egp_saved - 0.0111) < 0.001);
  assert.ok(Math.abs(v.est_co2_kg - 0.0025) < 0.001);
  // a one-hour silence (device offline) is capped to 120 s and cannot invent savings
  await at(40 + 3600, {});
  assert.deepEqual(await row(), { lb: 160, la: 20, fb: 160, fa: 130 });
});

test('energy: nothing is counted as baseline outside the working window (Friday), actual ON-time still is', async (t) => {
  if (!need(t)) return;
  await resetRoom('room-12');
  const FRI = Date.UTC(2026, 10, 20, 8, 0, 0); // Friday 10:00 Cairo
  await ingestTelemetry('room-12', sample(), { nowMs: FRI });
  await ingestTelemetry('room-12', sample({ light_on: true }), { nowMs: FRI + 10_000 });
  await ingestTelemetry('room-12', sample({ light_on: true }), { nowMs: FRI + 20_000 });
  const { rows: [r] } = await q("SELECT light_base_s::int lb, light_actual_s::int la FROM energy_daily WHERE room_id='room-12' AND day='2026-11-20'");
  assert.deepEqual(r, { lb: 0, la: 10 });
});

test('energy summary API: totals equal the sum of the daily series and of the rooms', async (t) => {
  if (!need(t)) return;
  const T1 = Date.UTC(2026, 10, 22, 8, 0, 0);
  await resetRoom('room-11');
  for (let s = 0; s <= 60; s += 10) await ingestTelemetry('room-11', sample({ light_on: s >= 20 && s < 50 }), { nowMs: T1 + s * 1000 });
  for (const range of ['today', 'week', 'month']) {
    const r = await j(`/api/energy/summary?range=${range}`, { token: T.admin });
    assert.equal(r.status, 200);
    const sumDaily = r.body.daily.reduce((a, d) => a + d.kwh_saved, 0);
    const sumRooms = r.body.by_room.reduce((a, d) => a + d.kwh_saved, 0);
    assert.ok(Math.abs(sumDaily - r.body.totals.kwh_saved) < 0.01, `daily ${sumDaily} vs ${r.body.totals.kwh_saved}`);
    assert.ok(Math.abs(sumRooms - r.body.totals.kwh_saved) < 0.01);
    assert.equal(r.body.daily.length, { today: 1, week: 7, month: 30 }[range]);
  }
  assert.equal((await j('/api/energy/summary?range=bogus', { token: T.admin })).body.range, 'week');
});

// ------------------------------------------------------------------ DECISION LOG
test('decision log: one row per real change, with the right reason; none when nothing changed', async (t) => {
  if (!need(t)) return;
  await resetRoom('room-11');
  const T0 = Date.UTC(2026, 10, 22, 8, 0, 0);
  const at = (s, o) => ingestTelemetry('room-11', sample(o), { nowMs: T0 + s * 1000 });
  const log = async () => (await q("SELECT device, action, reason_code FROM decision_log WHERE room_id='room-11' ORDER BY id")).rows;
  await at(0, {});
  assert.equal((await log()).length, 0);
  await at(5, { occupied: true, lux: 100, temp: 30, light_on: true, fan_on: true, door_open: true });
  let rows = await log();
  assert.deepEqual(rows.map((r) => `${r.device}:${r.action}:${r.reason_code}`).sort(), ['door:open:motion', 'fan:on:temp_high', 'light:on:occupied_dark']);
  await at(10, { occupied: true, lux: 100, temp: 30, light_on: true, fan_on: true, door_open: true });
  assert.equal((await log()).length, 3, 'no new rows when nothing changed');
  await at(15, { occupied: false, lux: 100, temp: 30 });
  rows = (await log()).slice(3);
  assert.deepEqual(rows.map((r) => `${r.device}:${r.action}:${r.reason_code}`).sort(), ['door:close:vacant', 'fan:off:vacant', 'light:off:vacant']);
  // a manual override is recorded as such
  await setControl('room-11', 'light', 'on', 'user:test');
  await at(20, { occupied: false, light_on: true });
  assert.equal((await log()).at(-1).reason_code, 'manual');
});

// ------------------------------------------------------------------ AUTOMATION
test('automation: alerts open once (no duplicates), resolve by themselves, offline stops other rules', async (t) => {
  if (!need(t)) return;
  await resetRoom('room-10');
  const now = Date.now();
  await q("UPDATE rooms SET last_seen_at = $1, temp = 35, occupied = true, occupancy_changed_at = now() WHERE id='room-10'", [new Date(now)]);
  await runAutomation(now); await runAutomation(now); await runAutomation(now);
  const open = async () => (await q("SELECT type, severity FROM alerts WHERE room_id='room-10' AND status='open' ORDER BY type")).rows;
  assert.deepEqual(await open(), [{ type: 'temp_high', severity: 'warning' }], 'three runs, one alert');
  await q("UPDATE rooms SET temp = 25 WHERE id='room-10'"); await runAutomation(now);
  assert.deepEqual(await open(), []);
  assert.equal((await q("SELECT resolved_by FROM alerts WHERE room_id='room-10' AND type='temp_high'")).rows[0].resolved_by, 'automation');
  // devices left on in an empty room
  await q("UPDATE rooms SET occupied=false, light_on=true, occupancy_changed_at = now() - interval '11 minutes' WHERE id='room-10'"); await runAutomation(now);
  assert.deepEqual((await open()).map((a) => a.type), ['idle_waste']);
  await q("UPDATE rooms SET light_on=false WHERE id='room-10'"); await runAutomation(now);
  assert.deepEqual(await open(), []);
  // device offline: critical, and a very hot stale reading must NOT raise a temperature alert
  await q("UPDATE rooms SET last_seen_at = now() - interval '5 minutes', temp = 50 WHERE id='room-10'"); await runAutomation(now);
  assert.deepEqual(await open(), [{ type: 'device_offline', severity: 'critical' }]);
  await q("UPDATE rooms SET last_seen_at = $1, temp = 25 WHERE id='room-10'", [new Date(now)]); await runAutomation(now);
  assert.deepEqual(await open(), []);
});

test('database enforces one open alert per room and type, even if the code were buggy', async (t) => {
  if (!need(t)) return;
  await q("DELETE FROM alerts WHERE room_id='room-10'");
  await q("INSERT INTO alerts (room_id, type, message) VALUES ('room-10','temp_high','a')");
  await assert.rejects(q("INSERT INTO alerts (room_id, type, message) VALUES ('room-10','temp_high','b')"), { code: '23505' });
  await q("UPDATE alerts SET status='resolved' WHERE room_id='room-10'");
  await q("INSERT INTO alerts (room_id, type, message) VALUES ('room-10','temp_high','c')"); // allowed once the first is resolved
});

test('automation: pre-cooling starts 8 minutes before a lecture in a hot empty room and hands back when it starts', async (t) => {
  if (!need(t)) return;
  await resetRoom('room-09');
  const before = Date.UTC(2026, 10, 22, 7, 52, 0); // Sunday 09:52 Cairo, lecture at 10:00
  await q(`UPDATE rooms SET schedule = '[{"weekday":7,"start_time":"10:00","end_time":"11:00","course":"X"}]',
           last_seen_at = $1, temp = 30, occupied = false, occupancy_changed_at = $1 WHERE id='room-09'`, [new Date(before)]);
  await runAutomation(before);
  let { rows: [r] } = await q("SELECT mode_fan, controlled_by FROM rooms WHERE id='room-09'");
  assert.deepEqual(r, { mode_fan: 'on', controlled_by: 'automation' });
  assert.equal((await q("SELECT count(*)::int n FROM decision_log WHERE room_id='room-09' AND reason_code='pre_cooling'")).rows[0].n, 1);
  const during = Date.UTC(2026, 10, 22, 8, 2, 0); // 10:02, lecture running
  await q("UPDATE rooms SET last_seen_at = $1 WHERE id='room-09'", [new Date(during)]);
  await runAutomation(during);
  ({ rows: [r] } = await q("SELECT mode_fan FROM rooms WHERE id='room-09'"));
  assert.equal(r.mode_fan, 'auto');
  // a cool room is NOT pre-cooled
  await resetRoom('room-09');
  await q(`UPDATE rooms SET schedule = '[{"weekday":7,"start_time":"10:00","end_time":"11:00","course":"X"}]', last_seen_at = $1, temp = 22 WHERE id='room-09'`, [new Date(before)]);
  await runAutomation(before);
  assert.equal((await q("SELECT mode_fan FROM rooms WHERE id='room-09'")).rows[0].mode_fan, 'auto');
});

test('automation switch: with automation disabled in settings nothing is raised or changed', async (t) => {
  if (!need(t)) return;
  await resetRoom('room-10');
  const now = Date.now();
  await q("UPDATE rooms SET last_seen_at=$1, temp=40 WHERE id='room-10'", [new Date(now)]);
  const orig = (await q("SELECT value FROM settings WHERE key='automation'")).rows[0].value;
  await q("UPDATE settings SET value = $1 WHERE key='automation'", [JSON.stringify({ ...orig, enabled: false })]);
  const r = await runAutomation(now);
  await q("UPDATE settings SET value = $1 WHERE key='automation'", [JSON.stringify(orig)]);
  assert.deepEqual(r, { skipped: true });
  assert.equal((await q("SELECT count(*)::int n FROM alerts WHERE room_id='room-10' AND status='open'")).rows[0].n, 0);
});

// ------------------------------------------------------------------ CONTROLS, SCHEDULES, SETTINGS
test('controls: validation, persistence, and the device receives the desired mode in its next reply', async (t) => {
  if (!need(t)) return;
  await resetRoom('room-06');
  const bad = [{ device: 'heater', mode: 'on' }, { device: 'fan', mode: 'blink' }, { device: 'fan' }, {}, { mode: 'on' }];
  for (const b of bad) assert.equal((await j('/api/rooms/room-06/controls', { method: 'POST', body: b, token: T.tech })).status, 400, JSON.stringify(b));
  assert.equal((await j('/api/rooms/nope/controls', { method: 'POST', body: { device: 'fan', mode: 'on' }, token: T.tech })).status, 404);
  const ok = await j('/api/rooms/room-06/controls', { method: 'POST', body: { device: 'light', mode: 'on' }, token: T.tech });
  assert.equal(ok.status, 200);
  assert.equal((await q("SELECT mode_light, controlled_by FROM rooms WHERE id='room-06'")).rows[0].controlled_by, 'user:tech@nexora.local');
  const key = await newKey('room-06');
  const rep = await ingest(key, sample());
  assert.deepEqual(rep.body.modes, { light: 'on', fan: 'auto', door: 'auto' });
  assert.ok(rep.body.config.lux_on < rep.body.config.lux_off);
  const cfg = await j('/api/device/config', { headers: { 'x-api-key': key } });
  assert.equal(cfg.status, 200); assert.equal(cfg.body.modes.light, 'on');
});

test('schedules: CSV import is all-or-nothing, append vs replace, unknown rooms rejected, PUT validated', async (t) => {
  if (!need(t)) return;
  await resetRoom('room-04');
  await q("UPDATE rooms SET schedule = '[]' WHERE id IN ('room-04','room-03')");
  const csv = (body, replace) => raw(`/api/schedules/import${replace ? '?replace=true' : ''}`, { method: 'POST', headers: { 'content-type': 'text/csv', authorization: `Bearer ${T.admin}` }, body });
  const sched = async (id) => (await q('SELECT schedule FROM rooms WHERE id=$1', [id])).rows[0].schedule;
  let r = await csv('room_id,weekday,start,end,course\nroom-04,Sun,09:00,10:30,Math\nroom-04,Mon,11:00,12:30,Physics, Lab', true);
  assert.equal(r.status, 200); assert.equal(r.body.imported, 2);
  assert.equal((await sched('room-04')).length, 2);
  assert.equal((await sched('room-04')).find((s) => s.weekday === 1).course, 'Physics, Lab', 'commas inside the course name survive');
  r = await csv('room-04,Tue,13:00,14:00,History');                          // append (no replace)
  assert.equal(r.body.imported, 1); assert.equal((await sched('room-04')).length, 3);
  // one bad row -> nothing is imported at all
  r = await csv('room-04,Wed,09:00,10:00,A\nroom-04,Thu,10:00,09:00,B\nroom-04,9,09:00,10:00,C\nroom-04,Sun,25:00,26:00,D');
  assert.equal(r.status, 400); assert.equal(r.body.errors.length, 3); assert.equal(r.body.errors[0].line, 2);
  assert.equal((await sched('room-04')).length, 3, 'unchanged');
  // unknown room in the middle of a file -> the transaction rolls back the valid rows too
  r = await csv('room-04,Wed,09:00,10:00,A\nroom-99,Wed,09:00,10:00,B');
  assert.equal(r.status, 400);
  assert.equal((await sched('room-04')).length, 3, 'rolled back');
  // PUT replaces one room's schedule
  assert.equal((await j('/api/rooms/room-03/schedule', { method: 'PUT', token: T.admin, body: [{ weekday: 7, start_time: '09:00', end_time: '08:00' }] })).status, 400);
  assert.equal((await j('/api/rooms/room-03/schedule', { method: 'PUT', token: T.admin, body: [{ weekday: 7, start_time: '09:00', end_time: '10:00', course: 'Z' }] })).status, 200);
  assert.equal((await sched('room-03')).length, 1);
  assert.equal((await j('/api/rooms/nope/schedule', { method: 'PUT', token: T.admin, body: [] })).status, 404);
  const flat = await j('/api/schedules?room_id=room-04', { token: T.student });
  assert.deepEqual(flat.body.schedules.map((x) => x.weekday), [1, 2, 7]);
});

test('settings: strict validation, persistence, and changes reach the device config', async (t) => {
  if (!need(t)) return;
  const put = (body) => j('/api/settings', { method: 'PUT', token: T.admin, body });
  const bads = [{ tariff_egp_per_kwh: -1 }, { tariff_egp_per_kwh: 0 }, { tariff_egp_per_kwh: 'x' }, { lux_on: 500, lux_off: 400 }, { fan_on_c: 26, fan_off_c: 28 },
    { unknown_key: 1 }, { baseline_start: '25:00' }, { baseline_days: [] }, { baseline_days: [9] }, { automation: { enabled: 'yes' } }, { vacancy_timeout_min: 0 }];
  for (const b of bads) assert.equal((await put(b)).status, 400, JSON.stringify(b));
  const orig = (await j('/api/settings', { token: T.admin })).body.settings;
  const r = await put({ lux_on: 250, lux_off: 450, tariff_egp_per_kwh: 3.25 });
  assert.equal(r.status, 200); assert.equal(r.body.settings.tariff_egp_per_kwh, 3.25);
  const key = await newKey('room-02');
  const rep = await ingest(key, sample());
  assert.equal(rep.body.config.lux_on, 250); assert.equal(rep.body.config.lux_off, 450);
  assert.equal((await j('/api/public/stats')).status, 200);
  await put({ lux_on: orig.lux_on, lux_off: orig.lux_off, tariff_egp_per_kwh: orig.tariff_egp_per_kwh });
});

// ------------------------------------------------------------------ DATABASE
test('database constraints: bad data cannot get in, deleting a room removes its data, purge keeps recent rows', async (t) => {
  if (!need(t)) return;
  await assert.rejects(q("INSERT INTO users (email,name,password_hash) VALUES ('UPPER@x.com','x','h')"), { code: '23514' });
  await assert.rejects(q("INSERT INTO rooms (id,name,building,capacity,light_watts,fan_watts) VALUES ('bad','b','x',0,1,1)"), { code: '23514' });
  await assert.rejects(q("INSERT INTO rooms (id,name,building,light_watts,fan_watts,schedule) VALUES ('bad','b','x',1,1,'{}')"), { code: '23514' });
  await assert.rejects(q("INSERT INTO telemetry (room_id, occupied, light_on, fan_on, door_open) VALUES ('no-such-room', true,true,true,true)"), { code: '23503' });
  await assert.rejects(q("UPDATE rooms SET mode_light = 'blink' WHERE id='room-01'"), { code: '22P02' });
  await assert.rejects(q("INSERT INTO energy_daily (room_id, day) VALUES ('room-01', CURRENT_DATE), ('room-01', CURRENT_DATE)"), { code: '23505' });
  await q("INSERT INTO rooms (id,name,building,light_watts,fan_watts) VALUES ('tmp-room','t','x',1,1)");
  await q("INSERT INTO telemetry (room_id, occupied, light_on, fan_on, door_open) VALUES ('tmp-room', true,false,false,false)");
  await q("DELETE FROM rooms WHERE id='tmp-room'");
  assert.equal((await q("SELECT count(*)::int n FROM telemetry WHERE room_id='tmp-room'")).rows[0].n, 0, 'cascade delete');
  await q("INSERT INTO telemetry (room_id, ts, occupied, light_on, fan_on, door_open) VALUES ('room-03', now() - interval '100 days', true,false,false,false), ('room-03', now(), true,false,false,false)");
  const purged = (await q('SELECT purge_old_telemetry(90) AS n')).rows[0].n;
  assert.ok(purged >= 1);
  assert.equal((await q("SELECT count(*)::int n FROM telemetry WHERE room_id='room-03' AND ts < now() - interval '90 days'")).rows[0].n, 0);
  assert.ok((await q("SELECT count(*)::int n FROM telemetry WHERE room_id='room-03' AND ts > now() - interval '1 minute'")).rows[0].n >= 1);
  assert.equal((await q("SELECT count(*)::int n FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'")).rows[0].n, 7);
});

test('simulator: one tick updates every simulated room, tags rows as simulator, never touches real rooms', async (t) => {
  if (!need(t)) return;
  await q("UPDATE rooms SET is_simulated = false WHERE id = 'room-07'");
  const lastSeen = (await q("SELECT last_seen_at FROM rooms WHERE id='room-07'")).rows[0].last_seen_at;
  const n = await simulateOnce(Date.now());
  const sims = (await q('SELECT count(*)::int n FROM rooms WHERE is_simulated')).rows[0].n;
  assert.equal(n, sims);
  assert.deepEqual((await q("SELECT last_seen_at FROM rooms WHERE id='room-07'")).rows[0].last_seen_at, lastSeen);
  assert.ok((await q("SELECT count(*)::int n FROM telemetry WHERE source='simulator' AND ts > now() - interval '1 minute'")).rows[0].n >= 1);
});

test('db-setup script: running it on an initialised database does NOT wipe data', async (t) => {
  if (!need(t)) return;
  const before = (await q('SELECT count(*)::int n FROM telemetry')).rows[0].n;
  const r = spawnSync(process.execPath, ['scripts/db-setup.js'], { env: process.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /already initialised/);
  assert.equal((await q('SELECT count(*)::int n FROM telemetry')).rows[0].n, before);
});

test('health and public endpoints work without a token and expose no secrets', async (t) => {
  if (!need(t)) return;
  const h = await j('/api/health');
  assert.equal(h.status, 200); assert.equal(h.body.db, true);
  const s = await j('/api/public/stats');
  assert.equal(s.status, 200);
  const text = JSON.stringify(s.body) + JSON.stringify(h.body);
  assert.ok(!/password|secret|key_hash|api_key/i.test(text));
});
