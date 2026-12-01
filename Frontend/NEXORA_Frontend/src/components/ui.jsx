import { Loader2, TriangleAlert, Inbox } from 'lucide-react';
import { useT } from '../lib/i18n.jsx';

export const cx = (...a) => a.filter(Boolean).join(' ');

const TONES = {
  navy: 'bg-navy-50 text-navy-700 ring-navy-100',
  teal: 'bg-teal-50 text-teal-700 ring-teal-100',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  amber: 'bg-amber-50 text-amber-700 ring-amber-100',
  red: 'bg-rose-50 text-rose-700 ring-rose-100',
  gray: 'bg-slate-100 text-slate-600 ring-slate-200',
};

export function Card({ id, title, subtitle, action, children, className, pad = true }) {
  return (
    <section id={id} className={cx('rounded-3xl border border-white/70 bg-white shadow-card', className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 px-5 pt-4">
          <div>
            {title && <h3 className="text-sm font-semibold text-navy-900">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={pad ? 'p-5' : ''}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, unit, icon: Icon, tone = 'navy', sub }) {
  return (
    <div className="rounded-3xl border border-white/70 bg-white p-4 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium tracking-wide text-slate-500">{label}</span>
        {Icon && <span className={cx('grid h-10 w-10 place-items-center rounded-2xl ring-1', TONES[tone])}><Icon size={18} /></span>}
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="text-2xl font-bold text-navy-900 tabular-nums">{value}</span>
        {unit && <span className="text-sm text-slate-500">{unit}</span>}
      </div>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export function Badge({ tone = 'gray', children, className }) {
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1', TONES[tone], className)}>{children}</span>;
}

export function Segmented({ options, value, onChange, small }) {
  return (
    <div className="inline-flex rounded-xl bg-slate-100 p-0.5" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={cx('rounded-[10px] font-medium transition disabled:opacity-40', small ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-xs',
            value === o.value ? 'bg-brand text-white shadow-sm' : 'text-slate-500 hover:text-navy-700')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, disabled, label }) {
  return (
    <label className={cx('inline-flex items-center gap-2', disabled ? 'opacity-50' : 'cursor-pointer')}>
      <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
        className={cx('relative h-5 w-9 rounded-full transition', checked ? 'bg-teal-600' : 'bg-slate-300')}>
        <span className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', checked ? 'start-[18px]' : 'start-0.5')} />
      </button>
      {label && <span className="text-sm text-slate-700">{label}</span>}
    </label>
  );
}

export const Spinner = () => <div className="grid place-items-center py-10 text-slate-400"><Loader2 className="animate-spin" size={22} /></div>;

export function Empty({ title, text, icon: Icon = Inbox }) {
  return (
    <div className="grid place-items-center gap-1 py-10 text-center text-slate-500">
      <Icon size={26} className="text-slate-300" />
      <p className="text-sm font-medium text-slate-600">{title}</p>
      {text && <p className="max-w-sm text-xs">{text}</p>}
    </div>
  );
}

export function ErrorBox({ error }) {
  const { t } = useT();
  if (!error) return null;
  const msg = error.code === 'network_error' ? t('Cannot reach the API. Is the backend running?') : error.message;
  return (
    <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
      <TriangleAlert size={16} /> {msg}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>}
    </label>
  );
}

export const inputCls = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50';
export const btnCls = {
  primary: 'inline-flex items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy-700 disabled:opacity-50',
  teal: 'inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50',
  ghost: 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50',
};

/** Translate a decision reason code. */
export function useReason() {
  const { t } = useT();
  const M = {
    occupied_dark: 'Occupied and dark', daylight_sufficient: 'Daylight is enough', vacant: 'Room is empty',
    temp_high: 'Temperature is high', temp_ok: 'Temperature is comfortable', manual: 'Manual control', motion: 'Motion detected',
    pre_cooling: 'Pre-cooling before the lecture', pre_cooling_done: 'Pre-cooling finished', override_expired: 'Manual override expired',
  };
  return (code) => t(M[code] ?? code);
}
