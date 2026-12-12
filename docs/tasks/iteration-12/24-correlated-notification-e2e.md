# Task 24: Verify notifications from the current e2e run

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-11

## Why

Project review S18. The notification e2e test counts a capped result
set for a reused recipient and subject. Older messages can satisfy the
subject assertion, and the count can saturate as mail accumulates.

## Scope

- Correlate mail with the current run. Check the recipient and subject
  on the newly delivered message.
- Preserve coverage of threshold crossing, unchanged ratings and
  self-notification suppression.

## Constraints

- Keep prior messages and other runs' test data intact.

## Open questions

**None.**

## Acceptance criteria

- [ ] With matching historical mail already present, the test identifies
      the current run's message and fails when that message is absent.
      Run the notification case with `npx playwright test` against the
      task branch in a disposable test stack.
- [ ] The user UI Testkube suite passes in `make cluster-verify`.
