# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
WORKDIR /app

FROM base AS deps
WORKDIR /app/layers/client
COPY packages/shared /app/packages/shared
COPY layers/client/package.json layers/client/package-lock.json ./
RUN npm ci

FROM deps AS builder
WORKDIR /app/layers/client
ENV NEXT_TELEMETRY_DISABLED=1
COPY infra/scripts/check-env.mjs /app/infra/scripts/check-env.mjs
COPY layers/client ./
RUN mkdir -p public && npx next build

FROM base AS runner
WORKDIR /app/layers/client
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=5000
ENV HOSTNAME=0.0.0.0

COPY --from=deps /app/packages/shared /app/packages/shared
COPY --from=builder /app/layers/client/node_modules ./node_modules
COPY --from=builder /app/layers/client/.next ./.next
COPY --from=builder /app/layers/client/public ./public
COPY --from=builder /app/layers/client/package.json ./package.json
COPY --from=builder /app/layers/client/next.config.ts ./next.config.ts

RUN chown -R node:node /app
USER node

EXPOSE 5000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:5000/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["./node_modules/.bin/next", "start", "-p", "5000", "-H", "0.0.0.0"]
