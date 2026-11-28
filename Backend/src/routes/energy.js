import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../auth.js';
import { getSettings } from '../services/settings.js';
import { localParts } from '../shared/energy.js';

const r = Router();
r.use(requireAuth);

const DAYS_BACK = { today: 0, week: 6, month: 29 };
const sum = (rows, k) => rows.reduce((a, x) => a + (x[k] ?? 0), 0);
const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

r.get('/summary', async (req, res) => {
  const range = DAYS_BACK[req.query.range] !== undefined ? req.query.range : 'week';
  const back = DAYS_BACK[range];
  const cfg = await getSettings();

  const { rows } = await query(
    `SELECT v.*, v.day::text AS day_s, r.name AS room_name, r.building
       FROM v_energy_daily v
       JOIN rooms r ON r.id = v.room_id
      WHERE v.day >= (now() AT TIME ZONE $1)::date - $2::int`, [cfg.timezone, back]);

  const totals = (list) => {
    const base = sum(list, 'est_kwh_baseline');
    const saved = sum(list, 'est_kwh_saved');
    return {
      kwh_baseline: round(base), kwh_actual: round(sum(list, 'est_kwh_actual')), kwh_saved: round(saved),
      egp_saved: round(sum(list, 'est_egp_saved'), 2), co2_kg: round(sum(list, 'est_co2_kg'), 2),
      pct: base > 0 ? round((saved / base) * 100, 1) : 0,
    };
  };

  // daily series (fill missing days with zeros)
  const days = [];
  for (let i = back; i >= 0; i--) days.push(localParts(Date.now() - i * 86400000, cfg.timezone).day);
  const daily = days.map((day) => {
    const list = rows.filter((x) => x.day_s === day);
    return { day, ...totals(list) };
  });

  const group = (keyFn, nameFn) => {
    const m = new Map();
    for (const x of rows) (m.get(keyFn(x)) ?? m.set(keyFn(x), []).get(keyFn(x))).push(x);
    return [...m.entries()].map(([id, list]) => ({ id, name: nameFn(list[0]), ...totals(list) }))
      .sort((a, b) => b.kwh_saved - a.kwh_saved);
  };

  const protoRows = rows.filter((x) => x.proto_kwh_saved !== null);
  res.json({
    range,
    settings: { tariff_egp_per_kwh: cfg.tariff_egp_per_kwh, co2_kg_per_kwh: cfg.co2_kg_per_kwh },
    totals: totals(rows),
    daily,
    by_room: group((x) => x.room_id, (x) => x.room_name),
    by_building: group((x) => x.building, (x) => x.building),
    prototype: {
      kwh_saved: round(sum(protoRows, 'proto_kwh_saved'), 6),
      light_hours_saved: round(sum(protoRows, 'light_saved_s') / 3600, 2),
      fan_hours_saved: round(sum(protoRows, 'fan_saved_s') / 3600, 2),
    },
  });
});


export default r;
