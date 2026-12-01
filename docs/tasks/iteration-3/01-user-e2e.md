# Task 01: User UI end-to-end coverage in k3d

- **Status:** in-progress
- **Iteration:** [3](../iteration-3.md)
- **Covers:** DW-1

## Why

`e2e/tests/osaan-ui.spec.ts` checks the home page's sign-in button and
signs in as Mikko through Keycloak. It checks the competence page heading
and sign-out button. A failed skill search, profile write, subscription
write or manager search could still pass. The current Testkube workflow
already runs the three browser projects with one worker.

## Scope

- Exercise sign-in and skill search in the User UI. Check a seeded skill
  appears in the results.
- Save a change to a competence profile and create a subscription through
  the browser. Reload and verify the saved values before cleaning up the
  data owned by the tests.
- Sign in as a manager, search by skill and minimum rating, and verify
  that a seeded matching employee appears.
- Make the write scenarios safe to repeat across browser projects, retries
  and a previous interrupted run. Use isolated test data and verify that
  cleanup preserves the seeded profiles and pre-existing subscriptions.
- Update the e2e README with the coverage and host run command.

## Constraints

- Reuse `osaan-ui-e2e` and its Chromium, Firefox and WebKit projects with
  one worker in Testkube. Task 01 goes first and provides the baseline for
  the deployable changes in this iteration.
- Use the documented Keycloak test users or explicitly isolated fixtures.
  Check persistence through the real k3d stack.
- Include one read-only manager search scenario using seeded data.
  Decided by the PO at refinement.

## Open questions

**None.**

## Acceptance criteria

- [x] `make cluster-verify COMPONENTS=osaan-ui` runs the new Playwright
      assertions in all three browsers against the branch's workflows,
      including the manager search
- [ ] `npx playwright test --workers=1` from `e2e/` runs the same
      User UI scenarios against the running k3d stack
- [x] Running the workflow twice leaves the seeded profiles and any
      pre-existing subscriptions intact, with the test writes cleaned up
- [x] A broken profile write or subscription write fails its browser
      scenario before merge

The second criterion is open: from the Mac the command passes in Chromium
and WebKit, but the bundled Firefox does not start on macOS 27
([common failures](../../common-failures.md)).
