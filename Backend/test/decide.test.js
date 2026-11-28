import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, isOccupied } from '../src/shared/decide.js';

const auto = { light: 'auto', fan: 'auto', door: 'auto' };
const base = { occupied: true, lux: 100, temp: 30, modes: auto, prev: { light_on: false, fan_on: false } };

test('occupied + dark -> light on; hot -> fan on; door opens', () => {
  const d = decide(base);
  assert.deepEqual([d.light_on, d.fan_on, d.door_open], [true, true, true]);
  assert.equal(d.reasons.light, 'occupied_dark');
  assert.equal(d.reasons.fan, 'temp_high');
});

test('vacant -> everything off and door closed', () => {
  const d = decide({ ...base, occupied: false, prev: { light_on: true, fan_on: true } });
  assert.deepEqual([d.light_on, d.fan_on, d.door_open], [false, false, false]);
  assert.equal(d.reasons.light, 'vacant');
});

test('daylight is enough -> light stays off even when occupied', () => {
  const d = decide({ ...base, lux: 650 });
  assert.equal(d.light_on, false);
  assert.equal(d.reasons.light, 'daylight_sufficient');
});

test('hysteresis: between thresholds the previous state is kept (no flicker)', () => {
  const on = decide({ ...base, lux: 350, prev: { light_on: true, fan_on: false } });
  const off = decide({ ...base, lux: 350, prev: { light_on: false, fan_on: false } });
  assert.equal(on.light_on, true);
  assert.equal(off.light_on, false);
  const fanHold = decide({ ...base, temp: 27, prev: { light_on: false, fan_on: true } });
  assert.equal(fanHold.fan_on, true);
});

test('manual modes override the sensors', () => {
  const d = decide({ ...base, occupied: false, modes: { light: 'on', fan: 'off', door: 'on' } });
  assert.deepEqual([d.light_on, d.fan_on, d.door_open], [true, false, true]);
  assert.equal(d.reasons.light, 'manual');
});

test('occupancy timeout', () => {
  const now = 1_000_000_000;
  assert.equal(isOccupied(now - 4 * 60_000, now, 5), true);
  assert.equal(isOccupied(now - 6 * 60_000, now, 5), false);
  assert.equal(isOccupied(null, now, 5), false);
});
