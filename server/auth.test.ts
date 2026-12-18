import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { createAuth } from './auth';
import type { AppEnv } from './types';

const appWith = (opts: Parameters<typeof createAuth>[0]) =>
  new Hono<AppEnv>().use('*', createAuth(opts)).get('/', (c) => c.json(c.get('user')));

const get = (app: Hono<AppEnv>, headers: Record<string, string> = {}) =>
  app.request('/', { headers });

describe('auth', () => {
  const app = appWith({ allowed: ['me@x'], production: true });

  it('lets an allowed Tailscale login in and passes on the display name', async () => {
    const res = await get(app, { 'Tailscale-User-Login': 'me@x', 'Tailscale-User-Name': 'Me' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ login: 'me@x', name: 'Me' });
  });

  it('falls back to the login as name', async () => {
    const res = await get(app, { 'Tailscale-User-Login': 'me@x' });
    expect(await res.json()).toEqual({ login: 'me@x', name: 'me@x' });
  });

  it('rejects other logins and requests without identity', async () => {
    expect((await get(app, { 'Tailscale-User-Login': 'other@x' })).status).toBe(403);
    expect((await get(app)).status).toBe(403);
  });

  it('uses DEV_USER only outside production', async () => {
    const dev = appWith({ allowed: ['me@x'], production: false, devUser: 'me@x' });
    expect((await get(dev)).status).toBe(200);
    const prod = appWith({ allowed: ['me@x'], production: true, devUser: 'me@x' });
    expect((await get(prod)).status).toBe(403);
  });

  it('prefers the Tailscale header over DEV_USER', async () => {
    const dev = appWith({ allowed: ['me@x'], production: false, devUser: 'me@x' });
    expect((await get(dev, { 'Tailscale-User-Login': 'other@x' })).status).toBe(403);
  });
});
