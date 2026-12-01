import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../src/App.jsx';
import { DataProvider } from '../src/lib/data.jsx';
import { LangProvider } from '../src/lib/i18n.jsx';
import { createDemoEngine } from '../src/lib/demo/engine.js';
import { AR } from '../src/lib/ar.js';

const mount = (path, role = 'admin', lang = 'en') => {
  localStorage.setItem('nexora.mode', 'demo');
  localStorage.setItem('nexora.lang', lang);
  localStorage.setItem('nexora.user', JSON.stringify({ name: 'Demo', email: `${role}@demo`, role }));
  return render(<MemoryRouter initialEntries={[path]}><LangProvider><DataProvider><App /></DataProvider></LangProvider></MemoryRouter>);
};
beforeEach(() => { cleanup(); localStorage.clear(); });

describe('demo engine', () => {
  it('produces 12 rooms with sensible live data and savings', async () => {
    const e = createDemoEngine();
    for (let i = 0; i < 30; i++) e.tick(1000);
    const rooms = await e.api.rooms();
    expect(rooms).toHaveLength(12);
    expect(rooms.every((r) => typeof r.state.temp === 'number')).toBe(true);
    const week = await e.api.energy('week');
    expect(week.totals.kwh_saved).toBeGreaterThan(0);
    expect(week.daily).toHaveLength(7);
    expect(week.by_building).toHaveLength(3);
    const heat = await e.api.heatmap();
    expect(heat.cells.length).toBeGreaterThan(20);
  });

  it('manual override and manual inputs drive the rules', async () => {
    const e = createDemoEngine();
    e.setSpeed(1);
    await e.api.setControl('room-02', 'light', 'on');
    e.tick(1000);
    expect((await e.api.room('room-02')).room.state.light_on).toBe(true);
    await e.api.setControl('room-02', 'light', 'auto');
    e.setManual('room-03', { on: true, temp: 35, lux: 50, occupied: true });
    e.tick(1000);
    const r = (await e.api.room('room-03')).room;
    expect(r.state.light_on && r.state.fan_on && r.state.door_open).toBe(true);
    e.setManual('room-03', { occupied: false });
    for (let i = 0; i < 400; i++) e.tick(1000); // 5+ minutes of motion timeout at 1x
    expect((await e.api.room('room-03')).room.state.light_on).toBe(false);
  });

  it('device failure raises an alert', async () => {
    const e = createDemoEngine();
    e.setOffline('room-04', true);
    e.tick(1000);
    const a = await e.api.alerts('open');
    expect(a.alerts.some((x) => x.room_id === 'room-04' && x.type === 'device_offline')).toBe(true);
  });
});

describe('pages render (demo mode)', () => {
  const pages = [
    ['/app', 'Campus overview'], ['/app/rooms/room-02', 'Devices'], ['/app/energy', 'How the numbers are calculated'],
    ['/app/control', 'Control panel'], ['/app/alerts', 'Alerts'], ['/app/analytics', 'Occupancy heatmap'],
    ['/app/leaderboard', 'Faculties'], ['/app/roi', 'ROI calculator'], ['/app/report', 'Monthly sustainability report'], ['/app/settings', 'Device rules'],
  ];
  for (const [path, text] of pages) {
    it(`${path} shows "${text}"`, async () => {
      mount(path);
      expect((await screen.findAllByText(text, {}, { timeout: 4000 })).length).toBeGreaterThan(0);
    });
  }

  it('landing page and login render', async () => {
    localStorage.setItem('nexora.mode', 'demo');
    render(<MemoryRouter initialEntries={['/']}><LangProvider><DataProvider><App /></DataProvider></LangProvider></MemoryRouter>);
    expect(await screen.findByText(/Classrooms that switch themselves off/)).toBeTruthy();
    cleanup();
    render(<MemoryRouter initialEntries={['/login']}><LangProvider><DataProvider><App /></DataProvider></LangProvider></MemoryRouter>);
    expect(await screen.findByText(/Admin: everything/)).toBeTruthy();
  });

  it('student only gets the free-rooms page', async () => {
    mount('/app/energy', 'student');
    expect((await screen.findAllByText('Free rooms for studying', {}, { timeout: 4000 })).length).toBeGreaterThan(0);
  });

  it('Arabic mode switches direction and text', async () => {
    mount('/app', 'admin', 'ar');
    expect((await screen.findAllByText(AR['Campus overview'], {}, { timeout: 4000 })).length).toBeGreaterThan(0);
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('control buttons change a device from the room page', async () => {
    mount('/app/rooms/room-02');
    await screen.findByText('Devices');
    const onBtns = await screen.findAllByRole('tab', { name: 'On' });
    fireEvent.click(onBtns[0]);
    await waitFor(() => expect(screen.getAllByText('ON').length).toBeGreaterThan(0), { timeout: 4000 });
  });
});
