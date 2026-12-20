# Hub

Personal apps, developed and modified just as you need them.

The core motivation that underlies this project is that personal built software is nice
and that as a user, you often want that software in your phone. This project enables this
through a self-hosted server. Tailscale provides the gateway between your server and your phone.

<p align="center">
  <img src="docs/screenshots/home.jpg" width="200" alt="Home screen with the apps">
  <img src="docs/screenshots/agent.jpg" width="200" alt="Asking the agent to build a new app">
  <img src="docs/screenshots/take-it-easy.jpg" width="200" alt="The app the agent built: a board game score calculator">
  <img src="docs/screenshots/food.jpg" width="200" alt="A meal planning app">
</p>

## Tailscale
1. In the admin console under **DNS**, turn on **MagicDNS** and **HTTPS Certificates**.
2. Under **Settings → Keys**, generate an auth key (one-time use is fine).
3. Install Tailscale on your phone and sign in to the same tailnet.
4. Keep Funnel off. The login relies on traffic coming only from your tailnet.

## Setup
1. `cp .env.example .env`, then set `ALLOWED_USERS` (your Tailscale login), `TZ` and `TS_AUTHKEY`.
2. `docker compose up -d --build`
3. `docker compose exec -it agent claude`, then `/login`, then exit.
4. Open `https://hub.<your-tailnet>.ts.net` on your phone and add it to the home screen.

To add or modify an app, ask the agent.

## Feature requests

Have a feature request for the base platform? [Open an issue](https://github.com/AlbinMosskull/pocket-hub/issues). I'll build it in my private repository and publish it here.
