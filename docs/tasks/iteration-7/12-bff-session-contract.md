# Task 12: One session and renewal contract for both BFFs

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-5

## Why

Review findings AR-12 and UI-9, checked on 2026-12-06:

- **A Keycloak outage means different things in the two UIs.** osaan-ui's
  `getAccessToken` (`src/lib/auth/tokens.ts`) tells two failures apart. A
  refresh grant that Keycloak rejects ends the session with 401. A renewal
  that could not be tried (Keycloak or the session store not answering)
  answers 503 and keeps the session. The admin backend's `tokenMiddleware`
  and `/api/user` (`middleware/token.js`, `routes/login.js`) treat every
  renewal error as 401. So a short Keycloak restart signs every admin out.
- **The problem bodies differ.** The admin backend's 401 has
  `type: https://problems.osaan.fi/unauthorized`, and osaan-ui's has no
  `type`. Each UI's client code matches its own BFF's shape, so neither
  can share error handling or e2e helpers.
- **osaan-ui looks the session up two or three times per API call.**
  `proxy.ts` calls `auth.api.getSession`, then the route handler's
  `getAccessToken` calls it again and reads the account. Each call reads
  Valkey and PostgreSQL.

## Scope

- Both BFFs answer the same three cases with the same
  `application/problem+json` shape and `type` URIs:
  - no session, or Keycloak rejected the refresh: 401, and the session
    is ended;
  - the session or the renewal could not be checked right now: 503 with
    `Retry-After`, and the session is kept;
  - the signed-in user lacks the role: what each BFF answers today.
- Both UIs react to these in the same way: 401 sends the user to sign in,
  and 503 shows a translated "try again" message.
- osaan-ui reads the session and the account once per API request.
- The contract is one paragraph in `docs/architecture.md`, and both BFFs'
  READMEs link it.

## Constraints

- Runs after [task 08](08-sign-in-rate-limit.md), which also edits the
  admin backend's sign-in routes.
- The role case stays as iteration 6 decided it (404 for a manager-only
  resource in osaan-ui, 404 page for a non-admin in the admin UI).

## Open questions

**None.**

## Acceptance criteria

- [ ] Backend tests fail today and pass after: with the stand-in Keycloak
      not answering, an admin API call with an expired token answers 503
      and keeps the session; with the refresh rejected it answers 401.
      `npm test` in `ui/osaan-admin-ui/backend`
- [ ] An osaan-ui test counts session-store reads: one API call reads the
      session once. It fails today. `npm test` in `ui/osaan-ui`
- [ ] A test that both BFFs' 401 and 503 bodies carry the same `type` and
      `title`, so a change on one side fails it. `node --test
      scripts/*.test.mjs` or each UI's suite
- [ ] `make verify` passes, and `make cluster-verify` passes both e2e
      workflows
