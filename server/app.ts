import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { config } from './config';
import { auth } from './auth';
import { apps } from './apps';
import type { AppEnv } from './types';

const started = Date.now();

export const app = new Hono<AppEnv>();

// Before auth, so it can be checked without identity headers.
app.get('/healthz', (c) =>
  c.json({
    ok: true,
    version: process.env.npm_package_version ?? 'dev',
    uptime: Math.round((Date.now() - started) / 1000),
  }),
);

app.use('*', auth);
app.get('/api/me', (c) => c.json(c.get('user')));
for (const a of apps) app.route(`/api/${a.id}`, a.routes);

if (config.NODE_ENV === 'production') {
  app.use('*', serveStatic({ root: './web/dist' }));
  app.get('*', serveStatic({ path: './web/dist/index.html' })); // client-side routes
}
