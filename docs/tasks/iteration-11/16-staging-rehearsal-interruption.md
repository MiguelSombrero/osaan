# Task 16: Restore staging after a rehearsal is interrupted or fails

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-8

## Why

Project review M6, and the part of M5 that holds.

In [the rehearsal](../../../scripts/staging-rehearsal.mjs), each step checks
for an interrupt after its action has run and throws before returning the
undo the action gave. A Ctrl-C during "pause the staging smoke triggers",
"pause auto-sync" of the root app or "point staging at the branch" leaves
that change in place. Nothing is reported, because the list of restore
errors is empty, so the run does not even say to run `make cluster-reset`.
`make cluster-verify` avoids this by registering each undo inside its
step.

When restoring the database dump fails, `main()` deletes the dump anyway,
in its `finally`, so the data staging had before the run is gone. The
message points to `make cluster-reset`, which restores no data.

## Scope

- Each undo is registered as soon as its change has been made, before any
  interrupt is acted on: the triggers, the root app's auto-sync and
  staging's revision.
- A failed restore keeps the dump and prints its path and the command that
  restores it. The dump is removed only when the run restored it or did
  not need it.
- The summary says what is still changed and how to put it back whenever
  a restore failed or the run was interrupted.

## Constraints

- A failing undo does not stop the others.
- The dump stays readable only by its owner (mode 0600), as today.
- Task 15 is dropped; its recovery-data part is this task's. The PO
  approved the review's verdicts on 2026-12-12: "All the verdicts
  approved".

## Open questions

**None.**

## Acceptance criteria

- [ ] `node --test scripts/staging-rehearsal.test.mjs` passes. Its tests
      interrupt each state-changing step just after its change and prove
      that the triggers, auto-sync and revision are put back or the
      failure reported, and that a failed restore keeps the dump and
      names its path. The interrupt cases fail on `dev` today.
- [ ] `make verify` is green.
