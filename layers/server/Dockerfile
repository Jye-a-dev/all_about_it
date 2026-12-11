# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache openssl

FROM base AS deps
WORKDIR /app/layers/server
COPY packages/shared /app/packages/shared
COPY layers/server/package.json layers/server/package-lock.json ./
RUN npm ci

FROM deps AS builder
WORKDIR /app/layers/server
COPY infra/scripts/check-env.mjs /app/infra/scripts/check-env.mjs
COPY layers/server ./
RUN npx prisma generate && npx nest build

FROM base AS runner
WORKDIR /app/layers/server
ENV NODE_ENV=production
ENV PORT=3000

COPY --from=deps /app/packages/shared /app/packages/shared
COPY --from=builder /app/layers/server/node_modules ./node_modules
COPY --from=builder /app/layers/server/dist ./dist
COPY --from=builder /app/layers/server/prisma ./prisma
COPY --from=builder /app/layers/server/package.json ./package.json

RUN chown -R node:node /app
USER node

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/main.js"]
