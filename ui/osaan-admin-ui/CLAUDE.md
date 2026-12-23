# Admin UI — agent conventions

A React + TypeScript SPA (Vite) in `frontend/`, with a Node/Express backend proxy in `backend/`.

## Commands

```bash
cd ui/osaan-admin-ui
npm run dev              # frontend + Express backend

cd ui/osaan-admin-ui/frontend
npm run dev:mock         # frontend alone on MSW mocks, http://localhost:5173
npm run generate:client  # regenerate src/api/generated/ with Orval
npm test
npm run type-check       # Vite builds without type-checking
npm run lint
npm run format

cd ui/osaan-admin-ui/backend
npm test                 # needs Docker (Valkey via Testcontainers)
npm run lint
```

## Browser support

The target is Baseline Widely available, and `npm run lint` fails on a JavaScript or CSS
feature beyond it: use a feature detected with graceful degradation, or leave it out.
Optional agent skill: [Modern Web Guidance](README.md#modern-web-guidance).

## Frontend rules

**API and data**

- Never edit `src/api/generated/`: Orval writes it from skill-catalog-service's specs
  (`orval.config.ts`), and it is committed
- Every generated call goes through `customFetch` (`src/api/fetcher.ts`), which prefixes `/api`
  and rejects a non-2xx response with an `ApiError`; `ApiErrorAlert` shows it. No axios
- Never build a QueryClient outside `src/api/queryClient.ts`, tests included: it sends the
  user to `/api/login` on a 401 from any query or mutation
- Keep TanStack and generated query or mutation hooks, query options, keys and cache updates
  in feature hooks (`src/skill/hooks/useSkills.ts`). Pages and components call those hooks and
  own UI state, in the URL (`useSkillSearchParams`) or the component
- Skill create and delete invalidate `getGetSkillsQueryKey()`, the prefix of every skills list query

**Access**

- Every route sits behind `RequireAdmin`: a signed-in user without the ADMIN role sees
  `NotFoundPage`, as on an unknown route, because the backend answers them 404

**UI**

- Route-level screens in `src/pages/`, domain areas in `src/<domain>/`, shared UI in `src/components/`
- MUI + Emotion. No colour outside `src/theme.ts`: a component names a role (`primary`,
  `text.secondary`), and `colours.test.ts` fails otherwise. A new colour pairing goes in
  `colorPairs` beside the palette ([design](../../docs/design.md#admin-ui))
- All UI text goes through i18next (`src/i18n.ts`)

## Backend rules

- Every `/api/*` route but `/api/login`, `/api/logout` and `/api/user` sits behind one chain in
  `src/server.js`:

  | Middleware | Answers |
  |---|---|
  | `authMiddleware` | Signed out: 401 problem+json, type `https://problems.osaan.fi/unauthorized`; never change that |
  | `tokenMiddleware` | Refreshes the tokens |
  | `adminMiddleware` | No ADMIN role in the access token: 404 problem+json, so they cannot tell the API exists |

- `/api/user` renews the tokens first. It reports `authenticated: false` when Keycloak refuses and
  503 when it cannot be tried ([shared contract](../../docs/architecture.md#sign-in-failures)).
  It still reports a non-admin's roles, which the SPA needs for its 404 page
- The streaming proxy (`src/services/proxyService.js`) validates the allowlisted path before a
  downstream call. Never validate a path segment undecoded

## Testing (`frontend/`)

Vitest + Testing Library + MSW. Every test earns its place
([the rule](../../docs/tasks/README.md#how-we-work), step 5). Follow
`src/skill/components/__tests__/` and `src/skill/hooks/__tests__/`.

**Structure**

- Files in `__tests__/` beside the code, named after the source file
- One `describe` per exported unit, named after it, with its tests directly inside. Nest another
  only for a shared `beforeEach`/`beforeAll`, fixture or helper
- Never render a component without `renderWithProviders()` (`src/test/utils/renderWithProviders.tsx`);
  a hook test passes its `Providers` as the `wrapper` of `renderHook`

**What to test**

- What a user can see and do: the data shown, each interaction and what it sends, error and
  loading states, role-based visibility
- Not that an element merely renders, nor what the type check already proves

**Queries and interaction**

- Find by role and name first, then label, then text; never by placeholder, test id or CSS
  selector. An input no role or label finds has no accessible name: fix the component
- Assert on the Finnish text (the default language); English only in the language-switch test
- `findBy*` for something that appears, `waitFor` only for an assertion that changes; never wait
  for something already true
- Never `fireEvent`: the first line is `const user = userEvent.setup()` (`setup({ delay })` to type
  slowly), then `await user.click(...)`

**API mocks**

- Generated MSW handlers answer with random Faker data, in tests and in `dev:mock`. A test sets
  the data it needs with `server.use()`:
  - `skillsBackedBy(skills)` (`src/test/mocks/data.ts`): a working list
  - `get<Operation>MockHandler<status>(problemBody(status, type))`: a declared error
  - `problemResponse()`: only a status the spec does not declare
  - `authHandler(state)`: `/api/user`
- A request no handler answers fails the test. The first matching handler in one `server.use(...)`
  answers, so put an override before `skillsBackedBy`-style lists

## Testing (`backend/`)

`node:test`, in `backend/test/`; each file runs the whole Express app.

- One file per configuration: `src/config/env.js` reads the environment once, on import, and each
  file runs in its own process
- `loadApp(targetApi, env)` (`test/helpers.js`) imports the app with sign-in and Redis off unless
  `env` turns them on; `fakeUpstream()` stands in for skill-catalog-service and records what it is sent
- `fakeKeycloak()` and `signIn()` (`test/fake-keycloak.js`) sign a cookie jar in through
  `/api/login` and `/callback`; `provider.roles = ['USER']` makes it a non-admin
- Expire a token with `t.mock.timers.enable({ apis: ['Date'], ... })`, never a negative
  `expires_in`: openid-client rejects it
