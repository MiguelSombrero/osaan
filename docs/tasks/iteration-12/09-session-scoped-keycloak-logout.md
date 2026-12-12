# Task 09: Keep Keycloak logout scoped to the browser session

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-6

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

- Preserve the local sign-out and Keycloak return flow. Respect
  [iteration 11's token boundary](../iteration-11/11-user-ui-token-boundary.md).

## Open questions

- When an existing session has lost its hint, should local sign-out
  finish alone or also show that Keycloak may still be signed in?

## Acceptance criteria

- [ ] The Better Auth integration harness exercises two sessions of the
      same account, one extended past its original expiry. Signing out
      ends only the selected session, leaves the shared token intact,
      and safely handles a missing hint. Run `make verify COMPONENTS=osaan-ui`.
