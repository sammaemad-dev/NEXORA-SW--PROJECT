
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Users,
  Sun,
  Thermometer,
  DoorOpen,
  Cpu,
  Cloud,
  LayoutDashboard,
  Zap,
  Wallet,
  Leaf,
  Languages,
  ShieldCheck,
  Gauge
} from 'lucide-react';

import { useData, useQuery } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { homeFor } from '../components/Layout.jsx';
import { num } from '../lib/format.js';

const Section = ({ id, title, sub, children, tint }) => (
  <section
    id={id}
    className="relative isolate overflow-hidden"
    // style={{
    //   backgroundImage: "linear-gradient(180deg, rgba(247,251,250,0.94), rgba(247,251,250,0.91)), url('/images/Smart Campus at Sunrise.png')",
    //   backgroundSize: 'cover',
    //   backgroundPosition: 'center',
    //   backgroundAttachment: 'fixed'
    // }}
    style={{
  backgroundImage: "linear-gradient(180deg, rgba(247,251,250,0.45), rgba(247,251,250,0.40)), url('/images/Smart Campus at Sunrise.png')",
  backgroundSize: 'cover',
  backgroundPosition: 'center',
  backgroundAttachment: 'fixed'
}}
  >
    <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/35 via-transparent to-[#D9F1EA]/35" />
    <div className="pointer-events-none absolute -left-28 top-0 h-72 w-72 rounded-full bg-[#32D6BD]/15 blur-[100px]" />
    <div className="pointer-events-none absolute -right-28 bottom-0 h-80 w-80 rounded-full bg-[#087C6B]/10 blur-[110px]" />

    <div className="relative z-10 mx-auto max-w-6xl px-5 py-20 sm:px-8">
      <div className="mb-12 text-center">
        <span className="mx-auto mb-4 block h-1 w-14 rounded-full bg-gradient-to-r from-[#087C6B] to-[#32D6BD]" />
        <h2 className="text-3xl font-extrabold tracking-tight text-[#062D29] sm:text-4xl">
          {title}
        </h2>

        {sub && (
          <p className="mx-auto mt-4 max-w-3xl text-sm leading-7 text-slate-600 sm:text-base">
            {sub}
          </p>
        )}
      </div>

      <div>{children}</div>
    </div>
  </section>
);

export default function Landing() {
  const { t, lang, setLang } = useT();

  const { api, setMode, enterDemo, user } = useData();

  const nav = useNavigate();

  // Original backend connection - unchanged
  const stats = useQuery(
    () => api.publicStats(),
    [],
    { interval: 8000 }
  );

  const s = stats.data;

  // Original demo function - unchanged
  const startDemo = () => {
    setMode('demo');
    setTimeout(() => {
      enterDemo('admin');
      nav('/app');
    }, 0);
  };

  const steps = [
    [Cpu, 'Sense', 'PIR, light and temperature sensors read the room.'],
    [Zap, 'Decide', 'The ESP32 switches lights, fan and door by clear rules, even offline.'],
    [Cloud, 'Report', 'Readings and decisions are sent to the cloud every few seconds.'],
    [LayoutDashboard, 'Optimise', 'The dashboard shows savings and the cloud adds alerts and pre-cooling.'],
  ];

  const feats = [
    [Gauge, 'Live monitoring', 'Every room, every sensor, updated in seconds.'],
    [Wallet, 'Money saved, measured', 'kWh, EGP and CO₂ from real device on-time.'],
    [ShieldCheck, 'Edge-first reliability', 'Rules run on the device; the internet is optional.'],
    [Users, 'Roles for everyone', 'Admin, technician and student views.'],
    [Thermometer, 'Pre-cooling', 'Starts the fan before a lecture only when the room is hot.'],
    [Languages, 'Arabic and English', 'Full RTL interface.'],
  ];

  return (
    <div id="top" className="bg-[#F7F9FA] text-slate-800">

      {/* ================= HEADER ================= */}

      <header className="absolute inset-x-0 top-0 z-30">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">

          {/* Logo */}
          <Link to="/" className="flex items-center gap-3 text-white">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#087C6B] text-2xl font-black shadow-lg">
              N
            </span>

            <span>
              <span className="block text-lg font-bold tracking-wide">
                NEXORA
              </span>
              <span className="block text-xs text-white/75">
                Smart Campus
              </span>
            </span>
          </Link>

          {/* Navigation */}
          <nav className="hidden items-center gap-8 text-sm font-medium text-white md:flex">

            <a
              href="#top"
              className="border-b-2 border-[#20C9A5] pb-2 text-[#20C9A5]"
            >
              {t('Home')}
            </a>

            <a
              href="#problem"
              className="transition hover:text-[#20C9A5]"
            >
              {t('About')}
            </a>

            <a
              href="#features"
              className="transition hover:text-[#20C9A5]"
            >
              {t('Features')}
            </a>

            <Link
              to={user ? homeFor(user.role) : '/login'}
              className="transition hover:text-[#20C9A5]"
            >
              {t('Dashboard')}
            </Link>

            <a
              href="#contact"
              className="transition hover:text-[#20C9A5]"
            >
              {t('Contact')}
            </a>

          </nav>

          {/* Language + Sign In */}
          <div className="flex items-center gap-3">

            <button
              onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
              className="rounded-full border border-white/30 px-3 py-2 text-xs font-medium text-white transition hover:bg-white/10"
            >
              {lang === 'ar' ? 'English' : 'عربي'}
            </button>

            <Link
              to={user ? homeFor(user.role) : '/login'}
              className="inline-flex items-center gap-2 rounded-full bg-[#087C6B] px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-[#099780]"
            >
              {user ? t('Dashboard') : t('Sign in')}
              <ArrowRight size={16} />
            </Link>

          </div>
        </div>
      </header>


      {/* ================= HERO SECTION ================= */}

      <section
        className="relative flex min-h-screen w-full items-center overflow-hidden bg-[#062D29] bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: "url('/images/building.webp.png')"
        }}
      >

        {/* Hero Content */}
        <div className="relative z-10 mx-auto w-full max-w-7xl px-6 pb-20 pt-36">

          <div className="max-w-2xl">

            {/* Small Badge */}
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#062D29]/40 px-4 py-2 text-xs font-medium tracking-wide text-white backdrop-blur-sm">

              <span className="h-2.5 w-2.5 rounded-full bg-[#20C9A5]" />

              Smart Campus · Smarter Tomorrow

            </div>

            {/* Main Title */}
            <h1 className="text-5xl font-extrabold leading-tight tracking-tight text-white sm:text-6xl md:text-7xl">

              NEXORA

              <span className="block text-[#20C9A5]">
                Smart Campus
              </span>

            </h1>

            {/* Description */}
            <p className="mt-5 max-w-lg text-base leading-7 text-white/85 sm:text-lg">

              An intelligent campus management system
              for a smarter, more sustainable university.

            </p>

            {/* Buttons */}
            <div className="mt-8 flex flex-wrap gap-4">

              <a
                href="#features"
                className="inline-flex items-center gap-3 rounded-full bg-[#087C6B] px-7 py-4 text-sm font-bold text-white shadow-xl transition duration-300 hover:-translate-y-1 hover:bg-[#099780]"
              >
                {t('Explore Features')}

                <ArrowRight size={18} />
              </a>

              <button
                onClick={startDemo}
                className="inline-flex items-center gap-3 rounded-full border border-white/50 bg-white/5 px-7 py-4 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15"
              >
                <span className="grid h-6 w-6 place-items-center rounded-full bg-white text-[#062D29]">
                  ▶
                </span>

                {t('Watch Demo')}

              </button>

            </div>

          </div>
        </div>
      </section>


      {/* ================= PROBLEM SECTION ================= */}

      <Section
        id="problem"
        title={t('The problem')}
        sub={t('Most classrooms keep lights and fans running whether or not anyone is inside.')}
      >

        <div className="grid gap-4 sm:grid-cols-3">

          {[
            [Sun, 'Lights on in empty rooms'],
            [Thermometer, 'Fans and cooling running all day'],
            [DoorOpen, 'Manual control that nobody remembers']
          ].map(([Icon, text]) => (

            <div
              key={text}
              className="group rounded-3xl border border-white/90 bg-white/90 p-8 text-center shadow-[0_12px_35px_rgba(6,45,41,0.09)] backdrop-blur-md transition-all duration-300 hover:-translate-y-2 hover:border-[#32D6BD]/60 hover:shadow-[0_20px_45px_rgba(6,45,41,0.15)]"
            >
              <span className="mx-auto grid h-[68px] w-[68px] place-items-center rounded-2xl border border-[#BFE9DE] bg-gradient-to-br from-[#E8F8F3] to-[#CDEFE5] text-[#066B5C] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_18px_rgba(8,124,107,0.12)] transition-all duration-300 group-hover:scale-105 group-hover:bg-gradient-to-br group-hover:from-[#087C6B] group-hover:to-[#10A88E] group-hover:text-white">
                <Icon size={30} strokeWidth={2.2} />
              </span>

              <p className="mt-5 text-base font-semibold leading-6 text-[#062D29]">
                {t(text)}
              </p>

            </div>

          ))}

        </div>
      </Section>


      {/* ================= HOW IT WORKS ================= */}

      <Section
        id="how"
        tint
        title={t('How it works')}
      >

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

          {steps.map(([Icon, title, text], i) => (

            <div
              key={title}
              className="group relative rounded-3xl border border-white/90 bg-white/90 p-7 pt-9 shadow-[0_12px_35px_rgba(6,45,41,0.08)] backdrop-blur-md transition-all duration-300 hover:-translate-y-2 hover:shadow-[0_20px_45px_rgba(6,45,41,0.14)]"
            >

              <span className="absolute -top-3 start-6 grid h-8 min-w-8 place-items-center rounded-full border-2 border-white bg-[#062D29] px-2 text-xs font-bold text-white shadow-md">
                {i + 1}
              </span>

              <span className="grid h-14 w-14 place-items-center rounded-2xl border border-[#BFE9DE] bg-gradient-to-br from-[#E8F8F3] to-[#CDEFE5] text-[#066B5C] shadow-[0_7px_18px_rgba(8,124,107,0.10)] transition-all duration-300 group-hover:from-[#087C6B] group-hover:to-[#10A88E] group-hover:text-white">
                <Icon size={27} strokeWidth={2.2} />
              </span>

              <h3 className="mt-5 text-lg font-bold text-[#062D29]">
                {t(title)}
              </h3>

              <p className="mt-2 text-sm leading-6 text-slate-600">
                {t(text)}
              </p>

            </div>

          ))}

        </div>
      </Section>


      {/* ================= IMPACT SECTION ================= */}

      <Section
        id="impact"
        title={t('Impact so far')}
        sub={t('Numbers come from the running system (30 days). Rooms flagged as simulated are estimates.')}
      >

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

          {[
            [Zap, num(s?.kwh_saved, 0), 'kWh', 'Energy saved'],
            [Wallet, num(s?.egp_saved, 0), 'EGP', 'Money saved'],
            [Leaf, num(s?.co2_kg, 0), 'kg', 'CO₂ avoided'],
            [Gauge, num(s?.saving_pct, 0), '%', 'Reduction']
          ].map(([Icon, v, u, l]) => (

            <div
              key={l}
              className="group relative isolate overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#052D29] via-[#075B50] to-[#087C6B] p-7 text-white shadow-[0_16px_38px_rgba(6,45,41,0.22)] transition-all duration-300 hover:-translate-y-2 hover:shadow-[0_24px_48px_rgba(6,45,41,0.30)]"
            >

              <div className="pointer-events-none absolute -right-9 -top-10 -z-10 h-36 w-36 rounded-full bg-[#32D6BD]/15 blur-3xl transition group-hover:bg-[#32D6BD]/25" />
              <span className="grid h-12 w-12 place-items-center rounded-2xl border border-white/20 bg-white/10 text-[#B9F5E7] shadow-inner">
                <Icon size={25} strokeWidth={2.2} />
              </span>

              <p className="mt-6 text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl">
                {v}

                <span className="ms-1 text-base font-medium text-[#D9F1EA]">
                  {u}
                </span>
              </p>

              <p className="mt-1 text-sm font-medium text-[#D9F1EA]">
                {t(l)}
              </p>

            </div>

          ))}

        </div>
      </Section>


      {/* ================= FEATURES SECTION ================= */}

      <Section
        id="features"
        tint
        title={t('Built for a real campus')}
      >

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">

          {feats.map(([Icon, title, text]) => (

            <div
              key={title}
              className="group flex gap-4 rounded-3xl border border-white/90 bg-white/90 p-6 shadow-[0_10px_30px_rgba(6,45,41,0.06)] backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:border-[#32D6BD]/60 hover:shadow-[0_18px_38px_rgba(6,45,41,0.12)]"
            >

              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-[#BFE9DE] bg-gradient-to-br from-[#E8F8F3] to-[#CDEFE5] text-[#066B5C] shadow-[0_6px_16px_rgba(8,124,107,0.10)] transition-all duration-300 group-hover:from-[#087C6B] group-hover:to-[#10A88E] group-hover:text-white">

                <Icon size={25} strokeWidth={2.2} />

              </span>

              <div>

                <h3 className="text-base font-bold text-[#062D29]">
                  {t(title)}
                </h3>

                <p className="mt-1 text-sm leading-6 text-slate-600">
                  {t(text)}
                </p>

              </div>

            </div>

          ))}

        </div>
      </Section>


      {/* ================= SDG SECTION ================= */}

      <Section
        id="sdg"
        title={t('Aligned with the UN SDGs')}
      >

        <div className="mx-auto grid max-w-3xl gap-3 sm:grid-cols-3">

          {[
            ['7', 'Affordable and clean energy', 'bg-amber-400'],
            ['11', 'Sustainable cities and communities', 'bg-orange-500'],
            ['13', 'Climate action', 'bg-emerald-600']
          ].map(([n, l, c]) => (

            <div
              key={n}
              className="group flex items-center gap-4 rounded-3xl border border-[#E0F0EB] bg-white/90 p-5 shadow-[0_10px_28px_rgba(6,45,41,0.06)] backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
            >

              <span
                className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-xl font-black text-white shadow-lg transition-transform duration-300 group-hover:scale-105 ${c}`}
              >
                {n}
              </span>

              <span className="text-sm font-medium text-[#062D29]">
                {t(l)}
              </span>

            </div>

          ))}

        </div>
      </Section>


      {/* ================= FOOTER ================= */}

      <footer
        id="contact"
        className="bg-[#062D29] py-8 text-center text-sm text-[#D9F1EA]"
      >
        NEXORA · Nahda University – Beni Suef · Faculty of Computer Science
      </footer>

    </div>
  );
}
