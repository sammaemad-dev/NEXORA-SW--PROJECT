import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createLiveApi } from './api.js';
import { createDemoEngine } from './demo/engine.js';

const Ctx = createContext(null);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

/**
 * Holds: data mode (demo | live), the signed-in user, and the API object the pages use.
 * Demo mode = in-browser simulator (no backend). Live mode = REST API + JWT.
 */
export function DataProvider({ children }) {
  const [mode, setModeState] = useState(() => localStorage.getItem('nexora.mode') ?? 'demo');
  const [user, setUser] = useState(() => load('nexora.user', null));
  const [token, setToken] = useState(() => localStorage.getItem('nexora.token'));
  const engineRef = useRef(null);
  if (!engineRef.current) engineRef.current = createDemoEngine();
  const engine = engineRef.current;
  const [, force] = useState(0);

  // drive the demo clock
  useEffect(() => {
    if (mode !== 'demo') return undefined;
    const id = setInterval(() => engine.tick(1000), 1000);
    return () => clearInterval(id);
  }, [mode, engine]);

  const tokenRef = useRef(token);
  tokenRef.current = token;
  const logout = useCallback(() => { setUser(null); setToken(null); localStorage.removeItem('nexora.user'); localStorage.removeItem('nexora.token'); }, []);
  const liveApi = useMemo(() => createLiveApi(() => tokenRef.current, logout), [logout]);
  const api = mode === 'demo' ? engine.api : liveApi;

  const setMode = (m) => { if (m !== mode) { logout(); setModeState(m); localStorage.setItem('nexora.mode', m); } };

  const enterDemo = (role) => {
    const u = { name: { admin: 'Demo Admin', technician: 'Demo Technician', student: 'Demo Student' }[role], email: `${role}@demo`, role };
    setUser(u); localStorage.setItem('nexora.user', JSON.stringify(u));
  };
  const login = async (email, password) => {
    const res = await liveApi.login(email, password);
    tokenRef.current = res.token;
    setToken(res.token); setUser(res.user);
    localStorage.setItem('nexora.token', res.token); localStorage.setItem('nexora.user', JSON.stringify(res.user));
    return res.user;
  };

  const value = {
    mode, setMode, user, login, logout, enterDemo, api, engine, rerender: () => force((n) => n + 1),
    now: () => (mode === 'demo' ? engine.clock() : Date.now()),
    tz: 'Africa/Cairo',
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useData = () => useContext(Ctx);

/** Poll an async function. Re-runs when deps (or the data mode) change. */
export function useQuery(fn, deps = [], { interval = 3000, enabled = true } = {}) {
  const { mode } = useData();
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const ref = useRef(fn);
  ref.current = fn;
  const run = useCallback(async () => {
    try { const data = await ref.current(); setState({ data, error: null, loading: false }); }
    catch (error) { setState((s) => ({ ...s, error, loading: false })); }
  }, []);
  useEffect(() => {
    if (!enabled) return undefined;
    setState((s) => ({ ...s, loading: s.data === null }));
    run();
    const id = interval ? setInterval(run, interval) : null;
    return () => id && clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, enabled, interval, ...deps]);
  return { ...state, reload: run };
}

export const useNow = () => { const d = useData(); return d.now(); };
