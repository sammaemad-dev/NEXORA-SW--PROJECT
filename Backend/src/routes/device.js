import { Router } from 'express';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { query } from '../db.js';
import { rateLimit } from '../auth.js';
import { ingestTelemetry } from '../services/ingest.js';
import { getSettings, deviceConfig } from '../services/settings.js';

const r = Router();

const mode = z.enum(['auto', 'on', 'off']);
const sample = z.object({
  temp: z.number().min(-20).max(80).nullable().optional(),
  humidity: z.number().min(0).max(100).nullable().optional(),
  lux: z.number().int().min(0).max(100000).nullable().optional(),
  occupied: z.boolean(),
  light_on: z.boolean(),
  fan_on: z.boolean(),
  door_open: z.boolean(),
  mode: z.object({ light: mode, fan: mode, door: mode }).partial().optional(),
});

async function deviceAuth(req, res, next) {
  const key = req.header('x-api-key');
  if (!key) return res.status(401).json({ error: 'api_key_required' });
  const hash = createHash('sha256').update(key).digest('hex');
  const { rows } = await query('SELECT id FROM rooms WHERE device_key_hash = $1', [hash]);
  if (!rows[0]) return res.status(401).json({ error: 'invalid_api_key' });
  req.roomId = rows[0].id;
  next();
}

const limiter = rateLimit({ windowMs: 10_000, max: 20, key: (req) => req.header('x-api-key') ?? req.ip });

// The ESP32 calls this every few seconds: it sends its readings and receives the
// desired control modes + thresholds in the response (one round trip does both jobs).
r.post('/ingest', limiter, deviceAuth, async (req, res) => {
  const p = sample.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'invalid_body', details: p.error.flatten() });
  // A real device is talking: from now on this room is physical, not simulated.
  await query('UPDATE rooms SET is_simulated = false WHERE id = $1 AND is_simulated', [req.roomId]);
  const out = await ingestTelemetry(req.roomId, p.data, { source: 'device' });
  res.json({ ok: true, ...out, config: deviceConfig(await getSettings()), server_time: new Date().toISOString() });
});

r.get('/device/config', limiter, deviceAuth, async (req, res) => {
  const { rows: [c] } = await query('SELECT mode_light, mode_fan, mode_door FROM rooms WHERE id = $1', [req.roomId]);
  res.json({ modes: { light: c.mode_light, fan: c.mode_fan, door: c.mode_door }, config: deviceConfig(await getSettings()), server_time: new Date().toISOString() });
});

export default r;
