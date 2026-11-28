import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const r = Router();
r.use(requireAuth, requireRole('admin', 'technician'));

r.get('/', async (req, res) => {
  const status = ['open', 'resolved'].includes(req.query.status) ? req.query.status : null;
  const limit = Math.min(Number(req.query.limit ?? 100), 500);
  const { rows } = await query(
    `SELECT a.*, r.name AS room_name FROM alerts a JOIN rooms r ON r.id = a.room_id
      WHERE ($1::text IS NULL OR a.status::text = $1)
      ORDER BY (a.status = 'open') DESC, a.created_at DESC LIMIT $2`, [status, limit]);
  res.json({ alerts: rows });
});

r.post('/:id/resolve', async (req, res) => {
  const { rows } = await query(
    `UPDATE alerts SET status='resolved', resolved_at=now(), resolved_by=$2
      WHERE id=$1 AND status='open' RETURNING *`, [req.params.id, `user:${req.user.email}`]);
  if (!rows[0]) return res.status(404).json({ error: 'not_found_or_resolved' });
  res.json({ alert: rows[0] });
});

export default r;
