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

What is known (from the Testkube logs; the failing attempts' traces and
`error-context.md` were not read):

- In the `osaan-ui-e2e` Testkube workflow, executions 56 and 58 (both
  2026-12-20) failed this test on the first attempt with `open after Escape
  #1` (`Expected: true, Received: false`) and passed on the retry the
  workflow allows. Execution 57 was clean.
- The failure is at the first press, not the third, so it is not the
  repeated-Escape case task 28 fixed: the dialog had already closed on the
  first Escape.
- `SaveCompetencesDialog` passes `dismissible={!isSaving}`, and `isSaving` is
  `saveMutation.isPending`, a React state. The test's route handler fires when
  the request starts, and the test presses Escape at once.

What is only a guess, not checked: the request starts before React has
rendered the dialog with `dismissible` false, so the first Escape reaches a
dialog that is still dismissible and closes it. If so, the test is early, and
a user who presses Escape in the same instant after "Save" could do the same.
Other explanations are open.

A test that passes only on retry hides real regressions of the dialog it
guards, and the retry hides the flake from the Testkube result.

## Scope

- Find the cause, with evidence, and say whether it is the test or the
  dialog.
- The test passes on its first attempt every time, in the cluster.
- If the cause is in the dialog, a user pressing Escape at any moment after
  confirming cannot close it while the save runs.
- The `save-dialog-escape-first-press` row of `docs/common-failures.md` is
  deleted, or updated if the cause stays.

## Constraints

**None.**

## Open questions

- **If the cause is the dialog, not the test, is the window worth closing?**
  It is one render long. Options: (a) fix the dialog so it is not dismissible
  from the moment the user confirms; (b) fix only the test, so it waits for
  the pending state before pressing Escape, and leave the window.
- **Where does the repeat run against the branch's build?** The test is
  checked against the cluster's deployed dev image, not the branch's. Options:
  (a) `make preview` and the e2e suite pointed at it; (b) a temporary repeat
  inside `make cluster-verify`; (c) if the cause is the test, the deployed dev
  image is enough.

## Acceptance criteria

- [ ] On today's code the test fails at least once in 20 runs with no retry:
      from `e2e/`, `npx playwright test tests/osaan-ui.spec.ts -g "stays open
      on repeated Escape" --project=chromium --repeat-each=20 --retries=0`
      against the cluster, with the count of failures in the PR. If it never
      fails, the PR says so and the PO decides what is next.
- [ ] The PR states the cause and the evidence for it (a trace of a failing
      attempt, or a reproduction that fails every time).
- [ ] The same command passes 20 of 20 on the fix. If the cause is the dialog,
      a test fails without the fix and passes with it. Run
      `npm test` in `ui/osaan-ui` for any component test.
- [ ] `make verify` is green.
