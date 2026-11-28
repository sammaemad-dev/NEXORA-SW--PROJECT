import jwt from 'jsonwebtoken';
import { config } from './config.js';

export const signToken = (user) =>
  jwt.sign({ sub: user.id, email: user.email, name: user.name, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpires });

/** Requires a valid Bearer token; sets req.user. */
export function requireAuth(req, res, next) {
  const h = req.headers.authorization ?? '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'auth_required' });
  try {
    req.user = jwt.verify(token, config.jwtSecret);
    next();
  } catch {
    res.status(401).json({ error: 'invalid_token' });
  }
}

/** Role guard. Usage: requireRole('admin', 'technician') */
export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'forbidden' });

/** Tiny in-memory rate limiter (per key). Good enough for login / device endpoints. */
export function rateLimit({ windowMs, max, key }) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const k = key(req);
    const n = (hits.get(k) ?? 0) + 1;
    hits.set(k, n);
    if (n > max) return res.status(429).json({ error: 'too_many_requests' });
    next();
  };
}
