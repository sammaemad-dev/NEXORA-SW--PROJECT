import { query } from '../db.js';
import { getSettings } from '../services/settings.js';
import { raiseAlert, resolveAlert } from '../services/alerts.js';
import { setControl } from '../services/controls.js';
import { evaluateAutomation } from '../shared/automation.js';

/**
 * Cloud automation. The ESP32 already runs the real-time rules (light/fan/door) on its own;
 * this engine adds the things only the cloud can do:
 *   1. alerts           : device offline, overheating, devices running in an empty room
 *   2. pre-cooling      : start the fan N minutes before a lecture if the room is hot
 *   3. override expiry  : a manual On/Off override left behind in an empty room returns to Auto
 * Every rule can be switched off from Settings -> automation.
 */
export async function runAutomation(nowMs = Date.now()) {
  const cfg = await getSettings(true);
  const auto = cfg.automation ?? {};
  if (!auto.enabled) return { skipped: true };

  const { rows: rooms } = await query(
    `SELECT id, name, last_seen_at, temp, occupied, occupancy_changed_at, light_on, fan_on,
            mode_light, mode_fan, mode_door, controlled_by, controlled_at, schedule FROM rooms`);

  const stats = { alerts: 0, commands: 0 };
  for (const r of rooms) {
    const lastSeen = r.last_seen_at ? new Date(r.last_seen_at).getTime() : 0;
    const res = evaluateAutomation({
      name: r.name,
      offline: nowMs - lastSeen > cfg.offline_after_s * 1000,
      everSeen: lastSeen > 0,
      temp: r.temp, occupied: r.occupied, light_on: r.light_on, fan_on: r.fan_on,
      vacantMs: nowMs - new Date(r.occupancy_changed_at).getTime(),
      modes: { light: r.mode_light, fan: r.mode_fan, door: r.mode_door },
      updated_by: r.controlled_by,
      ctl_age_ms: nowMs - new Date(r.controlled_at).getTime(),
      slots: r.schedule,
    }, nowMs, cfg);

    for (const a of res.raise) if (await raiseAlert(r.id, a.type, a.severity, a.message)) stats.alerts++;
    for (const type of res.resolve) await resolveAlert(r.id, type);
    for (const c of res.commands) {
      await setControl(r.id, c.device, c.mode, 'automation');
      if (c.reason === 'pre_cooling') {
        await query(`INSERT INTO decision_log (room_id, device, action, reason_code, details) VALUES ($1,'fan','on','pre_cooling',$2)`,
          [r.id, JSON.stringify(c.details ?? {})]);
      }
      stats.commands++;
    }
  }
  return stats;
}

export function startAutomation(intervalS) {
  const tick = () => runAutomation().catch((e) => console.error('automation error:', e.message));
  const id = setInterval(tick, intervalS * 1000);
  id.unref();
  setTimeout(tick, 3000).unref();
  return id;
}
