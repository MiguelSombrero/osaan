# Task 08: Rate limiting on the admin sign-in routes, and the open CodeQL alerts

- **Status:** done
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-2

## Why

The PO moved this here from iteration 6 ("Rate limit fix to iteration 7").
CodeQL raised `js/missing-rate-limiting` on the admin backend. Checked on
2026-12-06:

- **Most of it is already fixed.** Commit `27ec566` (iteration 6 task 13)
  put an `express-rate-limit` limiter in front of the proxied API in
  `server.js`: 120 requests a minute per signed-in subject, or per socket
  peer when signed out, answering 429 problem+json. Alerts #4 to #6 are
  fixed, and #18 and #19 were dismissed as "won't fix".
- **The sign-in routes are not limited.** Alert #3 is still open on
  `routes/login.js:9`. `/api/login`, `/api/logout` and `/api/user` are
  mounted before the limiter. `/api/user` renews the access token against
  Keycloak, and `/api/login` starts a Keycloak authorization. So an
  anonymous client can make the backend call Keycloak without limit.
- **Five other CodeQL alerts are open**, none from the review:

  | # | Rule | Where |
  |---|---|---|
  | 1 | `actions/missing-workflow-permissions` | `.github/workflows/build.yml:17` |
  | 2 | `js/disabling-certificate-validation` | `e2e/tests/smoke/smoke.spec.ts:42` |
  | 7 | `js/server-side-unvalidated-url-redirection` | `ui/osaan-ui/src/test/fake-keycloak.ts:145` |
  | 8 | `js/incomplete-url-substring-sanitization` | `scripts/check-gitops-layout.mjs:42` |
  | 9 | `js/incomplete-multi-character-sanitization` | `scripts/check-markdown-links.mjs:44` |

## Scope

- Every route under `/api`, the sign-in routes and the OIDC callback
  included, passes a rate limiter. Alert #3 closes as fixed.
- No CodeQL alert is left open: #1, #8 and #9 are fixed, and #2 and #7
  dismissed with their reason.

## Constraints

- `express-rate-limit` is already a dependency, so this task adds none.
- The limiter keys a signed-out caller by its socket peer, which behind the
  gateway is the gateway itself. So the sign-in budget is shared by every
  anonymous client, which is acceptable for one dev cluster. Keying by
  `X-Forwarded-For` waits until the gateway's trusted-hop count is pinned.
- **All six alerts close.** Decided by the PO at refinement on 2026-12-06
  ("Close all six"): #1, #3, #8 and #9 are fixed. #2 and #7 are in test code
  and are dismissed in GitHub with that reason.

## Open questions

**None.**

## Acceptance criteria

- [x] A backend test: the 121st `/api/user` request from one peer within a
      minute answers 429 problem+json. It fails today.
      `npm test` in `ui/osaan-admin-ui/backend`
- [x] After the PR's CodeQL run, alerts #1, #3, #8 and #9 show as fixed
      on the PR, and #2 and #7 are dismissed with their reason.
      Shown at `f593ee83`, with the first line of all four in the diff: no
      result. GitHub marks them fixed once `dev` is analysed after the merge.
      #2 had been reopened as #22, which is the one dismissed
- [x] `make verify` passes, and `make cluster-verify` passes the admin e2e
      workflow
