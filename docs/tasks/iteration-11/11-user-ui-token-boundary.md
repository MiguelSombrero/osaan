# Task 11: Keep Keycloak tokens inside the user UI backend

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-6

## Why

Project review M1. osaan-ui's rule is that Keycloak tokens never leave the
server, but `src/app/api/auth/[...all]/route.ts` hands every request to
Better Auth's handler, and no endpoint is turned off. Better Auth 1.7
serves `POST /api/auth/get-access-token`, which answers a signed-in
browser with the Keycloak access and ID tokens, and
`POST /api/auth/refresh-token`, which also answers with the refresh token.
Script running on the app's origin, or the user's own session, can read
them and call the services directly for as long as the refresh token
lasts. The token-safety test covers only the sign-in, session and
account-list responses.

## Scope

- The auth route serves only the Better Auth endpoints osaan-ui uses:
  starting sign-in, Keycloak's callback, the session and sign-out. Every
  other path answers 404, so an endpoint a later Better Auth version adds
  is closed too.
- The server keeps renewing and using the tokens through Better Auth's
  server API (`getAccessToken` in `src/lib/auth/tokens.ts`), which no
  HTTP request reaches.

## Constraints

- An allow-list in the route, not Better Auth's `disabledPaths`, which
  would let through any endpoint a later version adds.
- The [profile task](09-profile.md) may return role names. Keycloak
  credentials stay server-side.
- The PO approved the review's verdict on 2026-12-12: "All the verdicts
  approved".

## Open questions

**None.**

## Acceptance criteria

- [ ] A test in `src/lib/__tests__/auth-flow.test.ts`, signed in through
      the harness, proves that `/api/auth/get-access-token`,
      `/api/auth/refresh-token`, `/api/auth/account-info` and
      `/api/auth/list-accounts` answer 404 and carry no token, while
      sign-in, the callback, the session and sign-out still work. It fails
      on `dev` today. It runs with `npm test` in `ui/osaan-ui`.
- [ ] The e2e test `a user can sign out, is asked to sign in again, and
      gets access back` passes in `make cluster-verify`.
- [ ] `make verify` is green.
