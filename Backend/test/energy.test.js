import test from 'node:test';
import assert from 'node:assert/strict';
import { accrue, inBaselineWindow, localParts, savings, kwh } from '../src/shared/energy.js';
import { activeLecture, minutesToNextLecture } from '../src/shared/schedule.js';

const cfg = { timezone: 'Africa/Cairo', baseline_start: '08:00', baseline_end: '18:00', baseline_days: [7, 1, 2, 3, 4], tariff_egp_per_kwh: 2, co2_kg_per_kwh: 0.45 };
// Sunday 22 Nov 2026, 10:30 Cairo (UTC+2) = 08:30 UTC
const SUN_1030 = Date.UTC(2026, 10, 22, 8, 30);

test('local parts use the configured time zone', () => {
  const p = localParts(SUN_1030, 'Africa/Cairo');
  assert.equal(p.isodow, 7);
  assert.equal(p.minutes, 10 * 60 + 30);
  assert.equal(p.day, '2026-11-22');
});

test('baseline window: working hours on working days only', () => {
  assert.equal(inBaselineWindow(SUN_1030, cfg), true);
  assert.equal(inBaselineWindow(Date.UTC(2026, 10, 22, 20, 0), cfg), false);   // 22:00 local
  assert.equal(inBaselineWindow(Date.UTC(2026, 10, 20, 8, 30), cfg), false);   // Friday
});

test('accrue: baseline counts always, actual only when the device was on', () => {
  const a = accrue({ ts: SUN_1030, light_on: true, fan_on: false }, SUN_1030 + 5000, cfg);
  assert.deepEqual([a.light_base_s, a.fan_base_s, a.light_actual_s, a.fan_actual_s], [5, 5, 5, 0]);
});

test('accrue: long gaps are capped (device offline must not create fake savings)', () => {
  const a = accrue({ ts: SUN_1030, light_on: false, fan_on: false }, SUN_1030 + 3600_000, cfg, 120);
  assert.equal(a.light_base_s, 120);
});

test('savings maths: 216 W light off for 6 h = 1.296 kWh = 2.592 EGP', () => {
  const row = { light_base_s: 10 * 3600, light_actual_s: 4 * 3600, fan_base_s: 0, fan_actual_s: 0 };
  const s = savings(row, { light_watts: 216, fan_watts: 300 }, cfg);
  assert.ok(Math.abs(s.kwh_saved - 1.296) < 1e-9);
  assert.ok(Math.abs(s.egp_saved - 2.592) < 1e-9);
  assert.ok(Math.abs(s.co2_kg - 0.5832) < 1e-9);
  assert.equal(kwh(3600, 1000), 1);
});

test('schedule helpers', () => {
  const slots = [{ weekday: 7, start_time: '09:00', end_time: '10:30' }, { weekday: 7, start_time: '12:30', end_time: '14:00' }];
  assert.equal(activeLecture(slots, SUN_1030, cfg.timezone), null);                   // 10:30 is the end (exclusive)
  assert.ok(activeLecture(slots, SUN_1030 - 60_000, cfg.timezone));                   // 10:29
  assert.equal(minutesToNextLecture(slots, SUN_1030, cfg.timezone), 120);
});

import { evaluateAutomation } from '../src/shared/automation.js';
const acfg = { ...cfg, temp_high_c: 32, idle_minutes: 10, fan_on_c: 28, offline_after_s: 60,
  automation: { enabled: true, idle_alert: true, overheat_alert: true, offline_alert: true, override_expiry: true, pre_cooling: true, pre_cool_min: 10 } };
const room = (o = {}) => ({ name: 'R', offline: false, everSeen: true, temp: 24, occupied: false, light_on: false, fan_on: false,
  vacantMs: 0, modes: { light: 'auto', fan: 'auto', door: 'auto' }, updated_by: 'system', ctl_age_ms: 0, slots: [], ...o });

test('automation: idle waste + overheating raise alerts', () => {
  const r = evaluateAutomation(room({ light_on: true, vacantMs: 11 * 60_000, temp: 35 }), SUN_1030, acfg);
  assert.deepEqual(r.raise.map((a) => a.type).sort(), ['idle_waste', 'temp_high']);
});
test('automation: offline stops other rules', () => {
  const r = evaluateAutomation(room({ offline: true, temp: 40 }), SUN_1030, acfg);
  assert.deepEqual(r.raise.map((a) => a.type), ['device_offline']);
});
test('automation: pre-cooling starts before a lecture, ends when it begins', () => {
  const slots = [{ weekday: 7, start_time: '10:40', end_time: '12:00' }];
  const start = evaluateAutomation(room({ temp: 30, slots }), SUN_1030, acfg);
  assert.deepEqual(start.commands[0], { device: 'fan', mode: 'on', reason: 'pre_cooling', details: { minutes_to_lecture: 10, temp: 30 } });
  const during = Date.UTC(2026, 10, 22, 8, 45); // 10:45, lecture running
  const end = evaluateAutomation(room({ slots, temp: 30, modes: { light: 'auto', fan: 'on', door: 'auto' }, updated_by: 'automation' }), during, acfg);
  assert.equal(end.commands[0].mode, 'auto');
});
test('automation: forgotten manual override expires in an empty room', () => {
  const r = evaluateAutomation(room({ vacantMs: 30 * 60_000, ctl_age_ms: 30 * 60_000, modes: { light: 'on', fan: 'auto', door: 'auto' } }), SUN_1030, acfg);
  assert.deepEqual(r.commands.map((c) => c.device), ['light']);
  const kept = evaluateAutomation(room({ vacantMs: 30 * 60_000, ctl_age_ms: 60_000, modes: { light: 'on', fan: 'auto', door: 'auto' } }), SUN_1030, acfg);
  assert.equal(kept.commands.length, 0);
});
