import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DoorClosed, DoorOpen, Fan, Lightbulb, Bell, ArrowRight, ArrowUpRight, Zap, DoorOpen as RoomsIcon, History, Thermometer, Droplets, Wallet, Leaf, Sprout } from 'lucide-react';
import { Area, ComposedChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useData, useQuery } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { ago, dayShort, num } from '../lib/format.js';
import { Badge, Card, Empty, ErrorBox, Segmented, Spinner, Toggle, cx, useReason } from '../components/ui.jsx';
import { BuildingArt, ClassroomArt } from '../components/art.jsx';
import RoomCard from '../components/RoomCard.jsx';

const SOFT = { green: 'bg-teal-50 text-teal-600', red: 'bg-rose-50 text-rose-500', blue: 'bg-sky-50 text-sky-600', amber: 'bg-amber-50 text-amber-600' };

/** Big KPI tile: round icon, label, value, small trend line and an arrow link (like the design mockup). */
function Kpi({ icon: Icon, tone = 'green', label, value, unit, note, noteTone = 'up', to, onClick }) {
  const arrow = (
    <span className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-500 transition group-hover:bg-teal-600 group-hover:text-white"><ArrowRight size={15} className="rtl:rotate-180" /></span>
  );
  const body = (
    <>
      <span className={cx('grid h-14 w-14 shrink-0 place-items-center rounded-full', SOFT[tone])}><Icon size={26} /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-600">{label}</p>
        <p className="mt-0.5 flex items-baseline gap-1.5"><span className="text-3xl font-bold tabular-nums text-navy-900">{value}</span>{unit && <span className="text-sm font-semibold text-slate-500">{unit}</span>}</p>
        {note && <p className={cx('mt-1 truncate text-xs', noteTone === 'down' ? 'text-rose-500' : 'text-teal-600')}>{note}</p>}
      </div>
      {arrow}
    </>
  );
  const cls = 'group flex items-center gap-3 rounded-3xl border border-white/70 bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-pop';
  return to ? <Link to={to} className={cls}>{body}</Link> : <button type="button" onClick={onClick} className={cx(cls, 'w-full text-start')}>{body}</button>;
}

function Hero({ name }) {
  const { t, dir } = useT();
  const to = dir === 'rtl' ? 'right' : 'left';
  const go = () => document.getElementById('rooms')?.scrollIntoView({ behavior: 'smooth' });
  return (
    <section className="glass relative overflow-hidden rounded-3xl border border-white/70 shadow-card">
      <div className="pointer-events-none absolute inset-y-0 end-0 w-full sm:w-3/5" style={{ WebkitMaskImage: `linear-gradient(to ${to}, #000 55%, transparent)`, maskImage: `linear-gradient(to ${to}, #000 55%, transparent)` }}>
        <BuildingArt className={cx('h-full w-full', dir === 'rtl' && '-scale-x-100')} />
      </div>
      <div className="relative px-6 py-8 sm:px-9 sm:py-10">
        <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">{t('Campus overview')}</p>
        <h1 className="mt-2 text-3xl font-extrabold text-navy-900 sm:text-4xl">{t('Welcome back, {name}!', { name })} <span aria-hidden="true">👋</span></h1>
        <p className="mt-2 text-lg font-medium text-navy-800">{t('Smarter Campus.')} <span className="text-teal-600">{t('A Greener')}</span> {t('Tomorrow.')}</p>
        <p className="mt-1 max-w-md text-sm text-slate-500">{t('Live status of every room, updated continuously.')}</p>
        <button onClick={go} className="mt-6 inline-flex items-center gap-2 rounded-full bg-navy-900 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-900/25 transition hover:bg-navy-700">
          {t('Explore Dashboard')} <ArrowRight size={15} className="rtl:rotate-180" />
        </button>
      </div>
    </section>
  );
}

function ConsumptionChart() {
  const { api } = useData();
  const { t } = useT();
  const [range, setRange] = useState('week');
  const q = useQuery(() => api.energy(range), [range], { interval: 8000 });
  const data = (q.data?.daily ?? []).map((d) => ({ label: dayShort(d.day), actual: +d.kwh_actual.toFixed(2), baseline: +d.kwh_baseline.toFixed(2) }));
  const tab = (v, label) => (
    <button key={v} onClick={() => setRange(v)} className={cx('rounded-full px-3 py-1 text-xs font-medium transition', range === v ? 'bg-white/20 text-white' : 'text-white/60 hover:text-white')}>{label}</button>
  );
  return (
    <section className="overflow-hidden rounded-3xl border border-white/70 bg-white shadow-card">
      <header className="flex flex-wrap items-center justify-between gap-2 bg-brand px-5 py-3.5 text-white">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Zap size={16} /> {t('Energy Consumption Overview')}</h3>
        <div className="flex gap-1">{tab('week', t('This Week'))}{tab('month', t('This Month'))}</div>
      </header>
      <div className="p-5">
        <div className="mb-2 flex items-center justify-center gap-5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-teal-600" />{t('With NEXORA')}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" />{t('Baseline (no automation)')}</span>
        </div>
        {q.loading && !q.data ? <Spinner /> : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 10, right: 12, left: -14, bottom: 0 }}>
                <defs><linearGradient id="ov-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#14966f" stopOpacity=".28" /><stop offset="100%" stopColor="#14966f" stopOpacity="0" /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2ece8" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={16} />
                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} unit="" />
                <Tooltip formatter={(v) => `${num(v, 1)} kWh`} contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 8px 24px rgba(10,53,45,.18)' }} />
                <Line type="monotone" dataKey="baseline" name={t('Baseline (no automation)')} stroke="#c3d3cd" strokeWidth={2} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
                <Area type="monotone" dataKey="actual" name={t('With NEXORA')} stroke="#0f6b55" strokeWidth={2.5} fill="url(#ov-fill)" dot={{ r: 3, fill: '#fff', stroke: '#0f6b55', strokeWidth: 2 }} activeDot={{ r: 5 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}

function RoomStatus({ room, rooms, onPick }) {
  const { t } = useT();
  if (!room) return <Card title={t('Room Status')}><Spinner /></Card>;
  const s = room.state;
  const online = room.status !== 'offline';
  return (
    <Card title={t('Room Status')} action={<Link to={`/app/rooms/${room.id}`} className="text-xs font-medium text-teal-700 hover:underline">{t('View all')} →</Link>}>
      <select value={room.id} onChange={(e) => onPick(e.target.value)} aria-label="room" className="mb-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600 outline-none focus:ring-2 focus:ring-teal-100">
        {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
      </select>
      <div className="overflow-hidden rounded-2xl"><ClassroomArt className="h-32 w-full" lightOn={s.light_on} /></div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <Link to={`/app/rooms/${room.id}`} className="flex min-w-0 items-center gap-2 text-sm font-semibold text-navy-900 hover:underline">
          <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', online ? 'bg-emerald-500' : 'bg-amber-500')} /><span className="truncate">{room.name}</span>
        </Link>
        <Badge tone={online ? 'green' : 'amber'}>{online ? t('Online') : t('Offline')}</Badge>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-sm text-slate-600">
        <span className="inline-flex items-center gap-1.5"><Thermometer size={15} className="text-rose-400" />{s.temp == null ? '-' : `${num(s.temp, 0)}°C`}</span>
        <span className="inline-flex items-center gap-1.5"><Droplets size={15} className="text-sky-400" />{s.humidity == null ? '-' : `${num(s.humidity, 0)}%`}</span>
        <span className="inline-flex items-center gap-1.5"><Lightbulb size={15} className={s.light_on ? 'text-amber-400' : 'text-slate-300'} />{s.light_on ? t('On') : t('Off')}</span>
      </div>
    </Card>
  );
}

function Activity({ roomId }) {
  const { api, now } = useData();
  const { t } = useT();
  const reason = useReason();
  const q = useQuery(() => api.room(roomId), [roomId], { interval: 3000, enabled: !!roomId });
  const list = (q.data?.decisions ?? []).slice(0, 4);
  const ICON = { light: Lightbulb, fan: Fan, door: DoorOpen };
  return (
    <Card title={t('Recent Activity')} action={<History size={16} className="text-slate-400" />}>
      {list.length === 0 ? <p className="py-8 text-center text-sm text-slate-400">{t('No decisions yet.')}</p> : (
        <ol className="relative space-y-4 ps-5 before:absolute before:inset-y-1 before:start-[5px] before:w-px before:bg-slate-200">
          {list.map((d, i) => {
            const Icon = ICON[d.device] ?? Zap;
            const on = d.action === 'on' || d.action === 'open';
            return (
              <li key={d.id} className="relative">
                <span className={cx('absolute -start-5 top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white', ['bg-teal-500', 'bg-sky-500', 'bg-amber-500', 'bg-violet-500'][i % 4])} />
                <p className="flex items-center gap-1.5 text-sm font-semibold text-navy-900"><Icon size={13} className={on ? 'text-teal-600' : 'text-slate-400'} />{t(d.device)} {t(d.action)}</p>
                <p className="text-xs text-slate-500">{reason(d.reason_code)}</p>
                <p className="text-[11px] text-slate-400">{ago(d.ts, now(), t)}</p>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

function QuickControl({ room, canControl, onChanged }) {
  const { api } = useData();
  const { t } = useT();
  const [busy, setBusy] = useState(null);
  if (!room) return null;
  const s = room.state;
  const set = async (device, on) => { setBusy(device); try { await api.setControl(room.id, device, on ? 'on' : 'off'); await onChanged(); } finally { setBusy(null); } };
  const items = [
    { device: 'light', label: t('Lights'), icon: Lightbulb, on: s.light_on, tone: 'text-amber-500 bg-amber-50' },
    { device: 'fan', label: t('Fans'), icon: Fan, on: s.fan_on, tone: 'text-sky-500 bg-sky-50' },
    { device: 'door', label: t('Door'), icon: s.door_open ? DoorOpen : DoorClosed, on: s.door_open, tone: 'text-teal-600 bg-teal-50' },
  ];
  return (
    <Card title={t('Device Control')} subtitle={room.name} action={<Link to="/app/control" className="rounded-full bg-navy-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-navy-700">{t('Quick Control')}</Link>}>
      <div className="grid grid-cols-3 gap-3">
        {items.map((d) => (
          <div key={d.device} className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
            <span className={cx('grid h-9 w-9 place-items-center rounded-xl', d.tone)}><d.icon size={18} /></span>
            <p className="mt-2 text-sm font-semibold text-navy-900">{d.label}</p>
            <p className="text-[11px] text-slate-500">{d.on ? t('Turn Off') : t('Turn On')}</p>
            <div className="mt-2"><Toggle checked={!!d.on} disabled={!canControl || busy === d.device || room.status === 'offline'} onChange={(v) => set(d.device, v)} /></div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Promo({ today, isAdmin }) {
  const { t } = useT();
  const tt = today.data?.totals;
  return (
    <section className="relative flex flex-col justify-between overflow-hidden rounded-3xl bg-side p-6 text-white shadow-card">
      <svg className="pointer-events-none absolute -end-4 bottom-0 h-full opacity-25" viewBox="0 0 200 160" fill="none" stroke="#58c9a8" strokeWidth="1.2" aria-hidden="true">
        <path d="M20 150V70l30-14v94M50 150V40l36-16v126M86 150V80l30-10v80M116 150V50l34-14v114M150 150V90l28-8v68M10 150h190" />
      </svg>
      <div className="relative">
        <p className="text-2xl font-extrabold tracking-wide">NEXORA</p>
        <p className="text-sm text-navy-100">{t('Smart Campus Management System')}</p>
        <p className="mt-1 text-xs text-navy-300">{t('Innovative Solutions for a Sustainable Campus')}</p>
      </div>
      <div className="relative mt-5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex gap-5 text-sm">
          <span><span className="flex items-center gap-1 text-xs text-navy-300"><Wallet size={12} />{t('Saved today')}</span><b className="text-lg tabular-nums">{num(tt?.egp_saved, 1)}</b> <span className="text-xs text-navy-200">EGP</span></span>
          <span><span className="flex items-center gap-1 text-xs text-navy-300"><Leaf size={12} />CO₂</span><b className="text-lg tabular-nums">{num(tt?.co2_kg, 1)}</b> <span className="text-xs text-navy-200">kg</span></span>
        </div>
        <Link to={isAdmin ? '/app/energy' : '/app/leaderboard'} className="inline-flex items-center gap-1.5 rounded-full border border-white/40 px-4 py-2 text-xs font-semibold hover:bg-white/10">{t('Learn More')} <ArrowUpRight size={13} className="rtl:-scale-x-100" /></Link>
      </div>
    </section>
  );
}

export default function Overview() {
  const { api, user } = useData();
  const { t } = useT();
  const rooms = useQuery(() => api.rooms(), [], { interval: 2000 });
  const today = useQuery(() => api.energy('today'), [], { interval: 4000 });
  const week = useQuery(() => api.energy('week'), [], { interval: 10000 });
  const [building, setBuilding] = useState('all');
  const [status, setStatus] = useState('all');
  const [picked, setPicked] = useState(null);

  const list = rooms.data ?? [];
  const buildings = [...new Set(list.map((r) => r.building))];
  const shown = list.filter((r) => (building === 'all' || r.building === building) && (status === 'all' || r.status === status));
  const occupied = list.filter((r) => r.state.occupied).length;
  const alerts = list.reduce((a, r) => a + r.open_alerts, 0);
  const focus = list.find((r) => r.id === picked) ?? list.find((r) => !r.is_simulated) ?? list[0];
  const canControl = ['admin', 'technician'].includes(user.role);
  const isAdmin = user.role === 'admin';
  const wt = week.data?.totals;
  const name = (user.name ?? '').split(' ').slice(-1)[0] || user.name;
  const scrollRooms = () => document.getElementById('rooms')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <>
      <Hero name={name} />
      <ErrorBox error={rooms.error} />

      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={RoomsIcon} tone="green" label={t('Total Rooms')} value={list.length} note={`${occupied} ${t('Rooms in use').toLowerCase()}`} onClick={scrollRooms} />
        <Kpi icon={Zap} tone="blue" label={t('Energy Consumption')} value={num(wt?.kwh_actual, 1)} unit="kWh" note={`${num(wt?.kwh_baseline, 1)} kWh ${t('vs. no automation')}`} to={isAdmin ? '/app/energy' : '/app/control'} />
        <Kpi icon={Sprout} tone="green" label={t('Energy Savings')} value={num(wt?.pct, 0)} unit="%" note={`${num(wt?.kwh_saved, 1)} kWh · ${t('7 days')}`} to={isAdmin ? '/app/energy' : '/app/leaderboard'} />
        <Kpi icon={Bell} tone="red" label={t('Active Alerts')} value={alerts} note={alerts ? t('Needs attention') : t('All clear. No open alerts.')} noteTone={alerts ? 'down' : 'up'} to="/app/alerts" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6"><ConsumptionChart /></div>
        <div className="lg:col-span-3"><RoomStatus room={focus} rooms={list} onPick={setPicked} /></div>
        <div className="lg:col-span-3"><Activity roomId={focus?.id} /></div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7"><QuickControl room={focus} canControl={canControl} onChanged={rooms.reload} /></div>
        <div className="lg:col-span-5"><Promo today={today} isAdmin={isAdmin} /></div>
      </div>

      <Card id="rooms" className="mt-5 scroll-mt-24" pad={false}>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-3">
          <Segmented value={building} onChange={setBuilding} options={[{ value: 'all', label: t('All buildings') }, ...buildings.map((b) => ({ value: b, label: b.replace('Faculty of ', '') }))]} />
          <Segmented value={status} onChange={setStatus} options={[{ value: 'all', label: t('All') }, { value: 'active', label: t('In use') }, { value: 'empty', label: t('Empty') }, { value: 'alert', label: t('Alert') }]} />
        </div>
        <div className="p-5">
          {rooms.loading ? <Spinner /> : shown.length === 0 ? <Empty title={t('No rooms match the filter')} /> : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{shown.map((r) => <RoomCard key={r.id} room={r} />)}</div>
          )}
        </div>
      </Card>
    </>
  );
}
