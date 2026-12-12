# Task 13: Publish ratings from committed transitions

- **Status:** dropped
- **Iteration:** [12](../iteration-12.md)
- **Covers:** none

## Why

Project review S6. Bulk save and single-rating update read the prior
rating separately from their writes. Concurrent requests can publish a
threshold crossing twice from the same stale previous rating.

## Scope

- Derive the previous and new rating from the committed update.
- Apply the rule to both bulk save and single-rating update. Preserve
  unchanged-write behavior and the existing event schema if possible.

## Constraints

- **Dropped.** Only the signed-in user writes their own competences. A
  duplicate threshold crossing needs that user to save the same skill at
  the same moment in two tabs, and its worst outcome is one duplicate
  email, which best-effort publication already allows.
  The PO approved the review's verdicts on 2026-12-12: "Approve all".
- Keep best-effort publication after commit, as recorded in
  [architecture](../../architecture.md#key-decisions).
- Broker redelivery and end-to-end notification deduplication are
  outside this task.

## Open questions

**None.**

## Acceptance criteria

- [ ] A PostgreSQL integration test coordinates competing bulk and
      single-rating writes. Recorded events describe committed changes
      and the same threshold is crossed once for simultaneous writes
      to the same target rating. Run
      `make verify COMPONENTS=competence-profile-service`.
