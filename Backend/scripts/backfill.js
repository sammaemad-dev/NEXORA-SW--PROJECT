// Generate N days of simulated history for every simulated room, so charts, the heatmap and the
// savings counters are populated before any hardware is connected.
//   npm run simulate:backfill -- --days 14
// It uses the SAME model, control rules and energy accounting as the live simulator.
import { pool } from '../src/db.js';
import { getSettings } from '../src/services/settings.js';
import { createRoomModel } from '../src/simulator/model.js';
import { accrue } from '../src/shared/energy.js';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? Number(process.argv[i + 1]) : d; };
const days = arg('days', 14);
const STEP_S = 300; // one sample every 5 minutes

const cfg = await getSettings(true);
const now = Date.now();
const start = now - days * 86400_000;

const { rows: rooms } = await pool.query('SELECT id, schedule FROM rooms WHERE is_simulated ORDER BY id');

const tele = { room: [], ts: [], temp: [], hum: [], lux: [], occ: [], light: [], fan: [], door: [] };
const decisions = [];
const energy = new Map();

for (const { id, schedule } of rooms) {
  const model = createRoomModel(id, schedule, cfg);
  let prev = null;
  for (let ms = start; ms <= now; ms += STEP_S * 1000) {
    const s = model.step(ms, STEP_S);
    const add = prev && accrue(prev, ms, cfg, STEP_S * 2);
    if (add) {
      const k = `${id}|${add.day}`;
      const e = energy.get(k) ?? { id, day: add.day, lb: 0, la: 0, fb: 0, fa: 0 };
      e.lb += add.light_base_s; e.la += add.light_actual_s; e.fb += add.fan_base_s; e.fa += add.fan_actual_s;
      energy.set(k, e);
    }
    if (prev) {
      for (const [dev, col, on, off] of [['light', 'light_on', 'on', 'off'], ['fan', 'fan_on', 'on', 'off'], ['door', 'door_open', 'open', 'close']]) {
        if (prev[col] !== s[col]) decisions.push([id, new Date(ms), dev, s[col] ? on : off, dev === 'door' ? 'motion' : s[col] ? (dev === 'light' ? 'occupied_dark' : 'temp_high') : 'vacant']);
      }
    }
    tele.room.push(id); tele.ts.push(new Date(ms)); tele.temp.push(s.temp); tele.hum.push(s.humidity); tele.lux.push(s.lux);
    tele.occ.push(s.occupied); tele.light.push(s.light_on); tele.fan.push(s.fan_on); tele.door.push(s.door_open);
    prev = { ts: ms, light_on: s.light_on, fan_on: s.fan_on, light_on_: s.light_on, ...s };
  }
}

const BATCH = 5000;
for (let i = 0; i < tele.room.length; i += BATCH) {
  const sl = (a) => a.slice(i, i + BATCH);
  await pool.query(
    `INSERT INTO telemetry (room_id, ts, temp, humidity, lux, occupied, light_on, fan_on, door_open, source)
     SELECT r, t, te, h, l, o, li, f, d, 'simulator'
       FROM unnest($1::text[], $2::timestamptz[], $3::real[], $4::real[], $5::int[], $6::bool[], $7::bool[], $8::bool[], $9::bool[]) AS x(r,t,te,h,l,o,li,f,d)`,
    [sl(tele.room), sl(tele.ts), sl(tele.temp), sl(tele.hum), sl(tele.lux), sl(tele.occ), sl(tele.light), sl(tele.fan), sl(tele.door)]);
}
for (let i = 0; i < decisions.length; i += BATCH) {
  const sl = decisions.slice(i, i + BATCH);
  await pool.query(
    `INSERT INTO decision_log (room_id, ts, device, action, reason_code)
     SELECT r, t, d::device_kind, a, c FROM unnest($1::text[], $2::timestamptz[], $3::text[], $4::text[], $5::text[]) AS x(r,t,d,a,c)`,
    [sl.map((x) => x[0]), sl.map((x) => x[1]), sl.map((x) => x[2]), sl.map((x) => x[3]), sl.map((x) => x[4])]);
}
for (const e of energy.values()) {
  await pool.query(
    `INSERT INTO energy_daily (room_id, day, light_base_s, light_actual_s, fan_base_s, fan_actual_s)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (room_id, day) DO UPDATE SET light_base_s = EXCLUDED.light_base_s, light_actual_s = EXCLUDED.light_actual_s,
       fan_base_s = EXCLUDED.fan_base_s, fan_actual_s = EXCLUDED.fan_actual_s, updated_at = now()`,
    [e.id, e.day, e.lb, e.la, e.fb, e.fa]);
}
console.log(`backfilled ${tele.room.length} telemetry rows, ${decisions.length} decisions, ${energy.size} energy-day rows for ${rooms.length} rooms (${days} days)`);
await pool.end();
