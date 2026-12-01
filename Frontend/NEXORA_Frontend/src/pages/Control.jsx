import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { useData, useQuery } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { Badge, btnCls, Card, ErrorBox, PageHeader, Segmented, Spinner } from '../components/ui.jsx';

export default function Control() {
  const { api, user } = useData();
  const { t } = useT();
  const rooms = useQuery(() => api.rooms(), [], { interval: 2500 });
  const [building, setBuilding] = useState('all');
  const [busy, setBusy] = useState(false);
  const can = ['admin', 'technician'].includes(user.role);
  const list = (rooms.data ?? []).filter((r) => building === 'all' || r.building === building);
  const buildings = [...new Set((rooms.data ?? []).map((r) => r.building))];

  const set = async (id, device, mode) => { await api.setControl(id, device, mode); rooms.reload(); };
  const resetAll = async () => {
    setBusy(true);
    for (const r of list) for (const d of ['light', 'fan', 'door']) if (r.modes[d] !== 'auto') await api.setControl(r.id, d, 'auto');
    await rooms.reload(); setBusy(false);
  };
  const opts = (door) => [{ value: 'auto', label: t('Auto') }, { value: 'on', label: door ? t('Open') : t('On') }, { value: 'off', label: door ? t('Closed') : t('Off') }];

  return (
    <>
      <PageHeader title={t('Control panel')} subtitle={t('Auto = the room decides by itself. On/Off = manual override (returns to Auto automatically if the room stays empty).')}
        actions={<button className={btnCls.ghost} onClick={resetAll} disabled={busy || !can}><RotateCcw size={14} /> {t('Reset visible rooms to Auto')}</button>} />
      <ErrorBox error={rooms.error} />
      <Card pad={false}>
        <div className="border-b border-slate-100 px-5 py-3">
          <Segmented value={building} onChange={setBuilding} options={[{ value: 'all', label: t('All buildings') }, ...buildings.map((b) => ({ value: b, label: b.replace('Faculty of ', '') }))]} />
        </div>
        {rooms.loading ? <Spinner /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-2.5 text-start">{t('Room')}</th><th className="px-3 py-2.5 text-start">{t('Light')}</th><th className="px-3 py-2.5 text-start">{t('Fan')}</th><th className="px-3 py-2.5 text-start">{t('Door')}</th><th className="px-3 py-2.5 text-start">{t('Last change')}</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-2.5"><Link to={`/app/rooms/${r.id}`} className="font-medium text-navy-800 hover:underline">{r.name}</Link>{r.is_simulated && <Badge className="ms-2">{t('Simulated')}</Badge>}</td>
                    {['light', 'fan', 'door'].map((d) => (
                      <td key={d} className="px-3 py-2.5"><Segmented small value={r.modes[d]} onChange={(m) => set(r.id, d, m)} options={opts(d === 'door').map((o) => ({ ...o, disabled: !can }))} /></td>
                    ))}
                    <td className="px-3 py-2.5 text-xs text-slate-500">{r.controlled_by === 'system' ? '-' : r.controlled_by.replace('user:', '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
