# Task 24: Verify notifications from the current e2e run

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-10

## Why

Project review S18. The notification e2e test counts Mailpit's
messages to `mikko` about the test's skill before and after a rating
change, and expects one more. Mailpit keeps 500 messages by default and
deletes the oldest, so once the shared Mailpit is full, a new message
can arrive as an old one goes and the count stays the same: a false
failure. The subject check can also be met by an older message.

## Scope

- Correlate mail with the current run. Check the recipient and subject
  on the newly delivered message.
- Preserve coverage of threshold crossing, unchanged ratings and
  self-notification suppression.

## Constraints

- Kept as written. The PO approved the review's verdicts on 2026-12-12: "Approve all".
- Keep prior messages and other runs' test data intact.

## Open questions

**None.**

## Acceptance criteria

- [ ] With matching historical mail already present, the test identifies
      the current run's message and fails when that message is absent.
      Run the notification case with `npx playwright test` in `e2e/`
      against the cluster.
- [ ] The user UI Testkube suite passes in `make cluster-verify`.
- [ ] `make verify` is green.
