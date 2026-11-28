import { Router } from 'express';
import { query } from '../db.js';

const r = Router();

// Unauthenticated numbers for the landing page counters.
r.get('/stats', async (_req, res) => {
  const { rows: [t] } = await query(
    `SELECT COALESCE(SUM(est_kwh_saved),0) AS kwh, COALESCE(SUM(est_egp_saved),0) AS egp, COALESCE(SUM(est_co2_kg),0) AS co2,
            COALESCE(SUM(est_kwh_baseline),0) AS base FROM v_energy_daily`);
  const { rows: [c] } = await query(
    `SELECT count(*) AS rooms, count(*) FILTER (WHERE NOT is_simulated) AS real_rooms FROM rooms`);
  res.json({
    kwh_saved: Math.round(t.kwh * 10) / 10, egp_saved: Math.round(t.egp), co2_kg: Math.round(t.co2 * 10) / 10,
    saving_pct: t.base > 0 ? Math.round((t.kwh / t.base) * 1000) / 10 : 0,
    rooms: c.rooms, real_rooms: c.real_rooms,
    note: 'Totals include simulated rooms; only rooms flagged is_simulated=false are physical measurements.',
  });
});

export default r;
