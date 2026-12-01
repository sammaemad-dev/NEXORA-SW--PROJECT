import { decide, isOccupied } from '../../shared/decide.js';
import { activeLecture } from '../../shared/schedule.js';
import { localParts } from '../../shared/energy.js';

export function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hashStr = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * A physical-ish model of one classroom: people follow the lecture schedule (plus occasional
 * stray occupants), temperature follows a hot-season day curve, daylight follows the sun, and
 * the SAME control rules as the real firmware (shared/decide.js) switch the devices.
 * Climate assumption: outside 19-33 C (hot season) so the fan/overheat logic is exercised.
 */
export function createRoomModel(roomId, slots, cfg) {
  const rng = mulberry32(hashStr(roomId));
  const windowFactor = 0.5 + rng() * 0.6;
  const m = { temp: null, lastMotion: null, strayUntil: 0, light_on: false, fan_on: false };

  return {
    setSlots(s) { slots = s; },
    state: m,
    /** Advance the room by dtS seconds ending at time ms. Returns the sample to store. */
    step(ms, dtS, modes = { light: 'auto', fan: 'auto', door: 'auto' }) {
      const p = localParts(ms, cfg.timezone);
      const h = p.minutes / 60;
      const working = h >= 8 && h < 18;

      const lecture = activeLecture(slots, ms, cfg.timezone);
      if (!lecture && working && ms > m.strayUntil && rng() < 1 - Math.exp(-dtS / 10800)) m.strayUntil = ms + (5 + rng() * 25) * 60_000;
      const presence = !!lecture || ms < m.strayUntil;
      if (presence) m.lastMotion = ms;
      const occupied = isOccupied(m.lastMotion, ms, cfg.vacancy_timeout_min);

      const outside = 26 + 7 * Math.sin((Math.PI * (h - 9)) / 12);
      const target = outside + 1 + (occupied ? 3 : 0) - (m.fan_on ? 2 : 0);
      m.temp = m.temp === null ? target : m.temp + (target - m.temp) * (1 - Math.exp(-dtS / 900)) + (rng() - 0.5) * 0.1;

      const sun = Math.max(0, Math.sin((Math.PI * (h - 6)) / 12));
      const lux = Math.round(40 + sun * windowFactor * 800 + (m.light_on ? 60 : 0) + (rng() - 0.5) * 20);
      const humidity = Math.round(clamp(60 - (m.temp - 22) * 1.6 + (rng() - 0.5) * 3, 25, 85));

      const d = decide({ occupied, lux, temp: m.temp, modes, prev: { light_on: m.light_on, fan_on: m.fan_on } }, cfg);
      m.light_on = d.light_on; m.fan_on = d.fan_on;
      return { temp: Math.round(m.temp * 10) / 10, humidity, lux, occupied, light_on: d.light_on, fan_on: d.fan_on, door_open: d.door_open, mode: modes };
    },
  };
}
