# User UI (osaan-ui) — agent conventions

Loaded when you work under `ui/osaan-ui/`. Next.js 16 App Router, React 19.

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

## Commands

```bash
cd ui/osaan-ui
npm run dev          # http://localhost:3000
npm run generate:client  # regenerate src/api/generated/ with Orval
npm run type-check  # `next typegen` into .next/typecheck, then tsc -p tsconfig.typecheck.json; reads no .next/types or .next/dev/types, so it runs beside `make preview`
npm run lint          # ESLint CLI, flat config in eslint.config.mjs
npm test             # Vitest (needs Docker: Valkey and PostgreSQL via Testcontainers)
npm run build
```

## Browser support

This project's Baseline target is Baseline Widely available. `npm run lint` fails on a JavaScript or CSS feature beyond it (`baseline-js/use-baseline` and `css/use-baseline`, in `eslint.config.mjs`): use a feature detected with graceful degradation, or leave it out.

Chrome's Modern Web Guidance (agent skill; `.mwgrc` at the repository root turns its telemetry off, which sends search queries to Google otherwise): in Claude Code `/plugin marketplace add GoogleChrome/modern-web-guidance` then `/plugin install modern-web-guidance@googlechrome`; in Codex `codex plugin marketplace add GoogleChrome/modern-web-guidance` then `codex plugin add modern-web-guidance@googlechrome`.

## Structure

- Routes under `src/app/` (`page.tsx`, `layout.tsx`, nested); API route handlers under `src/app/api/` proxy to the microservices
- Auth: Better Auth with Keycloak (Generic OAuth), in `src/lib/auth/`:
  `options.ts` (the settings), `session-tokens.ts` (each session's Keycloak tokens, encrypted in Better Auth's verification store: Valkey, else PostgreSQL; the account row holds none, as it is one per user), `index.ts` (`getAuth()`: the instance, made on
  first use, never on import), `schema.ts` (creates and migrates the `auth`
  PostgreSQL schema), `secondary-storage.ts` (sessions in Valkey through
  `redis.ts`), `tokens.ts` (`getAccessToken(headers)`: the Keycloak token for
  a service call, renewed when it has run out), `errors.ts` and
  `api-errors.ts` (401 and retryable 503 for the route handlers),
  `client.ts` (browser side). `src/app/api/auth/[...all]/route.ts` serves it,
  only the endpoints on its allow-list (sign-in, callback, session, sign-out;
  the rest are 404, as some return tokens),
  `src/proxy.ts` is the route guard (Next 16's renamed `middleware`: it checks
  a page's session, but an API request only for a cookie, so a route handler
  reads the session itself, through `getAccessToken` or `fetchWithAuth`),
  `src/instrumentation.ts` provisions the schema at startup. Keycloak tokens
  never leave the server. The manager pages, manager BFF handlers and
  navigation check MANAGER or ADMIN against the current access token.
  Manager BFF handlers forward the token they checked. The navigation reads
  permissions through `/api/auth/manager`.
- Errors keep their status: `fetchWithAuth` (`src/lib/server-api.ts`) raises `UpstreamError` (the
  service's status and ProblemDetail) or `UpstreamUnavailableError` (unreachable or no answer in
  `SERVICE_REQUEST_TIMEOUT_MS`, 5 s), and every route handler wraps its body in `handleRoute` (`src/lib/route-handler.ts`),
  which answers `application/problem+json` (`src/lib/problem.ts`): input rejected by
  `validate(schema, value)` is 400 with the field errors, a service 4xx passes through, a 401
  (no session, or a token the service rejected) is the sign-in response, a 5xx is 502, no answer is
  a retryable 503, anything else 500. Service text and stack traces stay in the server log. In
  the browser `customFetch` throws `ApiError` (status and problem), `apiErrorMessage` (`src/lib/api-error-message.ts`) turns it into one
  translated message per status (`errors.*` in the locale files), never the server's text, and
  `QueryProvider` retries only a 5xx or a request with no answer (`shouldRetryQuery`)
- Shared components in `src/components/`; hooks in `src/hooks/`
- Orval generates the browser's API code in `src/api/generated/` from the
  service specs (`microservices/*/openapi/`): types, `fetch` functions,
  TanStack Query hooks and MSW handlers per service (`skills/`,
  `competences/`, `employees/`, `subscriptions/`) and Zod schemas (`zod/`). It is committed.
  `orval.config.ts` turns spec validation on
- `orval/mapping.ts` is the explicit mapping from service operations to the
  Next.js API routes the browser calls (`GET /v1/competences` is
  `GET /api/competences/me`: the signed-in user's own profile, taken from the session, so no employee id is in the path, the service search is
  `GET /api/employees/search?condition=<skillId>:<minRating>` (one to five, repeated), `GET /v1/employees/{keycloakId}` is
  `GET /api/employees/me`: the handler takes the id from the token's `sub` and answers the record, or
  `null` before a first save made one, with the app's roles from the token). Only mapped operations are
  generated; to consume another, add a row and the route handler. It also
  holds the places where the browser contract differs from the service spec
  (the BFF's problem+json failures, the required `rating` of a write,
  `employee: null` allowed on a profile, the BFF's own answer of `/api/employees/me`)
- Every generated browser call goes through `src/api/fetcher.ts` (`customFetch`)
- The route handlers call the services through a second Orval target,
  `src/api/generated/server/` (one file per service, from the unchanged
  service specs, so the service's own paths, methods and parameter names). Its mutators are in
  `src/lib/service-clients.ts` and call `fetchWithAuth`, which keeps the token, the timeout
  and the error contract. A handler never builds a service path itself; a manager
  route passes its checked token as `{ accessToken }`. After a service spec
  renames a parameter, `generate:client` renames it in the
  generated function and `type-check` fails on the handler that still sends the old name
- TanStack Query is wired in `src/providers/query-provider.tsx`. Keep TanStack and generated
  query or mutation hooks, query options, keys and cache updates in feature hooks under `src/hooks/`
  (see `use-competences.ts` and `use-projects.ts`). Pages and components call those hooks and own
  UI state, feedback and navigation
- Tailwind CSS 4 for styling; i18next for text. There is no `tailwind.config`:
  the theme (`@theme` colours, font families, line heights) and the custom
  utilities (`@utility`) live in `src/app/globals.css`, which scans only `src/`
  (`source("../")`). Colours are tokens named by meaning; Tailwind's palette is
  removed, so a new colour pairing goes in `src/app/color-pairs.json` too
  ([docs/design.md](../../docs/design.md)). The PostCSS plugin is `@tailwindcss/postcss`. The base
  layer there restores v3 defaults 4 dropped (pointer cursor on buttons, auto
  margin on `<dialog>`) and sets the focus ring; `src/lib/cn.ts` merges classes
  with `tailwind-merge` 3
- Client pages read and write through feature hooks. Server pages can prepare route or session
  context. The home page checks for a session cookie to avoid flashing the sign-in offer
  for a signed-in user
- Validation: the generated Zod schemas (`src/api/generated/zod/`) are the
  contract of every request. `src/lib/validation/schemas/` adapts them where
  the browser differs from the service (trimmed and bounded text, a required
  rating, no forwarded defaults) and is used by both API route handlers and
  forms (`react-hook-form` + `@hookform/resolvers`). The specs leave every
  response field optional, so `src/types/api.ts` holds the generated types
  with the fields the screens need required, and the guards that drop an
  item without them. `src/lib/validation/i18n-error-map.ts` turns Zod
  issues into user-facing text, resolving i18n keys in this order:
  `validation.fields.<field>.<code>` → `validation.custom.<message>` →
  `validation.codes.<code>` → `validation.generic`. Add matching keys to
  `public/locales/{en,fi}.json`.

## Testing

Vitest + Testing Library + MSW. Test files live in `__tests__/` beside the
code they test (`src/**/__tests__/`, `orval/__tests__/`). Every test earns
its place ([How we work](../../docs/tasks/README.md#how-we-work), step 5).

- **Custom hooks** — `renderHook(..., { wrapper: Providers })` from `src/test/renderWithProviders.tsx`: a real `QueryClient` with no retries and no cache time
- **Client components** — `renderWithProviders()` from `src/test/renderWithProviders.tsx`
- **Pure utility functions** — plain unit tests
- **Zod schemas** — plain unit tests, one per rule, at the schema a route or form uses: the adapted ones in `src/lib/validation/__tests__/`, the generated ones the competences routes use directly in `src/api/__tests__/generated-contract.test.ts`
- Find elements as a user does: by role and name first, then by label, then by text; never by placeholder, test id or CSS selector. An input a test cannot find by role or label has no accessible name: fix the component
- Assert on the Finnish text the user sees (Finnish is the default language); English only in the language-switch test
- Wait with `findBy*` for something that appears, and with `waitFor` only for an assertion that changes; never wait for something already true
- A request no MSW handler answers fails the test. In one `server.use(...)`, the first matching handler answers, so list an override before a handler that would answer the same request
- `vi.mock` only at a boundary the test cannot run for real: the upstream call (`@/lib/server-api`), the browser's navigation (`next/navigation`, `@/lib/auth/redirect`), the auth client, Next's request (`next/headers`), a database driver (`pg`). A test of server-side code starts with `// @vitest-environment node`
- Interact through `@testing-library/user-event`, never `fireEvent`: the test's first line is `const user = userEvent.setup()` (`setup({ delay })` to type slowly), then `await user.click(...)`
- A test file is named after its source file
- Read a file outside this project with `readRepoFile` (`src/test/repo-file.ts`), never by a `../` chain: `make mutation` runs the tests from a copy, where the chain misses
- One `describe` per unit, named after it (a file that tests several exports has one each), with its tests directly inside. Group tests in another `describe` only when they share a `beforeEach`/`beforeAll`, fixture or helper
- Mock HTTP with the generated MSW handlers: `src/test/mocks/server.ts` answers
  every route with random valid data; a test that asserts on data or a failure
  puts its own answer in front with `server.use(getXMockHandler(data))` (data
  fixtures in `src/test/mocks/data.ts`, status variants such as
  `getXMockHandler500`). A new endpoint needs a mapping row and a
  regeneration, not a handler. Fixture ids use the services' 8-4-4-4-12 hex
  shape. Some seeded ids have version or variant bits that Zod's `uuid()`
  rejects. See `src/api/__tests__/generated-contract.test.ts` for schema
  tests with those ids
- **Writes** — a hook test renders the read and the write together and counts
  the reads, to prove the write refreshes the cache
- **Valkey** — `src/lib/__tests__/redis-*.test.ts` run `src/lib/redis.ts` and the
  session store in `secondary-storage.ts` against the Compose image
  (`startValkey()` in `src/test/valkey.ts`; it closes MSW, which would answer
  Testcontainers' Docker calls with an error). `getRedisClient()` returns null
  after at most a couple of seconds when Valkey is away, and no caller waits on
  it. A session read then throws (503); it never answers "no session"
- **Sign-in, sessions and tokens** — `src/lib/__tests__/auth-*.test.ts` and
  `src/__tests__/proxy-session.test.ts` run Better Auth for real against
  PostgreSQL and Valkey containers (`startAuthStack()` in
  `src/test/auth-harness.ts`) and a fake Keycloak (`src/test/fake-keycloak.ts`:
  discovery, signed ID tokens, token, user info, end-session; `refreshMode`
  makes the refresh grant fail as Keycloak would). `signIn()` in the harness
  plays the browser's part. `auth-schema.test.ts` provisions a fresh database
  and one that already holds other schemas' data
- **Styling** — `e2e/tests/osaan-ui-styles.spec.ts` checks computed theme
  colours, fonts, the `sm` breakpoint, the keyboard focus outline and reduced
  motion in a real browser; Vitest cannot, as jsdom does not load the CSS
- **Skip:** Server Components, Better Auth internals

**Rate limit and client address** — Better Auth's rate limit is on with its
defaults, counted in Valkey. Its client address is read from `X-Forwarded-For`:
`AUTH_TRUSTED_PROXIES` (the mesh pods' addresses, set in the environment's values)
lists the proxies whose entries are taken off from the right, so the address is
the last one outside them and nothing a client wrote in front of it counts;
unset, only a header with one address is believed. `rate limiting` in
`auth-flow.test.ts` pins both. A Valkey outage lets requests through
(`increment` in `secondary-storage.ts` returns 0).

**The route guard** (`src/proxy.ts`) reads `KEYCLOAK_ENABLED` when its module
loads. `src/__tests__/proxy.test.ts` uses `@vitest-environment node`, sets the
environment with `vi.stubEnv`, and imports a fresh copy per test
(`vi.resetModules()`); it covers signed-out requests and sign-in off. Requests
with a real session are in `proxy-session.test.ts`, which signs in through the
harness.

**API route handlers** (`src/app/api/**/route.ts`) own request validation, so
their tests pin it down. Follow `src/app/api/skills/__tests__/route.test.ts`:

- Import the handler (`import { GET } from '../route'`) and call it — no HTTP server, no MSW
- Stub upstream with `vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }))`; `vi.mocked(fetchWithAuth).mockReset()` in `beforeEach`; a failing service is `mockRejectedValue(new UpstreamError(404, problem))` (`@/lib/upstream-errors`)
- Build the request by hand: `new NextRequest(url, { method, body })`
- Dynamic segments are the second argument, with **async params**: `{ params: Promise.resolve({ id }) }`
- A dynamic segment is validated before the upstream call with `parsePathParams(<generated Params schema>, params)` (`src/lib/validation/path-params.ts`; it throws, and `handleRoute` answers 400 `Validation failed` for a bad one): the generated server function puts the id into the path as it is, and Next decodes `%2F`, so an unchecked id would climb out of its route. The ids are UUIDs
- Per endpoint: valid input forwards upstream with the expected path and method (`expect.objectContaining`); **one** invalid input returns 400 and leaves `fetchWithAuth` uncalled, proving the schema is wired in. Each validation rule is tested once, at its schema
