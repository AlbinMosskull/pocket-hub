import type { MiddlewareHandler } from 'hono';
import { config } from './config';
import type { AppEnv } from './types';

type AuthOptions = { allowed: string[]; production: boolean; devUser?: string };

// Tailscale Serve sets these headers. The app only listens on 127.0.0.1 inside the
// tailscale container's network, so Serve is the only way in.
export const createAuth =
  ({ allowed, production, devUser }: AuthOptions): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const login = c.req.header('Tailscale-User-Login') ?? (production ? undefined : devUser);
    if (!login || !allowed.includes(login)) return c.text('Forbidden', 403);
    c.set('user', { login, name: c.req.header('Tailscale-User-Name') ?? login });
    await next();
  };

export const auth = createAuth({
  allowed: config.ALLOWED_USERS,
  production: config.NODE_ENV === 'production',
  devUser: config.DEV_USER,
});
