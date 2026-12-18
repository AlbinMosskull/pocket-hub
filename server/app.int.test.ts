import { beforeAll, describe, expect, it, vi } from 'vitest';
import { app } from './app';
import { apps } from './apps';
import { db, migrate } from './db';

// Real app, real registry, real migrations, on a fresh DB in a temp DATA_DIR (test/setup.ts).
beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  migrate(db, apps);
});

const as = (login?: string) => (login ? { headers: { 'Tailscale-User-Login': login } } : {});

describe('hub', () => {
  it('serves /healthz without identity', async () => {
    const res = await app.request('/healthz');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
  });

  it('puts everything else behind auth', async () => {
    for (const path of ['/api/me', '/api/hello/greeting', '/', '/anything']) {
      expect((await app.request(path)).status, path).toBe(403);
      expect((await app.request(path, as('stranger@x'))).status, path).toBe(403);
    }
  });

  it('returns the current user', async () => {
    const res = await app.request('/api/me', as('me@test'));
    expect(await res.json()).toEqual({ login: 'me@test', name: 'me@test' });
  });

  it('mounts every registered app under /api/<id> with its tables migrated', async () => {
    const greet = await app.request('/api/hello/greeting', as('me@test'));
    expect(await greet.json()).toEqual({ text: 'Hello me@test', waves: 0 });
    const wave = await app.request('/api/hello/wave', { method: 'POST', ...as('me@test') });
    expect(await wave.json()).toEqual({ waves: 1 });
  });
});
