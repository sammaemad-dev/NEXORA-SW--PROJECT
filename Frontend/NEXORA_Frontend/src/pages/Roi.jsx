import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, FileText, Wallet, Clock, Leaf, TrendingUp } from 'lucide-react';
import { useData, useQuery } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { num } from '../lib/format.js';
import { btnCls, Card, Field, PageHeader, Stat, inputCls } from '../components/ui.jsx';

const NumInput = ({ value, onChange, ...p }) => <input type="number" className={inputCls} value={value} onChange={(e) => onChange(Number(e.target.value))} {...p} />;

export default function Roi() {
  const { api } = useData();
  const { t } = useT();
  const energy = useQuery(() => api.energy('month'), [], { interval: 0 });
  const settings = useQuery(() => api.settings(), [], { interval: 0 });
  const [v, setV] = useState({ rooms: 50, lightW: 216, fanW: 300, hours: 10, days: 22, pct: 40, tariff: 2, co2: 0.45, capex: 1500, fee: 0 });
  const set = (k) => (x) => setV((s) => ({ ...s, [k]: x }));

  useEffect(() => {
    if (energy.data && settings.data) setV((s) => ({ ...s, pct: Math.round(energy.data.totals.pct), tariff: settings.data.tariff_egp_per_kwh, co2: settings.data.co2_kg_per_kwh }));
  }, [energy.data, settings.data]);

  const baseKwh = v.rooms * ((v.lightW + v.fanW) / 1000) * v.hours * v.days;
  const savedKwh = baseKwh * (v.pct / 100);
  const monthly = savedKwh * v.tariff - v.rooms * v.fee;
  const capex = v.rooms * v.capex;
  const payback = monthly > 0 ? capex / monthly : null;
  const net3 = monthly * 36 - capex;
  const co2Year = savedKwh * 12 * v.co2;

  return (
    <>
      <PageHeader title={t('ROI calculator')} subtitle={t('What does it cost to roll NEXORA out, and when does it pay for itself?')}
        actions={<Link to="/app/report" className={btnCls.teal}><FileText size={15} /> {t('Sustainability report')}</Link>} />
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-2" title={t('Assumptions')} subtitle={t('Pre-filled from your measured savings and settings. Edit freely.')}>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('Rooms to equip')}><NumInput value={v.rooms} onChange={set('rooms')} min="1" /></Field>
            <Field label={t('Saving rate (%)')} hint={t('measured / simulated')}><NumInput value={v.pct} onChange={set('pct')} min="0" max="100" /></Field>
            <Field label={t('Lights per room (W)')}><NumInput value={v.lightW} onChange={set('lightW')} /></Field>
            <Field label={t('Fans per room (W)')}><NumInput value={v.fanW} onChange={set('fanW')} /></Field>
            <Field label={t('Working hours / day')}><NumInput value={v.hours} onChange={set('hours')} /></Field>
            <Field label={t('Working days / month')}><NumInput value={v.days} onChange={set('days')} /></Field>
            <Field label={t('Tariff (EGP/kWh)')}><NumInput value={v.tariff} onChange={set('tariff')} step="0.1" /></Field>
            <Field label={t('CO₂ factor (kg/kWh)')}><NumInput value={v.co2} onChange={set('co2')} step="0.01" /></Field>
            <Field label={t('Install cost / room (EGP)')} hint={t('Placeholder: replace with a real quote')}><NumInput value={v.capex} onChange={set('capex')} /></Field>
            <Field label={t('Monthly fee / room (EGP)')}><NumInput value={v.fee} onChange={set('fee')} /></Field>
          </div>
        </Card>
        <div className="space-y-3 lg:col-span-3">
          <div className="grid grid-cols-2 gap-3">
            <Stat label={t('Saved per month')} value={num(monthly, 0)} unit="EGP" icon={Wallet} tone="teal" sub={`${num(savedKwh, 0)} kWh`} />
            <Stat label={t('Payback period')} value={payback === null ? '-' : num(payback, 1)} unit={t('months')} icon={Clock} tone="navy" />
            <Stat label={t('Net gain over 3 years')} value={num(net3, 0)} unit="EGP" icon={TrendingUp} tone={net3 >= 0 ? 'green' : 'red'} sub={`${t('Investment')}: ${num(capex, 0)} EGP`} />
            <Stat label={t('CO₂ avoided per year')} value={num(co2Year, 0)} unit="kg" icon={Leaf} tone="green" />
          </div>
          <Card title={t('Reading this honestly')}>
            <p className="flex items-start gap-2 text-sm text-slate-600"><Calculator size={16} className="mt-0.5 shrink-0 text-slate-400" />
              {t('This is a projection from your assumptions. Only the saving rate comes from NEXORA data, and in demo mode that rate comes from simulated rooms. Replace it with the measured rate from your physical prototype before presenting.')}
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
