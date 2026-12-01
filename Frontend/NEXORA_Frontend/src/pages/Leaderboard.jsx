import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Medal, Trophy } from 'lucide-react';
import { useData, useQuery } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { num } from '../lib/format.js';
import { Card, ErrorBox, PageHeader, Segmented, Spinner, cx } from '../components/ui.jsx';

const MEDAL = ['text-amber-500', 'text-slate-400', 'text-orange-600'];

function Board({ rows, linkBase }) {
  const { t } = useT();
  const max = Math.max(1, ...rows.map((r) => r.pct));
  return (
    <ol className="space-y-2.5">
      {rows.map((r, i) => (
        <li key={r.id} className="flex items-center gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center">{i < 3 ? <Medal className={MEDAL[i]} size={22} /> : <span className="text-sm font-bold text-slate-400">{i + 1}</span>}</span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              {linkBase ? <Link to={`${linkBase}${r.id}`} className="truncate text-sm font-medium text-navy-800 hover:underline">{r.name}</Link> : <span className="truncate text-sm font-medium text-navy-800">{r.name.replace('Faculty of ', '')}</span>}
              <span className="shrink-0 text-xs text-slate-500">{num(r.kwh_saved, 1)} kWh · {num(r.egp_saved, 0)} EGP</span>
            </div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className={cx('h-full rounded-full', i === 0 ? 'bg-teal-500' : 'bg-navy-400')} style={{ width: `${(r.pct / max) * 100}%` }} /></div>
          </div>
          <span className="w-14 text-end text-sm font-bold text-navy-900">{num(r.pct, 0)}%</span>
        </li>
      ))}
      {rows.length === 0 && <p className="py-4 text-center text-sm text-slate-400">{t('No data yet.')}</p>}
    </ol>
  );
}

export default function Leaderboard() {
  const { api } = useData();
  const { t } = useT();
  const [range, setRange] = useState('month');
  const q = useQuery(() => api.energy(range), [range], { interval: 8000 });
  const d = q.data;
  if (q.loading && !d) return <Spinner />;
  if (!d) return <ErrorBox error={q.error} />;
  const sort = (a) => [...a].sort((x, y) => y.pct - x.pct);

  return (
    <>
      <PageHeader title={t('Green leaderboard')} subtitle={t('Ranked by the share of energy saved versus running everything all day.')}
        actions={<Segmented value={range} onChange={setRange} options={[{ value: 'week', label: t('7 days') }, { value: 'month', label: t('30 days') }]} />} />
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-2" title={t('Faculties')} action={<Trophy size={16} className="text-amber-500" />}><Board rows={sort(d.by_building)} /></Card>
        <Card className="lg:col-span-3" title={t('Rooms')}><Board rows={sort(d.by_room).slice(0, 12)} linkBase="/app/rooms/" /></Card>
      </div>
    </>
  );
}
