import { Hono } from 'hono';
import { db } from '../../server/db';
import type { AppEnv, ServerApp } from '../../server/types';

const countWaves = () =>
  (db.prepare('SELECT count(*) AS n FROM hello_waves').get() as { n: number }).n;

export const routes = new Hono<AppEnv>()
  .get('/greeting', (c) => c.json({ text: `Hello ${c.get('user').name}`, waves: countWaves() }))
  .post('/wave', (c) => {
    db.prepare('INSERT INTO hello_waves (login) VALUES (?)').run(c.get('user').login);
    return c.json({ waves: countWaves() });
  });

export default {
  id: 'hello',
  routes,
  migrations: new URL('./migrations/', import.meta.url),
} satisfies ServerApp;
