
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { FlaskConical, Radio, ShieldCheck, GraduationCap, Wrench } from 'lucide-react';
import { useData } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { homeFor } from '../components/Layout.jsx';
import { btnCls, Field, Segmented, inputCls } from '../components/ui.jsx';

export default function Login() {
  const { mode, setMode, user, login, enterDemo } = useData();
  const { t } = useT();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={homeFor(user.role)} replace />;

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { const u = await login(email, password); nav(homeFor(u.role)); }
    catch (x) { setErr(x.code === 'network_error' ? t('Cannot reach the API. Is the backend running?') : t('Wrong email or password.')); }
    setBusy(false);
  };
  const demo = (role) => { enterDemo(role); nav(homeFor(role)); };

  return (
    <div
      className="relative grid min-h-screen place-items-center overflow-hidden p-4"
      style={{
        backgroundImage: "linear-gradient(135deg, rgba(2,35,29,0.48), rgba(0,65,51,0.38)), url('/images/login.png')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed'
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-emerald-950/20 via-transparent to-teal-950/30" />

      <div className="relative w-full max-w-md rounded-3xl border border-white/40 bg-white/90 p-7 shadow-2xl shadow-emerald-950/40 backdrop-blur-xl">

        <Link to="/" className="mb-5 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-800 text-xl font-black text-white shadow-lg shadow-emerald-900/25">
            N
          </span>
          <span>
            <span className="block text-lg font-extrabold leading-none text-emerald-950">NEXORA</span>
            <span className="text-xs text-emerald-800/70">{t('Smart Campus Automation')}</span>
          </span>
        </Link>

        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'demo', label: t('Demo (no backend)') },
            { value: 'live', label: t('Live (connected API)') }
          ]}
        />

        {mode === 'demo' ? (
          <div className="mt-5 space-y-2.5">
            <p className="text-sm text-emerald-950/65">
              {t('Explore the full dashboard with simulated rooms. Choose a role:')}
            </p>

            <button
              onClick={() => demo('admin')}
              className={`${btnCls.primary} w-full justify-start`}
            >
              <ShieldCheck size={16} /> {t('Admin: everything')}
            </button>

            <button
              onClick={() => demo('technician')}
              className={`${btnCls.ghost} w-full justify-start`}
            >
              <Wrench size={16} /> {t('Technician: control and alerts')}
            </button>

            <button
              onClick={() => demo('student')}
              className={`${btnCls.ghost} w-full justify-start`}
            >
              <GraduationCap size={16} /> {t('Student: free rooms and leaderboard')}
            </button>

            <p className="flex items-center gap-1.5 pt-1 text-[11px] text-amber-700">
              <FlaskConical size={12} />
              {t('All numbers in demo mode are simulated.')}
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-3">
            <Field label={t('Email')}>
              <input
                className={inputCls}
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
              />
            </Field>

            <Field label={t('Password')}>
              <input
                className={inputCls}
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </Field>

            {err && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {err}
              </p>
            )}

            <button className={`${btnCls.primary} w-full`} disabled={busy}>
              <Radio size={15} /> {t('Sign in')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
