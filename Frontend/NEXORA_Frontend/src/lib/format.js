export const num = (n, d = 1) => (n === null || n === undefined || Number.isNaN(n) ? '-' : Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
export const egp = (n) => `${num(n, n >= 100 ? 0 : 1)} EGP`;

/** "3 min ago" style text relative to `nowMs` (simulated clock in demo mode). */
export function ago(ts, nowMs, t = (s) => s) {
  const s = Math.max(0, Math.round((nowMs - new Date(ts).getTime()) / 1000));
  if (s < 60) return t('{n} s ago', { n: s });
  if (s < 3600) return t('{n} min ago', { n: Math.round(s / 60) });
  if (s < 86400) return t('{n} h ago', { n: Math.round(s / 3600) });
  return t('{n} d ago', { n: Math.round(s / 86400) });
}

export const hhmm = (ts, tz = 'Africa/Cairo') => new Date(ts).toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
export const dayShort = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short' }); };
export const dateTime = (ts, tz = 'Africa/Cairo') => new Date(ts).toLocaleString('en-GB', { timeZone: tz, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
