import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Thermometer, Lightbulb, WifiOff, CircleCheck, TriangleAlert } from 'lucide-react';
import { useData, useQuery } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { ago } from '../lib/format.js';
import { Badge, btnCls, Card, Empty, ErrorBox, PageHeader, Segmented, Spinner } from '../components/ui.jsx';

const ICON = { temp_high: Thermometer, idle_waste: Lightbulb, device_offline: WifiOff, sensor_stuck: TriangleAlert };
const SEV = { critical: 'red', warning: 'amber', info: 'navy' };

export default function Alerts() {
  const { api, now } = useData();
  const { t } = useT();
  const [status, setStatus] = useState('open');
  const q = useQuery(() => api.alerts(status), [status], { interval: 3000 });
  const list = q.data?.alerts ?? [];
  const resolve = async (id) => { await api.resolveAlert(id); q.reload(); };
  const TYPE = { temp_high: t('High temperature'), idle_waste: t('Devices on in an empty room'), device_offline: t('Device offline'), sensor_stuck: t('Sensor stuck') };

  return (
    <>
      <PageHeader title={t('Alerts')} subtitle={t('Raised and cleared automatically by the cloud automation engine.')}
        actions={<Segmented value={status} onChange={setStatus} options={[{ value: 'open', label: t('Open') }, { value: 'resolved', label: t('Resolved') }]} />} />
      <ErrorBox error={q.error} />
      <Card pad={false}>
        {q.loading ? <Spinner /> : list.length === 0 ? <Empty icon={CircleCheck} title={status === 'open' ? t('All clear. No open alerts.') : t('No resolved alerts yet.')} /> : (
          <ul className="divide-y divide-slate-100">
            {list.map((a) => {
              const Icon = ICON[a.type] ?? TriangleAlert;
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600"><Icon size={16} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-navy-900">{TYPE[a.type] ?? a.type} <Badge tone={SEV[a.severity]}>{t(a.severity)}</Badge></p>
                    <p className="truncate text-xs text-slate-500"><Link className="font-medium text-navy-700 hover:underline" to={`/app/rooms/${a.room_id}`}>{a.room_name}</Link> · {a.message} · {ago(a.created_at, now(), t)}</p>
                  </div>
                  {a.status === 'open'
                    ? <button className={btnCls.ghost} onClick={() => resolve(a.id)}>{t('Mark resolved')}</button>
                    : <span className="text-xs text-slate-400">{t('by')} {String(a.resolved_by ?? '').replace('user:', '')}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
