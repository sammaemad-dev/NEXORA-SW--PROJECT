import { useEffect, useState } from 'react';
import { Save, KeyRound, Upload } from 'lucide-react';
import { useData, useQuery } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { btnCls, Card, ErrorBox, Field, PageHeader, Spinner, Toggle, inputCls } from '../components/ui.jsx';

const N = ({ value, onChange, ...p }) => <input type="number" className={inputCls} value={value ?? ''} onChange={(e) => onChange(Number(e.target.value))} {...p} />;

export default function Settings() {
  const { api, mode } = useData();
  const { t } = useT();
  const q = useQuery(() => api.settings(), [], { interval: 0 });
  const rooms = useQuery(() => api.rooms(), [], { interval: 0 });
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState(null);
  const [csv, setCsv] = useState('');
  const [replace, setReplace] = useState(false);
  const [room, setRoom] = useState('room-01');
  const [key, setKey] = useState(null);
  useEffect(() => { if (q.data && !f) setF(q.data); }, [q.data, f]);
  if (!f) return q.error ? <ErrorBox error={q.error} /> : <Spinner />;
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const setA = (k) => (v) => setF((s) => ({ ...s, automation: { ...s.automation, [k]: v } }));
  const live = mode === 'live';

  const run = async (fn, ok) => {
    try { setMsg(null); const r = await fn(); setMsg({ ok: true, text: ok }); return r; }
    catch (e) { setMsg({ ok: false, text: e.code === 'invalid_body' || e.code === 'invalid_rows' ? t('Some values are invalid.') : e.message }); return null; }
  };
  const save = () => run(async () => {
    const { org_name, timezone, ...patch } = f;
    await api.saveSettings(patch);
  }, t('Settings saved.'));

  return (
    <>
      <PageHeader title={t('Settings')} subtitle={t('Thresholds, prices and automation rules. Changes reach the devices on their next report.')}
        actions={<button className={btnCls.teal} onClick={save}><Save size={15} /> {t('Save changes')}</button>} />
      {msg && <p className={`mb-4 rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{msg.text}</p>}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title={t('Energy prices')} subtitle={t('Use the values from your university electricity bill.')}>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('Tariff (EGP per kWh)')}><N value={f.tariff_egp_per_kwh} onChange={set('tariff_egp_per_kwh')} step="0.05" /></Field>
            <Field label={t('CO₂ factor (kg per kWh)')}><N value={f.co2_kg_per_kwh} onChange={set('co2_kg_per_kwh')} step="0.01" /></Field>
            <Field label={t('Baseline starts')}><input type="time" className={inputCls} value={f.baseline_start} onChange={(e) => set('baseline_start')(e.target.value)} /></Field>
            <Field label={t('Baseline ends')}><input type="time" className={inputCls} value={f.baseline_end} onChange={(e) => set('baseline_end')(e.target.value)} /></Field>
          </div>
        </Card>

        <Card title={t('Device rules')} subtitle={t('Used by the ESP32 firmware and the simulator.')}>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('Light ON below (lux)')}><N value={f.lux_on} onChange={set('lux_on')} /></Field>
            <Field label={t('Light OFF above (lux)')} hint={t('Must be higher than the ON value (prevents flicker)')}><N value={f.lux_off} onChange={set('lux_off')} /></Field>
            <Field label={t('Fan ON at (°C)')}><N value={f.fan_on_c} onChange={set('fan_on_c')} step="0.5" /></Field>
            <Field label={t('Fan OFF at (°C)')}><N value={f.fan_off_c} onChange={set('fan_off_c')} step="0.5" /></Field>
            <Field label={t('Empty after (minutes without motion)')}><N value={f.vacancy_timeout_min} onChange={set('vacancy_timeout_min')} /></Field>
          </div>
        </Card>

        <Card title={t('Alert limits')}>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('High temperature (°C)')}><N value={f.temp_high_c} onChange={set('temp_high_c')} /></Field>
            <Field label={t('Idle waste after (minutes)')}><N value={f.idle_minutes} onChange={set('idle_minutes')} /></Field>
            <Field label={t('Offline after (seconds)')}><N value={f.offline_after_s} onChange={set('offline_after_s')} /></Field>
          </div>
        </Card>

        <Card title={t('Cloud automation')} subtitle={t('The ESP32 always runs the basic rules itself. These add cloud-only intelligence.')}>
          <div className="space-y-3">
            <Toggle checked={f.automation.enabled} onChange={setA('enabled')} label={t('Automation engine enabled')} />
            <Toggle checked={f.automation.offline_alert} onChange={setA('offline_alert')} label={t('Alert when a device goes offline')} />
            <Toggle checked={f.automation.overheat_alert} onChange={setA('overheat_alert')} label={t('Alert on overheating')} />
            <Toggle checked={f.automation.idle_alert} onChange={setA('idle_alert')} label={t('Alert when devices run in an empty room')} />
            <Toggle checked={f.automation.pre_cooling} onChange={setA('pre_cooling')} label={t('Pre-cool before lectures')} />
            <Toggle checked={f.automation.override_expiry} onChange={setA('override_expiry')} label={t('Expire forgotten manual overrides')} />
            <Field label={t('Pre-cooling lead time (minutes)')}><N value={f.automation.pre_cool_min} onChange={setA('pre_cool_min')} /></Field>
          </div>
        </Card>

        <Card title={t('Lecture schedule import')} subtitle={t('CSV columns: room_id, weekday (Sun..Thu or 1-7), start, end, course')}>
          <textarea className={`${inputCls} h-28 font-mono text-xs`} dir="ltr" placeholder={'room-01,Sun,09:00,10:30,Algorithms'} value={csv} onChange={(e) => setCsv(e.target.value)} disabled={!live} />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Toggle checked={replace} onChange={setReplace} label={t('Replace existing schedule')} disabled={!live} />
            <button className={btnCls.ghost} disabled={!live || !csv.trim()} onClick={() => run(() => api.importSchedule(csv, replace), t('Schedule imported.'))}><Upload size={14} /> {t('Import')}</button>
          </div>
          {!live && <p className="mt-2 text-[11px] text-slate-400">{t('Available in live mode.')}</p>}
        </Card>

        <Card title={t('Device provisioning')} subtitle={t('Generate the API key the ESP32 uses to send data.')}>
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t('Room')}>
              <select className={inputCls} value={room} onChange={(e) => setRoom(e.target.value)}>{(rooms.data ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
            </Field>
            <button className={btnCls.ghost} disabled={!live} onClick={async () => { const r = await run(() => api.rotateKey(room), t('New key generated.')); if (r) setKey(r.api_key); }}><KeyRound size={14} /> {t('Generate new key')}</button>
          </div>
          {key && <p className="mt-3 break-all rounded-lg bg-slate-900 px-3 py-2 font-mono text-xs text-emerald-300" dir="ltr">{key}</p>}
          <p className="mt-2 text-[11px] text-slate-400">{live ? t('The key is shown once. Generating a new key marks the room as a real (non-simulated) device room.') : t('Available in live mode.')}</p>
        </Card>
      </div>
    </>
  );
}
