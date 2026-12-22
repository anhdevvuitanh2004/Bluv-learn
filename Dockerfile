ARG NODE_IMAGE=node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
FROM ${NODE_IMAGE} AS base

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV COREPACK_HOME=/opt/corepack
RUN test "$(node --version)" = "v24.24.0" \
    && corepack enable \
    && corepack prepare pnpm@12.28.0 --activate \
    && chmod -R a+rX /opt/corepack \
    && chown -R node:node /opt/corepack

FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN HUSKY=0 pnpm install --frozen-lockfile

# Without the named context, COPY resolves to this empty stage and fails closed.
FROM scratch AS published-content

FROM dependencies AS build
COPY . .
COPY --from=published-content /books ./content/books
RUN pnpm build

FROM dependencies AS migration
ENV NODE_ENV=production
COPY --chown=node:node drizzle.config.ts ./
COPY --chown=node:node drizzle ./drizzle
COPY --chown=node:node src/shared/env.ts ./src/shared/env.ts
COPY --chown=node:node src/modules/content/infrastructure/schema.ts ./src/modules/content/infrastructure/schema.ts
COPY --chown=node:node src/modules/identity/infrastructure/schema.ts ./src/modules/identity/infrastructure/schema.ts
COPY --chown=node:node src/modules/learning/infrastructure/schema.ts ./src/modules/learning/infrastructure/schema.ts
COPY --chown=node:node src/modules/quiz/infrastructure/schema.ts ./src/modules/quiz/infrastructure/schema.ts
COPY --chown=node:node src/modules/certificates/infrastructure/schema.ts ./src/modules/certificates/infrastructure/schema.ts
USER node
CMD ["pnpm", "db:migrate"]

FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next/standalone ./
RUN rm -rf /app/content/books
COPY --from=published-content --chown=node:node /books ./content/books
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.status === 200 ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "server.js"]
