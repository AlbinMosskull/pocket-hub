// Turns Claude Code's `--output-format stream-json` messages into the chat events the page shows.
// Kept free of I/O so it can be unit tested.

/** Persisted in the chat log, in order. `seq` and `t` are added when stored. */
export type ChatEvent =
  | { type: 'user'; text: string; skill?: string }
  | { type: 'text'; text: string }
  | { type: 'tool'; id: string; name: string; summary: string; input: string }
  | { type: 'tool_result'; id: string; isError: boolean; output: string }
  | { type: 'done'; ok: boolean; stopped?: boolean; costUsd?: number; ms?: number }
  | { type: 'error'; text: string };

export type StoredEvent = ChatEvent & { seq: number; t: string };

const MAX_OUTPUT = 4000;

const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;

/** Strips terminal colour codes and shortens long output. */
export const clip = (raw: string, n = MAX_OUTPUT) => {
  const s = raw.replace(ANSI, '');
  return s.length > n ? `${s.slice(0, n)}\n… (${s.length - n} more chars)` : s;
};

const rel = (p: unknown) => String(p ?? '').replace(/^\/app\//, '');
const oneLine = (s: unknown, n = 100) => {
  const line = String(s ?? '').split('\n')[0];
  return line.length > n ? `${line.slice(0, n)}…` : line;
};

/** A short, human line for a tool call, e.g. "Editing apps/hello/web.tsx". */
export function summarizeTool(name: string, input: Record<string, unknown>): string {
  switch (name) {
    case 'Read':
      return `Reading ${rel(input.file_path)}`;
    case 'Edit':
    case 'MultiEdit':
      return `Editing ${rel(input.file_path)}`;
    case 'Write':
      return `Writing ${rel(input.file_path)}`;
    case 'Bash':
      return input.description ? oneLine(input.description) : `$ ${oneLine(input.command)}`;
    case 'Grep':
      return `Searching for "${oneLine(input.pattern, 60)}"`;
    case 'Glob':
      return `Finding ${oneLine(input.pattern, 60)}`;
    case 'WebFetch':
      return `Fetching ${oneLine(input.url, 80)}`;
    case 'WebSearch':
      return `Searching the web for "${oneLine(input.query, 60)}"`;
    case 'TodoWrite':
      return 'Updating its plan';
    case 'Task':
    case 'Agent':
      return `Delegating: ${oneLine(input.description, 80)}`;
    default:
      return name;
  }
}

type Block = { type: string; [k: string]: any };
type StreamMessage = { type: string; subtype?: string; parent_tool_use_id?: string | null; [k: string]: any };

function resultText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content))
    return content.map((c: Block) => (c.type === 'text' ? c.text : `[${c.type}]`)).join('\n');
  return '';
}

/** Chat events for one stream-json message. Subagent traffic is left out to keep the chat readable. */
export function toEvents(msg: StreamMessage): ChatEvent[] {
  if (msg.parent_tool_use_id) return [];
  const blocks: Block[] = Array.isArray(msg.message?.content) ? msg.message.content : [];

  if (msg.type === 'assistant')
    return blocks.flatMap((b): ChatEvent[] => {
      if (b.type === 'text' && b.text.trim()) return [{ type: 'text', text: b.text }];
      if (b.type === 'tool_use')
        return [
          {
            type: 'tool',
            id: b.id,
            name: b.name,
            summary: summarizeTool(b.name, b.input ?? {}),
            input: clip(b.name === 'Bash' ? String(b.input?.command ?? '') : JSON.stringify(b.input, null, 2)),
          },
        ];
      return [];
    });

  if (msg.type === 'user')
    return blocks
      .filter((b) => b.type === 'tool_result')
      .map((b) => ({ type: 'tool_result', id: b.tool_use_id, isError: !!b.is_error, output: clip(resultText(b.content)) }));

  if (msg.type === 'result') {
    const done: ChatEvent = { type: 'done', ok: !msg.is_error, costUsd: msg.total_cost_usd, ms: msg.duration_ms };
    return msg.is_error && msg.result ? [{ type: 'error', text: clip(String(msg.result)) }, done] : [done];
  }

  return [];
}

/** Text being typed right now (from --include-partial-messages), or null. Not persisted. */
export function textDelta(msg: StreamMessage): string | null {
  if (msg.type !== 'stream_event' || msg.parent_tool_use_id) return null;
  const e = msg.event;
  return e?.type === 'content_block_delta' && e.delta?.type === 'text_delta' ? e.delta.text : null;
}

/** The Tailscale login if it's allowed, else null. DEV_USER stands in outside production. */
export function allowedLogin(
  header: string | undefined,
  { allowed, production, devUser }: { allowed: string[]; production: boolean; devUser?: string },
): string | null {
  const login = header ?? (production ? undefined : devUser || undefined);
  return login && allowed.includes(login) ? login : null;
}

/**
 * The first message of a chat that starts by running a skill, e.g. "/ask-about-day 42", or an error.
 * `exists` says whether the skill is installed; the caller knows where skills live.
 */
export function skillPrompt(skill: unknown, args: unknown, exists: (name: string) => boolean): string | { error: string } {
  if (typeof skill !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(skill)) return { error: 'bad skill name' };
  if (args !== undefined && (typeof args !== 'string' || args.length > 500 || /[\r\n]/.test(args)))
    return { error: 'args must be one line of text' };
  if (!exists(skill)) return { error: `no skill named ${skill}` };
  return args?.trim() ? `/${skill} ${args.trim()}` : `/${skill}`;
}
