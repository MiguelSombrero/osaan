# Task 06: Find why the save dialog's Escape test fails its first attempt

- **Status:** needs-refinement
- **Iteration:** [13](../iteration-13.md)
- **Covers:** none

## Why

[Iteration 12 task 28](../iteration-12/28-non-dismissible-modal.md) added an
e2e test in `e2e/tests/osaan-ui.spec.ts`, `the save dialog stays open on
repeated Escape while the save is pending`. It holds the competence save at
the browser, presses Escape three times and reads the dialog's `open` flag
after each press.

The logs and Playwright error contexts from Testkube confirm the failure:

- In the `osaan-ui-e2e` Testkube workflow, executions 56 and 58 (both
  2026-12-20) failed this test on the first attempt with `open after Escape
  #1` (`Expected: true, Received: false`) and passed on the retry the
  workflow allows. Execution 57 was clean.
- The dialog's `open` flag is already false after the first press. Both
  reports trace the passing retry only, so they cannot show how the first
  attempt closed the dialog.
- `SaveCompetencesDialog` passes `dismissible={!isSaving}`, and `isSaving` is
  `saveMutation.isPending`, a React state. The test's route handler fires when
  the request starts, and the test presses Escape at once.

One possible cause is that the request starts before React renders the
dialog with `dismissible` false. In that case, pressing Escape just after
confirming could also close the dialog for a user. This timing remains
unverified.

A test that passes only on retry hides real regressions of the dialog it
guards, and the retry hides the flake from the Testkube result.

## Scope

- Find and fix the cause of the first-attempt failure. If the dialog can
  close after confirmation, keep it open while the save runs. If the
  evidence points to the test, fix the test.
- Keep the check for three presses in Chromium and verify first-attempt
  success before merge.
- Remove the failure row in `docs/common-failures.md` when its cause is
  fixed. Update the row with new evidence if the cause remains open.

## Constraints

- The PO chose to fix the dialog if a browser reproduction confirms the
  race, and to fix the test alone if the evidence points to the test.
- Run the branch spec 20 times without retries. For a UI fix, use the
  signed-in build from `make preview` (`BASE_URL=http://localhost:3000`)
  and stop it with `make preview-stop`. For a test-only fix, use deployed
  dev. Also run `make cluster-verify`, which uses the worktree's specs.

## Open questions

**None.**

## Acceptance criteria

- [ ] Record the failure count on today's code after 20 runs with no retry.
      From `e2e/`, run `npx playwright test tests/osaan-ui.spec.ts -g "stays open on repeated Escape" --project=chromium --repeat-each=20 --retries=0`
      against the cluster. If all attempts pass, report that result and use
      the historical failures as evidence of the symptom.
- [ ] The PR gives the evidence that distinguishes a dialog bug from a test
      issue, such as a first-failure trace or a controlled reproduction.
- [ ] The branch spec passes 20 of 20 with the same Playwright options,
      against signed-in preview for a UI change or deployed dev for a
      test-only change. If the dialog had a race, a regression test fails
      without the fix and passes with it. Run `npm test` in `ui/osaan-ui`
      for any component test.
- [ ] The Escape test passes on its first attempt in `make cluster-verify`.
- [ ] `make verify` is green.
