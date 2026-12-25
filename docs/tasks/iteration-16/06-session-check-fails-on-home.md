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

osaan-ui also has no error page of its own: when a page fails unexpectedly, the
user sees Next.js's plain one.

## Scope

- When the session cannot be checked, home says that and offers to try again.
- A sign-in or sign-out that fails says so.
- A role check that fails is not taken as "not a manager".
- A page that fails unexpectedly shows osaan-ui's status page, in the user's
  language, with a way to try again.

## Constraints

- Reuse the existing "unavailable" view (`AuthUnavailable`) and its texts.
- The top bar shows on every page and uses the same hook.
- PO, 2026-12-25: the navigation shows only what is certain. While the session is
  unknown there is neither a "Sign in" button nor an account menu. While the role
  is unknown the last known links stay, or else the links every user has, and the
  check is tried again.
- PO, 2026-12-25: the error page, a smaller finding of the sweep, is part of this
  task. It uses `StatusPage`.

## Open questions

**None.**

## Acceptance criteria

- [ ] Tests of home and the shell show the "try again" view when the session
      check answers 503, and the landing page when there is no session, with
      `npm test` in `ui/osaan-ui`. The first fails today.
- [ ] Tests show a message when signing in or out fails, with `npm test` in
      `ui/osaan-ui`. They fail today.
- [ ] Tests show that a failed role check is tried again and that a manager's
      links stay meanwhile, with `npm test` in `ui/osaan-ui`. They fail today.
- [ ] A test shows no "Sign in" button in the top bar when the session check
      answers 503, with `npm test` in `ui/osaan-ui`. It fails today.
- [ ] A test of the error page finds its text and a "try again" that renders the
      page again, with `npm test` in `ui/osaan-ui`. It fails today.
- [ ] `make verify` is green.
