import { query } from '../db.js';
import { getSettings } from './settings.js';
import { activeLecture } from '../shared/schedule.js';
import { localParts } from '../shared/energy.js';

/** Build the room payload used by the dashboard (state + controls + lecture + today's savings). */
export async function loadRooms(roomId = null) {
  const cfg = await getSettings();
  const today = localParts(Date.now(), cfg.timezone).day;
  const params = [today];
  let where = '';
  if (roomId) { params.push(roomId); where = 'WHERE r.id = $2'; }

  const { rows } = await query(
    `SELECT r.*, COALESCE(v.est_kwh_saved, 0) AS today_kwh, COALESCE(v.est_egp_saved, 0) AS today_egp, COALESCE(v.est_co2_kg, 0) AS today_co2,
            (SELECT count(*) FROM alerts a WHERE a.room_id = r.id AND a.status = 'open') AS open_alerts
       FROM rooms r
       LEFT JOIN v_energy_daily v ON v.room_id = r.id AND v.day = $1::date
       ${where}
      ORDER BY r.id`, params);

  const now = Date.now();
  return rows.map((r) => {
    const lastSeen = r.last_seen_at ? new Date(r.last_seen_at).getTime() : 0;
    const online = now - lastSeen < (cfg.offline_after_s ?? 60) * 1000;
    const lecture = activeLecture(r.schedule, now, cfg.timezone);
    const status = !online ? 'offline' : r.open_alerts > 0 ? 'alert' : r.occupied ? 'active' : 'empty';
    return {
      id: r.id, name: r.name, building: r.building, floor: r.floor, capacity: r.capacity,
      is_simulated: r.is_simulated, online, status,
      watts: { light: r.light_watts, fan: r.fan_watts, proto_light: r.proto_light_watts, proto_fan: r.proto_fan_watts },
      state: {
        updated_at: r.last_seen_at, temp: r.temp, humidity: r.humidity, lux: r.lux, occupied: r.occupied,
        occupancy_changed_at: r.occupancy_changed_at, light_on: r.light_on, fan_on: r.fan_on, door_open: r.door_open,
      },
      modes: { light: r.mode_light, fan: r.mode_fan, door: r.mode_door },
      controlled_by: r.controlled_by,
      lecture: lecture && { course: lecture.course, start_time: lecture.start_time, end_time: lecture.end_time },
      today: { kwh_saved: r.today_kwh, egp_saved: r.today_egp, co2_kg: r.today_co2 },
      open_alerts: r.open_alerts,
      _slots: r.schedule,
    };
  });
}
