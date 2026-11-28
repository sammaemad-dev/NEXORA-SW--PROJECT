import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../auth.js';
import { getSettings, updateSettings } from '../services/settings.js';

const r = Router();
r.use(requireAuth);

r.get('/', requireRole('admin', 'technician'), async (_req, res) => res.json({ settings: await getSettings(true) }));

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const patch = z.object({
  org_name: z.string().min(1).max(120),
  timezone: z.string().min(1).max(60),
  tariff_egp_per_kwh: z.number().positive().max(100),
  co2_kg_per_kwh: z.number().positive().max(5),
  baseline_start: hhmm, baseline_end: hhmm,
  baseline_days: z.array(z.number().int().min(1).max(7)).min(1).max(7),
  vacancy_timeout_min: z.number().int().min(1).max(120),
  lux_on: z.number().int().min(0).max(5000), lux_off: z.number().int().min(0).max(5000),
  fan_on_c: z.number().min(10).max(50), fan_off_c: z.number().min(10).max(50),
  temp_high_c: z.number().min(20).max(60),
  idle_minutes: z.number().int().min(1).max(240),
  offline_after_s: z.number().int().min(10).max(3600),
  automation: z.object({
    enabled: z.boolean(), idle_alert: z.boolean(), overheat_alert: z.boolean(), offline_alert: z.boolean(),
    override_expiry: z.boolean(), pre_cooling: z.boolean(), pre_cool_min: z.number().int().min(1).max(60),
  }),
}).partial().strict().refine((p) => !(p.lux_on !== undefined && p.lux_off !== undefined && p.lux_on >= p.lux_off), { message: 'lux_on must be < lux_off' })
  .refine((p) => !(p.fan_on_c !== undefined && p.fan_off_c !== undefined && p.fan_on_c <= p.fan_off_c), { message: 'fan_on_c must be > fan_off_c' });

r.put('/', requireRole('admin'), async (req, res) => {
  const p = patch.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'invalid_body', details: p.error.flatten() });
  res.json({ settings: await updateSettings(p.data) });
});

export default r;
