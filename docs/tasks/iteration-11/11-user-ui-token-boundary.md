# Task 11: Keep Keycloak tokens inside the user UI backend

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-6

## Why

Project review M1. The browser authentication API needs to enforce
Osaan's server-only credential policy across the entire HTTP boundary.
The current token-safety test covers sign-in, session and account-list
responses.

## Scope

- Restrict the browser-facing authentication API to the operations Osaan
  uses. Keep sign-in, the Keycloak callback, session checks and sign-out.
- Cover the HTTP boundary with the existing Better Auth integration harness.

## Constraints

- The backend still renews and uses Keycloak credentials for service calls.
- The [profile task](09-profile.md) may return role names. Keycloak
  credentials stay server-side.

## Open questions

**None.**

## Acceptance criteria

- [ ] An authenticated HTTP integration test proves that provider-token
      operations are unavailable to the browser. The existing sign-in,
      session, sign-out and authenticated service-call tests still pass.
      Run `make verify COMPONENTS=osaan-ui`.
