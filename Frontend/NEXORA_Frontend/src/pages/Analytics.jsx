import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lightbulb, GraduationCap } from 'lucide-react';
import { useData, useQuery } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { num } from '../lib/format.js';
import { Badge, Card, ErrorBox, PageHeader, Spinner, inputCls } from '../components/ui.jsx';

const DAYS = [[7, 'Sun'], [1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat']];
const HOURS = Array.from({ length: 14 }, (_, i) => i + 7); // 07:00 - 20:00

export default function Analytics() {
  const { api } = useData();
  const { t } = useT();
  const [roomId, setRoomId] = useState('');
  const rooms = useQuery(() => api.rooms(), [], { interval: 4000 });
  const heat = useQuery(() => api.heatmap(roomId || undefined), [roomId], { interval: 15000 });
  const util = useQuery(() => api.utilization(), [], { interval: 15000 });

  const cell = new Map((heat.data?.cells ?? []).map((c) => [`${c.isodow}|${c.hour}`, c.occupancy_pct]));
  const under = (util.data?.rooms ?? []).filter((r) => r.underused);
  const lectureNow = (rooms.data ?? []).filter((r) => r.lecture);

  return (
    <>
      <PageHeader title={t('Analytics')} subtitle={t('Where and when the campus is really used.')}
        actions={<select className={`${inputCls} w-56`} value={roomId} onChange={(e) => setRoomId(e.target.value)} aria-label="room">
          <option value="">{t('All rooms (campus average)')}</option>
          {(rooms.data ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>} />
      <ErrorBox error={heat.error} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" title={t('Occupancy heatmap')} subtitle={t('% of time occupied, by weekday and hour (last 14-28 days)')}>
          {heat.loading && !heat.data ? <Spinner /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-separate border-spacing-1 text-center text-[10px]" dir="ltr">
                <thead><tr><th />{DAYS.map(([, d]) => <th key={d} className="pb-1 font-medium text-slate-500">{t(d)}</th>)}</tr></thead>
                <tbody>
                  {HOURS.map((h) => (
                    <tr key={h}>
                      <td className="pe-2 text-end font-mono text-slate-400">{String(h).padStart(2, '0')}:00</td>
                      {DAYS.map(([iso]) => {
                        const v = cell.get(`${iso}|${h}`);
                        return <td key={iso} title={v === undefined ? '-' : `${v}%`} className="h-6 rounded text-[10px] font-medium"
                          style={{ background: v === undefined ? '#f1f5f9' : `rgba(14,154,167,${0.08 + (v / 100) * 0.92})`, color: v > 55 ? '#fff' : '#334155' }}>{v === undefined ? '' : Math.round(v)}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title={t('Schedule integration')} subtitle={t('Rooms with a lecture right now')}>
          {lectureNow.length === 0 ? <p className="py-4 text-sm text-slate-400">{t('No lectures running.')}</p> : (
            <ul className="space-y-2">
              {lectureNow.map((r) => (
                <li key={r.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <GraduationCap size={14} className="text-teal-600" />
                  <Link to={`/app/rooms/${r.id}`} className="flex-1 truncate font-medium text-navy-800 hover:underline">{r.name}</Link>
                  <span className="text-slate-500">{r.lecture.course}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] text-slate-400">{t('The cloud starts pre-cooling 10 minutes before a lecture when the room is hot.')}</p>
        </Card>
      </div>

      <Card className="mt-5" title={t('Room utilisation (working hours)')} subtitle={t('Under 30% = candidate for consolidation or HVAC schedule changes')}>
        {util.loading && !util.data ? <Spinner /> : (
          <>
            {under.length > 0 && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                <Lightbulb size={16} className="mt-0.5 shrink-0" />
                <p>{t('Recommendation')}: {under.map((r) => `${r.name} (${num(r.occupancy_pct, 0)}%)`).join(', ')} — {t('these rooms are rarely used; consider consolidating classes or cooling them only on demand.')}</p>
              </div>
            )}
            <ul className="space-y-2">
              {(util.data?.rooms ?? []).map((r) => (
                <li key={r.room_id} className="flex items-center gap-3 text-sm">
                  <span className="w-44 shrink-0 truncate text-slate-700">{r.name}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${r.underused ? 'bg-amber-400' : 'bg-teal-500'}`} style={{ width: `${r.occupancy_pct ?? 0}%` }} /></div>
                  <span className="w-12 text-end font-mono text-xs text-slate-600">{num(r.occupancy_pct, 0)}%</span>
                  {r.underused && <Badge tone="amber">{t('Under-used')}</Badge>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </>
  );
}
