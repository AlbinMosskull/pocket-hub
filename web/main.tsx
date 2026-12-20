import { StrictMode, type CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import { Link, Route, Switch, useLocation } from 'wouter';
import { ChevronLeft, Sparkles, type LucideIcon } from 'lucide-react';
import { apps } from './apps';
import './styles.css';

/** An app's icon: a white glyph on a rounded square in the app's colour. */
function AppIcon({ icon: Icon, color, size }: { icon: LucideIcon; color: string; size: 'tile' | 'small' }) {
  return (
    <span className={`app-icon ${size}${color === 'var(--fg)' ? ' mono' : ''}`} style={{ background: color }}>
      <Icon strokeWidth={size === 'tile' ? 1.9 : 2.2} />
    </span>
  );
}

function Home() {
  return (
    <main className="tiles">
      {apps.map((a) => (
        <Link key={a.id} href={`/${a.id}`} className="tile">
          <AppIcon icon={a.icon} color={a.color} size="tile" />
          <span>{a.name}</span>
          {a.Badge && <a.Badge />}
        </Link>
      ))}
      {/* Not an app module: the agent is its own container, routed by Tailscale Serve. */}
      <a href="/agent/" className="tile">
        <AppIcon icon={Sparkles} color="var(--fg)" size="tile" />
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
      <header className={app ? 'hub-header' : 'hub-header home'}>
        {app ? (
          <>
            <Link href="/" className="hub-back" aria-label="Back to the hub"><ChevronLeft size={22} /></Link>
            <span className="hub-title"><AppIcon icon={app.icon} color={app.color} size="small" />{app.name}</span>
          </>
        ) : (
          <Link href="/">Hub</Link>
        )}
      </header>
      <Switch>
        <Route path="/" component={Home} />
        {apps.map((a) => (
          <Route key={a.id} path={`/${a.id}`} nest>
            {/* The app's colour is its accent while it's open. */}
            <div className="hub-app" style={{ '--accent': a.color } as CSSProperties}>
              <a.Page />
            </div>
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
