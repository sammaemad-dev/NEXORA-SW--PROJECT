import { useEffect, useState } from 'react';
import { NavLink, Outlet, Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Zap, SlidersHorizontal, Bell, BarChart3, Trophy, Calculator, Settings, Menu, X, Languages, LogOut, Play, Pause, DoorOpen, Radio, FlaskConical, Search, Moon, Sun, ChevronDown, TrendingUp } from 'lucide-react';
import { useData, useQuery } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { num } from '../lib/format.js';
import { Badge, Segmented, cx } from './ui.jsx';
import { Logo } from './art.jsx';

const NAV = [
  { to: '/app', end: true, label: 'Overview', icon: LayoutDashboard, roles: ['admin', 'technician'] },
  { to: '/app/free', label: 'Free rooms', icon: DoorOpen, roles: ['student'] },
  { to: '/app/energy', label: 'Energy & savings', icon: Zap, roles: ['admin'] },
  { to: '/app/control', label: 'Control panel', icon: SlidersHorizontal, roles: ['admin', 'technician'] },
  { to: '/app/alerts', label: 'Alerts', icon: Bell, roles: ['admin', 'technician'], badge: true },
  { to: '/app/analytics', label: 'Analytics', icon: BarChart3, roles: ['admin'] },
  { to: '/app/leaderboard', label: 'Green leaderboard', icon: Trophy, roles: ['admin', 'technician', 'student'] },
  { to: '/app/roi', label: 'ROI & report', icon: Calculator, roles: ['admin'] },
  { to: '/app/settings', label: 'Settings', icon: Settings, roles: ['admin'] },
];

export const homeFor = (role) => (role === 'student' ? '/app/free' : '/app');


/** Room / device search in the header. Click a result to open that room. */
function SearchBox() {
  const { api, user } = useData();
  const { t } = useT();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState(false);
  const canSearch = user && ['admin', 'technician'].includes(user.role);
  const rooms = useQuery(() => api.rooms(), [], { interval: 15000, enabled: !!canSearch });
  const term = q.trim().toLowerCase();
  const hits = term ? (rooms.data ?? []).filter((r) => `${r.name} ${r.building} ${r.id}`.toLowerCase().includes(term)).slice(0, 6) : [];
  const go = (id) => { setQ(''); nav(`/app/rooms/${id}`); };
  return (
    <div className="relative hidden w-full max-w-md sm:block">
      <Search size={17} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-slate-400" />
      <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
        onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) go(hits[0].id); }}
        disabled={!canSearch} placeholder={t('Search for rooms, devices...')} aria-label="search"
        className="w-full rounded-full border border-white/70 bg-white py-2.5 ps-11 pe-4 text-sm text-slate-700 shadow-card outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-teal-200 disabled:opacity-60" />
      {focus && term && (
        <ul className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-pop">
          {hits.length === 0 ? <li className="px-4 py-3 text-sm text-slate-500">{t('No rooms match the filter')}</li> : hits.map((r) => (
            <li key={r.id}><button onMouseDown={() => go(r.id)} className="flex w-full items-center justify-between px-4 py-2.5 text-start text-sm hover:bg-slate-50">
              <span className="font-medium text-navy-900">{r.name}</span><span className="text-xs text-slate-500">{r.building.replace('Faculty of ', '')}</span>
            </button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Mini savings card pinned to the bottom of the sidebar (admin only: needs the energy API). */
function SideSavings() {
  const { api, user } = useData();
  const { t } = useT();
  const enabled = user?.role === 'admin';
  const q = useQuery(() => api.energy('week'), [], { interval: 15000, enabled });
  if (!enabled || !q.data) return null;
  const daily = q.data.daily;
  const max = Math.max(...daily.map((d) => d.kwh_saved), 0.001);
  return (
    <div className="mx-3 mb-3 rounded-2xl border border-white/10 bg-white/5 p-3.5">
      <p className="text-[11px] text-navy-200">{t('Energy Savings')}</p>
      <div className="mt-1 flex items-end justify-between">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-teal-400/20 text-teal-300"><Zap size={16} /></span>
          <span className="text-2xl font-bold text-white tabular-nums">{num(q.data.totals.pct, 0)}%</span>
          <TrendingUp size={14} className="text-teal-300" />
        </div>
        <div className="flex h-9 items-end gap-1" aria-hidden="true">
          {daily.map((d) => <span key={d.day} className="w-1.5 rounded-sm bg-teal-400" style={{ height: `${Math.max(12, (d.kwh_saved / max) * 100)}%` }} />)}
        </div>
      </div>
      <p className="mt-1 text-[10px] text-navy-300">{t('vs. no automation')}</p>
    </div>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(() => { try { return localStorage.getItem('nexora.theme') === 'dark'; } catch { return false; } });
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try { localStorage.setItem('nexora.theme', dark ? 'dark' : 'light'); } catch { /* ignore */ }
    return () => document.documentElement.classList.remove('dark');
  }, [dark]);
  return (
    <button onClick={() => setDark(!dark)} aria-label="toggle dark mode" aria-pressed={dark}
      className={cx('flex h-10 w-[68px] shrink-0 items-center rounded-full border border-white/70 bg-white px-1 shadow-card transition', dark ? 'justify-end' : 'justify-start')}>
      <span className="grid h-8 w-8 place-items-center rounded-full bg-brand text-white">{dark ? <Moon size={15} /> : <Sun size={15} />}</span>
    </button>
  );
}

function DemoControls() {
  const { engine, tz } = useData();
  const [, setTick] = useState(0);
  useEffect(() => { const id = setInterval(() => setTick((n) => n + 1), 1000); return () => clearInterval(id); }, []);
  const clock = new Date(engine.clock()).toLocaleString('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="hidden items-center gap-2 md:flex">
      <span className="rounded-full bg-white px-3 py-2 font-mono text-xs text-navy-700 shadow-card" title="Simulated campus time">{clock}</span>
      <button onClick={() => { engine.setPaused(!engine.isPaused()); setTick((n) => n + 1); }} className="grid h-9 w-9 place-items-center rounded-full bg-white text-slate-600 shadow-card hover:bg-slate-50" aria-label="play/pause">
        {engine.isPaused() ? <Play size={13} /> : <Pause size={13} />}
      </button>
      <Segmented small value={engine.getSpeed()} onChange={(v) => { engine.setSpeed(v); setTick((n) => n + 1); }}
        options={[{ value: 1, label: '1x' }, { value: 60, label: '60x' }, { value: 300, label: '300x' }]} />
    </div>
  );
}

export default function Layout() {
  const { user, logout, mode, api } = useData();
  const { t, lang, setLang } = useT();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const canSeeAlerts = user && ['admin', 'technician'].includes(user.role);
  const alerts = useQuery(() => api.alerts('open'), [user?.role], { interval: 5000, enabled: !!canSeeAlerts });
  if (!user) return <Navigate to="/login" replace />;
  const items = NAV.filter((n) => n.roles.includes(user.role));
  const openCount = alerts.data?.alerts?.length ?? 0;

  return (
    <div className="flex min-h-screen">
      {open && <div className="fixed inset-0 z-30 bg-navy-950/50 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={cx('print:hidden fixed inset-y-0 start-0 z-40 flex w-64 flex-col bg-side text-navy-100 transition-transform lg:sticky lg:top-0 lg:h-screen',
        open ? 'translate-x-0' : 'max-lg:ltr:-translate-x-full max-lg:rtl:translate-x-full')}>
        <div className="flex items-center justify-between px-5 pb-4 pt-6">
          <Link to="/" className="flex items-center gap-3">
            <Logo size={44} />
            <span><span className="block text-lg font-extrabold leading-none tracking-wide text-white">NEXORA</span><span className="text-xs text-navy-200">Smart Campus</span></span>
          </Link>
          <button className="lg:hidden" onClick={() => setOpen(false)} aria-label="close menu"><X size={18} /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pt-2">
          {items.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}
              className={({ isActive }) => cx('flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition',
                isActive ? 'bg-gradient-to-r from-teal-700 to-teal-800 text-white shadow-lg shadow-black/20 ring-1 ring-white/10' : 'text-navy-100/80 hover:bg-white/5 hover:text-white')}>
              <n.icon size={18} /> <span className="flex-1">{t(n.label)}</span>
              {n.badge && openCount > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">{openCount}</span>}
            </NavLink>
          ))}
        </nav>
        <SideSavings />
        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-3 rounded-2xl p-2">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal-600 text-sm font-bold uppercase text-white ring-2 ring-white/20">{(user.name ?? '?').slice(0, 1)}</span>
            <div className="min-w-0 flex-1 text-xs">
              <p className="truncate text-sm font-semibold text-white">{user.name}</p>
              <p className="capitalize text-navy-300">{t(user.role)}</p>
            </div>
            <ChevronDown size={16} className="text-navy-300" />
          </div>
          <button onClick={logout} className="mt-1 inline-flex items-center gap-1.5 px-2 text-xs text-teal-300 hover:text-teal-200"><LogOut size={13} /> {t('Sign out')}</button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="print:hidden sticky top-0 z-20 flex items-center gap-3 px-4 py-4 sm:px-6">
          <button className="grid h-10 w-10 place-items-center rounded-full bg-white shadow-card lg:hidden" onClick={() => setOpen(true)} aria-label="open menu"><Menu size={18} /></button>
          <SearchBox />
          <div className="flex-1" />
          {mode === 'demo'
            ? <Badge tone="amber" className="hidden sm:inline-flex"><FlaskConical size={11} /> {t('DEMO: simulated data')}</Badge>
            : <Badge tone="green"><Radio size={11} /> {t('LIVE')}</Badge>}
          {mode === 'demo' && <DemoControls />}
          <button onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/70 bg-white px-3.5 text-xs font-medium text-slate-600 shadow-card hover:bg-slate-50">
            <Languages size={14} /> {lang === 'ar' ? 'English' : 'عربي'}
          </button>
          {canSeeAlerts && (
            <Link to="/app/alerts" aria-label="alerts" className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/70 bg-white text-slate-600 shadow-card hover:bg-slate-50">
              <Bell size={18} />
              {openCount > 0 && <span className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{openCount}</span>}
            </Link>
          )}
          <ThemeToggle />
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-6 sm:px-6"><Outlet /></main>
        <footer className="print:hidden px-6 pb-6 text-center text-[11px] text-slate-400">
          {t('Savings are computed from measured device on-time. Simulated rooms are labelled; only physical rooms are real measurements.')}
        </footer>
      </div>
    </div>
  );
}

/** Route guard by role. */
export function RoleGate({ allow, children }) {
  const { user } = useData();
  if (!user) return <Navigate to="/login" replace />;
  if (!allow.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return children;
}