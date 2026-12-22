# The whole application in one image: the API also serves the web client.

FROM node:24-slim AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# Public by design: it shows the demo accounts on the sign-in page. Leave it empty to hide them.
ARG VITE_DEMO_PASSWORD=
RUN npm run build

FROM node:24-slim AS base
# Prisma needs it to run the migrations.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend

FROM base AS api
COPY backend/package.json backend/package-lock.json backend/prisma.config.ts ./
COPY backend/prisma prisma
RUN npm ci
COPY backend/ ./
RUN npm run build && npm prune --omit=dev

FROM base
ENV NODE_ENV=production
COPY --from=api /app/backend/package.json /app/backend/prisma.config.ts ./
COPY --from=api /app/backend/prisma prisma
COPY --from=api /app/backend/node_modules node_modules
COPY --from=api /app/backend/dist dist
COPY --from=web /app/frontend/dist public
USER node
# Render and Compose read the public port from PORT. Port 9464 has the metrics and must stay private.
EXPOSE 3001 9464
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]
