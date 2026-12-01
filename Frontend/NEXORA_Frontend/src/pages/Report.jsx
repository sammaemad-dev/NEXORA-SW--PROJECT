import { Printer } from 'lucide-react';
import { useData, useQuery } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { num } from '../lib/format.js';
import { btnCls, Spinner } from '../components/ui.jsx';

export default function Report() {
  const { api, now, mode } = useData();
  const { t } = useT();
  const q = useQuery(() => api.energy('month'), [], { interval: 0 });
  const s = useQuery(() => api.settings(), [], { interval: 0 });
  const d = q.data;
  if (!d || !s.data) return <Spinner />;
  const date = new Date(now()).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo', day: '2-digit', month: 'long', year: 'numeric' });

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex justify-end print:hidden"><button className={btnCls.primary} onClick={() => window.print()}><Printer size={15} /> {t('Print / Save as PDF')}</button></div>
      <article className="rounded-2xl border border-slate-200 bg-white p-8 shadow-card print:border-0 print:shadow-none">
        <header className="border-b-2 border-teal-500 pb-4">
          <p className="text-xs font-semibold tracking-widest text-teal-600">NEXORA · SMART CAMPUS</p>
          <h1 className="mt-1 text-2xl font-bold text-navy-900">{t('Monthly sustainability report')}</h1>
          <p className="text-sm text-slate-500">{s.data.org_name} · {date}</p>
          {mode === 'demo' && <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">{t('Generated from DEMO data (simulated rooms). Not a real measurement.')}</p>}
        </header>
        <section className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[[t('Energy saved'), num(d.totals.kwh_saved, 0), 'kWh'], [t('Money saved'), num(d.totals.egp_saved, 0), 'EGP'], [t('CO₂ avoided'), num(d.totals.co2_kg, 0), 'kg'], [t('Reduction'), num(d.totals.pct, 0), '%']].map(([l, val, u]) => (
            <div key={l} className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] uppercase text-slate-500">{l}</p><p className="text-xl font-bold text-navy-900">{val} <span className="text-sm font-normal text-slate-500">{u}</span></p></div>
          ))}
        </section>
        <h2 className="mt-6 text-sm font-bold text-navy-900">{t('By faculty')}</h2>
        <table className="mt-2 w-full text-sm">
          <thead className="text-xs text-slate-500"><tr><th className="py-1 text-start">{t('Faculty')}</th><th className="text-end">kWh</th><th className="text-end">EGP</th><th className="text-end">CO₂ kg</th><th className="text-end">%</th></tr></thead>
          <tbody>{d.by_building.map((b) => <tr key={b.id} className="border-t border-slate-100"><td className="py-1.5">{b.name}</td><td className="text-end">{num(b.kwh_saved, 0)}</td><td className="text-end">{num(b.egp_saved, 0)}</td><td className="text-end">{num(b.co2_kg, 0)}</td><td className="text-end">{num(b.pct, 0)}</td></tr>)}</tbody>
        </table>
        <h2 className="mt-6 text-sm font-bold text-navy-900">{t('Methodology')}</h2>
        <p className="mt-1 text-sm text-slate-600">{t('Energy = measured device ON-time × rated power. Baseline assumes lights and fans run for the whole working window; actual is what the system switched on.')} {t('Tariff')}: {s.data.tariff_egp_per_kwh} EGP/kWh · CO₂: {s.data.co2_kg_per_kwh} kg/kWh.</p>
        <h2 className="mt-6 text-sm font-bold text-navy-900">{t('UN Sustainable Development Goals')}</h2>
        <ul className="mt-1 list-disc space-y-1 ps-5 text-sm text-slate-600">
          <li><b>SDG 7</b> — {t('Affordable and clean energy: lower consumption in teaching spaces.')}</li>
          <li><b>SDG 11</b> — {t('Sustainable cities and communities: smarter campus infrastructure.')}</li>
          <li><b>SDG 13</b> — {t('Climate action: avoided CO₂ emissions.')}</li>
        </ul>
      </article>
    </div>
  );
}
