FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/demo/package.json apps/demo/package.json
RUN pnpm install --frozen-lockfile
COPY packages/contracts packages/contracts
COPY apps/api apps/api
RUN pnpm --filter @hookcapsule/contracts build && pnpm --filter @hookcapsule/api prisma:generate && pnpm --filter @hookcapsule/api build
CMD ["sh", "-c", "pnpm --filter @hookcapsule/api prisma:migrate && pnpm --filter @hookcapsule/api start"]
