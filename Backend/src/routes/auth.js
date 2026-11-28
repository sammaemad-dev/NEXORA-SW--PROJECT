import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { signToken, requireAuth, rateLimit } from '../auth.js';

const r = Router();
const login = z.object({ email: z.string().email().transform((s) => s.toLowerCase()), password: z.string().min(1).max(200) });

r.post('/login',
  rateLimit({ windowMs: 60_000, max: 10, key: (req) => req.ip }),
  async (req, res) => {
    const p = login.safeParse(req.body);
    if (!p.success) return res.status(400).json({ error: 'invalid_body' });
    const { rows } = await query(
      `SELECT id, email, name, role FROM users WHERE email = $1 AND password_hash = crypt($2, password_hash)`,
      [p.data.email, p.data.password]);
    if (!rows[0]) return res.status(401).json({ error: 'bad_credentials' });
    res.json({ token: signToken(rows[0]), user: rows[0] });
  });

r.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

export default r;
