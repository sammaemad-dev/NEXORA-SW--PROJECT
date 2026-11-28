// NEXORA control logic - the single source of truth for "when do lights/fan/door switch".
// The same rules run on the ESP32 firmware, in the backend simulator, and in the
// dashboard demo mode. Pure function: no I/O, easy to test.

export const DEFAULT_CFG = {
  vacancy_timeout_min: 5,
  lux_on: 300,   // below this (and occupied) -> light ON
  lux_off: 400,  // above this -> light OFF (the gap prevents flickering)
  fan_on_c: 28,  // at/above this (and occupied) -> fan ON
  fan_off_c: 26, // at/below this -> fan OFF
};

/**
 * @param {{occupied:boolean, lux:number, temp:number,
 *          modes:{light:'auto'|'on'|'off', fan:'auto'|'on'|'off', door:'auto'|'on'|'off'},
 *          prev:{light_on:boolean, fan_on:boolean}}} s
 * @returns {{light_on:boolean, fan_on:boolean, door_open:boolean,
 *            reasons:{light:string, fan:string, door:string}}}
 */
export function decide(s, cfg = DEFAULT_CFG) {
  const c = { ...DEFAULT_CFG, ...cfg };
  const { occupied, lux, temp, modes, prev } = s;

  let light_on, lightReason;
  if (modes.light === 'on') { light_on = true; lightReason = 'manual'; }
  else if (modes.light === 'off') { light_on = false; lightReason = 'manual'; }
  else if (!occupied) { light_on = false; lightReason = 'vacant'; }
  else if (lux < c.lux_on) { light_on = true; lightReason = 'occupied_dark'; }
  else if (lux > c.lux_off) { light_on = false; lightReason = 'daylight_sufficient'; }
  else { light_on = !!prev.light_on; lightReason = light_on ? 'occupied_dark' : 'daylight_sufficient'; }

  let fan_on, fanReason;
  if (modes.fan === 'on') { fan_on = true; fanReason = 'manual'; }
  else if (modes.fan === 'off') { fan_on = false; fanReason = 'manual'; }
  else if (!occupied) { fan_on = false; fanReason = 'vacant'; }
  else if (temp >= c.fan_on_c) { fan_on = true; fanReason = 'temp_high'; }
  else if (temp <= c.fan_off_c) { fan_on = false; fanReason = 'temp_ok'; }
  else { fan_on = !!prev.fan_on; fanReason = fan_on ? 'temp_high' : 'temp_ok'; }

  let door_open, doorReason;
  if (modes.door === 'on') { door_open = true; doorReason = 'manual'; }
  else if (modes.door === 'off') { door_open = false; doorReason = 'manual'; }
  else { door_open = !!occupied; doorReason = occupied ? 'motion' : 'vacant'; }

  return { light_on, fan_on, door_open, reasons: { light: lightReason, fan: fanReason, door: doorReason } };
}

/** Occupancy as the PIR firmware computes it: motion within the last N minutes. */
export function isOccupied(lastMotionMs, nowMs, timeoutMin) {
  return lastMotionMs != null && nowMs - lastMotionMs < timeoutMin * 60_000;
}
