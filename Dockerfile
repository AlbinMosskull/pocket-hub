# Production hub. The code isn't in the image: it runs from this checkout, mounted read-only at
# /app, which the agent container installs, builds and deploys. This image only holds the supervisor.
FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY deploy/supervisor.mjs /opt/hub/supervisor.mjs
USER node
CMD ["node", "/opt/hub/supervisor.mjs"]
