# The agent: chat page + Claude Code + the tools to check, build and deploy the live checkout.
# Same base as the app image, so native modules (better-sqlite3) installed here also run there.
FROM node:22-bookworm-slim

# Build tools: better-sqlite3 compiles from source when there is no prebuilt binary.
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates curl sqlite3 python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
RUN npm install -g @anthropic-ai/claude-code tsx@4 && rm -rf /root/.npm

# Headless Chromium and its system libraries, for hub-screenshot.
# Keep the version equal to "playwright" in package.json, or the library won't find this browser.
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npx -y playwright@1.65.1 install --with-deps --only-shell chromium \
  && chmod -R a+rX /ms-playwright && rm -rf /var/lib/apt/lists/* /root/.npm

# Owned by node, so the named volume mounted here starts out writable by node.
RUN mkdir -p /home/node/.claude && chown node:node /home/node/.claude

COPY . /opt/agent
RUN ln -s /opt/agent/hub-deploy /usr/local/bin/hub-deploy \
  && ln -s /opt/agent/hub-screenshot.mjs /usr/local/bin/hub-screenshot

ENV NODE_ENV=production \
    CLAUDE_CONFIG_DIR=/home/node/.claude \
    DISABLE_AUTOUPDATER=1 \
    GIT_AUTHOR_NAME="Hub agent" GIT_AUTHOR_EMAIL=agent@hub.local \
    GIT_COMMITTER_NAME="Hub agent" GIT_COMMITTER_EMAIL=agent@hub.local
USER node
WORKDIR /app
CMD ["tsx", "/opt/agent/server.ts"]
