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

- **Proven by repeating the one test** (PO, refinement 2026-12-09: "Repeat
  the one test"), not by ten full workflow runs: from the host against k3d,
  the sign-out test 30 times in Firefox with no retries, then one full
  `osaan-ui-e2e` run in Testkube. The branch's images are on k3d for both
  (`make cluster-verify` deploys them).

## Open questions

**None.**

## Acceptance criteria

- [ ] The cause is stated in the PR, with the run or log that shows it
- [ ] With the branch on k3d, the sign-out test passes 30 times in a row in
      Firefox with no retry:
      `npx playwright test --project=firefox --repeat-each=30 --retries=0 -g "can sign out"`
      in `e2e`
- [ ] `testkube run testworkflow osaan-ui-e2e --watch` then reports no failed
      and no flaky test
- [ ] `make verify` passes
