#!/usr/bin/env node
// Screenshots a hub page as the phone shows it, so the agent can check UI changes and show them.
// Always dark: it's the only mode the user uses. Baked into the agent image as `hub-screenshot`;
// the browser comes with the image, the `playwright` library from the checkout's node_modules.
//
//   hub-screenshot [path-or-url] [--full] [--wait ms] [--name label]
//
//   path   a hub path such as /hello (default /), served by the live hub on 127.0.0.1:$PORT
//   url    any http(s) URL, e.g. a dev server started for a change that isn't deployed yet
//
// Prints where the PNG went and the Markdown that shows it in the chat.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    full: { type: 'boolean' },
    wait: { type: 'string', default: '500' },
    name: { type: 'string' },
  },
});
const target = positionals[0] ?? '/';
const url = /^https?:\/\//.test(target)
  ? target
  : `http://127.0.0.1:${process.env.PORT ?? 8787}${target.startsWith('/') ? '' : '/'}${target}`;

const workspace = process.env.AGENT_WORKSPACE ?? '/app';
const { chromium } = createRequire(path.join(workspace, 'package.json'))('playwright');

const dir = path.join(process.env.AGENT_STATE ?? '/state', 'shots');
fs.mkdirSync(dir, { recursive: true });
const label = (opts.name ?? new URL(url).pathname).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const file = `${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${label || 'home'}.png`;

// The hub trusts Tailscale's login header; send it only to the hub on this machine, never to
// other sites the page loads from.
const user = (process.env.ALLOWED_USERS ?? '').split(',')[0].trim() || process.env.DEV_USER;
const local = (u) => ['127.0.0.1', 'localhost'].includes(new URL(u).hostname);

const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
try {
  const context = await browser.newContext({
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'dark',
    serviceWorkers: 'block',
  });
  if (user)
    await context.route('**/*', (route) => {
      const req = route.request();
      return local(req.url())
        ? route.continue({ headers: { ...req.headers(), 'tailscale-user-login': user } })
        : route.continue();
    });
  const page = await context.newPage();
  const res = await page.goto(url, { waitUntil: 'networkidle', timeout: 30_000 });
  if (res && !res.ok()) console.error(`warning: ${url} answered ${res.status()}`);
  await page.waitForTimeout(Number(opts.wait) || 0);
  await page.screenshot({ path: path.join(dir, file), fullPage: !!opts.full });
} finally {
  await browser.close();
}

console.log(`Saved ${path.join(dir, file)} (${url})`);
console.log(`Look at it with Read; show it in the chat with: ![${label || 'home'}](shots/${file})`);
