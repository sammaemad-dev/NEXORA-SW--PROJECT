// Lecture-schedule helpers (pure). slots = [{weekday(1-7), start_time:'HH:MM[:SS]', end_time, course}]
import { localParts } from './energy.js';

const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };

/** The lecture running at this instant, or null. */
export function activeLecture(slots, ms, tz) {
  const p = localParts(ms, tz);
  return slots.find((s) => s.weekday === p.isodow && p.minutes >= toMin(s.start_time) && p.minutes < toMin(s.end_time)) ?? null;
}

/** Minutes until the next lecture starts today (null if none left today). */
export function minutesToNextLecture(slots, ms, tz) {
  const p = localParts(ms, tz);
  const next = slots
    .filter((s) => s.weekday === p.isodow && toMin(s.start_time) > p.minutes)
    .map((s) => toMin(s.start_time) - p.minutes)
    .sort((a, b) => a - b)[0];
  return next ?? null;
}
