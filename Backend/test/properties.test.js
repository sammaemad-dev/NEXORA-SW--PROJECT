// Property tests (no database): thousands of random inputs against the control rules and the room simulator.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, isOccupied, DEFAULT_CFG } from '../src/shared/decide.js';
import { createRoomModel, mulberry32 } from '../src/simulator/model.js';
import { accrue } from '../src/shared/energy.js';

const rnd = mulberry32(2026);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const MODES = ['auto', 'on', 'off'];

test('decide(): 20,000 random inputs never break the safety invariants', () => {
  for (let i = 0; i < 20000; i++) {
    const s = {
      occupied: rnd() < 0.5, lux: Math.floor(rnd() * 1200), temp: 10 + rnd() * 35,
      modes: { light: pick(MODES), fan: pick(MODES), door: pick(MODES) },
      prev: { light_on: rnd() < 0.5, fan_on: rnd() < 0.5 },
    };
    const d = decide(s, DEFAULT_CFG);
    // an empty room with everything on Auto must be completely off
    if (!s.occupied && s.modes.light === 'auto') assert.equal(d.light_on, false);
    if (!s.occupied && s.modes.fan === 'auto') assert.equal(d.fan_on, false);
    if (!s.occupied && s.modes.door === 'auto') assert.equal(d.door_open, false);
    // manual modes are always obeyed
    if (s.modes.light === 'on') assert.equal(d.light_on, true);
    if (s.modes.light === 'off') assert.equal(d.light_on, false);
    if (s.modes.fan === 'on') assert.equal(d.fan_on, true);
    if (s.modes.fan === 'off') assert.equal(d.fan_on, false);
    if (s.modes.door === 'on') assert.equal(d.door_open, true);
    if (s.modes.door === 'off') assert.equal(d.door_open, false);
    // clear-cut cases on Auto + occupied
    if (s.occupied && s.modes.light === 'auto' && s.lux < DEFAULT_CFG.lux_on) assert.equal(d.light_on, true);
    if (s.occupied && s.modes.light === 'auto' && s.lux > DEFAULT_CFG.lux_off) assert.equal(d.light_on, false);
    if (s.occupied && s.modes.fan === 'auto' && s.temp >= DEFAULT_CFG.fan_on_c) assert.equal(d.fan_on, true);
    if (s.occupied && s.modes.fan === 'auto' && s.temp <= DEFAULT_CFG.fan_off_c) assert.equal(d.fan_on, false);
    // hysteresis band: nothing changes (this is what prevents flicker)
    if (s.occupied && s.modes.light === 'auto' && s.lux >= DEFAULT_CFG.lux_on && s.lux <= DEFAULT_CFG.lux_off) assert.equal(d.light_on, s.prev.light_on);
    if (s.occupied && s.modes.fan === 'auto' && s.temp > DEFAULT_CFG.fan_off_c && s.temp < DEFAULT_CFG.fan_on_c) assert.equal(d.fan_on, s.prev.fan_on);
    // every device always has a reason string
    for (const k of ['light', 'fan', 'door']) assert.ok(typeof d.reasons[k] === 'string' && d.reasons[k].length > 0);
  }
});

test('decide(): the light cannot flicker while lux wanders inside the hysteresis band', () => {
  let light = false; let changes = 0;
  for (let i = 0; i < 5000; i++) {
    const lux = 300 + Math.floor(rnd() * 101); // 300..400
    const d = decide({ occupied: true, lux, temp: 25, modes: { light: 'auto', fan: 'auto', door: 'auto' }, prev: { light_on: light, fan_on: false } });
    if (d.light_on !== light) changes++;
    light = d.light_on;
  }
  assert.equal(changes, 0);
});

test('isOccupied(): exact boundary of the motion timeout', () => {
  const now = 10_000_000;
  assert.equal(isOccupied(now - 5 * 60_000 + 1, now, 5), true);
  assert.equal(isOccupied(now - 5 * 60_000, now, 5), false);
});

test('room simulator: 3 simulated days stay physically sane and obey the rules', () => {
  const cfg = { timezone: 'Africa/Cairo', vacancy_timeout_min: 5, lux_on: 300, lux_off: 400, fan_on_c: 28, fan_off_c: 26 };
  const slots = [1, 2, 3, 4, 7].flatMap((weekday) => [['09:00', '10:30'], ['12:30', '14:00']].map(([start_time, end_time]) => ({ weekday, start_time, end_time })));
  const m = createRoomModel('prop-room', slots, cfg);
  const start = Date.UTC(2026, 10, 22, 0, 0);
  let occupiedSamples = 0; let n = 0;
  for (let ms = start; ms < start + 3 * 86400_000; ms += 60_000) {
    const s = m.step(ms, 60);
    n++;
    assert.ok(s.temp > 5 && s.temp < 50, `temp ${s.temp}`);
    assert.ok(s.humidity >= 25 && s.humidity <= 85);
    assert.ok(s.lux >= 0 && s.lux < 1200);
    if (!s.occupied) assert.equal(s.light_on || s.fan_on || s.door_open, false);
    if (s.occupied) occupiedSamples++;
  }
  assert.ok(occupiedSamples > 0 && occupiedSamples < n * 0.7, 'room should be occupied sometimes, but not all the time');
});

test('room simulator is deterministic for the same room id', () => {
  const cfg = { timezone: 'Africa/Cairo', vacancy_timeout_min: 5 };
  const a = createRoomModel('same', [], cfg).step(Date.UTC(2026, 10, 22, 8, 0), 60);
  const b = createRoomModel('same', [], cfg).step(Date.UTC(2026, 10, 22, 8, 0), 60);
  assert.deepEqual(a, b);
});

test('accrue(): savings never exceed the baseline when the device is only ON inside the window', () => {
  const cfg = { timezone: 'Africa/Cairo', baseline_start: '08:00', baseline_end: '18:00', baseline_days: [7, 1, 2, 3, 4] };
  let tot = { b: 0, a: 0 };
  for (let ms = Date.UTC(2026, 10, 22, 6, 0); ms < Date.UTC(2026, 10, 22, 14, 0); ms += 5000) {
    const x = accrue({ ts: ms, light_on: rnd() < 0.3, fan_on: false }, ms + 5000, cfg);
    tot.b += x.light_base_s; tot.a += x.light_actual_s;
  }
  assert.ok(tot.a <= tot.b);
  assert.ok(tot.b > 0);
});
