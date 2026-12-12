# Task 15: Protect staging data during rehearsal

- **Status:** dropped
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-8

## Why

Project review M5. [The rehearsal](../../../scripts/staging-rehearsal.mjs)
can restore a database dump from the start of the run while staging
writers are still active. A failed migration can therefore erase writes
made after the dump. Cleanup deletes the dump even if restore fails.

## Scope

- Protect legitimate staging writes from rehearsal rollback.
- Keep recovery data available to the operator when automatic recovery
  fails. Document how recovery is completed and when that data can be removed.
- Preserve the rehearsal checks for migration, events and sessions.

## Constraints

- **Dropped.** Staging runs on the PO's machine, the rehearsal pauses the
  smoke triggers itself, and nothing else writes there, so no legitimate
  write is lost when a failed rehearsal restores its dump: that is its
  rollback. Keeping the dump when the restore fails moves to
  [task 16](16-staging-rehearsal-interruption.md).
  The PO approved the review's verdicts on 2026-12-12: "All the
  verdicts approved".
- The promotion rehearsal still runs before merge.
- Verify failure and recovery with disposable data and a disposable
  database or cluster.

## Open questions

**None.**

## Acceptance criteria

- [ ] A rehearsal test covers a failed migration, a write attempted
      during the rehearsal, and a failed recovery that retains its
      recovery data. Run `node --test scripts/staging-rehearsal.test.mjs`.
- [ ] On disposable staging data, exercise the selected write protection
      during a failed rehearsal and verify the data and recovery state.
      Run `make staging-rehearsal` on a test promotion branch.
