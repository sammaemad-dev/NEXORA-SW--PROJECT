// In-browser demo engine: 12 simulated rooms with the SAME control rules (shared/decide.js),
// energy accounting (shared/energy.js) and cloud automation (shared/automation.js) as the real backend.
// Lets the dashboard run with no backend and no hardware. Time is simulated and can be sped up.
import { decide } from '../../shared/decide.js';
import { accrue, localParts, savings } from '../../shared/energy.js';
import { activeLecture } from '../../shared/schedule.js';
import { evaluateAutomation } from '../../shared/automation.js';
import { createRoomModel, mulberry32 } from './model.js';

export const DEMO_SETTINGS = {
  org_name: 'Nahda University - Beni Suef', timezone: 'Africa/Cairo',
  tariff_egp_per_kwh: 2.0, co2_kg_per_kwh: 0.45,
  baseline_start: '08:00', baseline_end: '18:00', baseline_days: [7, 1, 2, 3, 4],
  vacancy_timeout_min: 5, lux_on: 300, lux_off: 400, fan_on_c: 28, fan_off_c: 26,
  temp_high_c: 32, idle_minutes: 10, offline_after_s: 60,
  automation: { enabled: true, idle_alert: true, overheat_alert: true, offline_alert: true, override_expiry: true, pre_cooling: true, pre_cool_min: 10 },
};

const FAC = { cs: 'Faculty of Computer Science', eng: 'Faculty of Engineering', bus: 'Faculty of Business' };
const ROOMS = [
  ['room-01', 'cs', 'CS Lab 101 (NEXORA prototype)', 1, 40, 216, 300, 1.0, 2.5],
  ['room-02', 'cs', 'CS Hall 102', 1, 60, 324, 450], ['room-03', 'cs', 'CS Lab 201', 2, 30, 216, 300], ['room-04', 'cs', 'CS Hall 202', 2, 60, 324, 450],
  ['room-05', 'eng', 'ENG Hall A', 1, 120, 540, 750], ['room-06', 'eng', 'ENG Hall B', 1, 100, 468, 600], ['room-07', 'eng', 'ENG Lab 1', 2, 40, 252, 300], ['room-08', 'eng', 'ENG Drawing Studio', 2, 50, 306, 375],
  ['room-09', 'bus', 'BUS Hall 1', 1, 80, 396, 525], ['room-10', 'bus', 'BUS Hall 2', 1, 80, 396, 525], ['room-11', 'bus', 'BUS Seminar Room', 2, 30, 216, 300], ['room-12', 'bus', 'BUS Study Library', 2, 60, 324, 450],
].map(([id, f, name, floor, capacity, lw, fw, plw, pfw]) => ({ id, building: FAC[f], name, floor, capacity, light_watts: lw, fan_watts: fw, proto_light: plw ?? null, proto_fan: pfw ?? null }));

const SLOTS = [['09:00', '10:30'], ['10:45', '12:15'], ['12:30', '14:00'], ['14:15', '15:45']];
const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const sleep = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const clone = (x) => JSON.parse(JSON.stringify(x));

function makeSchedule(id) {
  const rng = mulberry32(hash(id));
  const density = id === 'room-01' ? 0.85 : 0.25 + rng() * 0.55;
  const out = [];
  for (const weekday of [7, 1, 2, 3, 4]) {
    for (const [start_time, end_time] of SLOTS) if (rng() < density) out.push({ weekday, start_time, end_time, course: `Course ${1 + Math.floor(rng() * 40)}` });
  }
  return out;
}

export function createDemoEngine() {
  const cfg = clone(DEMO_SETTINGS);
  const rng = mulberry32(42);

  // --- simulated clock: start at 08:00 on the next working day ---
  let simMs;
  {
    const lp = localParts(Date.now(), cfg.timezone);
    const [y, m, d] = lp.day.split('-').map(Number);
    const utc8 = Date.UTC(y, m - 1, d, 8, 0);
    simMs = utc8 - (localParts(utc8, cfg.timezone).minutes - 480) * 60000;
    for (let i = 0; i < 7 && !cfg.baseline_days.includes(localParts(simMs, cfg.timezone).isodow); i++) simMs += 86400000;
  }
  let speed = 60;
  let paused = false;
  const startMs = simMs;

  const rooms = ROOMS.map((def) => {
    const slots = makeSchedule(def.id);
    return {
      def, slots, model: createRoomModel(def.id, slots, cfg),
      modes: { light: 'auto', fan: 'auto', door: 'auto' }, updated_by: 'system', ctl_at: startMs,
      state: { temp: null, humidity: null, lux: null, occupied: false, occ_changed_at: startMs, light_on: false, fan_on: false, door_open: false, updated_at: startMs },
      lastTs: null, offline: false, fine: [], hist: [], decisions: [], energy: new Map(),
      manual: { on: false, temp: 27, lux: 200, occupied: true },
    };
  });
  const byId = new Map(rooms.map((r) => [r.def.id, r]));
  let alerts = [];
  let alertSeq = 1;
  let decSeq = 1;

  const iso = (ms) => new Date(ms).toISOString();

  function stepRoom(R, ms, dtS, { record = true } = {}) {
    let s;
    if (R.manual.on) {
      const occupied = R.manual.occupied;
      if (occupied) R.model.state.lastMotion = ms;
      const d = decide({ occupied, lux: R.manual.lux, temp: R.manual.temp, modes: R.modes, prev: R.state }, cfg);
      R.model.state.light_on = d.light_on; R.model.state.fan_on = d.fan_on; R.model.state.temp = R.manual.temp;
      s = { temp: R.manual.temp, humidity: 50, lux: R.manual.lux, occupied, light_on: d.light_on, fan_on: d.fan_on, door_open: d.door_open };
    } else {
      s = R.model.step(ms, dtS, R.modes);
    }
    const prev = R.state;
    if (R.lastTs !== null) {
      const add = accrue({ ts: R.lastTs, light_on: prev.light_on, fan_on: prev.fan_on }, ms, cfg, dtS * 2 + 5);
      if (add) {
        const e = R.energy.get(add.day) ?? { light_base_s: 0, light_actual_s: 0, fan_base_s: 0, fan_actual_s: 0 };
        e.light_base_s += add.light_base_s; e.light_actual_s += add.light_actual_s; e.fan_base_s += add.fan_base_s; e.fan_actual_s += add.fan_actual_s;
        R.energy.set(add.day, e);
      }
    }
    if (record && R.lastTs !== null) {
      const { reasons } = decide({ occupied: s.occupied, lux: s.lux, temp: s.temp, modes: R.modes, prev }, cfg);
      for (const [device, col, on, off] of [['light', 'light_on', 'on', 'off'], ['fan', 'fan_on', 'on', 'off'], ['door', 'door_open', 'open', 'close']]) {
        if (prev[col] !== s[col]) R.decisions.unshift({ id: decSeq++, ts: iso(ms), device, action: s[col] ? on : off, reason_code: reasons[device], details: { temp: s.temp, lux: s.lux, occupied: s.occupied } });
      }
      if (R.decisions.length > 120) R.decisions.length = 120;
    }
    R.state = { ...s, occ_changed_at: s.occupied !== prev.occupied ? ms : prev.occ_changed_at, updated_at: ms };
    R.lastTs = ms;
    return s;
  }

  const sampleOf = (ms, s) => ({ ts: ms, temp: s.temp, humidity: s.humidity, lux: s.lux, occupied: s.occupied ? 1 : 0, light_on: s.light_on ? 1 : 0, fan_on: s.fan_on ? 1 : 0 });

  // --- pre-history: 14 days at 10 min, last 2 h at 1 min ---
  for (const R of rooms) {
    const phaseA = startMs - 2 * 3600_000;
    for (let ms = startMs - 14 * 86400_000; ms < phaseA; ms += 600_000) { const s = stepRoom(R, ms, 600, { record: false }); R.hist.push(sampleOf(ms, s)); }
    for (let ms = phaseA; ms <= startMs; ms += 60_000) {
      const s = stepRoom(R, ms, 60, { record: false });
      R.fine.push(sampleOf(ms, s));
      if ((ms - phaseA) % 600_000 === 0) R.hist.push(sampleOf(ms, s));
    }
  }

  function applyControl(R, device, mode, actor, reason) {
    R.modes[device] = mode; R.updated_by = actor; R.ctl_at = simMs;
  }

  function runAutomation() {
    for (const R of rooms) {
      const res = evaluateAutomation({
        name: R.def.name, offline: R.offline, everSeen: true, temp: R.state.temp, occupied: R.state.occupied,
        light_on: R.state.light_on, fan_on: R.state.fan_on, vacantMs: simMs - R.state.occ_changed_at, modes: R.modes,
        updated_by: R.updated_by, ctl_age_ms: simMs - R.ctl_at, slots: R.slots,
      }, simMs, cfg);
      for (const a of res.raise) {
        if (!alerts.some((x) => x.room_id === R.def.id && x.type === a.type && x.status === 'open'))
          alerts.unshift({ id: alertSeq++, room_id: R.def.id, room_name: R.def.name, ...a, status: 'open', created_at: iso(simMs), resolved_at: null, resolved_by: null });
      }
      for (const type of res.resolve) for (const x of alerts) if (x.room_id === R.def.id && x.type === type && x.status === 'open') Object.assign(x, { status: 'resolved', resolved_at: iso(simMs), resolved_by: 'automation' });
      for (const c of res.commands) {
        applyControl(R, c.device, c.mode, 'automation', c.reason);
        if (c.reason === 'pre_cooling') R.decisions.unshift({ id: decSeq++, ts: iso(simMs), device: 'fan', action: 'on', reason_code: 'pre_cooling', details: c.details ?? {} });
      }
    }
    if (alerts.length > 300) alerts.length = 300;
  }

  let lastAutoMin = -1;
  function tick(realDtMs) {
    if (paused) return;
    let remaining = (realDtMs / 1000) * speed;
    while (remaining > 0.001) {
      const dt = Math.min(60, remaining);
      remaining -= dt;
      simMs += dt * 1000;
      for (const R of rooms) {
        if (R.offline) continue;
        const s = stepRoom(R, simMs, dt);
        const min = Math.floor(simMs / 60000);
        if (R.fine.length === 0 || Math.floor(R.fine[R.fine.length - 1].ts / 60000) !== min) {
          R.fine.push(sampleOf(simMs, s));
          if (R.fine.length > 180) R.fine.shift();
        }
        if (R.hist.length === 0 || simMs - R.hist[R.hist.length - 1].ts >= 600_000) {
          R.hist.push(sampleOf(simMs, s));
          if (R.hist.length > 2200) R.hist.shift();
        }
      }
      const am = Math.floor(simMs / 60000);
      if (am !== lastAutoMin) { lastAutoMin = am; runAutomation(); }
    }
  }

  // ------------------------- read models (same shapes as the REST API) -------------------------
  const todayKey = () => localParts(simMs, cfg.timezone).day;
  const dayRow = (R, day) => R.energy.get(day) ?? { light_base_s: 0, light_actual_s: 0, fan_base_s: 0, fan_actual_s: 0 };
  const roomWatts = (d) => ({ light_watts: d.light_watts, fan_watts: d.fan_watts });

  function roomPayload(R) {
    const { def, state } = R;
    const online = !R.offline;
    const openAlerts = alerts.filter((a) => a.room_id === def.id && a.status === 'open').length;
    const lecture = activeLecture(R.slots, simMs, cfg.timezone);
    const sv = savings(dayRow(R, todayKey()), roomWatts(def), cfg);
    return {
      id: def.id, name: def.name, building: def.building, floor: def.floor, capacity: def.capacity, is_simulated: true, online,
      status: !online ? 'offline' : openAlerts ? 'alert' : state.occupied ? 'active' : 'empty',
      watts: { light: def.light_watts, fan: def.fan_watts, proto_light: def.proto_light, proto_fan: def.proto_fan },
      state: { updated_at: iso(state.updated_at), temp: state.temp, humidity: state.humidity, lux: state.lux, occupied: state.occupied, occupancy_changed_at: iso(state.occ_changed_at), light_on: state.light_on, fan_on: state.fan_on, door_open: state.door_open },
      modes: { ...R.modes }, controlled_by: R.updated_by,
      lecture: lecture && { course: lecture.course, start_time: lecture.start_time, end_time: lecture.end_time },
      today: { kwh_saved: sv.kwh_saved, egp_saved: sv.egp_saved, co2_kg: sv.co2_kg },
      open_alerts: openAlerts,
    };
  }

  const RANGES = { today: 0, week: 6, month: 29 };
  const lastDays = (n) => { const out = []; for (let i = n; i >= 0; i--) out.push(localParts(simMs - i * 86400000, cfg.timezone).day); return out; };
  const sumSv = (list) => {
    const base = list.reduce((a, x) => a + x.kwh_baseline, 0); const saved = list.reduce((a, x) => a + x.kwh_saved, 0);
    return { kwh_baseline: base, kwh_actual: base - saved, kwh_saved: saved, egp_saved: list.reduce((a, x) => a + x.egp_saved, 0), co2_kg: list.reduce((a, x) => a + x.co2_kg, 0), pct: base > 0 ? (saved / base) * 100 : 0 };
  };

  const api = {
    live: false,
    async rooms() { await sleep(); return rooms.map(roomPayload); },
    async room(id) {
      await sleep(); const R = byId.get(id); if (!R) throw Object.assign(new Error('room_not_found'), { status: 404 });
      return { room: roomPayload(R), schedule: R.slots, decisions: R.decisions.slice(0, 20) };
    },
    async telemetry(id, range) {
      await sleep(); const R = byId.get(id);
      const take = (arr, from) => arr.filter((p) => p.ts >= from);
      let pts;
      if (range === '24h') pts = take(R.hist, simMs - 24 * 3600_000);
      else if (range === '7d') {
        const m = new Map();
        for (const p of take(R.hist, simMs - 7 * 86400_000)) { const k = Math.floor(p.ts / 3600_000); (m.get(k) ?? m.set(k, []).get(k)).push(p); }
        pts = [...m.entries()].map(([k, l]) => { const a = (f) => l.reduce((s, x) => s + x[f], 0) / l.length; return { ts: k * 3600_000, temp: a('temp'), humidity: a('humidity'), lux: a('lux'), occupied: a('occupied'), light_on: a('light_on'), fan_on: a('fan_on') }; });
      } else pts = take(R.fine, simMs - 3600_000);
      return { range: range ?? '1h', points: pts.map((p) => ({ ...p, ts: iso(p.ts), temp: Math.round(p.temp * 10) / 10 })) };
    },
    async setControl(id, device, mode) { await sleep(); applyControl(byId.get(id), device, mode, 'user:demo', 'dashboard'); return { ok: true }; },
    async energy(range = 'week') {
      await sleep();
      const back = RANGES[range] ?? 6; const days = lastDays(back);
      const cells = []; // room-day savings
      for (const R of rooms) for (const day of days) cells.push({ R, day, ...savings(dayRow(R, day), roomWatts(R.def), cfg) });
      const group = (keyFn, nameFn) => {
        const m = new Map(); for (const c of cells) (m.get(keyFn(c)) ?? m.set(keyFn(c), []).get(keyFn(c))).push(c);
        return [...m.entries()].map(([id, l]) => ({ id, name: nameFn(l[0]), ...sumSv(l) })).sort((a, b) => b.kwh_saved - a.kwh_saved);
      };
      const proto = byId.get('room-01'); let pk = 0, lh = 0, fh = 0;
      for (const day of days) { const r = dayRow(proto, day); pk += ((r.light_base_s - r.light_actual_s) * proto.def.proto_light + (r.fan_base_s - r.fan_actual_s) * proto.def.proto_fan) / 3_600_000; lh += (r.light_base_s - r.light_actual_s) / 3600; fh += (r.fan_base_s - r.fan_actual_s) / 3600; }
      return {
        range, settings: { tariff_egp_per_kwh: cfg.tariff_egp_per_kwh, co2_kg_per_kwh: cfg.co2_kg_per_kwh },
        totals: sumSv(cells), daily: days.map((day) => ({ day, ...sumSv(cells.filter((c) => c.day === day)) })),
        by_room: group((c) => c.R.def.id, (c) => c.R.def.name), by_building: group((c) => c.R.def.building, (c) => c.R.def.building),
        prototype: { kwh_saved: pk, light_hours_saved: lh, fan_hours_saved: fh },
      };
    },
    async heatmap(roomId) {
      await sleep(); const acc = new Map();
      for (const R of rooms) {
        if (roomId && R.def.id !== roomId) continue;
        for (const p of R.hist) { const lp = localParts(p.ts, cfg.timezone); const k = `${lp.isodow}|${lp.hour}`; const a = acc.get(k) ?? [0, 0]; a[0] += p.occupied; a[1]++; acc.set(k, a); }
      }
      return { cells: [...acc.entries()].map(([k, [o, n]]) => { const [isodow, hour] = k.split('|').map(Number); return { isodow, hour, occupancy_pct: Math.round((o / n) * 1000) / 10 }; }) };
    },
    async utilization() {
      await sleep(); const h0 = 8, h1 = 18;
      const list = rooms.map((R) => {
        let o = 0, n = 0;
        for (const p of R.hist) { const lp = localParts(p.ts, cfg.timezone); if (cfg.baseline_days.includes(lp.isodow) && lp.hour >= h0 && lp.hour < h1) { o += p.occupied; n++; } }
        const pct = n ? Math.round((o / n) * 1000) / 10 : null;
        return { room_id: R.def.id, name: R.def.name, building: R.def.building, occupancy_pct: pct, underused: pct !== null && pct < 30 };
      }).sort((a, b) => a.occupancy_pct - b.occupancy_pct);
      return { rooms: list };
    },
    async alerts(status) { await sleep(); return { alerts: alerts.filter((a) => !status || a.status === status).map((a) => ({ ...a })) }; },
    async resolveAlert(id) { await sleep(); const a = alerts.find((x) => x.id === id); if (a) Object.assign(a, { status: 'resolved', resolved_at: iso(simMs), resolved_by: 'user:demo' }); return { alert: a }; },
    async settings() { await sleep(); return clone(cfg); },
    async saveSettings(patch) { await sleep(); Object.assign(cfg, clone(patch)); return clone(cfg); },
    async publicStats() {
      const e = await api.energy('month');
      return { kwh_saved: Math.round(e.totals.kwh_saved * 10) / 10, egp_saved: Math.round(e.totals.egp_saved), co2_kg: Math.round(e.totals.co2_kg * 10) / 10, saving_pct: Math.round(e.totals.pct * 10) / 10, rooms: rooms.length, real_rooms: 0 };
    },
    async importSchedule() { throw Object.assign(new Error('live_only'), { status: 400 }); },
    async rotateKey() { throw Object.assign(new Error('live_only'), { status: 400 }); },
  };

  return {
    api, tick,
    clock: () => simMs, getSpeed: () => speed, setSpeed: (v) => { speed = v; }, isPaused: () => paused, setPaused: (v) => { paused = v; },
    getManual: (id) => ({ ...byId.get(id).manual }), setManual: (id, patch) => { Object.assign(byId.get(id).manual, patch); },
    isOffline: (id) => byId.get(id).offline, setOffline: (id, v) => { byId.get(id).offline = v; },
    roomIds: () => rooms.map((r) => r.def.id),
  };
}
