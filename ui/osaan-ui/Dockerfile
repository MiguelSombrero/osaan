FROM node:26.14.0-alpine3.24 AS base

FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1

# Placeholders, so the build calls no real API.
ENV SKILL_CATALOG_API_URL=http://localhost:8092
ENV COMPETENCE_PROFILE_API_URL=http://localhost:8090
ENV EMPLOYEE_API_URL=http://localhost:8091

RUN npm run build

FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# environments/osaan-dev/values/osaan-ui.yaml matches this user.
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 --ingroup nodejs nextjs

# Root owns the application files, so the process cannot change them.
COPY --from=builder /app/public ./public

RUN mkdir -p .next/cache && chown 1001:1001 .next/cache

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

# Numeric for runAsNonRoot.
USER 1001:1001

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
