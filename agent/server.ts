// The agent: a chat page plus a runner that hands each message to Claude Code (headless) working in
// the live checkout. Runs in its own container, so restarting or breaking the hub doesn't touch it.
// Reached at https://hub.<tailnet>.ts.net/agent/ via Tailscale Serve.
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allowedLogin, clip, skillPrompt, textDelta, toEvents, type ChatEvent, type StoredEvent } from './events';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.AGENT_PORT ?? 8788);
const HOST = process.env.AGENT_HOST ?? '127.0.0.1';
const STATE = process.env.AGENT_STATE ?? '/state';
const WORKSPACE = process.env.AGENT_WORKSPACE ?? '/app';
const CLAUDE = process.env.CLAUDE_BIN ?? 'claude';
const AUTH = {
  allowed: (process.env.ALLOWED_USERS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  production: process.env.NODE_ENV === 'production',
  devUser: process.env.DEV_USER,
};
const INSTRUCTIONS = fs.readFileSync(path.join(HERE, 'instructions.md'), 'utf8');
const SETTINGS = path.join(HERE, 'settings.json');
const PAGE = fs.readFileSync(path.join(HERE, 'index.html'));

// ---------------------------------------------------------------- chats (JSON + JSONL on disk)

type Status = 'idle' | 'queued' | 'running';
type Meta = { id: string; title: string; created: string; updated: string; sessionId: string; hasSession: boolean };
type Chat = { meta: Meta; status: Status; events: StoredEvent[]; listeners: Set<(data: string) => void> };

const CHATS = path.join(STATE, 'chats');
fs.mkdirSync(CHATS, { recursive: true });
const chats = new Map<string, Chat>();

for (const f of fs.readdirSync(CHATS).filter((f) => f.endsWith('.json'))) {
  const meta: Meta = JSON.parse(fs.readFileSync(path.join(CHATS, f), 'utf8'));
  const log = path.join(CHATS, `${meta.id}.jsonl`);
  const events = fs.existsSync(log)
    ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as StoredEvent)
    : [];
  chats.set(meta.id, { meta, status: 'idle', events, listeners: new Set() });
}

const saveMeta = (c: Chat) => fs.writeFileSync(path.join(CHATS, `${c.meta.id}.json`), JSON.stringify(c.meta, null, 2));

function broadcast(c: Chat, payload: object, id?: number) {
  const data = `${id !== undefined ? `id: ${id}\n` : ''}data: ${JSON.stringify(payload)}\n\n`;
  for (const send of c.listeners) send(data);
}

function append(c: Chat, e: ChatEvent) {
  const stored = { ...e, seq: c.events.length + 1, t: new Date().toISOString() } as StoredEvent;
  c.events.push(stored);
  fs.appendFileSync(path.join(CHATS, `${c.meta.id}.jsonl`), JSON.stringify(stored) + '\n');
  c.meta.updated = stored.t;
  saveMeta(c);
  broadcast(c, stored, stored.seq);
}

function setStatus(c: Chat, status: Status) {
  c.status = status;
  broadcast(c, { type: 'status', status });
}

function createChat(text: string): Chat {
  const now = new Date().toISOString();
  const title = text.replace(/\s+/g, ' ').trim().slice(0, 80);
  const meta: Meta = { id: crypto.randomUUID(), title, created: now, updated: now, sessionId: crypto.randomUUID(), hasSession: false };
  const c: Chat = { meta, status: 'idle', events: [], listeners: new Set() };
  chats.set(meta.id, c);
  saveMeta(c);
  return c;
}

// ---------------------------------------------------------------- runner: one turn at a time

// One checkout, so one task at a time. Messages sent meanwhile wait in this queue.
const queue: { chat: Chat; text: string }[] = [];
let running: { chat: Chat; proc: ChildProcess; stopped: boolean } | null = null;

function send(c: Chat, text: string, skill?: string) {
  append(c, { type: 'user', text, ...(skill && { skill }) });
  queue.push({ chat: c, text });
  if (running) setStatus(c, c === running.chat ? 'running' : 'queued');
  pump();
}

function pump() {
  if (running || !queue.length) return;
  const { chat, text } = queue.shift()!;
  runTurn(chat, text);
}

function runTurn(c: Chat, text: string) {
  const args = [
    '-p',
    '--output-format', 'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--permission-mode', 'bypassPermissions',
    '--settings', SETTINGS,
    '--append-system-prompt', INSTRUCTIONS,
    ...(c.meta.hasSession ? ['--resume', c.meta.sessionId] : ['--session-id', c.meta.sessionId]),
  ];
  const proc = spawn(CLAUDE, args, { cwd: WORKSPACE, env: process.env, stdio: ['pipe', 'pipe', 'pipe'] });
  const run = { chat: c, proc, stopped: false };
  running = run;
  setStatus(c, 'running');

  let finished = false;
  let stderr = '';
  let buf = '';
  proc.stdin.end(text);
  proc.stderr.on('data', (d) => (stderr = (stderr + d).slice(-4000)));
  proc.stdout.on('data', (d) => {
    buf += d;
    const lines = buf.split('\n');
    buf = lines.pop()!;
    for (const line of lines) {
      if (!line.trim()) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (msg.session_id && !c.meta.hasSession) {
        c.meta.hasSession = true;
        saveMeta(c);
      }
      const delta = textDelta(msg);
      if (delta) broadcast(c, { type: 'delta', text: delta });
      for (const e of toEvents(msg)) {
        if (e.type === 'done') {
          finished = true;
          append(c, { ...e, stopped: run.stopped || undefined });
        } else append(c, e);
      }
    }
  });

  const end = (code: number | null, err?: Error) => {
    if (running !== run) return; // already handled
    if (!finished) {
      if (!run.stopped && (err || code !== 0))
        append(c, { type: 'error', text: clip(err?.message ?? (stderr.trim() || `claude exited with code ${code}`)) });
      append(c, { type: 'done', ok: false, stopped: run.stopped || undefined });
    }
    running = null;
    setStatus(c, queue.some((q) => q.chat === c) ? 'queued' : 'idle');
    pump();
  };
  proc.on('error', (err) => end(null, err));
  proc.on('close', (code) => end(code));
}

function stop(c: Chat) {
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i].chat === c) queue.splice(i, 1);
  if (running?.chat === c) {
    const { proc } = running;
    running.stopped = true;
    proc.kill('SIGINT');
    setTimeout(() => proc.exitCode === null && proc.kill('SIGTERM'), 5000);
    setTimeout(() => proc.exitCode === null && proc.kill('SIGKILL'), 10000);
  } else setStatus(c, 'idle');
}

// ---------------------------------------------------------------- first deploy of a fresh checkout

if (fs.existsSync(path.join(WORKSPACE, '.git')) && !fs.existsSync(path.join(WORKSPACE, '.git/hub-deploys'))) {
  console.log('no deploy recorded yet: running hub-deploy (log in state/bootstrap.log)');
  const out = fs.openSync(path.join(STATE, 'bootstrap.log'), 'w');
  spawn('hub-deploy', [], { cwd: WORKSPACE, stdio: ['ignore', out, out] })
    .on('error', (e) => console.log(`initial deploy could not start: ${e.message}`))
    .on('close', (code) => console.log(`initial deploy ${code === 0 ? 'succeeded' : 'FAILED (see state/bootstrap.log)'}`));
}

// ---------------------------------------------------------------- HTTP

const json = (res: http.ServerResponse, status: number, body: unknown) =>
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));

async function readJson(req: http.IncomingMessage): Promise<any> {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 1_000_000) throw new Error('too large');
  }
  return body ? JSON.parse(body) : {};
}

const listItem = (c: Chat) => ({ ...c.meta, status: c.status });

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  // Serve may or may not strip the /agent prefix; accept both.
  const p = url.pathname.replace(/^\/agent(?=\/|$)/, '') || '/';

  if (p === '/healthz') return json(res, 200, { ok: true });

  const header = req.headers['tailscale-user-login'];
  if (!allowedLogin(Array.isArray(header) ? header[0] : header, AUTH)) return res.writeHead(403).end('Forbidden');

  try {
    if (req.method === 'GET' && p === '/')
      return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }).end(PAGE);

    // Screenshots taken by hub-screenshot, shown in chat messages as ![](shots/<file>).
    const shot = p.match(/^\/shots\/([\w-]+\.png)$/);
    if (req.method === 'GET' && shot) {
      const file = path.join(STATE, 'shots', shot[1]);
      if (!fs.existsSync(file)) return json(res, 404, { error: 'not found' });
      return res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'private, max-age=31536000, immutable' }).end(fs.readFileSync(file));
    }

    if (req.method === 'GET' && p === '/api/chats')
      return json(res, 200, [...chats.values()].map(listItem).sort((a, b) => b.updated.localeCompare(a.updated)));

    // Starts a chat with a message ({ text }) or by running a project skill ({ skill, args? }); the
    // latter is how hub apps open an agent session of their own.
    if (req.method === 'POST' && p === '/api/chats') {
      const body = await readJson(req);
      if (body.skill !== undefined) {
        const text = skillPrompt(body.skill, body.args, (name) =>
          fs.existsSync(path.join(WORKSPACE, '.claude/skills', name, 'SKILL.md')),
        );
        if (typeof text !== 'string') return json(res, 400, text);
        const c = createChat(text);
        send(c, text, body.skill);
        return json(res, 201, listItem(c));
      }
      const { text } = body;
      if (typeof text !== 'string' || !text.trim()) return json(res, 400, { error: 'text required' });
      const c = createChat(text);
      send(c, text);
      return json(res, 201, listItem(c));
    }

    const m = p.match(/^\/api\/chats\/([\w-]+)(\/\w+)?$/);
    const c = m && chats.get(m[1]);
    if (!m || !c) return json(res, 404, { error: 'not found' });
    const action = m[2];

    if (req.method === 'GET' && !action) return json(res, 200, listItem(c));

    if (req.method === 'POST' && action === '/messages') {
      const { text } = await readJson(req);
      if (typeof text !== 'string' || !text.trim()) return json(res, 400, { error: 'text required' });
      send(c, text);
      return json(res, 202, listItem(c));
    }

    if (req.method === 'POST' && action === '/stop') {
      stop(c);
      return json(res, 202, listItem(c));
    }

    if (req.method === 'GET' && action === '/events') {
      // Server-sent events: replay what the client hasn't seen, then stream live. EventSource
      // reconnects on its own with Last-Event-ID, so a locked phone catches up when it wakes.
      const after = Number(req.headers['last-event-id'] ?? url.searchParams.get('after') ?? 0) || 0;
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'x-accel-buffering': 'no' });
      for (const e of c.events.slice(after)) res.write(`id: ${e.seq}\ndata: ${JSON.stringify(e)}\n\n`);
      res.write(`data: ${JSON.stringify({ type: 'status', status: c.status })}\n\n`);
      const listener = (data: string) => res.write(data);
      c.listeners.add(listener);
      const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
      req.on('close', () => (c.listeners.delete(listener), clearInterval(ping)));
      return;
    }

    return json(res, 404, { error: 'not found' });
  } catch (e) {
    return json(res, 400, { error: (e as Error).message });
  }
});

server.listen(PORT, HOST, () => console.log(`agent listening on http://${HOST}:${PORT}`));
