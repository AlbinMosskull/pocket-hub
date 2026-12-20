# App Platform Hub

One self-hosted "hub" running in Docker on a Linux server, reached from a phone over Tailscale.
It serves one installable web app (a PWA) that will host many small apps as modules.

## Commands
- `npm run dev`: server (tsx watch, :8787) + Vite (:5173, proxies `/api` and `/healthz`). Open :5173.
- `npm run dev:agent`: the agent on :8788 (Vite proxies `/agent`), needed for app pages that embed agent sessions.
- `npm run typecheck`: TypeScript check, must pass before committing.
- `npm test`: unit tests.
- `npm run test:integration`: integration tests.
- UI checks: the dev image has headless Chromium for `playwright`. Run `npm run dev` and drive
  :5173 from a scratch script. In the agent container, `hub-screenshot /<path>` screenshots the live hub
  at phone size (see `agent/hub-screenshot.mjs`).

## Layout
- `server/`: core only (config, auth, db + migration runner, registry). No app-specific code; core never
  names an app.
- `web/`: shell (tile screen, routing, PWA files) plus UI shared by apps, e.g. `AgentPanel.tsx`.
- `apps/<id>/`: one self-contained folder per app. `server.ts` and `web.tsx` default-export the app (`id` must
  match the folder); `server/apps.ts` and `web/apps.ts` find them by folder, so adding or removing a folder
  adds or removes the app. Optional: `migrations/*.sql`, `cli.ts` for the agent, `skills/<name>/SKILL.md`.
- `agent/`: the in-hub agent (its own container): chat page, runner for headless Claude Code, `hub-deploy`.
- Agent sessions in apps: `startAgentChat(skill, args)` starts a session that runs the skill `<skill>`;
  `<AgentPanel chatId>` shows it. An app's skills live in `apps/<id>/skills/<skill>/`, each linked from
  `.claude/skills/<skill>` (`ln -s ../../apps/<id>/skills/<skill> .claude/skills/`); a test checks the links.
  The agent reads app data from the hub db through an app's `cli.ts`.
- `deploy/supervisor.mjs`: runs the hub inside the app container and restarts it on request (:8789).

## Production and deploying
- The live hub runs from this checkout (the app container mounts it read-only). Code changes go live
  only when `hub-deploy` restarts it, but `web/dist` is served as is: `npm run build` changes the live
  frontend immediately.
- `data/app/hub.db` is the live database; `npm run dev` uses it too.
- Deploy with `hub-deploy "message"` in the agent container (from the host:
  `docker compose exec agent hub-deploy "message"`; not available in the devcontainer). It commits all
  pending changes, runs typecheck, tests and build, restarts the hub and rolls back if it's unhealthy
  (the failed commits stay on branch `failed-deploy`). `hub-deploy --undo` reverts the last deploy.
- The in-hub agent and desktop sessions share this checkout. Uncommitted changes you didn't make
  belong to the other; ask before committing or deploying them.
- `hub-deploy` doesn't apply changes to `agent/`, `deploy/supervisor.mjs`, the Dockerfiles or compose
  files; they're baked into images and need `docker compose up -d --build` on the host.

## Security invariants
- The server listens on `127.0.0.1` only. No `ports:` in `compose.yaml`. `AllowFunnel` stays false.
- Auth trusts `Tailscale-User-*` headers only because of the above. `DEV_USER` is honoured only
  when `NODE_ENV !== 'production'`.
- Everything except `/healthz` sits behind `auth`. New core routes go after `app.use('*', auth)`.
- Never commit `.env` or anything under `data/`.

## Working style
- Fit the code base: before writing a helper, search `server/` and the other apps for an existing one.
  Logic needed by two or more apps moves into `server/`; apps never import from each other.
- Good testing: Use both unit testing and integration tests. Run these after important changes. Don't add
  redundant tests and be wary of running tests unnecessarily (such as on comment changes or similar).
- You may commit on your own once typecheck and relevant tests pass. Keep commits small and focused. Don't credit yourself in commits.
- Personal project with one user. Prefer the simplest thing that works. No backward compatibility, API versioning or migration shims: client and server deploy together. Breaking changes are fine; just keep real data intact.
