# Osaan UI

The Next.js app lets users browse skills and maintain competence profiles.
Managers can search employees and subscribe to matching skill criteria.
See the [architecture](../../docs/architecture.md) for the system layout.

## Run locally

[`make preview`](../../README.md#preview), from the repository root, starts
everything with sign-in on. To run the parts yourself:

Use Node.js 26. Start the [shared infrastructure](../../README.md#local-infrastructure)
and start the [microservices](../../microservices/README.md#run-locally)
with the `local` profile. From `ui/osaan-ui`:

```bash
npm install
cp .env.local.example .env.local
npm run dev
```

Open [localhost:3000](http://localhost:3000). The
[environment template](.env.local.example) has the default service URLs
and turns Keycloak and Redis off.

### Sign-in off (the default)

The navigation links need a signed-in user, so open
[My skills](http://localhost:3000/competences) and
[Find talent](http://localhost:3000/manager) directly. Both show the
seeded user `mikko`.

### Sign-in on

Sign-in uses [Better Auth](https://better-auth.com) with Keycloak. Start the
services with [sign-in on](../../microservices/README.md#sign-in-on), and set
in `.env.local`:

- `KEYCLOAK_ENABLED=true`
- `KEYCLOAK_CLIENT_SECRET`: the `osaan-ui` client's `secret` in the
  [Compose realm](../../keycloak/realms/osaan-realm.json)
- `BETTER_AUTH_SECRET`: any long random string (`openssl rand -base64 32`).
  It signs the session cookie and encrypts the Keycloak tokens in PostgreSQL
- the PostgreSQL settings in the [environment template](.env.local.example),
  which are the Compose database's

Sign in with one of the [seeded accounts](../../README.md#test-data). With
`REDIS_ENABLED=false` (the template's setting) the sessions are kept in
PostgreSQL; with `REDIS_ENABLED=true` they are kept in the Compose Valkey.

What the app answers when it cannot sign a request in, 401 or 503, is the
[contract both UIs' backends share](../../docs/architecture.md#sign-in-failures).

### Where the sign-in data lives

| What | Where |
|---|---|
| The session (who is signed in, their realm roles) | Valkey, under keys that start `auth:`, for one day; PostgreSQL when `REDIS_ENABLED=false` |
| The account, and Keycloak's access and refresh tokens (encrypted with `BETTER_AUTH_SECRET`) and ID token (stored as issued, not encrypted: sign-out sends it to Keycloak as `id_token_hint`, and a refresh replaces it) | PostgreSQL, schema `auth` (tables `user`, `account`, and `session` when Valkey is off) |
| The browser | An opaque, `HttpOnly` session cookie, `better-auth.session_token` (`__Secure-` behind HTTPS). No token reaches it |

The app creates the `auth` schema and its tables itself when it starts with
sign-in on (`src/instrumentation.ts`, `provisionAuthSchema`), and adds what a
later version needs, under a PostgreSQL advisory lock so that replicas
starting together take turns. It never touches any other schema.

### Rollout

The database user needs `CREATE` on the database, which both deployments'
users have. No other step is needed.

- **Fresh install**: start the app. It creates the schema and tables.
- **Existing deployment with application data** (the services' tables in
  `public`): deploy the new image. The schema is created beside them, and
  nothing else is changed. Rolling back leaves the `auth` schema behind,
  unused; `DROP SCHEMA auth CASCADE` removes it.
- **Compose**: set the PostgreSQL variables above. Nothing else changes.
- **k3d**: the chart sets them to CloudNativePG's `osaan-db-rw` service and the
  user in the `osaan-db-osaan-user` secret, and `POSTGRES_SSL=true` (TLS, with the
  server's certificate checked against the cluster CA that `NODE_EXTRA_CA_CERTS`
  adds), and sets `BETTER_AUTH_SECRET` from the `NEXTAUTH_SECRET` key of
  `osaan-ui-secret`, so the SOPS secret is unchanged. The callback and logout
  paths are the ones the realm already allows.

## Test and build

From the repository root:

```bash
cd ui/osaan-ui
npm test                   # Vitest
npm test -- --run          # run once
npm run type-check        # on route types it generates itself, so a stale .next cannot fail it
npm run lint
npm run build
npm start
```

How the tests are written is in [CLAUDE.md](CLAUDE.md#testing).

The `redis-*.test.ts`, `auth-*.test.ts` and `proxy-session.test.ts` files
start the Valkey and PostgreSQL images from `docker-compose.yaml` with
Testcontainers, and a fake Keycloak (`src/test/fake-keycloak.ts`), so
`npm test` needs Docker running.

### Regenerate the API code

The browser's API types, `fetch` functions, TanStack Query hooks, MSW
handlers and Zod schemas in `src/api/generated/` come from the services'
committed OpenAPI exports (`microservices/*/openapi/`) through
[Orval](https://orval.dev). [`orval/mapping.ts`](orval/mapping.ts) lists the
consumed operations and the Next.js route each is served on. After a spec or
the mapping changes:

```bash
cd ui/osaan-ui
npm run generate:client
```

Commit the result and never edit it by hand: `make verify COMPONENTS=osaan-ui`
regenerates and fails when the committed code differs. A change to a spec the
User UI consumes selects it in `make verify-changed`.

## Build and run a Docker image

From `ui/osaan-ui`, build the image and set the service URLs to addresses
reachable inside the container. The example uses Docker Desktop with the
microservices running on the host.

```bash
docker build -t osaan-ui .
docker run -p 3000:3000 \\
  -e SKILL_CATALOG_API_URL=http://host.docker.internal:8092 \\
  -e COMPETENCE_PROFILE_API_URL=http://host.docker.internal:8093 \\
  -e EMPLOYEE_API_URL=http://host.docker.internal:8091 \\
  -e COMPETENCE_MATCHING_API_URL=http://host.docker.internal:8094 \\
  -e PROJECT_API_URL=http://host.docker.internal:8095 \\
  osaan-ui
```

## Modern Web Guidance

Chrome's optional agent skill for current web practice. `.mwgrc` at the
repository root turns its telemetry off; it sends search queries to Google otherwise.

```bash
# In Claude Code
/plugin marketplace add GoogleChrome/modern-web-guidance
/plugin install modern-web-guidance@googlechrome
# Codex
codex plugin marketplace add GoogleChrome/modern-web-guidance
codex plugin add modern-web-guidance@googlechrome
```
