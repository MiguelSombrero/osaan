# Task 19: The sign-out e2e test passes without a retry

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-5

## Why

A finding made while running iteration 7's waves, not a review finding. In
`e2e/tests/osaan-ui.spec.ts`, "a user can sign out, is asked to sign in
again, and gets access back" passed only on retry twice on 2026-12-08, both
times in Firefox, on `dev` in k3d. Both times the same step failed: after
signing out, the visit to `/competences` showed no Keycloak username field
within 30 seconds. It is not known whether Keycloak's session survived the
sign-out, which the user would notice, or the test acts before the sign-out
has finished. The User UI's other sign-out finding,
[task 18](18-refresh-race.md), has not been shown to be related.

## Scope

- The cause is known and stated: in the User UI, in Keycloak or in the test.
- The test passes on its first attempt in every browser.
- If signing out can leave Keycloak's session alive, it no longer does.

## Constraints

**None.**

## Open questions

Not swept yet.

## Acceptance criteria

- [ ] Ten runs in a row of `testkube run testworkflow osaan-ui-e2e --watch`
      on k3d report no failed and no flaky test
- [ ] `make verify` passes
