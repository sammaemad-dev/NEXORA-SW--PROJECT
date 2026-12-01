// Live API client. Same surface as the demo engine (lib/demo/engine.js), so pages never care which one they use.
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

export function createLiveApi(getToken, onUnauthorized) {
  async function call(path, { method = 'GET', body, text } = {}) {
    const headers = {};
    const token = getToken();
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (text !== undefined) headers['content-type'] = 'text/csv';
    let res;
    try {
      res = await fetch(`${BASE}/api${path}`, { method, headers, body: text ?? (body !== undefined ? JSON.stringify(body) : undefined) });
    } catch {
      throw new ApiError(0, 'network_error');
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && token) onUnauthorized?.();
    if (!res.ok) throw new ApiError(res.status, data.error ?? 'error');
    return data;
  }
  const qs = (o) => { const p = new URLSearchParams(Object.entries(o).filter(([, v]) => v != null)); const s = p.toString(); return s ? `?${s}` : ''; };

  return {
    live: true,
    login: (email, password) => call('/auth/login', { method: 'POST', body: { email, password } }),
    me: () => call('/auth/me'),
    rooms: async () => (await call('/rooms')).rooms,
    room: (id) => call(`/rooms/${id}`),
    telemetry: (id, range) => call(`/rooms/${id}/telemetry${qs({ range })}`),
    setControl: (id, device, mode) => call(`/rooms/${id}/controls`, { method: 'POST', body: { device, mode } }),
    energy: (range) => call(`/energy/summary${qs({ range })}`),
    heatmap: (roomId) => call(`/analytics/heatmap${qs({ room_id: roomId })}`),
    utilization: () => call('/analytics/utilization'),
    alerts: (status) => call(`/alerts${qs({ status })}`),
    resolveAlert: (id) => call(`/alerts/${id}/resolve`, { method: 'POST' }),
    settings: async () => (await call('/settings')).settings,
    saveSettings: async (patch) => (await call('/settings', { method: 'PUT', body: patch })).settings,
    publicStats: () => call('/public/stats'),
    importSchedule: (csv, replace) => call(`/schedules/import${qs({ replace: replace ? 'true' : null })}`, { method: 'POST', text: csv }),
    rotateKey: (roomId) => call(`/rooms/${roomId}/rotate-key`, { method: 'POST' }),
  };
}
