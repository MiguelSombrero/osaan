FROM node:26.14.0-alpine3.24 AS base

# Install dependencies only when needed
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Disable telemetry during build
ENV NEXT_TELEMETRY_DISABLED=1

# Set build-time environment variables to prevent API calls during build
ENV SKILL_CATALOG_API_URL=http://localhost:8092
ENV COMPETENCE_PROFILE_API_URL=http://localhost:8090
ENV EMPLOYEE_API_URL=http://localhost:8091

RUN npm run build

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# The account the pod's securityContext names (environments/osaan-dev/values/osaan-ui.yaml):
# 1001:1001, with the group made explicit rather than left to adduser.
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 --ingroup nodejs nextjs

# Root owns the application files, so the process cannot change them.
COPY --from=builder /app/public ./public

# The one place the app writes at runtime: Next.js's prerender and image caches.
RUN mkdir -p .next/cache && chown 1001:1001 .next/cache

# Automatically leverage output traces to reduce image size
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

# Numeric, so Kubernetes can tell it is not root.
USER 1001:1001

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
