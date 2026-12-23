# Sign-in, sessions and tokens — agent conventions

Better Auth with Keycloak (Generic OAuth). Sessions and their Keycloak tokens live in Valkey
(PostgreSQL when it is off), accounts in the `auth` PostgreSQL schema ([where](../../../README.md#where-the-sign-in-data-lives)).

## Rules

- Keycloak tokens never leave the server
- `src/app/api/auth/[...all]/route.ts` serves only the Better Auth endpoints on its allow-list and
  answers the rest 404, as some return tokens
- `getAuth()` makes the instance on first use, never on import
- `getAccessToken(headers)` gives the token for a service call and renews it when it has run out
- Never keep tokens on the account row, which is one per user: `session-tokens.ts` keeps each
  session's own, encrypted, so a sign-out or a refused refresh ends only that session
- Never answer "no session" when it could not be checked: Valkey or PostgreSQL away is a retryable
  503, a missing or refused session a 401
  ([shared contract](../../../../../docs/architecture.md#sign-in-failures))
- `getRedisClient()` returns null after at most a couple of seconds when Valkey is away; no caller
  waits on it
- Manager pages, manager handlers and the navigation check MANAGER or ADMIN against the current
  access token; the navigation reads it through `/api/auth/manager`
- `src/proxy.ts` is the route guard (Next 16's renamed `middleware`). It checks a page's session,
  but an API request only for a cookie

**Rate limit**

- On with Better Auth's defaults, counted in Valkey. A Valkey outage lets requests through
  (`increment` in `secondary-storage.ts` returns 0)
- The client address comes from `X-Forwarded-For`, read from the right after taking off
  `AUTH_TRUSTED_PROXIES` (the mesh pods, set in the environment's values), so nothing a client wrote
  in front counts. Unset, only a header with one address is believed

## Tests

- `src/lib/__tests__/auth-*.test.ts` and `src/__tests__/proxy-session.test.ts` run Better Auth for
  real: `startAuthStack()` (`src/test/auth-harness.ts`) starts PostgreSQL, Valkey and a fake Keycloak
  (`src/test/fake-keycloak.ts`), and `signIn()` plays the browser. `refreshMode` makes the refresh
  grant fail as Keycloak would
- `src/lib/__tests__/redis-*.test.ts` use `startValkey()` (`src/test/valkey.ts`), which closes MSW: it
  would answer Testcontainers' Docker calls with an error
- `src/proxy.ts` reads `KEYCLOAK_ENABLED` when its module loads: `proxy.test.ts` sets it with
  `vi.stubEnv` and imports a fresh copy per test (`vi.resetModules()`). It covers signed-out requests
  and sign-in off; a request with a real session goes in `proxy-session.test.ts`
