# Osaan UI

The Next.js app lets users browse skills and maintain competence profiles.
Managers can search employees and subscribe to matching skill criteria.
See the [architecture](../../docs/architecture.md) for the system layout.

## Run locally

Use Node.js 24. Start the [shared infrastructure](../../README.md#local-infrastructure)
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
[Subscriptions](http://localhost:3000/subscriptions) directly. Both show the
seeded user `mikko`.

### Sign-in on

Start the services with [sign-in on](../../microservices/README.md#sign-in-on),
and set in `.env.local`:

- `KEYCLOAK_ENABLED=true`
- `KEYCLOAK_CLIENT_SECRET`: the `osaan-ui` client's `secret` in the
  [Compose realm](../../keycloak/realms/osaan-realm.json)

Sign in with one of the [seeded accounts](../../README.md#test-data).

In k3d, open [osaan.local](https://osaan.local) after
[cluster setup](../../README.md#kubernetes).

## Test and build

From the repository root:

```bash
cd ui/osaan-ui
npm test                   # Vitest
npm test -- --run          # run once
npm run type-check
npm run lint
npm run build
npm start
```

Vitest and Testing Library tests live in `src/**/__tests__/`. Use
`renderHook` with a real `QueryClient` and retries and cache time disabled
for custom hooks. Render client components with `renderWithProviders()`
from `src/test/` and mock HTTP with `src/test/mocks/handlers.ts`.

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

The `redis-*.test.ts` files in `src/lib/__tests__/` start the Valkey image
from `docker-compose.yaml` with Testcontainers, so `npm test` needs Docker
running.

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
  osaan-ui
```
