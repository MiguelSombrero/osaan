# Admin UI — agent conventions

Loaded when you work under `ui/osaan-admin-ui/`. A React + TypeScript SPA
(Vite) in `frontend/`, with a Node/Express backend proxy in `backend/`.

## Commands

```bash
cd ui/osaan-admin-ui/frontend && npm run dev:mock        # frontend on MSW mocks, http://localhost:5173
cd ui/osaan-admin-ui && npm run dev                      # frontend + Express backend
cd ui/osaan-admin-ui/frontend && npm run generate:client # regenerate src/api/generated/ with Orval
cd ui/osaan-admin-ui/frontend && npm test
cd ui/osaan-admin-ui/frontend && npm run type-check      # tsc --noEmit; Vite builds without type-checking
cd ui/osaan-admin-ui/frontend && npm run lint
cd ui/osaan-admin-ui/frontend && npm run format
cd ui/osaan-admin-ui/backend && npm test                 # needs Docker (Valkey via Testcontainers)
cd ui/osaan-admin-ui/backend && npm run lint
```

## Browser support

This project's Baseline target is Baseline Widely available. `npm run lint` fails on a JavaScript or CSS feature beyond it (`baseline-js/use-baseline` and `css/use-baseline`, in `frontend/eslint.config.js`): use a feature detected with graceful degradation, or leave it out.

Chrome's Modern Web Guidance (agent skill; `.mwgrc` at the repository root turns its telemetry off, which sends search queries to Google otherwise): in Claude Code `/plugin marketplace add GoogleChrome/modern-web-guidance` then `/plugin install modern-web-guidance@googlechrome`; in Codex `codex plugin marketplace add GoogleChrome/modern-web-guidance` then `codex plugin add modern-web-guidance@googlechrome`.

## Structure

- Route-level screens in `src/pages/`; domain areas under `src/<domain>/`; shared UI in `src/components/`
- Orval (`orval.config.ts`) generates `src/api/generated/` from skill-catalog-service's specs: types, `fetch` functions, TanStack Query hooks (`useGetSkills`, `useCreateSkill`, `useDeleteSkill`) and MSW handlers. It is committed
- Every generated call goes through `src/api/fetcher.ts` (`customFetch`): it prefixes `/api` and rejects a non-2xx response with an `ApiError` (`src/api/errors.ts`), which `ApiErrorAlert` shows. No axios
- `src/api/queryClient.ts` builds the one QueryClient (tests build theirs through it too): a 401 from any query or mutation sends the user to `/api/login`
- Every route sits behind `RequireAdmin`: a signed-in user without the ADMIN role sees `NotFoundPage`, the page an unknown route shows, because the backend answers them 404 (below)
- Keep TanStack and generated query or mutation hooks, query options, keys and cache updates in
  feature hooks (see `src/skill/hooks/useSkills.ts`). Pages and components call those hooks and
  own UI state in the URL (see `useSkillSearchParams`) and component state
- Skill create and delete invalidate `getGetSkillsQueryKey()` in the feature hooks. It prefixes every skills list query
- MUI + Emotion for components; theme in `src/theme.ts`, osaan-ui's identity by role ([docs/design.md](../../docs/design.md#admin-ui)). No colour outside it: a component names a role (`primary`, `text.secondary`), and `colours.test.ts` fails on a hex/`rgb()` colour or a MUI colour import. A new colour pairing goes in `colorPairs` beside the palette
- i18next for all UI text (`src/i18n.ts`)
- MSW mocks the API in development (`npm run dev:mock`) with the generated handlers' random Faker data

## Testing (`frontend/`)

Vitest + Testing Library, files in `__tests__/` beside the code they test.
Every test earns its place ([How we work](../../docs/tasks/README.md#how-we-work),
step 5). Follow `src/skill/components/__tests__/` and `src/skill/hooks/__tests__/`.

- Never render a component without `renderWithProviders()` from `src/test/utils/renderWithProviders.tsx`; a hook test passes its `Providers` as the `wrapper` of `renderHook`
- By default the generated MSW handlers answer with random Faker data. A test sets the data it needs with `server.use()` and a generated handler's override: `skillsBackedBy(skills)` from `src/test/mocks/data.ts` for a working list, `get<Operation>MockHandler<status>(problemBody(status, type))` for a declared error, `problemResponse()` only for a status the spec does not declare, and `authHandler(state)` for `/api/user`
- Test what a user can see and do: the data shown, each interaction and what it sends, error and loading states, and role-based visibility. Not that an element merely renders, nor what the type check already proves
- Find elements as a user does: by role and name first, then by label, then by text; never by placeholder, test id or CSS selector. An input a test cannot find by role or label has no accessible name: fix the component
- Assert on the Finnish text the user sees (Finnish is the default language); English only in the language-switch test
- Wait with `findBy*` for something that appears, and with `waitFor` only for an assertion that changes; never wait for something already true
- A request no MSW handler answers fails the test. In one `server.use(...)`, the first matching handler answers, so put an override before `skillsBackedBy`-style lists
- Interact through `@testing-library/user-event`, never `fireEvent`: the test's first line is `const user = userEvent.setup()` (`setup({ delay })` to type slowly), then `await user.click(...)`
- A test file is named after its source file
- One `describe` per unit, named after it (a file that tests several exports has one each), with its tests directly inside. Group tests in another `describe` only when they share a `beforeEach`/`beforeAll`, fixture or helper

## Testing (`backend/`)

`node:test`, in `backend/test/`: each file runs the whole Express app in one
configuration, so the tests sit together rather than beside a module. One
file per configuration: `src/config/env.js` reads the
environment once, on import, and each test file runs in its own process.

- `loadApp(targetApi, env)` from `test/helpers.js` imports the app with sign-in and Redis off unless `env` turns them on; `fakeUpstream()` stands in for skill-catalog-service and records what it is sent
- `fakeKeycloak()` and `signIn()` from `test/fake-keycloak.js` stand in for Keycloak and sign a cookie jar in through `/api/login` and `/callback`
- `valkey-sessions.test.js` starts the Valkey image Compose runs with Testcontainers, so `npm test` needs Docker
- Expire a token with `t.mock.timers.enable({ apis: ['Date'], ... })`, never a negative `expires_in`: openid-client rejects it
- The streaming proxy in `src/services/proxyService.js` validates the allowlisted path before making a downstream call. Never validate a path segment undecoded.
- Signed out, every `/api/*` route but `/api/login`, `/api/logout` and `/api/user` answers 401 problem+json with type `https://problems.osaan.fi/unauthorized`; never change that
- Every `/api/*` route but `/api/login`, `/api/logout` and `/api/user` sits behind one chain in `src/server.js`: `authMiddleware` (401), `tokenMiddleware` (refresh), `adminMiddleware` (a signed-in user without the ADMIN role in the access token gets 404 problem+json, so they cannot tell the API exists). `/api/user` renews the tokens first and reports `authenticated: false` when Keycloak refuses (503 when it cannot be tried, [the shared contract](../../docs/architecture.md#sign-in-failures)); it still reports a non-admin's roles, which the SPA needs for its 404 page. A test signs in as a non-admin with `provider.roles = ['USER']`
