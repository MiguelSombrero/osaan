# Task 08: Signing out of osaan-ui ends only that browser's session

- **Status:** needs-refinement
- **Iteration:** [14](../iteration-14.md)
- **Covers:** DW-8

## Why

When a user is signed in to osaan-ui in two browsers and signs out in the
one that signed in last, the other browser answers 401 within 5 minutes.
When the older one signs out, the other carries on. On k3d on 2026-12-22 the
other session answered 401 at 290 seconds in the first case and still 200 at
345 seconds in the second.

Each sign-in has a Keycloak session of its own, but the app keeps one set of
tokens per user: the latest sign-in's, which every browser then uses.
Sign-out ends the Keycloak session of the browser that signed out, and with
it the refresh token the others depend on. The same fault failed
`osaan-ui-e2e` execution 59
([#307](https://github.com/MiguelSombrero/osaan/pull/307)), where only the
tests were changed.

## Scope

- **Each osaan-ui session uses and renews its own Keycloak tokens**, whatever
  the user's other sessions do.
- **Signing out ends that session, its tokens and its Keycloak session**, and
  no other browser's.
- **A refresh Keycloak rejects ends only the session it belongs to.**

Not in this task: a "sign out everywhere" button, the realm's session
lifetimes, and the admin UI, which already keeps its tokens per session.

## Constraints

- **Tokens are kept per session.** PO, 2026-12-22: "Tokens per session",
  chosen over signing the user out everywhere.
- The tokens stay on the server and encrypted. They are stored with the
  session, in Valkey when it is configured, and last no longer than it does.
- What renewal does today still holds for each session: concurrent requests
  share one renewal, two replicas may renew at once, and a temporary failure
  keeps the session.
- A browser left idle past Keycloak's idle limit has to sign in again even
  when the user is active in another one.
- Sessions from before the deployment may have to sign in once more. No
  migration is written for them.
- Two sessions in one browser profile share Keycloak's own session, so
  signing out of one still ends both. The same holds for osaan-ui and the
  admin UI in one browser.
- The Better Auth row of the Key decisions in `docs/architecture.md` changes
  with the place the tokens are kept.

## Open questions

**None.**

## Acceptance criteria

- [ ] With two sessions of one user, the one that signed in last signs out,
      and the other still renews its access token and stays signed in. The
      test fails on today's code (`npm test` in `ui/osaan-ui`), with a fake
      Keycloak that ends a session's refresh token at logout.
- [ ] With two sessions of one user, a rejected refresh ends that session and
      the other still gets a token (`npm test`).
- [ ] After sign-out the session's tokens are gone from the store, and while
      it lives they are not readable there as plain text (`npm test`).
- [ ] The existing tests of concurrent renewal, two replicas and temporary
      failures pass for tokens kept per session (`npm test`).
- [ ] Against a real Keycloak in `make preview`, two sessions of one user are
      signed in, the later one signs out, and the other still answers 200
      after 6 minutes. The PR shows the run.
- [ ] `make verify` is green.
