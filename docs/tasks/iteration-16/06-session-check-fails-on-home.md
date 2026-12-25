# Task 06: Home says so when the session cannot be checked

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-4

## Why

When the session store is away, both UIs should keep the session and say to try
again ([sign-in failures](../../architecture.md#sign-in-failures)). osaan-ui's
home page does not. `use-app-session.ts` ignores the error of the session
check, so a signed-in user sees the landing page with "Sign in". If signing in
or out then fails as well, nothing on the page says so. A manager whose role
check fails loses the manager links until it is next checked.

## Scope

- When the session cannot be checked, home says that and offers to try again.
- A sign-in or sign-out that fails says so.
- A role check that fails is not taken as "not a manager".

## Constraints

- Reuse the existing "unavailable" view (`AuthUnavailable`) and its texts.
- The top bar shows on every page and uses the same hook.

## Open questions

- What do the navigation links show while the role cannot be checked? Suggested:
  the links every user has, and the check is tried again.

## Acceptance criteria

- [ ] Tests of home and the shell show the "try again" view when the session
      check answers 503, and the landing page when there is no session, with
      `npm test` in `ui/osaan-ui`. The first fails today.
- [ ] Tests show a message when signing in or out fails, with `npm test` in
      `ui/osaan-ui`. They fail today.
- [ ] A test shows that a failed role check is tried again, with `npm test` in
      `ui/osaan-ui`. It fails today.
- [ ] `make verify` is green.
