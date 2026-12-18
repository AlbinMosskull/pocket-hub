import { serve } from '@hono/node-server';
import path from 'node:path';
import { scheduleBackups } from './backup';
import { config } from './config';
import { db, migrate } from './db';
import { apps } from './apps';
import { app } from './app';

migrate(db, apps);
if (config.NODE_ENV === 'production') scheduleBackups(db, path.join(config.DATA_DIR, 'backups'));

serve({ fetch: app.fetch, port: config.PORT, hostname: config.HOST }, (info) =>
  console.log(`hub listening on http://${config.HOST}:${info.port} (${config.NODE_ENV})`),
);
