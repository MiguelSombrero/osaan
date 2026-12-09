# Task 06: `main` follows the latest release, or is retired

- **Status:** dropped
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-6

## Why

`dev` is the default branch, and all work merges there. `main` still
exists. Checked on 2026-12-09: its tip is `05e7f0c7` ("dummy changes on
backend"), 1145 commits behind `dev` and none ahead, so it is an ancestor
of `dev`. A visitor can mistake its history for the product.

## Scope

Dropped at refinement: the PO chose to retire `main`, which needs no change
in the repository. Its steps are in [task 01](01-release-workflow.md)'s PR.

## Constraints

- **`main` is retired.** Decided by the PO at refinement on 2026-12-09
  ("Retire it"). Nothing in the repository names `main` as a branch
  (checked 2026-12-09). The "Basic rules" ruleset includes
  `refs/heads/main` with a deletion rule, so the PO takes it out of the
  ruleset and then deletes the branch. Those steps are listed in task 01's
  PR, and task 01 covers DW-6.

## Open questions

**None.**

## Acceptance criteria

- [ ] `git ls-remote --heads origin main` prints nothing after the PO's
      steps in task 01's PR. Checked there; no test of its own, since a
      test that a branch stays deleted only guards a removal.
