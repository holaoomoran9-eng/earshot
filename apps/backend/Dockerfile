# Backend container image. Build from the repository root:
#   docker build -f apps/backend/Dockerfile .
FROM node:26-slim

# NODE_ENV and the other settings (SPEC §11) are given by the host at run time.
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
RUN npm install -g pnpm@12.28.0

WORKDIR /app

# Workspace manifests first, so the dependency layer is cached between code changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/backend/package.json apps/backend/
COPY apps/mobile/package.json apps/mobile/
COPY packages/protocol/package.json packages/protocol/
RUN pnpm install --frozen-lockfile --prod --filter @earshot/backend...

COPY packages/protocol packages/protocol
COPY apps/backend apps/backend

WORKDIR /app/apps/backend
USER node
EXPOSE 8080
# Apply pending migrations (idempotent), then start the API.
CMD ["sh", "-c", "node_modules/.bin/tsx src/db/migrate.ts && exec node_modules/.bin/tsx src/server.ts"]
