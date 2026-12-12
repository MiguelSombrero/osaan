# Task 16: Restore staging after a rehearsal interruption

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-8

## Why

Project review M6. A rehearsal step can finish changing the cluster
while an interrupt is pending. The interruption check can then throw
before the caller registers the undo. A fixture confirmed that the
staging smoke triggers can remain disabled with zero restore errors.

## Scope

- Register cleanup for trigger pause, root auto-sync pause and staging
  revision changes before acting on an interruption.
- Report restoration failures with enough detail for cluster recovery.

## Constraints

- Keep running other cleanup actions when one fails.
- Keep the recovery path for abrupt process termination.

## Open questions

**None.**

## Acceptance criteria

- [ ] Rehearsal tests interrupt each state-changing step after its
      mutation succeeds. The original trigger, auto-sync and revision
      state is restored, or an undo failure is reported. Run
      `node --test scripts/staging-rehearsal.test.mjs`.
