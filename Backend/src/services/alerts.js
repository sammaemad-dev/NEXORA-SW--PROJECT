import { query } from '../db.js';
import { notify } from './notify.js';

/** Open an alert unless one of the same type is already open for the room. */
export async function raiseAlert(roomId, type, severity, message) {
  const { rows } = await query(
    `INSERT INTO alerts (room_id, type, severity, message) VALUES ($1,$2,$3,$4)
     ON CONFLICT (room_id, type) WHERE status = 'open' DO NOTHING RETURNING id`,
    [roomId, type, severity, message]);
  if (rows.length) notify(`[NEXORA] ${severity.toUpperCase()} - ${roomId}: ${message}`);
  return rows.length > 0;
}

export const resolveAlert = (roomId, type, by = 'automation') =>
  query(
    `UPDATE alerts SET status='resolved', resolved_at=now(), resolved_by=$3
      WHERE room_id=$1 AND type=$2 AND status='open'`, [roomId, type, by]);
