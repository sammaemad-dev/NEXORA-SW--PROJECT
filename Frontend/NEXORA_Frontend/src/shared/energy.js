// Energy accounting helpers (pure). We accumulate SECONDS of device on-time and
// convert to kWh / EGP / CO2 at read time, so the same measurement can be shown
// at prototype scale or as a real-classroom estimate.

const fmtCache = new Map();
function fmt(tz) {
  if (!fmtCache.has(tz)) {
    fmtCache.set(tz, new Intl.DateTimeFormat('en-GB', {
      timeZone: tz, hour12: false, weekday: 'short',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }));
  }
  return fmtCache.get(tz);
}
const WD = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** Local calendar parts for an instant: ISO weekday (1=Mon..7=Sun), minutes since midnight, YYYY-MM-DD. */
const partsCache = new Map();
export function localParts(ms, tz = 'Africa/Cairo') {
  const key = `${tz}|${Math.floor(ms / 60000)}`;
  const hit = partsCache.get(key);
  if (hit) return hit;
  if (partsCache.size > 20000) partsCache.clear();
  const v = computeParts(ms, tz);
  partsCache.set(key, v);
  return v;
}

function computeParts(ms, tz) {
  const o = {};
  for (const p of fmt(tz).formatToParts(new Date(ms))) o[p.type] = p.value;
  const hour = Number(o.hour) % 24;
  return {
    isodow: WD[o.weekday],
    minutes: hour * 60 + Number(o.minute),
    hour,
    day: `${o.year}-${o.month}-${o.day}`,
  };
}

const toMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };

/** Is this instant inside the "devices would normally be on" window (baseline)? */
export function inBaselineWindow(ms, cfg) {
  const p = localParts(ms, cfg.timezone);
  const days = cfg.baseline_days ?? [7, 1, 2, 3, 4];
  return days.includes(p.isodow) && p.minutes >= toMin(cfg.baseline_start ?? '08:00') && p.minutes < toMin(cfg.baseline_end ?? '18:00');
}

/**
 * Seconds to add to the daily counters for the interval since the previous sample.
 * prev = { ts: ms, light_on, fan_on }.  Gaps longer than maxGapS are capped (device was offline).
 */
export function accrue(prev, nowMs, cfg, maxGapS = 120) {
  if (!prev || prev.ts == null) return null;
  const raw = (nowMs - prev.ts) / 1000;
  if (raw <= 0) return null;
  const dt = Math.min(raw, maxGapS);
  const mid = prev.ts + (dt * 1000) / 2;
  const base = inBaselineWindow(mid, cfg) ? dt : 0;
  return {
    day: localParts(mid, cfg.timezone).day,
    light_base_s: Math.round(base),
    fan_base_s: Math.round(base),
    light_actual_s: Math.round(prev.light_on ? dt : 0),
    fan_actual_s: Math.round(prev.fan_on ? dt : 0),
  };
}

export const kwh = (seconds, watts) => (seconds * watts) / 3_600_000;
export const egp = (k, tariff) => k * tariff;
export const co2 = (k, factor) => k * factor;

/** Savings for one room-day row in real-classroom terms. */
export function savings(row, room, cfg) {
  const lightSaved = row.light_base_s - row.light_actual_s;
  const fanSaved = row.fan_base_s - row.fan_actual_s;
  const kwhSaved = kwh(lightSaved, room.light_watts) + kwh(fanSaved, room.fan_watts);
  const kwhBase = kwh(row.light_base_s, room.light_watts) + kwh(row.fan_base_s, room.fan_watts);
  return {
    kwh_baseline: kwhBase,
    kwh_actual: kwhBase - kwhSaved,
    kwh_saved: kwhSaved,
    egp_saved: egp(kwhSaved, cfg.tariff_egp_per_kwh),
    co2_kg: co2(kwhSaved, cfg.co2_kg_per_kwh),
    pct: kwhBase > 0 ? (kwhSaved / kwhBase) * 100 : 0,
  };
}
