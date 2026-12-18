import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Link, Route, Switch, useLocation } from 'wouter';
import { apps } from './apps';
import './styles.css';

function Home() {
  return (
    <main className="tiles">
      {apps.map((a) => (
        <Link key={a.id} href={`/${a.id}`} className="tile">
          <span className="tile-icon">{a.icon}</span>
          <span>{a.name}</span>
          {a.Badge && <a.Badge />}
        </Link>
      ))}
      {/* Not an app module: the agent is its own container, routed by Tailscale Serve. */}
      <a href="/agent/" className="tile">
        <span className="tile-icon">🤖</span>
        <span>Agent</span>
      </a>
    </main>
  );
}

function App() {
  const [path] = useLocation();
  const app = apps.find((a) => path === `/${a.id}` || path.startsWith(`/${a.id}/`));
  return (
    <>
      <header className="hub-header">
        {app ? (
          <>
            <Link href="/" className="hub-back" aria-label="Back to the hub">‹ Hub</Link>
            <span>{app.icon} {app.name}</span>
          </>
        ) : (
          <Link href="/">Hub</Link>
        )}
      </header>
      <Switch>
        <Route path="/" component={Home} />
        {apps.map((a) => (
          <Route key={a.id} path={`/${a.id}`} nest>
            <a.Page />
          </Route>
        ))}
        <Route>
          <main>Not found</main>
        </Route>
      </Switch>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js');
}
