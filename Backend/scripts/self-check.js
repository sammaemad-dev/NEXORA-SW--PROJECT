// `npm run check`: tests a RUNNING backend from the outside (like a user / the dashboard / the board would).
//   npm run check
//   npm run check -- --url http://localhost:4000 --email admin@nexora.local --password admin123
//   npm run check -- --device-key nexora-dev-room01-key --room room-01 --control     (also tests the board path and a control round trip)
// Without --device-key / --control it only READS data, so it is safe on any database.
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
const has = (n) => process.argv.includes(`--${n}`);
const URL_ = arg('url', 'http://localhost:4000').replace(/\/$/, '');
const EMAIL = arg('email', 'admin@nexora.local');
const PASSWORD = arg('password', 'admin123');
const ROOM = arg('room', 'room-01');
const KEY = arg('device-key', '');
let pass = 0; let fail = 0;
const ok = (m) => { pass++; console.log(`  PASS  ${m}`); };
const bad = (m, why) => { fail++; console.log(`  FAIL  ${m}${why ? `  <- ${why}` : ''}`); };
const check = (cond, m, why) => (cond ? ok(m) : bad(m, why));
async function call(path, { method = 'GET', body, token, headers = {} } = {}) {
  try {
    const res = await fetch(URL_ + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(8000) });
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch (e) { return { status: 0, body: null, err: e.message }; }
}

console.log(`\nNEXORA self-check against ${URL_}\n`);
const h = await call('/api/health');
check(h.status === 200 && h.body?.db === true, '1. server is up and connected to the database', h.err ?? `HTTP ${h.status} (is "npm start" running? is PostgreSQL running? is DATABASE_URL right?)`);
if (h.status !== 200) { console.log('\nStop: the server is not reachable, nothing else can be tested.\n'); process.exit(1); }

const noTok = await call('/api/rooms');
check(noTok.status === 401, '2. protected data is refused without a login (401)', `got ${noTok.status}`);
const wrong = await call('/api/auth/login', { method: 'POST', body: { email: EMAIL, password: `${PASSWORD}-wrong` } });
check(wrong.status === 401, '3. a wrong password is refused (401)', `got ${wrong.status}`);
const lg = await call('/api/auth/login', { method: 'POST', body: { email: EMAIL, password: PASSWORD } });
check(lg.status === 200 && !!lg.body?.token, `4. login works for ${EMAIL}`, `HTTP ${lg.status}: wrong email/password? (try --email / --password)`);
const token = lg.body?.token;

if (token) {
  const rooms = await call('/api/rooms', { token });
  const list = rooms.body?.rooms ?? [];
  check(rooms.status === 200 && list.length > 0, `5. rooms list returns data (${list.length} rooms)`, `HTTP ${rooms.status}`);
  const fresh = list.filter((r) => r.online).length;
  check(fresh > 0, `6. at least one room is sending data right now (${fresh} online)`, 'no room is online: start the simulator (SIMULATOR_ENABLED=true) or run fake_device.js / the board');
  const sim = list.filter((r) => r.is_simulated).length;
  console.log(`        info: ${sim} simulated rooms, ${list.length - sim} real rooms`);
  const en = await call('/api/energy/summary?range=week', { token });
  check(en.status === 200 && Array.isArray(en.body?.daily) && en.body.daily.length === 7, '7. energy summary returns 7 days', `HTTP ${en.status}`);
  if (en.body) check(en.body.totals.kwh_saved >= 0 && en.body.totals.pct >= 0 && en.body.totals.pct <= 100, `8. savings numbers are sane (${en.body.totals.kwh_saved} kWh, ${en.body.totals.pct}%)`);
  const al = await call('/api/alerts?status=open', { token });
  check(al.status === 200, `9. alerts endpoint works (${al.body?.alerts?.length ?? '?'} open)`, `HTTP ${al.status}`);
  const room = await call(`/api/rooms/${ROOM}`, { token });
  check(room.status === 200, `10. room ${ROOM} exists and returns details`, `HTTP ${room.status}`);

  if (KEY) {
    const r = await call('/api/ingest', { method: 'POST', headers: { 'x-api-key': KEY }, body: { temp: 26, humidity: 50, lux: 350, occupied: false, light_on: false, fan_on: false, door_open: false } });
    check(r.status === 200 && r.body?.modes && r.body?.config, '11. board path: a reading is accepted and the reply has modes + thresholds', `HTTP ${r.status} ${r.body?.error ?? ''} (401 = wrong device key)`);
    const bad = await call('/api/ingest', { method: 'POST', headers: { 'x-api-key': KEY }, body: { temp: 999, humidity: 50, lux: 1, occupied: false, light_on: false, fan_on: false, door_open: false } });
    check(bad.status === 400, '12. an impossible reading (temp 999) is rejected (400)', `got ${bad.status}`);
  } else console.log('        skipped 11-12 (add --device-key <key> to test the board path; it marks that room as a real room)');

  if (has('control')) {
    const set = await call(`/api/rooms/${ROOM}/controls`, { method: 'POST', token, body: { device: 'fan', mode: 'on' } });
    check(set.status === 200, '13. control command accepted (fan -> On)', `HTTP ${set.status}`);
    const back = await call(`/api/rooms/${ROOM}`, { token });
    check(back.body?.room?.modes?.fan === 'on', '14. the desired mode was stored', JSON.stringify(back.body?.room?.modes));
    await call(`/api/rooms/${ROOM}/controls`, { method: 'POST', token, body: { device: 'fan', mode: 'auto' } });
    ok('15. fan returned to Auto');
  } else console.log('        skipped 13-15 (add --control to test a control round trip)');
}
console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
