import { describe, expect, it } from 'vitest';
import { allowedLogin, skillPrompt, summarizeTool, textDelta, toEvents } from './events';

describe('toEvents', () => {
  it('turns assistant text and tool calls into chat events', () => {
    const events = toEvents({
      type: 'assistant',
      message: {
        content: [
          { type: 'text', text: 'Looking.' },
          { type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'npm test', description: 'Run tests' } },
          { type: 'thinking', thinking: 'hidden' },
        ],
      },
    });
    expect(events).toEqual([
      { type: 'text', text: 'Looking.' },
      { type: 'tool', id: 't1', name: 'Bash', summary: 'Run tests', input: 'npm test' },
    ]);
  });

  it('turns tool results into results for the matching call', () => {
    const events = toEvents({
      type: 'user',
      message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: [{ type: 'text', text: 'boom' }] }] },
    });
    expect(events).toEqual([{ type: 'tool_result', id: 't1', isError: true, output: 'boom' }]);
  });

  it('strips terminal colour codes from output', () => {
    const msg = { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't', content: '\x1b[31mFAIL\x1b[39m x' }] } };
    expect(toEvents(msg)).toEqual([{ type: 'tool_result', id: 't', isError: false, output: 'FAIL x' }]);
  });

  it('ends a turn with done, preceded by the error text when it failed', () => {
    expect(toEvents({ type: 'result', is_error: false, total_cost_usd: 0.1, duration_ms: 5 })).toEqual([
      { type: 'done', ok: true, costUsd: 0.1, ms: 5 },
    ]);
    expect(toEvents({ type: 'result', is_error: true, result: 'limit reached' })[0]).toEqual({
      type: 'error',
      text: 'limit reached',
    });
  });

  it('leaves out subagent traffic', () => {
    const msg = { type: 'assistant', parent_tool_use_id: 'x', message: { content: [{ type: 'text', text: 'hi' }] } };
    expect(toEvents(msg)).toEqual([]);
  });
});

it('summarizes tools with paths relative to the checkout', () => {
  expect(summarizeTool('Edit', { file_path: '/app/apps/hello/web.tsx' })).toBe('Editing apps/hello/web.tsx');
  expect(summarizeTool('Bash', { command: 'git status\ngit log' })).toBe('$ git status');
});

it('extracts typed text from partial messages', () => {
  const delta = { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hel' } } };
  expect(textDelta(delta)).toBe('Hel');
  expect(textDelta({ type: 'assistant' })).toBeNull();
});

describe('allowedLogin', () => {
  const opts = { allowed: ['me@x'], production: true, devUser: 'me@x' };
  it('accepts only allowed Tailscale logins', () => {
    expect(allowedLogin('me@x', opts)).toBe('me@x');
    expect(allowedLogin('other@x', opts)).toBeNull();
  });
  it('honours DEV_USER only outside production', () => {
    expect(allowedLogin(undefined, opts)).toBeNull();
    expect(allowedLogin(undefined, { ...opts, production: false })).toBe('me@x');
  });
});

describe('skillPrompt', () => {
  const exists = (name: string) => name === 'ask-about-day';
  it('builds the slash command, with or without args', () => {
    expect(skillPrompt('ask-about-day', undefined, exists)).toBe('/ask-about-day');
    expect(skillPrompt('ask-about-day', ' 42 ', exists)).toBe('/ask-about-day 42');
  });
  it('rejects bad names, multi-line args and unknown skills', () => {
    expect(skillPrompt('../etc', undefined, exists)).toEqual({ error: 'bad skill name' });
    expect(skillPrompt('ask-about-day', '1\n2', exists)).toEqual({ error: 'args must be one line of text' });
    expect(skillPrompt('nope', undefined, exists)).toEqual({ error: 'no skill named nope' });
  });
});
