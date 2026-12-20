import { useEffect, useState } from 'react';
import { hc } from 'hono/client';
import type { routes } from './server'; // type-only: no server code reaches the browser
import type { WebApp } from '../../web/apps';
import { Hand } from 'lucide-react';

const api = hc<typeof routes>('/api/hello');

function HelloPage() {
  const [text, setText] = useState('Loading…');
  const [waves, setWaves] = useState(0);

  useEffect(() => {
    api.greeting.$get().then((r) => r.json()).then((d) => {
      setText(d.text);
      setWaves(d.waves);
    });
  }, []);

  const wave = async () => setWaves((await (await api.wave.$post()).json()).waves);

  return (
    <main className="hello">
      <h1>{text}</h1>
      <p>Waves so far: {waves}</p>
      <button onClick={wave}><Hand size={18} /> Wave</button>
    </main>
  );
}

export default { id: 'hello', name: 'Hello', icon: Hand, color: '#1c7ed6', Page: HelloPage } satisfies WebApp;
