import { query } from '../db.js';
import { getSettings } from '../services/settings.js';
import { ingestTelemetry } from '../services/ingest.js';
import { createRoomModel } from './model.js';

const models = new Map();
let lastTick = Date.now();

/** One simulation tick for every room that is flagged is_simulated. */
export async function simulateOnce(nowMs = Date.now()) {
  const cfg = await getSettings();
  const dtS = Math.max(1, Math.min(60, (nowMs - lastTick) / 1000));
  lastTick = nowMs;
  const { rows } = await query(
    `SELECT id, schedule, mode_light, mode_fan, mode_door FROM rooms WHERE is_simulated`);
  for (const r of rows) {
    if (!models.has(r.id)) models.set(r.id, createRoomModel(r.id, r.schedule, cfg));
    models.get(r.id).setSlots(r.schedule);
    const sample = models.get(r.id).step(nowMs, dtS, { light: r.mode_light, fan: r.mode_fan, door: r.mode_door });
    await ingestTelemetry(r.id, sample, { source: 'simulator', nowMs });
  }
  return rows.length;
}

export function startSimulator(intervalS) {
  const tick = () => simulateOnce().catch((e) => console.error('simulator error:', e.message));
  const id = setInterval(tick, intervalS * 1000);
  id.unref();
  tick();
  return id;
}
