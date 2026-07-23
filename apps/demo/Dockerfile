FROM node:22-alpine
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/demo/package.json apps/demo/package.json
RUN pnpm install --frozen-lockfile
COPY apps/demo apps/demo
RUN pnpm --filter @hookcapsule/demo build
CMD ["pnpm", "--filter", "@hookcapsule/demo", "start"]
