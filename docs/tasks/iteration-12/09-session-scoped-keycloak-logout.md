# Task 09: Keep Keycloak logout scoped to the browser session

- **Status:** dropped
- **Iteration:** [12](../iteration-12.md)
- **Covers:** none

## Why

Project review S2. osaan-ui's session slides on use while its Keycloak
logout hint keeps the original expiry. The fallback can use another
browser's token for the same account. Logout also changes the shared
account's ID token before sending the browser to Keycloak.

## Scope

- Keep the logout hint tied to the lifetime of the individual session.
- Build logout from that hint without changing the shared account token.
- Handle existing sessions whose hint is unavailable without ending a
  different browser's session.

## Constraints

- **Dropped.** The fallback needs one account signed in on two browsers, a
  session kept in use past its first 24 hours, and Keycloak's own cookie
  gone. Its worst outcome is that the other browser signs in again.
  Writing this session's ID token into the account before sign-out is the
  design that keeps the right session ended in the common case.
  The PO approved the review's verdicts on 2026-12-12: "Approve all".
- Preserve the local sign-out and Keycloak return flow. Respect
  [iteration 11's token boundary](../iteration-11/11-user-ui-token-boundary.md).

## Open questions

**None.**

## Acceptance criteria

- [ ] The Better Auth integration harness exercises two sessions of the
      same account, one extended past its original expiry. Signing out
      ends only the selected session, leaves the shared token intact,
      and safely handles a missing hint. Run `make verify COMPONENTS=osaan-ui`.
