import { useState } from 'react';
import { Wallet, Zap, Leaf, Percent, Info } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useData, useQuery } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { dayShort, num } from '../lib/format.js';
import { Card, ErrorBox, PageHeader, Segmented, Spinner, Stat } from '../components/ui.jsx';

export default function Energy() {
  const { api, mode } = useData();
  const { t } = useT();
  const [range, setRange] = useState('week');
  const [scale, setScale] = useState('estimate');
  const q = useQuery(() => api.energy(range), [range], { interval: 5000 });
  const d = q.data;
  if (q.loading && !d) return <Spinner />;
  if (!d) return <ErrorBox error={q.error} />;
  const p = d.prototype;

  return (
    <>
      <PageHeader title={t('Energy & savings')} subtitle={t('Baseline = devices always on during working hours. Actual = what NEXORA really switched on.')}
        actions={<div className="flex flex-wrap gap-2">
          <Segmented value={scale} onChange={setScale} options={[{ value: 'estimate', label: t('Classroom estimate') }, { value: 'proto', label: t('Prototype (measured)') }]} />
          <Segmented value={range} onChange={setRange} options={[{ value: 'today', label: t('Today') }, { value: 'week', label: t('7 days') }, { value: 'month', label: t('30 days') }]} />
        </div>} />
      <ErrorBox error={q.error} />

      {scale === 'estimate' ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={t('Money saved')} value={num(d.totals.egp_saved, 1)} unit="EGP" icon={Wallet} tone="teal" />
            <Stat label={t('Energy saved')} value={num(d.totals.kwh_saved, 1)} unit="kWh" icon={Zap} tone="navy" sub={`${num(d.totals.kwh_baseline, 1)} → ${num(d.totals.kwh_actual, 1)} kWh`} />
            <Stat label={t('CO₂ avoided')} value={num(d.totals.co2_kg, 1)} unit="kg" icon={Leaf} tone="green" />
            <Stat label={t('Reduction')} value={num(d.totals.pct, 0)} unit="%" icon={Percent} tone="amber" />
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2" title={t('Daily consumption: baseline vs NEXORA')} subtitle="kWh">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d.daily.map((x) => ({ ...x, label: dayShort(x.day) }))} margin={{ top: 5, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => `${num(v, 1)} kWh`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="kwh_baseline" name={t('Baseline (no automation)')} fill="#c9dcd5" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="kwh_actual" name={t('With NEXORA')} fill="#14966f" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card title={t('Savings by faculty')} subtitle="kWh">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d.by_building.map((b) => ({ ...b, name: b.name.replace('Faculty of ', '') }))} layout="vertical" margin={{ top: 5, right: 12, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={80} />
                    <Tooltip formatter={(v) => `${num(v, 1)} kWh`} />
                    <Bar dataKey="kwh_saved" name={t('Saved')} fill="#0a352d" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
          <Card className="mt-5" title={t('How the numbers are calculated')}>
            <div className="grid gap-4 text-sm text-slate-600 md:grid-cols-2">
              <ul className="list-disc space-y-1.5 ps-5">
                <li>{t('The system measures how many seconds each light and fan was really ON.')}</li>
                <li>{t('Baseline: the same devices ON for the whole working window.')}</li>
                <li>{t('kWh = watts × hours ÷ 1000, using the real-classroom load of each room (lamps and fans).')}</li>
              </ul>
              <div className="rounded-xl bg-slate-50 p-3 font-mono text-xs leading-6 text-navy-800" dir="ltr">
                kWh_saved = Σ (baseline_s − actual_s) × W / 3.6e6<br />
                EGP = kWh_saved × {d.settings.tariff_egp_per_kwh}<br />
                CO₂ = kWh_saved × {d.settings.co2_kg_per_kwh} kg
              </div>
            </div>
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <Info size={14} className="mt-0.5 shrink-0" />
              {t('Tariff and CO₂ factor are placeholders until you enter your university bill values in Settings. Simulated rooms are estimates, not measurements.')}
            </p>
          </Card>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Stat label={t('Light hours saved')} value={num(p.light_hours_saved, 2)} unit="h" icon={Zap} tone="amber" />
            <Stat label={t('Fan hours saved')} value={num(p.fan_hours_saved, 2)} unit="h" icon={Zap} tone="navy" />
            <Stat label={t('Prototype energy saved')} value={num(p.kwh_saved * 1000, 2)} unit="Wh" icon={Leaf} tone="green" />
          </div>
          <Card className="mt-5" title={t('About prototype scale')}>
            <p className="text-sm text-slate-600">
              {t('These figures use the real wattage of the small model (LED + mini fan). The device ON-time is the same measurement used for the classroom estimate; only the wattage differs.')}
              {mode === 'demo' && <> {t('In demo mode the prototype room is simulated.')}</>}
            </p>
          </Card>
        </>
      )}
    </>
  );
}
