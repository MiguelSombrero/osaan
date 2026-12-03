# User UI (osaan-ui) — agent conventions

Loaded when you work under `ui/osaan-ui/`. Next.js 16 App Router, React 19.

## Commands

```bash
cd ui/osaan-ui
npm run dev          # http://localhost:3000
npm run generate:client  # regenerate src/api/generated/ with Orval
npm run type-check
npm run lint          # ESLint CLI, flat config in eslint.config.mjs
npm test             # Vitest (needs Docker: Valkey via Testcontainers)
npm run build
```

## Structure

- Routes under `src/app/` (`page.tsx`, `layout.tsx`, nested); API route handlers under `src/app/api/` proxy to the microservices
- Auth: NextAuth 4 with Keycloak — `src/lib/auth.ts`, `src/proxy.ts` (the route guard, Next 16's renamed `middleware`), `src/types/next-auth.d.ts`
- Shared components in `src/components/`; hooks in `src/hooks/`
- Orval generates the browser's API code in `src/api/generated/` from the
  service specs (`microservices/*/openapi/`): types, `fetch` functions,
  TanStack Query hooks and MSW handlers per service (`skills/`,
  `competences/`, `subscriptions/`) and Zod schemas (`zod/`). It is committed
  and never hand-edited: after a spec or `orval/mapping.ts` changes, run
  `npm run generate:client` and commit the result (`make verify` fails on any
  drift, and a change to a consumed spec selects this component).
  `orval.config.ts` turns spec validation on
- `orval/mapping.ts` is the explicit mapping from service operations to the
  Next.js API routes the browser calls (`GET /v1/competences` is
  `GET /api/competences/{employeeId}`, the service search is
  `GET /api/employees/search?minRating`). Only mapped operations are
  generated; to consume another, add a row and the route handler. It also
  holds the places where the browser contract differs from the service spec
  (the BFF's `{ error, message }` failures, the required `rating` of a write,
  `employee: null` allowed on a profile). A test checks that every mapped
  operation has a route handler for its method
- Every generated call goes through `src/api/fetcher.ts` (`customFetch`)
- TanStack Query wired in `src/providers/query-provider.tsx`
- Tailwind CSS 4 for styling; i18next for text. There is no `tailwind.config`:
  the theme (`@theme` colours, font families, line heights) and the custom
  utilities (`@utility`) live in `src/app/globals.css`, which scans only `src/`
  (`source("../")`). The PostCSS plugin is `@tailwindcss/postcss`. The base
  layer there restores v3 defaults 4 dropped (pointer cursor on buttons, auto
  margin on `<dialog>`) and sets the focus ring; `src/lib/cn.ts` merges classes
  with `tailwind-merge` 3
- Server Components by default; mark client components with `'use client'`
- Validation: Zod schemas in `src/lib/validation/schemas/` (one file per
  domain type), used by both API route handlers and forms (`react-hook-form`
  + `@hookform/resolvers`). `src/lib/validation/i18n-error-map.ts` turns Zod
  issues into user-facing text, resolving i18n keys in this order:
  `validation.fields.<field>.<code>` → `validation.custom.<message>` →
  `validation.codes.<code>` → `validation.generic`. Add matching keys to
  `public/locales/{en,fi}.json`.

## Testing

Vitest + Testing Library + MSW. Test files live in `src/**/__tests__/`.

- **Custom hooks** — `renderHook` with a real `QueryClient` (no retries, no cache time)
- **Client components** — `renderWithProviders()` from `src/test/renderWithProviders.tsx`
- **Pure utility functions** — plain unit tests
- **Zod schemas** — plain unit tests per schema, in `src/lib/validation/__tests__/`
- Mock HTTP with MSW handlers in `src/test/mocks/handlers.ts`; add a handler for each new endpoint
- **Valkey** — `src/lib/__tests__/redis-*.test.ts` run `src/lib/redis.ts` and the
  NextAuth `jwt` callbacks in `auth.ts` against the Compose image
  (`startValkey()` in `src/test/valkey.ts`; it closes MSW, which would answer
  Testcontainers' Docker calls with an error). `getRedisClient()` returns null
  after at most a couple of seconds when Valkey is away; callers fall back and
  never wait on it
- **Styling** — `e2e/tests/osaan-ui-styles.spec.ts` checks computed theme
  colours, fonts, the `sm` breakpoint and the keyboard focus outline in a real
  browser; Vitest cannot, as jsdom does not load the CSS
- **Skip:** Server Components, NextAuth internals

**The route guard** (`src/proxy.ts`) reads `KEYCLOAK_ENABLED` when its module
loads. `src/__tests__/proxy.test.ts` uses `@vitest-environment node`, sets the
environment with `vi.stubEnv`, and imports a fresh copy per test
(`vi.resetModules()`); signed-in requests carry a cookie made with
`encode()` from `next-auth/jwt`.

**API route handlers** (`src/app/api/**/route.ts`) own request validation, so
their tests pin it down. Follow `src/app/api/skills/__tests__/route.test.ts`:

- Import the handler (`import { GET } from '../route'`) and call it — no HTTP server, no MSW
- Stub upstream with `vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }))`; `vi.mocked(fetchWithAuth).mockReset()` in `beforeEach`
- Build the request by hand: `new NextRequest(url, { method, body })`
- Dynamic segments are the second argument, with **async params**: `{ params: Promise.resolve({ employeeId: 'e1' }) }`
- Per endpoint: valid input forwards upstream with the expected path and method (`expect.objectContaining`); each invalid input returns 400 **and** leaves `fetchWithAuth` uncalled
