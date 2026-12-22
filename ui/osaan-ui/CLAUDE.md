# User UI (osaan-ui) — agent conventions

Next.js 16 App Router, React 19.

## This is NOT the Next.js you know

APIs, conventions and file structure may differ from your training data. Never write code before
reading the relevant guide in `node_modules/next/dist/docs/`. Heed deprecation notices.

## Read before touching

| Files | Conventions |
|---|---|
| `src/app/api/`, `orval/`, `src/lib/` route-handler, server-api, service-clients, problem, upstream-errors, api-error-message, validation/path-params | [src/app/api/CLAUDE.md](src/app/api/CLAUDE.md) |
| `src/lib/auth/`, `src/lib/redis.ts`, `src/proxy.ts`, `src/instrumentation.ts`, their tests (`auth-*`, `redis-*`, `proxy*`), `src/test/auth-harness.ts` | [src/lib/auth/CLAUDE.md](src/lib/auth/CLAUDE.md) |

They load by themselves only when you touch a file in their own folder.

## Commands

```bash
cd ui/osaan-ui
npm run dev              # http://localhost:3000
npm run generate:client  # regenerate src/api/generated/ with Orval
npm run type-check       # generates its own route types, so it runs beside `make preview`
npm run lint
npm test                 # Vitest (needs Docker: Valkey and PostgreSQL via Testcontainers)
npm run build
```

## Browser support

The target is Baseline Widely available, and `npm run lint` fails on a JavaScript or CSS
feature beyond it: use a feature detected with graceful degradation, or leave it out.
Optional agent skill: [Modern Web Guidance](README.md#modern-web-guidance).

## Data in the browser

- Never edit `src/api/generated/`: Orval writes it from the service specs, and it is committed
- Every generated browser call goes through `customFetch` (`src/api/fetcher.ts`), which throws
  `ApiError` (status and problem)
- Never show the server's error text: `apiErrorMessage` gives one translated message per status
  (`errors.*` in the locale files)
- `QueryProvider` retries only a 5xx or a request with no answer (`shouldRetryQuery`)
- Keep TanStack and generated query or mutation hooks, query options, keys and cache updates in
  feature hooks under `src/hooks/` (`use-competences.ts`, `use-projects.ts`). Pages and components
  call those hooks and own UI state, feedback and navigation
- Client pages read and write through feature hooks; server pages only prepare route or session
  context. The home page checks for a session cookie so a signed-in user sees no flash of the
  sign-in offer

## Styling and text

- Tailwind CSS 4, no `tailwind.config`: the theme (`@theme`) and custom utilities (`@utility`) live
  in `src/app/globals.css`, which scans only `src/`
- Colours are tokens named by meaning; Tailwind's palette is removed. A new colour pairing goes in
  `src/app/color-pairs.json` too ([design](../../docs/design.md))
- Merge classes with `cn` (`src/lib/cn.ts`)
- All UI text goes through i18next, with keys in both `public/locales/{en,fi}.json`

## Validation

- The generated Zod schemas (`src/api/generated/zod/`) are the contract of every request.
  `src/lib/validation/schemas/` adapts them where the browser differs from the service (trimmed and
  bounded text, a required rating, no forwarded defaults); route handlers and forms
  (`react-hook-form`) use the same ones
- The specs leave every response field optional: `src/types/api.ts` holds the types with the fields
  the screens need required, and the guards that drop an item without them
- A new rule needs its message key in both locale files. `src/lib/validation/i18n-error-map.ts`
  tries `validation.fields.<field>.<code>`, `validation.custom.<message>`,
  `validation.codes.<code>`, then `validation.generic`

## Testing

Vitest + Testing Library + MSW. Every test earns its place
([the rule](../../docs/tasks/README.md#how-we-work), step 5).

**Structure**

- Files in `__tests__/` beside the code, named after the source file
- One `describe` per exported unit, named after it, with its tests directly inside. Nest another
  only for a shared `beforeEach`/`beforeAll`, fixture or helper
- Server-side code: the file starts with `// @vitest-environment node`
- Read a file outside this project with `readRepoFile` (`src/test/repo-file.ts`), never by a `../`
  chain: `make mutation` runs the tests from a copy, where the chain misses

| What | How |
|---|---|
| Client component | `renderWithProviders()` (`src/test/renderWithProviders.tsx`) |
| Hook | `renderHook(..., { wrapper: Providers })` from the same file: a real `QueryClient`, no retries or cache time |
| Write | Render the read and the write hook together and count the reads, to prove the write refreshes the cache |
| Zod schema | One plain unit test per rule, at the schema a route or form uses: adapted ones in `src/lib/validation/__tests__/`, generated ones in `src/api/__tests__/generated-contract.test.ts` |
| Styling | `e2e/tests/osaan-ui-styles.spec.ts`, in a real browser: jsdom does not load the CSS |
| Server Components, Better Auth internals | Not tested |

**Queries and interaction**

- Find by role and name first, then label, then text; never by placeholder, test id or CSS
  selector. An input no role or label finds has no accessible name: fix the component
- Assert on the Finnish text (the default language); English only in the language-switch test
- `findBy*` for something that appears, `waitFor` only for an assertion that changes; never wait
  for something already true
- Never `fireEvent`: the first line is `const user = userEvent.setup()` (`setup({ delay })` to type
  slowly), then `await user.click(...)`

**Mocks**

- `vi.mock` only at a boundary the test cannot run for real: the upstream call (`@/lib/server-api`),
  navigation (`next/navigation`, `@/lib/auth/redirect`), the auth client, Next's request
  (`next/headers`), a database driver (`pg`)
- Generated MSW handlers (`src/test/mocks/server.ts`) answer every route with random valid data. A
  test that asserts on data or a failure adds its own: `server.use(getXMockHandler(data))` or
  `getXMockHandler500`, with fixtures from `src/test/mocks/data.ts`
- A request no handler answers fails the test. The first matching handler in one `server.use(...)`
  answers, so list an override first
- Never hand-write a handler for a new endpoint: add its mapping row and regenerate
- Fixture ids use the services' 8-4-4-4-12 hex shape. Some seeded ids fail Zod's `uuid()` (version
  or variant bits): see `generated-contract.test.ts`
