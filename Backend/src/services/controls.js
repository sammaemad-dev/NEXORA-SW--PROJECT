import { query } from '../db.js';

const COL = { light: 'mode_light', fan: 'mode_fan', door: 'mode_door' };

/** Set the desired mode of one device and remember who did it (stored on the rooms row). */
export async function setControl(roomId, device, mode, actor) {
  if (!COL[device]) throw Object.assign(new Error('bad_device'), { status: 400 });
  const { rows } = await query(
    `UPDATE rooms SET ${COL[device]} = $2, controlled_by = $3, controlled_at = now() WHERE id = $1
     RETURNING id AS room_id, mode_light, mode_fan, mode_door, controlled_by, controlled_at`,
    [roomId, mode, actor]);
  if (!rows[0]) throw Object.assign(new Error('room_not_found'), { status: 404 });
  return rows[0];
}
