import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { getSettings } from '../services/settings.js';

const r = Router();
r.use(requireAuth);

// Occupancy % by ISO weekday x hour. ?room_id=... for one room, otherwise campus average.
r.get('/heatmap', async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.room_id) { params.push(req.query.room_id); where = 'WHERE room_id = $1'; }
  const { rows } = await query(
    `SELECT isodow, hour, ROUND(SUM(occupancy_pct * samples) / NULLIF(SUM(samples), 0), 1) AS occupancy_pct
       FROM v_occupancy_heatmap ${where} GROUP BY isodow, hour ORDER BY isodow, hour`, params);
  res.json({ cells: rows });
});

// Average occupancy inside the working window per room -> flags under-used rooms.
r.get('/utilization', requireRole('admin', 'technician'), async (_req, res) => {
  const cfg = await getSettings();
  const h0 = Number(String(cfg.baseline_start).split(':')[0]);
  const h1 = Number(String(cfg.baseline_end).split(':')[0]);
  const { rows } = await query(
    `SELECT h.room_id, r.name, r.building,
            ROUND(SUM(h.occupancy_pct * h.samples) / NULLIF(SUM(h.samples), 0), 1) AS occupancy_pct
       FROM v_occupancy_heatmap h
       JOIN rooms r ON r.id = h.room_id
      WHERE h.isodow = ANY($1::int[]) AND h.hour >= $2 AND h.hour < $3
      GROUP BY h.room_id, r.name, r.building ORDER BY occupancy_pct`,
    [cfg.baseline_days, h0, h1]);
  res.json({ rooms: rows.map((x) => ({ ...x, underused: x.occupancy_pct !== null && x.occupancy_pct < 30 })) });
});

export default r;
