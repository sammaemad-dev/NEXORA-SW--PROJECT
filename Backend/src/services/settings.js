import { query } from '../db.js';

let cache = { at: 0, value: null };

/** All settings as a flat object (cached 5 s). */
export async function getSettings(force = false) {
  if (!force && cache.value && Date.now() - cache.at < 5000) return cache.value;
  const { rows } = await query('SELECT key, value FROM settings');
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  cache = { at: Date.now(), value: out };
  return out;
}

export async function updateSettings(patch) {
  for (const [key, value] of Object.entries(patch)) {
    await query(
      `INSERT INTO settings (key, value) VALUES ($1, $2::jsonb)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [key, JSON.stringify(value)],
    );
  }
  return getSettings(true);
}

/** Thresholds the device needs (sent back in every /api/ingest response). */
export const deviceConfig = (s) => ({
  vacancy_timeout_min: s.vacancy_timeout_min,
  lux_on: s.lux_on,
  lux_off: s.lux_off,
  fan_on_c: s.fan_on_c,
  fan_off_c: s.fan_off_c,
});
