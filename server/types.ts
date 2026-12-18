import type { Hono } from 'hono';

export type User = { login: string; name: string };
export type AppEnv = { Variables: { user: User } };

/** What every app's server.ts default-exports. */
export type ServerApp = {
  id: string;
  routes: Hono<AppEnv, any, any>;
  migrations?: URL;
};
