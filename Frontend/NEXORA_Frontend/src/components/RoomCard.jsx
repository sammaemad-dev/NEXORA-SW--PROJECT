import { Link } from 'react-router-dom';
import { Thermometer, Sun, Users, Lightbulb, Fan, DoorOpen, DoorClosed, GraduationCap, Leaf } from 'lucide-react';
import { useT } from '../lib/i18n.jsx';
import { num } from '../lib/format.js';
import { Badge, cx } from './ui.jsx';

export const STATUS = {
  active: { tone: 'green', label: 'In use', ring: 'border-emerald-200 bg-emerald-50/60' },
  empty: { tone: 'gray', label: 'Empty', ring: 'border-slate-200 bg-white' },
  alert: { tone: 'red', label: 'Alert', ring: 'border-rose-300 bg-rose-50/50' },
  offline: { tone: 'amber', label: 'Offline', ring: 'border-amber-200 bg-amber-50/40' },
};

export function Chip({ on, icon: Icon, label }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium', on ? 'bg-teal-50 text-teal-700' : 'bg-slate-100 text-slate-400')}>
      <Icon size={12} /> {label}
    </span>
  );
}

export default function RoomCard({ room, compact }) {
  const { t } = useT();
  const s = room.state;
  const st = STATUS[room.status];
  const manual = Object.values(room.modes).some((m) => m !== 'auto');
  return (
    <Link to={`/app/rooms/${room.id}`} className={cx('block rounded-3xl border p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-md', st.ring)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-navy-900">{room.name}</h3>
          <p className="truncate text-[11px] text-slate-500">{room.building}</p>
        </div>
        <Badge tone={st.tone}>{t(st.label)}</Badge>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1"><Thermometer size={13} className="text-rose-400" />{num(s.temp, 1)}°</span>
        <span className="inline-flex items-center gap-1"><Sun size={13} className="text-amber-400" />{s.lux ?? '-'} lx</span>
        <span className="inline-flex items-center gap-1"><Users size={13} className={s.occupied ? 'text-emerald-500' : 'text-slate-300'} />{s.occupied ? t('Yes') : t('No')}</span>
      </div>
      {!compact && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <Chip on={s.light_on} icon={Lightbulb} label={t('Light')} />
            <Chip on={s.fan_on} icon={Fan} label={t('Fan')} />
            <Chip on={s.door_open} icon={s.door_open ? DoorOpen : DoorClosed} label={t('Door')} />
            {manual && <Badge tone="amber">{t('Manual')}</Badge>}
            {room.is_simulated && <Badge tone="gray">{t('Simulated')}</Badge>}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1 truncate">
              <GraduationCap size={12} /> {room.lecture ? `${room.lecture.course} · ${room.lecture.start_time}-${room.lecture.end_time}` : t('No lecture now')}
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-teal-700"><Leaf size={12} /> {num(room.today.egp_saved, 1)} EGP</span>
          </div>
        </>
      )}
    </Link>
  );
}
