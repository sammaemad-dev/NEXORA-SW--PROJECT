import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Thermometer, Droplets, Sun, Users, Lightbulb, Fan, DoorOpen, DoorClosed, WifiOff, FlaskConical } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useData, useQuery } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { ago, dateTime, hhmm, num } from '../lib/format.js';
import { decide, DEFAULT_CFG } from '../shared/decide.js';
import { Badge, Card, ErrorBox, PageHeader, Segmented, Spinner, Stat, Toggle, cx, useReason } from '../components/ui.jsx';
import { STATUS } from '../components/RoomCard.jsx';

export function DeviceControl({ room, device, icon: Icon, label, on, canControl, onSet }) {
  const { t } = useT();
  const reason = useReason();
  const s = room.state;
  const { reasons } = decide({ occupied: s.occupied, lux: s.lux ?? 0, temp: s.temp ?? 0, modes: room.modes, prev: { light_on: s.light_on, fan_on: s.fan_on } }, DEFAULT_CFG);
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-navy-900">
          <span className={cx('grid h-8 w-8 place-items-center rounded-lg', on ? 'bg-teal-500 text-white' : 'bg-slate-100 text-slate-400')}><Icon size={16} /></span>
          {label}
        </span>
        <Badge tone={on ? 'teal' : 'gray'}>{on ? t(device === 'door' ? 'Open' : 'ON') : t(device === 'door' ? 'Closed' : 'OFF')}</Badge>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">{t('Why')}: <span className="font-medium text-slate-700">{reason(reasons[device])}</span></p>
      <div className="mt-2">
        <Segmented small value={room.modes[device]} onChange={(m) => onSet(device, m)}
          options={[{ value: 'auto', label: t('Auto'), disabled: !canControl }, { value: 'on', label: device === 'door' ? t('Open') : t('On'), disabled: !canControl }, { value: 'off', label: device === 'door' ? t('Closed') : t('Off'), disabled: !canControl }]} />
      </div>
    </div>
  );
}

function ManualInputs({ id }) {
  const { engine } = useData();
  const { t } = useT();
  const [m, setM] = useState(() => engine.getManual(id));
  const [off, setOff] = useState(() => engine.isOffline(id));
  const set = (patch) => { const next = { ...m, ...patch }; setM(next); engine.setManual(id, patch); };
  return (
    <Card title={t('Simulation inputs (demo only)')} subtitle={t('Type your own sensor numbers and watch the rules react. In live mode these come from the hardware.')}>
      <Toggle checked={m.on} onChange={(v) => set({ on: v })} label={t('Use my own numbers')} />
      <div className={cx('mt-4 grid gap-4 sm:grid-cols-3', !m.on && 'pointer-events-none opacity-40')}>
        <label className="text-xs text-slate-600">{t('Temperature')}: <b>{m.temp}°C</b>
          <input type="range" min="15" max="45" step="0.5" value={m.temp} onChange={(e) => set({ temp: Number(e.target.value) })} className="mt-1 w-full accent-teal-500" /></label>
        <label className="text-xs text-slate-600">{t('Light level')}: <b>{m.lux} lx</b>
          <input type="range" min="0" max="1000" step="10" value={m.lux} onChange={(e) => set({ lux: Number(e.target.value) })} className="mt-1 w-full accent-teal-500" /></label>
        <div className="text-xs text-slate-600">{t('Someone in the room')}<div className="mt-2"><Toggle checked={m.occupied} onChange={(v) => set({ occupied: v })} /></div></div>
      </div>
      <div className="mt-4 border-t border-slate-100 pt-3">
        <Toggle checked={off} onChange={(v) => { setOff(v); engine.setOffline(id, v); }} label={t('Simulate a device failure (triggers an alert)')} />
      </div>
    </Card>
  );
}

export default function RoomDetail() {
  const { id } = useParams();
  const { api, user, mode, now } = useData();
  const { t } = useT();
  const reason = useReason();
  const [range, setRange] = useState('1h');
  const room = useQuery(() => api.room(id), [id], { interval: 2000 });
  const tele = useQuery(() => api.telemetry(id, range), [id, range], { interval: 5000 });
  const canControl = ['admin', 'technician'].includes(user.role);
  const r = room.data?.room;
  const setMode = async (device, m) => { await api.setControl(id, device, m); room.reload(); };

  if (room.loading && !r) return <Spinner />;
  if (room.error && !r) return <ErrorBox error={room.error} />;
  const st = STATUS[r.status];
  const tickFmt = (v) => (range === '7d' ? dateTime(v).slice(0, 6) : hhmm(v));
  const pts = (tele.data?.points ?? []).map((p) => ({ ...p, temp: Number(p.temp), lux: Number(p.lux) }));
  const nowMs = now();
  const todaySlots = (room.data.schedule ?? []).slice(0, 12);

  return (
    <>
      <Link to="/app" className="mb-2 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-navy-700"><ArrowLeft size={13} className="rtl:rotate-180" /> {t('All rooms')}</Link>
      <PageHeader title={r.name} subtitle={`${r.building} · ${t('Floor')} ${r.floor} · ${r.capacity} ${t('seats')}`}
        actions={<div className="flex items-center gap-2">
          {r.is_simulated && <Badge tone="gray"><FlaskConical size={11} /> {t('Simulated')}</Badge>}
          {!r.online && <Badge tone="amber"><WifiOff size={11} /> {t('Offline')}</Badge>}
          <Badge tone={st.tone}>{t(st.label)}</Badge>
        </div>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('Temperature')} value={num(r.state.temp, 1)} unit="°C" icon={Thermometer} tone="red" />
        <Stat label={t('Humidity')} value={num(r.state.humidity, 0)} unit="%" icon={Droplets} tone="navy" />
        <Stat label={t('Light level')} value={r.state.lux ?? '-'} unit="lx" icon={Sun} tone="amber" />
        <Stat label={t('Occupancy')} value={r.state.occupied ? t('In use') : t('Empty')} icon={Users} tone={r.state.occupied ? 'green' : 'gray'}
          sub={`${t('since')} ${ago(r.state.occupancy_changed_at, nowMs, t)}`} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title={t('Devices')} subtitle={r.controlled_by && r.controlled_by !== 'system' ? `${t('Last change by')}: ${r.controlled_by.replace('user:', '')}` : t('All devices follow the automatic rules')} className="lg:col-span-1">
          <div className="space-y-3">
            <DeviceControl room={r} device="light" icon={Lightbulb} label={t('Light')} on={r.state.light_on} canControl={canControl} onSet={setMode} />
            <DeviceControl room={r} device="fan" icon={Fan} label={t('Fan')} on={r.state.fan_on} canControl={canControl} onSet={setMode} />
            <DeviceControl room={r} device="door" icon={r.state.door_open ? DoorOpen : DoorClosed} label={t('Door')} on={r.state.door_open} canControl={canControl} onSet={setMode} />
          </div>
          {!canControl && <p className="mt-3 text-[11px] text-slate-400">{t('Only admins and technicians can control devices.')}</p>}
        </Card>

        <Card className="lg:col-span-2" title={t('Sensor history')}
          action={<Segmented small value={range} onChange={setRange} options={[{ value: '1h', label: '1h' }, { value: '24h', label: '24h' }, { value: '7d', label: '7d' }]} />}>
          {pts.length < 2 ? <p className="py-10 text-center text-sm text-slate-400">{t('Collecting data...')}</p> : (
            <>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={pts} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="ts" tickFormatter={tickFmt} tick={{ fontSize: 11 }} minTickGap={40} />
                    <YAxis yAxisId="t" tick={{ fontSize: 11 }} domain={['dataMin - 2', 'dataMax + 2']} unit="°" />
                    <YAxis yAxisId="l" orientation="right" tick={{ fontSize: 11 }} />
                    <Tooltip labelFormatter={tickFmt} />
                    <Line yAxisId="t" type="monotone" dataKey="temp" name={t('Temperature')} stroke="#e11d48" dot={false} strokeWidth={2} isAnimationActive={false} />
                    <Line yAxisId="l" type="monotone" dataKey="lux" name={t('Light level')} stroke="#f59e0b" dot={false} strokeWidth={2} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 h-28">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={pts} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                    <XAxis dataKey="ts" tickFormatter={tickFmt} tick={{ fontSize: 11 }} minTickGap={40} />
                    <YAxis domain={[0, 1]} ticks={[0, 1]} tick={{ fontSize: 11 }} />
                    <Tooltip labelFormatter={tickFmt} />
                    <Area type="stepAfter" dataKey="occupied" name={t('Occupancy')} stroke="#10b981" fill="#10b98133" isAnimationActive={false} />
                    <Area type="stepAfter" dataKey="light_on" name={t('Light')} stroke="#14966f" fill="#14966f22" isAnimationActive={false} />
                    <Area type="stepAfter" dataKey="fan_on" name={t('Fan')} stroke="#0a352d" fill="#0a352d22" isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card title={t('Decision log')} subtitle={t('Why the system switched something on or off')}>
          {room.data.decisions.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">{t('No decisions yet.')}</p> : (
            <ul className="max-h-72 divide-y divide-slate-100 overflow-auto">
              {room.data.decisions.map((d) => (
                <li key={d.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="w-20 shrink-0 font-mono text-xs text-slate-400">{dateTime(d.ts).slice(-5)}</span>
                  <Badge tone={d.action === 'on' || d.action === 'open' ? 'teal' : 'gray'}>{t(d.device)} {t(d.action)}</Badge>
                  <span className="text-slate-600">{reason(d.reason_code)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={t('Lecture schedule')} subtitle={r.lecture ? `${t('Now')}: ${r.lecture.course}` : t('No lecture right now')}>
          {todaySlots.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">{t('No lectures scheduled.')}</p> : (
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              {todaySlots.map((s, i) => (
                <div key={i} className="rounded-lg bg-slate-50 px-2.5 py-2">
                  <p className="font-semibold text-navy-800">{['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][s.weekday]} {s.start_time}-{s.end_time}</p>
                  <p className="text-slate-500">{s.course}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {mode === 'demo' && <div className="mt-5"><ManualInputs id={id} /></div>}
    </>
  );
}
