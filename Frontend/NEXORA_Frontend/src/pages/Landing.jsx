
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

import { useData } from '../lib/data.jsx';
import { useT } from '../lib/i18n.jsx';
import { homeFor } from '../components/Layout.jsx';

export default function Landing() {
  const { t, lang, setLang } = useT();
  const { setMode, enterDemo, user } = useData();
  const nav = useNavigate();

  const startDemo = () => {
    setMode('demo');
    setTimeout(() => {
      enterDemo('admin');
      nav('/app');
    }, 0);
  };

  // =====================================================
  // HARDWARE IMAGES
  // CHANGE IMAGE PATHS HERE
  // =====================================================

  const components = [
    {
      name: 'Arduino Uno',
      subtitle: 'Main Microcontroller',
      description:
        'The central controller that connects all sensors and manages the entire smart classroom system.',
      image: '/images/ard.jpeg',
      number: '01',
    },
    {
      name: 'DHT11 Sensor',
      subtitle: 'Temperature & Humidity',
      description:
        'Measures temperature and humidity to maintain a comfortable classroom environment.',
      image: '/images/DHT11.jpeg',
      number: '02',
    },
    {
      name: 'PIR Sensor',
      subtitle: 'Motion Detection',
      description:
        'Detects human movement and helps the system automatically respond to classroom occupancy.',
      image: '/images/PIR.jpeg',
      number: '03',
    },
    {
      name: 'LDR Sensor',
      subtitle: 'Light Detection',
      description:
        'Measures surrounding light intensity to control classroom lighting efficiently.',
      image: '/images/LDR.jpeg',
      number: '04',
    },
    {
      name: 'Relay Module',
      subtitle: 'Smart Device Switching',
      description:
        'Controls electrical devices by switching them ON or OFF according to sensor readings.',
      image: '/images/RELAY.jpeg',
      number: '05',
    },
    {
      name: 'Fan',
      subtitle: 'Automatic Cooling',
      description:
        'Provides automatic ventilation and cooling through relay-based device control.',
      image: '/images/FAN.jpeg',
      number: '06',
    },
  ];

  return (
    <div id="top" className="bg-[#F7F9FA] text-slate-800">

      {/* ================= HEADER ================= */}

      <header className="absolute inset-x-0 top-0 z-30">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">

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

          <nav className="hidden items-center gap-8 text-sm font-medium text-white md:flex">

            <a
              href="#top"
              className="border-b-2 border-[#20C9A5] pb-2 text-[#20C9A5]"
            >
              {t('Home')}
            </a>

            <a
              href="#about"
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
          backgroundImage: "url('/images/building.webp.png')",
        }}
      >

        <div className="relative z-10 mx-auto w-full max-w-7xl px-6 pb-20 pt-36">

          <div className="max-w-2xl">

            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#062D29]/40 px-4 py-2 text-xs font-medium tracking-wide text-white backdrop-blur-sm">

              <span className="h-2.5 w-2.5 rounded-full bg-[#20C9A5]" />

              Smart Campus · Smarter Tomorrow

            </div>

            <h1 className="text-5xl font-extrabold leading-tight tracking-tight text-white sm:text-6xl md:text-7xl">

              NEXORA

              <span className="block text-[#20C9A5]">
                Smart Campus
              </span>

            </h1>

            <p className="mt-5 max-w-lg text-base leading-7 text-white/85 sm:text-lg">
              An intelligent campus management system
              for a smarter, more sustainable university.
            </p>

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


      {/* ================= ABOUT SECTION ================= */}

      <section
        id="about"
        className="relative overflow-hidden bg-white py-16 sm:py-20 lg:py-24"
      >

        <div className="mx-auto grid max-w-[1400px] items-center gap-10 px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-6 xl:px-10">

          {/* LEFT: TEXT */}

          <div className="relative z-10">

            <span className="mb-4 block text-sm font-bold uppercase tracking-[0.22em] text-[#087C6B]">
              About NEXORA
            </span>

            <h2 className="text-4xl font-extrabold leading-[1.2] tracking-tight text-[#062D29] sm:text-[42px] lg:text-[46px]">

              NEXORA —

              <span className="mt-1 block bg-gradient-to-r from-[#087C6B] to-[#20B99C] bg-clip-text text-transparent">
                {t('The Next Era of Intelligent Spaces.')}
              </span>

            </h2>

            <p className="mt-6 max-w-xl text-sm leading-8 text-slate-600 sm:text-[15px]">
              {t(
                'NEXORA is an AI-powered Smart Campus Management System designed to transform traditional spaces into intelligent, connected, and energy-efficient environments.'
              )}
            </p>

            <p className="mt-4 max-w-xl text-sm leading-8 text-slate-600 sm:text-[15px]">
              {t(
                'By integrating smart sensors, real-time monitoring, automated device control, and energy analytics, NEXORA creates a smarter way to manage campus spaces — making them more responsive, efficient, and sustainable.'
              )}
            </p>

            <button
              onClick={startDemo}
              className="
                mt-8
                inline-flex
                w-full
                max-w-md
                items-center
                justify-between
                rounded-full
                bg-gradient-to-r
                from-[#062D29]
                to-[#087C6B]
                px-7
                py-3.5
                text-sm
                font-bold
                text-white
                shadow-[0_10px_30px_rgba(8,124,107,0.28)]
                transition-all
                duration-300
                hover:-translate-y-1
                hover:shadow-[0_14px_38px_rgba(8,124,107,0.4)]
              "
            >

              {t('NEXORA — Where Spaces Become Intelligent.')}

              <span className="grid h-9 w-9 place-items-center rounded-full border border-white/40">
                <ArrowRight size={18} />
              </span>

            </button>

          </div>


          {/* RIGHT: LARGE IMAGE */}

          <div className="relative flex items-center justify-center lg:-mr-8">

            {/* Green Glow */}

            <div
              className="
                pointer-events-none
                absolute
                inset-x-[10%]
                top-[25%]
                bottom-[-5%]
                translate-y-10
                rounded-full
                bg-[#087C6B]/25
                blur-[100px]
              "
            />

            <img
              src="/images/about.png"
              alt="NEXORA Smart Classroom - Intelligent Campus System"
              className="
                relative
                z-10
                h-auto
                w-full
                max-w-none
                rounded-[30px]
                border
                border-[#087C6B]/10
                object-contain
                shadow-[0_22px_50px_rgba(8,124,107,0.32),0_8px_22px_rgba(8,124,107,0.16)]
                transition-all
                duration-500
                hover:-translate-y-2
                hover:shadow-[0_32px_65px_rgba(8,124,107,0.40)]
                lg:w-[115%]
                lg:max-w-[780px]
              "
            />

          </div>

        </div>
      </section>


      {/* ================= HARDWARE COMPONENTS ================= */}

      <section
        id="features"
        className="relative overflow-hidden bg-white py-24 sm:py-28"
      >

        {/* Background Green Glow */}

        <div className="pointer-events-none absolute -left-40 top-40 h-96 w-96 rounded-full bg-[#087C6B]/[0.06] blur-[110px]" />

        <div className="pointer-events-none absolute -right-40 bottom-20 h-96 w-96 rounded-full bg-[#20B99C]/[0.07] blur-[110px]" />


        <div className="relative mx-auto max-w-[1400px] px-6 xl:px-12">

          {/* SECTION HEADING */}

          <div className="mx-auto mb-20 max-w-3xl text-center">

            <span className="text-sm font-bold uppercase tracking-[0.25em] text-[#087C6B]">
              Inside The System
            </span>

            <h2 className="mt-4 text-4xl font-extrabold leading-tight text-[#062D29] sm:text-5xl lg:text-6xl">

              NEXORA

              <span className="mt-2 block bg-gradient-to-r from-[#087C6B] to-[#20B99C] bg-clip-text text-transparent">
                Hardware Components
              </span>

            </h2>

            <p className="mx-auto mt-6 max-w-2xl text-base leading-8 text-slate-600 sm:text-lg">
              Meet the intelligent hardware powering NEXORA.
              Every component plays an essential role in creating
              a smarter and more connected environment.
            </p>

            <div className="mx-auto mt-7 h-1 w-24 rounded-full bg-[#0A9C84]" />

          </div>


          {/* COMPONENTS GRID */}

          <div className="grid grid-cols-1 gap-x-12 gap-y-24 lg:grid-cols-2">

            {components.map((component) => (

              <div
                key={component.number}
                className="
                  group
                  relative
                  flex
                  flex-col
                  items-center
                  gap-7
                  sm:flex-row
                  sm:gap-5
                "
              >

                {/* ================= IMAGE ================= */}

                <div className="relative w-full shrink-0 sm:w-[48%]">

                  {/* Green Shadow Under Image */}

                  <div
                    className="
                      pointer-events-none
                      absolute
                      -bottom-5
                      left-[10%]
                      h-12
                      w-[80%]
                      rounded-[50%]
                      bg-[#087C6B]/30
                      blur-2xl
                      transition-all
                      duration-500
                      group-hover:bg-[#087C6B]/45
                      group-hover:blur-3xl
                    "
                  />

                  {/* ORIGINAL IMAGE - NO BOX */}

                  <img
                    src={component.image}
                    alt={component.name}
                    loading="lazy"
                    className="
                      relative
                      z-10
                      aspect-square
                      w-full
                      object-contain
                      drop-shadow-[0_12px_15px_rgba(8,124,107,0.16)]
                      transition-transform
                      duration-500
                      group-hover:scale-105
                    "
                  />

                </div>


                {/* ================= ARROW ================= */}

                <div className="relative z-10 flex shrink-0 items-center justify-center">

                  <ArrowRight
                    size={38}
                    strokeWidth={1.8}
                    className="
                      text-[#0A9C84]
                      transition-all
                      duration-500
                      group-hover:translate-x-2
                    "
                  />

                </div>


                {/* ================= DESCRIPTION ================= */}

                <div className="relative z-10 flex-1">

                  <span className="text-xs font-bold tracking-[0.2em] text-[#0A9C84]">
                    COMPONENT / {component.number}
                  </span>

                  <h3 className="mt-3 text-2xl font-extrabold tracking-tight text-[#062D29] transition-colors group-hover:text-[#087C6B] sm:text-[27px]">
                    {component.name}
                  </h3>

                  <p className="mt-2 text-sm font-semibold text-[#087C6B]">
                    {component.subtitle}
                  </p>

                  <p className="mt-4 text-[14px] leading-7 text-slate-600">
                    {component.description}
                  </p>

                  {/* Accent Line */}

                  <div
                    className="
                      mt-5
                      h-[3px]
                      w-12
                      rounded-full
                      bg-gradient-to-r
                      from-[#087C6B]
                      to-[#20B99C]
                      transition-all
                      duration-500
                      group-hover:w-24
                    "
                  />

                </div>

              </div>

            ))}

          </div>


          {/* BOTTOM STATEMENT */}

          <div className="mt-24 text-center">

            <h3 className="text-2xl font-extrabold text-[#062D29]">
              Six Components. One Intelligent System.
            </h3>

            <p className="mt-3 text-sm text-slate-500">
              Powered by technology. Designed for smarter spaces.
            </p>

          </div>

        </div>
      </section>


      {/* ================= FOOTER ================= */}

      <footer
        id="contact"
        className="bg-[#062D29] py-8 text-center text-sm text-[#D9F1EA]"
      >
        NEXORA © 2026 · Intelligent Technology. Smarter Spaces. Better Futures.
      </footer>

    </div>
  );
}
