# Task 18: A replica that loses the token refresh race keeps the session

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-5

## Why

A finding of [task 07](07-vulnerability-scanning.md), not a review finding:
its pull request's `verify (osaan-ui)` failed once on a test the change did
not touch. When two replicas of the User UI renew the same access token and
Keycloak rotates refresh tokens, one of them is answered `invalid_grant`.
`getAccessToken` (`ui/osaan-ui/src/lib/auth/tokens.ts`) then reads the stored
account once, in case the other replica renewed it. If that replica has not
written the new tokens yet, the loser ends the session, and the signed-in
user has to sign in again. Delaying that write by 200 ms makes the test fail
every time.

## Scope

- A request that loses the race succeeds and the session is kept, however
  late the winner writes within the refresh timeout.
- A refresh token that Keycloak rejects with nobody renewing it still ends
  the session.

## Constraints

- **The loser waits for the winner's write** (PO, refinement 2026-12-09:
  "Wait for the write"). After an `invalid_grant`, `getAccessToken` re-reads
  the stored account until its access token is fresh or
  `REFRESH_TIMEOUT_MS` (5 s) has passed since the rejection, and only then
  ends the session. No lock in Valkey, and the re-read stays: Osaan's realm
  does not revoke used refresh tokens and osaan-ui runs one replica today,
  so the race is only in the test, but turning rotation on later must not
  sign users out.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test in which the winner writes late fails today and passes after:
      both requests succeed. `npx vitest run src/lib/__tests__/auth-tokens.test.ts`
      in `ui/osaan-ui`
- [ ] A refresh token Keycloak rejects with nobody renewing still ends the
      session, within the timeout: the existing `a refresh Keycloak
      rejects` tests pass in the same file
- [ ] `make verify` passes
