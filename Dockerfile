# syntax=docker/dockerfile:1
FROM node:24-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-fund --no-audit

# Yayın kapısı: lint, tür denetimi, birim testleri, paket denetimi ve derleme. Tarayıcı (e2e) testleri burada çalışmaz; commit öncesinde yerelde çalışır.
FROM base AS build
ARG SITE_URL=https://timur-chess.mucahid.dev
ARG SOURCE_COMMIT=
ENV SITE_URL=$SITE_URL SOURCE_COMMIT=$SOURCE_COMMIT STANDALONE=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run check
# Bulgu varsa üç denemede de düşer; tekrar yalnız paket sunucusunun anlık hatası içindir.
RUN for i in 1 2 3; do npm audit --audit-level=high && exit 0; sleep 5; done; exit 1
RUN npm run build

FROM base AS run
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 WS_HOST=127.0.0.1 WS_PORT=5318 WS_ORIGIN=http://127.0.0.1:5318
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/server ./server
COPY --from=build --chown=node:node /app/src/engine ./src/engine
COPY --from=build --chown=node:node /app/src/game/protocol.ts ./src/game/protocol.ts
COPY --from=build --chown=node:node /app/src/env.ts ./src/env.ts
COPY --from=build --chown=node:node /app/node_modules/ws ./node_modules/ws
COPY --from=build --chown=node:node /app/node_modules/zod ./node_modules/zod
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=3 CMD wget -qO /dev/null "http://127.0.0.1:3000/api/health?ready" || exit 1
CMD ["node", "server/start.mjs"]
