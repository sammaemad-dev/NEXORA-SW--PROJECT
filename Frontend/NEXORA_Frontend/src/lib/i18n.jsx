import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AR } from './ar.js';

const Ctx = createContext({ lang: 'en', t: (s) => s, setLang() {}, dir: 'ltr' });

/** t('English text') -> Arabic when the UI language is Arabic (falls back to the English text). */
export function LangProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('nexora.lang') ?? 'en');
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    localStorage.setItem('nexora.lang', lang);
  }, [lang, dir]);
  const value = useMemo(() => ({
    lang, dir, setLang,
    t: (s, vars) => {
      let out = lang === 'ar' ? (AR[s] ?? s) : s;
      if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, v);
      return out;
    },
  }), [lang, dir]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useT = () => useContext(Ctx);
