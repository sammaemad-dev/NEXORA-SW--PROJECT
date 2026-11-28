// Cloud automation rules as a PURE function. The backend applies the result to the database;
// the dashboard demo applies it in memory. Same rules, one implementation.
import { activeLecture, minutesToNextLecture } from './schedule.js';

/**
 * @param {object} r  { name, offline, everSeen, temp, occupied, vacantMs, light_on, fan_on,
 *                      modes:{light,fan,door}, updated_by, ctl_age_ms, slots }
 * @param {object} cfg settings (timezone, temp_high_c, idle_minutes, fan_on_c, automation{...})
 * @returns {{raise:Array, resolve:string[], commands:Array}}
 */
export function evaluateAutomation(r, nowMs, cfg) {
  const auto = cfg.automation ?? {};
  const out = { raise: [], resolve: [], commands: [] };
  if (!auto.enabled) return out;

  // 1. offline
  if (auto.offline_alert) {
    if (r.offline && r.everSeen) out.raise.push({ type: 'device_offline', severity: 'critical', message: `${r.name}: no data received` });
    else out.resolve.push('device_offline');
  }
  if (r.offline) return out; // stale state: do not act on it

  // 2. alerts
  if (auto.overheat_alert) {
    if (r.temp !== null && r.temp >= cfg.temp_high_c) out.raise.push({ type: 'temp_high', severity: 'warning', message: `${r.name}: temperature ${r.temp} C (limit ${cfg.temp_high_c} C)` });
    else if (r.temp !== null && r.temp < cfg.temp_high_c - 1) out.resolve.push('temp_high');
  }
  const idleMs = cfg.idle_minutes * 60_000;
  const wasting = !r.occupied && (r.light_on || r.fan_on) && r.vacantMs > idleMs;
  if (auto.idle_alert) {
    if (wasting) {
      const what = [r.light_on && 'light', r.fan_on && 'fan'].filter(Boolean).join(' + ');
      out.raise.push({ type: 'idle_waste', severity: 'warning', message: `${r.name}: ${what} on while empty for ${Math.round(r.vacantMs / 60000)} min` });
    } else out.resolve.push('idle_waste');
  }

  // 3. pre-cooling
  const lectureNow = activeLecture(r.slots, nowMs, cfg.timezone);
  const toNext = minutesToNextLecture(r.slots, nowMs, cfg.timezone);
  const window = !lectureNow && toNext !== null && toNext <= (auto.pre_cool_min ?? 10);
  const preCoolingNow = r.modes.fan === 'on' && r.updated_by === 'automation';
  if (auto.pre_cooling) {
    if (window && !r.occupied && r.modes.fan === 'auto' && r.temp !== null && r.temp >= cfg.fan_on_c) {
      out.commands.push({ device: 'fan', mode: 'on', reason: 'pre_cooling', details: { minutes_to_lecture: toNext, temp: r.temp } });
      return out;
    }
    if (preCoolingNow && !window) {
      out.commands.push({ device: 'fan', mode: 'auto', reason: 'pre_cooling_done' });
      return out;
    }
  }

  // 4. override expiry: a manual On/Off left behind in an empty room goes back to Auto
  if (auto.override_expiry && !r.occupied && r.vacantMs > idleMs && !preCoolingNow && !lectureNow && r.ctl_age_ms > idleMs) {
    for (const device of ['light', 'fan', 'door']) {
      if (r.modes[device] !== 'auto') out.commands.push({ device, mode: 'auto', reason: 'override_expired' });
    }
  }
  return out;
}
