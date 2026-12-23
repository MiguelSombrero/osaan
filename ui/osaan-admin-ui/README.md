# Osaan Admin UI

Admins manage skills in a React frontend backed by an Express proxy.
See the [architecture](../../docs/architecture.md) for the system layout.

## Run locally

Use Node.js 26. For frontend-only work, run these commands from
`ui/osaan-admin-ui/frontend`:

```bash
npm ci
npm run dev:mock
```

Open [localhost:5173](http://localhost:5173). MSW handles sign-in and skill
operations, including error scenarios. Edit the mock users and responses in
`src/test/mocks/data.ts` and `src/test/mocks/handlers.ts`. For example, set
`currentAuthState` to `mockRegularUser` to see the UI as a regular user.

To run against real services, start the
[shared infrastructure](../../README.md#local-infrastructure) and run
`skill-catalog-service` following the [microservice README](../../microservices/README.md#run-locally).
Run each app in a separate terminal from its own directory:

```bash
# From ui/osaan-admin-ui/backend
npm ci
npm run dev
```

```bash
# From ui/osaan-admin-ui/frontend
npm ci
npm run dev
```

Vite serves [localhost:5173](http://localhost:5173) and calls Express at
`http://localhost:3000`. Express calls the skill catalog at
`http://localhost:8092`. The development setup defaults to sign-in off.

### Sign-in on

Start `skill-catalog-service` with [sign-in on](../../microservices/README.md#sign-in-on),
and the backend with the `osaan-admin-ui` client's `secret` from the
[Compose realm](../../keycloak/realms/osaan-realm.json):

```bash
# From ui/osaan-admin-ui/backend
KEYCLOAK_ENABLED=true KEYCLOAK_CLIENT_SECRET=<secret> npm run dev
```

Sign in as `anna` with the matching [test password](../../README.md#test-data).
Signing in and out both return to the Vite frontend. Without Redis the backend
keeps the session in an encrypted cookie; add `REDIS_ENABLED=true` to keep it
in the Compose Valkey.

What the backend answers when it cannot sign a request in, 401 or 503, is the
[contract both UIs' backends share](../../docs/architecture.md#sign-in-failures).

## Run in Kubernetes

Set `SESSION_SECRET` when running the backend in production. In k3d it comes
from the environment's encrypted Secret.

After [cluster setup](../../README.md#kubernetes), ArgoCD syncs the app.
Open [admin.dev.test](https://admin.dev.test) and sign in as `anna` with
the matching [test password](../../README.md#test-data).

The backend allows 120 requests per minute per signed-in account, across
`/api`. Anonymous requests, sign-in and the OIDC callback included, use their
network peer's budget, so requests arriving from the same gateway share it. Set `ADMIN_API_RATE_LIMIT` to a positive
integer to adjust the budget. The single backend replica keeps the counters
in memory.

## Test and build the frontend

From the repository root:

```bash
cd ui/osaan-admin-ui/frontend
npm test -- --run       # run once
npm test -- --watch     # watch mode (also npm run test:watch)
npm run type-check
npm run lint
npm run format
npm run build
npm run preview
```

How the tests are written is in [CLAUDE.md](CLAUDE.md#testing-frontend).

## Test the backend

From the repository root, with Docker running:

```bash
cd ui/osaan-admin-ui/backend
npm test
npm run lint
```

The tests run the Express app with sign-in on and off against stand-ins for
Keycloak, skill-catalog-service and the OpenTelemetry Collector's OTLP endpoint. The session
test starts the Valkey image from `docker-compose.yaml` with Testcontainers,
which is why Docker must be running.

## Generate API code

[Orval](https://orval.dev) generates `frontend/src/api/generated/` from
skill-catalog-service's [public](../../microservices/skill-catalog-service/openapi/public.json)
and [admin](../../microservices/skill-catalog-service/openapi/admin.json) OpenAPI specs:
the types, `fetch` functions, TanStack Query hooks, and MSW handlers with Faker data
that the tests and `npm run dev:mock` use. After regenerating a spec, run this from
`ui/osaan-admin-ui/frontend` and commit the result with the spec:

```bash
npm run generate:client
```

The configuration is `frontend/orval.config.ts`. Every generated call goes through
`frontend/src/api/fetcher.ts`, which prefixes `/api` and turns a non-2xx response into
an `ApiError`. `make verify` regenerates and fails when the committed code differs.

## Publish multi-architecture images manually

Log in to Docker Hub. Run each command from `ui/osaan-admin-ui` in its own
terminal. If needed, [set up a multi-architecture builder](../../microservices/README.md#publish-a-multi-architecture-image-manually).

```bash
cd frontend
docker buildx build --platform linux/amd64,linux/arm64 -t miguelsombrero/osaan-admin-ui-frontend:latest --push .
```

```bash
cd backend
docker buildx build --platform linux/amd64,linux/arm64 -t miguelsombrero/osaan-admin-ui-backend:latest --push .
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
