# Dev image: plain node + Claude Code. Used by compose.dev.yaml (and so by the devcontainer).
FROM node:22-bookworm-slim

RUN npm install -g @anthropic-ai/claude-code

# Build tools: npm falls back to compiling better-sqlite3 from source (node-gyp) on a fresh install.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

# Headless Chromium and its system libraries, for driving the UI from scripts.
# Keep the version equal to "playwright" in package.json, or the library won't find this browser.
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npx -y playwright@1.65.1 install --with-deps --only-shell chromium \
  && chmod -R a+rX /ms-playwright && rm -rf /var/lib/apt/lists/* /root/.npm

# Pre-create the config dir owned by node, so the named volume mounted here
# starts out writable by node instead of root.
RUN mkdir -p /home/node/.claude && chown node:node /home/node/.claude
