# Task 06: Admin UI e2e in k3d

- **Status:** needs-refinement
- **Iteration:** [2](../iteration-2.md)
- **Covers:** DW-4

## Why

Nothing tests the admin UI in the cluster beyond `cluster-smoke` getting a
200 from `https://osaan.admin.local/`. In k3d on 2026-11-29 the page loads,
`/api/user` answers, and `/api/login` redirects to Keycloak with the right
`redirect_uri`; whether a signed-in admin can manage skills is not checked
by anything. The Testkube `osaan-ui-e2e` workflow runs every spec under
`e2e/tests/` against `https://osaan.local` in Chromium, Firefox and WebKit,
and `make cluster-verify` runs it and `cluster-smoke` for any changed app.

## Scope

- A Playwright test signs in to the admin UI as `anna` through Keycloak,
  creates a skill with a name unique to the run, finds it with the search,
  deletes it, and sees it gone.
- A second test signs in as `liisa` (USER) and is refused the skills page.
- A run removes skills left by an earlier failed run, so the shared dev
  database does not collect them.
- The test runs in Testkube, triggered when an admin UI deployment's image
  changes, and `make cluster-verify` runs it for the admin apps.
- The e2e README lists the new coverage.

## Constraints

**None.**

## Open questions

1. Does this task run first, so tasks 02–05 are verified against it, as
   iteration 3 does with its e2e task?
2. Is it its own TestWorkflow (`osaan-admin-ui-e2e`, its own trigger, run by
   `make cluster-verify` after `osaan-ui-e2e`) or a project inside
   `osaan-ui-e2e`? And in Chromium only, or in all three browsers?

## Acceptance criteria

- [ ] `make cluster-verify COMPONENTS=osaan-admin-ui,osaan-admin-backend`
      runs the admin e2e test and it passes
- [ ] Breaking the admin backend's `TARGET_API` in the branch's chart
      values makes the same run fail
- [ ] After a run, no skill created by the test remains in the skill list
- [ ] `node --test scripts/cluster-verify.test.mjs` covers the admin e2e
      workflow being run for the admin apps
