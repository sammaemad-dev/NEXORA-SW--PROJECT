import { Router } from 'express';
import { randomBytes, createHash } from 'node:crypto';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { loadRooms } from '../services/roomView.js';
import { setControl } from '../services/controls.js';

const r = Router();
r.use(requireAuth);

const strip = ({ _slots, ...room }) => room;

r.get('/', async (_req, res) => res.json({ rooms: (await loadRooms()).map(strip) }));

r.get('/:id', async (req, res) => {
  const [room] = await loadRooms(req.params.id);
  if (!room) return res.status(404).json({ error: 'room_not_found' });
  const { rows: decisions } = await query(
    `SELECT id, ts, device, action, reason_code, details FROM decision_log WHERE room_id=$1 ORDER BY ts DESC LIMIT 20`, [room.id]);
  res.json({ room: strip(room), schedule: room._slots, decisions });
});

const RANGES = { '1h': ['1 hour', '1 minute'], '24h': ['24 hours', '10 minutes'], '7d': ['7 days', '1 hour'] };
r.get('/:id/telemetry', async (req, res) => {
  const [span, bin] = RANGES[req.query.range] ?? RANGES['1h'];
  const { rows } = await query(
    `SELECT date_bin($3::interval, ts, TIMESTAMPTZ '2000-01-01') AS ts,
            ROUND(AVG(temp)::numeric, 1) AS temp, ROUND(AVG(humidity)::numeric, 0) AS humidity,
            ROUND(AVG(lux)::numeric, 0) AS lux,
            ROUND(AVG(occupied::int)::numeric, 2) AS occupied,
            ROUND(AVG(light_on::int)::numeric, 2) AS light_on,
            ROUND(AVG(fan_on::int)::numeric, 2)   AS fan_on
       FROM telemetry WHERE room_id = $1 AND ts > now() - $2::interval
      GROUP BY 1 ORDER BY 1`, [req.params.id, span, bin]);
  res.json({ range: req.query.range ?? '1h', points: rows });
});

r.get('/:id/decisions', async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const { rows } = await query(
    `SELECT id, ts, device, action, reason_code, details FROM decision_log WHERE room_id=$1 ORDER BY ts DESC LIMIT $2`,
    [req.params.id, limit]);
  res.json({ decisions: rows });
});

const ctl = z.object({ device: z.enum(['light', 'fan', 'door']), mode: z.enum(['auto', 'on', 'off']) });
r.post('/:id/controls', requireRole('admin', 'technician'), async (req, res) => {
  const p = ctl.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'invalid_body' });
  const row = await setControl(req.params.id, p.data.device, p.data.mode, `user:${req.user.email}`);
  res.json({ controls: row });
});

// Replace the lecture schedule of one room.
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const slots = z.array(z.object({ weekday: z.number().int().min(1).max(7), start_time: hhmm, end_time: hhmm, course: z.string().max(120).default('') })
  .refine((s) => s.end_time > s.start_time, { message: 'end_time must be after start_time' })).max(200);
r.put('/:id/schedule', requireRole('admin'), async (req, res) => {
  const p = slots.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'invalid_body', details: p.error.flatten() });
  const { rowCount } = await query('UPDATE rooms SET schedule = $2::jsonb WHERE id = $1', [req.params.id, JSON.stringify(p.data)]);
  if (!rowCount) return res.status(404).json({ error: 'room_not_found' });
  res.json({ room_id: req.params.id, lectures: p.data.length });
});

// Generate a new device API key (shown once; only its SHA-256 hash is stored).
r.post('/:id/rotate-key', requireRole('admin'), async (req, res) => {
  const key = `nxk_${randomBytes(24).toString('hex')}`;
  const { rowCount } = await query(
    `UPDATE rooms SET device_key_hash = $2, is_simulated = false WHERE id = $1`,
    [req.params.id, createHash('sha256').update(key).digest('hex')]);
  if (!rowCount) return res.status(404).json({ error: 'room_not_found' });
  res.json({ room_id: req.params.id, api_key: key, note: 'Store it now - it cannot be shown again.' });
});

export default r;
