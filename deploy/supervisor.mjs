// Runs the hub server as a child process and restarts it on request. Baked into the app image
// (not run from the live checkout), so a bad change to the code can't break the restart path.
//
// Control port: 127.0.0.1:8789, reachable only from containers sharing this network namespace
// (the agent). Tailscale Serve doesn't route to it.
//   POST /restart  stop the server, start it again, wait for /healthz. 200 if healthy, 500 if not.
//   GET  /logs     the server's recent output.
import { spawn } from 'node:child_process';
import http from 'node:http';

const APP_DIR = '/app';
const PORT = Number(process.env.PORT ?? 8787);
const CONTROL_PORT = 8789;
const HEALTH_TIMEOUT_MS = 30_000;
const LOG_LINES = 300;

let child = null;
let stopping = false;
let crashes = 0;
const logs = [];

function log(line) {
  logs.push(line);
  if (logs.length > LOG_LINES) logs.shift();
}

function capture(stream, out) {
  let buf = '';
  stream.on('data', (chunk) => {
    out.write(chunk);
    buf += chunk;
    const lines = buf.split('\n');
    buf = lines.pop();
    lines.forEach(log);
  });
}

function start() {
  stopping = false;
  log(`[supervisor] starting hub`);
  const c = spawn(`${APP_DIR}/node_modules/.bin/tsx`, ['server/index.ts'], { cwd: APP_DIR, env: process.env });
  child = c;
  capture(c.stdout, process.stdout);
  capture(c.stderr, process.stderr);
  let done = false;
  const onDone = (why) => {
    if (done) return;
    done = true;
    log(`[supervisor] hub exited (${why})`);
    if (child === c) child = null;
    c.emit('done');
    if (stopping) return;
    // Crashed on its own, or never started (e.g. before the first deploy): retry with backoff.
    const delay = Math.min(30_000, 1000 * 2 ** crashes++);
    setTimeout(() => !child && !stopping && start(), delay);
  };
  // 'error' covers a missing tsx (before the first deploy), where 'exit' may never fire.
  c.on('error', (e) => onDone(e.message));
  c.on('exit', (code, signal) => onDone(signal ?? code));
}

function stop() {
  if (!child) return Promise.resolve();
  stopping = true;
  const c = child;
  return new Promise((resolve) => {
    const kill = setTimeout(() => c.kill('SIGKILL'), 5000);
    c.once('done', () => (clearTimeout(kill), resolve()));
    c.kill('SIGTERM');
  });
}

async function healthy() {
  const until = Date.now() + HEALTH_TIMEOUT_MS;
  while (Date.now() < until) {
    if (!child) return false; // exited during startup
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/healthz`);
      if (r.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

let restarting = Promise.resolve();

http
  .createServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/restart') {
      const run = restarting.then(async () => {
        await stop();
        logs.length = 0;
        crashes = 0;
        start();
        return healthy();
      });
      restarting = run.catch(() => {});
      const ok = await run;
      res.writeHead(ok ? 200 : 500, { 'content-type': 'text/plain' });
      return res.end(ok ? 'healthy\n' : `not healthy. Recent output:\n${logs.join('\n')}\n`);
    }
    if (req.method === 'GET' && req.url === '/logs') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      return res.end(logs.join('\n') + '\n');
    }
    res.writeHead(404).end();
  })
  .listen(CONTROL_PORT, '127.0.0.1');

for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => stop().then(() => process.exit(0)));

start();
