// An agent session embedded in an app. The agent is its own container, reached on the same origin
// at /agent/ (Tailscale Serve in production, the Vite proxy in dev), so the browser calls it directly.
//
//   const { id } = await startAgentChat('my-skill', 'some args');   // runs apps/<id>/skills/my-skill
//   <AgentPanel chatId={id} onActivity={reload} />   // onActivity: after each tool call and turn, to refresh app data
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { markdown } from './markdown';

const BASE = '/agent/api/chats';

async function post(url: string, body: unknown): Promise<any> {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Agent unavailable (${r.status})`);
  return data;
}

/** Starts a new agent session that runs a project skill; `args` reaches the skill as $ARGUMENTS. */
export const startAgentChat = (skill: string, args?: string): Promise<{ id: string }> => post(BASE, { skill, args });

type Item =
  | { seq: number; type: 'user'; text: string; skill?: string }
  | { seq: number; type: 'text'; text: string }
  | { seq: number; type: 'tool'; id: string; summary: string }
  | { seq: number; type: 'tool_result'; id: string; isError: boolean }
  | { seq: number; type: 'error'; text: string }
  | { seq: number; type: 'done'; ok: boolean; stopped?: boolean };

export function AgentPanel({ chatId, onActivity }: { chatId: string; onActivity?: () => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [typing, setTyping] = useState(''); // reply being streamed, not yet stored
  const [busy, setBusy] = useState(true);
  const [input, setInput] = useState('');
  const [sendError, setSendError] = useState('');
  const view = useRef<HTMLDivElement>(null);
  const activity = useRef(onActivity);
  activity.current = onActivity;

  useEffect(() => {
    setItems([]);
    setTyping('');
    let last = 0;
    // EventSource replays everything after Last-Event-ID on reconnect; `last` drops repeats.
    const source = new EventSource(`${BASE}/${chatId}/events?after=0`);
    // Coalesced, so replaying a long chat on load triggers one refresh, not one per tool call.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      clearTimeout(timer);
      timer = setTimeout(() => activity.current?.(), 300);
    };
    source.onmessage = (m) => {
      const e = JSON.parse(m.data);
      if (e.type === 'status') {
        if (e.status === 'idle') changed();
        return setBusy(e.status !== 'idle');
      }
      if (e.type === 'delta') return setTyping((t) => t + e.text);
      if (!e.seq || e.seq <= last) return;
      last = e.seq;
      if (e.type === 'tool_result') changed();
      if (e.type === 'text' || e.type === 'done' || e.type === 'tool') setTyping('');
      setItems((xs) => [...xs, e]);
    };
    return () => {
      clearTimeout(timer);
      source.close();
    };
  }, [chatId]);

  useEffect(() => {
    const v = view.current;
    if (v) v.scrollTop = v.scrollHeight;
  }, [items, typing, busy]);

  // Screenshots in replies load after they're rendered; keep the end of the chat in view.
  useEffect(() => {
    const v = view.current;
    const down = () => v && (v.scrollTop = v.scrollHeight);
    v?.addEventListener('load', down, true);
    return () => v?.removeEventListener('load', down, true);
  }, []);

  const send = async (ev: FormEvent) => {
    ev.preventDefault();
    const text = input.trim();
    if (!text) return;
    setSendError('');
    try {
      await post(`${BASE}/${chatId}/messages`, { text });
      setInput('');
    } catch (err) {
      setSendError((err as Error).message);
    }
  };

  const results = new Map(items.flatMap((i) => (i.type === 'tool_result' ? [[i.id, i]] : [])));

  return (
    <section className="agent-panel">
      <div className="agent-view" ref={view}>
        {items.map((i) => {
          switch (i.type) {
            case 'user':
              return i.skill ? null : <div key={i.seq} className="agent-msg user">{i.text}</div>;
            case 'text':
              return <div key={i.seq} className="agent-msg" dangerouslySetInnerHTML={{ __html: markdown(i.text) }} />;
            case 'tool': {
              const r = results.get(i.id);
              return (
                <div key={i.seq} className="agent-tool">
                  {r ? (r.isError ? '✗' : '✓') : '▸'} {i.summary}
                </div>
              );
            }
            case 'error':
              return <div key={i.seq} className="agent-error">{i.text}</div>;
            case 'done':
              return i.ok || i.stopped ? null : <div key={i.seq} className="agent-error">The agent stopped with an error.</div>;
            default:
              return null;
          }
        })}
        {typing && <div className="agent-msg typing">{typing}</div>}
        {busy && !typing && <div className="agent-working">Thinking</div>}
      </div>
      {sendError && <div className="agent-error">{sendError}</div>}
      <form className="agent-composer" onSubmit={send}>
        <textarea
          rows={1}
          value={input}
          placeholder="Message…"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && send(e)}
        />
        <button disabled={!input.trim()}>Send</button>
      </form>
    </section>
  );
}
