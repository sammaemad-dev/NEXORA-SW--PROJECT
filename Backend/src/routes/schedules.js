import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const r = Router();
r.use(requireAuth);

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const slot = z.object({
  room_id: z.string().min(1), weekday: z.number().int().min(1).max(7),
  start_time: hhmm, end_time: hhmm, course: z.string().max(120).default(''),
}).refine((s) => s.end_time > s.start_time, { message: 'end_time must be after start_time' });

// All lectures (flattened from the schedule stored in each room).
r.get('/', async (req, res) => {
  const { rows } = await query(
    `SELECT r.id AS room_id, (s.v ->> 'weekday')::int AS weekday, s.v ->> 'start_time' AS start_time,
            s.v ->> 'end_time' AS end_time, s.v ->> 'course' AS course
       FROM rooms r CROSS JOIN LATERAL jsonb_array_elements(r.schedule) AS s(v)
      WHERE ($1::text IS NULL OR r.id = $1)
      ORDER BY r.id, weekday, start_time`, [req.query.room_id ?? null]);
  res.json({ schedules: rows });
});

const DAYS = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 };
/**
 * CSV: room_id,weekday,start,end,course   (weekday = 1-7 ISO or Mon..Sun).
 * POST text/csv. Default: lectures are ADDED to each room; ?replace=true first clears the schedule of every room that appears in the file.
 */
r.post('/import', requireRole('admin'), async (req, res) => {
  const text = typeof req.body === 'string' ? req.body : '';
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // The first line is a header only if it really looks like one (a bare "room-04,..." data row must NOT be dropped).
  const isHeader = (l) => { const c = l.split(',').map((x) => x.trim()); return /^room[_ ]?id$/i.test(c[0]) || (DAYS[String(c[1]).slice(0, 3).toLowerCase()] === undefined && Number.isNaN(Number(c[1]))); };
  if (lines[0] && isHeader(lines[0])) lines.shift();
  const byRoom = new Map(); const errors = [];
  lines.forEach((line, i) => {
    const parts = line.split(',');
    const [room_id, wd, start_time, end_time] = parts.slice(0, 4).map((x) => x.trim());
    const course = parts.slice(4).join(',').trim();          // keep commas (and spaces) inside the course name
    const weekday = DAYS[String(wd).slice(0, 3).toLowerCase()] ?? Number(wd);
    const p = slot.safeParse({ room_id, weekday, start_time, end_time, course });
    if (!p.success) { errors.push({ line: i + 1, error: 'invalid_row' }); return; }
    const { room_id: id, ...lecture } = p.data;
    (byRoom.get(id) ?? byRoom.set(id, []).get(id)).push(lecture);
  });
  if (errors.length) return res.status(400).json({ error: 'invalid_rows', errors, imported: 0 });
  const replace = req.query.replace === 'true';
  let imported = 0;
  await tx(async (c) => {
    for (const [id, list] of byRoom) {
      const { rows: [room] } = await c.query('SELECT schedule FROM rooms WHERE id = $1 FOR UPDATE', [id]);
      if (!room) throw Object.assign(new Error('room_not_found'), { status: 400 });
      const merged = replace ? list : [...room.schedule, ...list];
      await c.query('UPDATE rooms SET schedule = $2::jsonb WHERE id = $1', [id, JSON.stringify(merged)]);
      imported += list.length;
    }
  });
  res.json({ imported });
});

export default r;
