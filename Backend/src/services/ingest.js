import { tx } from '../db.js';
import { decide } from '../shared/decide.js';
import { accrue } from '../shared/energy.js';
import { getSettings } from './settings.js';

const DEVICES = [
  ['light', 'light_on', 'on', 'off'],
  ['fan', 'fan_on', 'on', 'off'],
  ['door', 'door_open', 'open', 'close'],
];

/**
 * Store one reading for a room. Single code path used by BOTH real devices (POST /api/ingest)
 * and the simulator, so savings are computed identically.
 *   - inserts a telemetry row
 *   - accrues energy seconds (baseline vs actual) into energy_daily
 *   - writes a decision_log row whenever a device changes state
 *   - updates the live state stored on the rooms row
 */
export async function ingestTelemetry(roomId, sample, { source = 'device', nowMs = Date.now(), maxGapS = 120 } = {}) {
  const cfg = await getSettings();
  return tx(async (c) => {
    const { rows: [prev] } = await c.query('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [roomId]);
    if (!prev) throw Object.assign(new Error('room_not_found'), { status: 404 });

    const ts = new Date(nowMs);
    const modes = { light: prev.mode_light, fan: prev.mode_fan, door: prev.mode_door };

    // 1) energy accrual for the interval since the previous reading
    const prevTs = prev.last_seen_at ? new Date(prev.last_seen_at).getTime() : null;
    const add = accrue({ ts: prevTs, light_on: prev.light_on, fan_on: prev.fan_on }, nowMs, cfg, maxGapS);
    if (add) {
      await c.query(
        `INSERT INTO energy_daily (room_id, day, light_base_s, light_actual_s, fan_base_s, fan_actual_s)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (room_id, day) DO UPDATE SET
           light_base_s   = energy_daily.light_base_s   + EXCLUDED.light_base_s,
           light_actual_s = energy_daily.light_actual_s + EXCLUDED.light_actual_s,
           fan_base_s     = energy_daily.fan_base_s     + EXCLUDED.fan_base_s,
           fan_actual_s   = energy_daily.fan_actual_s   + EXCLUDED.fan_actual_s,
           updated_at     = now()`,
        [roomId, add.day, add.light_base_s, add.light_actual_s, add.fan_base_s, add.fan_actual_s]);
    }

    // 2) raw reading
    await c.query(
      `INSERT INTO telemetry (room_id, ts, temp, humidity, lux, occupied, light_on, fan_on, door_open, source)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [roomId, ts, sample.temp, sample.humidity, sample.lux, sample.occupied, sample.light_on, sample.fan_on, sample.door_open, source]);

    // 3) decision log: why did each device change?
    const { reasons } = decide({ occupied: sample.occupied, lux: sample.lux ?? 0, temp: sample.temp ?? 0, modes, prev }, cfg);
    for (const [device, col, onWord, offWord] of DEVICES) {
      if (Boolean(prev[col]) !== Boolean(sample[col])) {
        await c.query(
          `INSERT INTO decision_log (room_id, ts, device, action, reason_code, details) VALUES ($1,$2,$3,$4,$5,$6)`,
          [roomId, ts, device, sample[col] ? onWord : offWord, reasons[device],
            JSON.stringify({ temp: sample.temp, lux: sample.lux, occupied: sample.occupied })]);
      }
    }

    // 4) live state on the rooms row
    const occChanged = Boolean(prev.occupied) !== Boolean(sample.occupied);
    await c.query(
      `UPDATE rooms SET last_seen_at=$2, temp=$3, humidity=$4, lux=$5, occupied=$6,
         occupancy_changed_at = CASE WHEN $10 THEN $2 ELSE occupancy_changed_at END,
         light_on=$7, fan_on=$8, door_open=$9
       WHERE id=$1`,
      [roomId, ts, sample.temp, sample.humidity, sample.lux, sample.occupied, sample.light_on, sample.fan_on, sample.door_open, occChanged]);

    return { modes };
  });
}
