# Task 01: User UI end-to-end coverage in k3d

- **Status:** done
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
- [x] `npx playwright test --workers=1` from `e2e/` runs the same
      User UI scenarios against the running k3d stack. **Chromium and
      WebKit only on the host**; Firefox was verified in Testkube, accepted
      by the PO (see below)
- [x] Running the workflow twice leaves the seeded profiles and any
      pre-existing subscriptions intact, with the test writes cleaned up
- [x] A broken profile write or subscription write fails its browser
      scenario before merge

The second criterion was not run in all three browsers from the host. The
host run covered Chromium and WebKit; the bundled Firefox does not start on
macOS 27 ([common failures](../../common-failures.md)). Firefox was verified
in Testkube. The PO accepted this on 2026-12-01, answering "Yes, accept it"
to "Accept that Firefox is covered only in Testkube for task 01's host-run
criterion?".
