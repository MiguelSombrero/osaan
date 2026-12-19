# Task 16: Process changes reach sessions, and a required step is checked

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-5, DW-9

## Why

[Task 06](06-criteria-verifier.md) added a verifier step to the
`implement-task` skill, and its window of ten product task PRs closed on
2026-12-19 with no verifier table in any of them. Sessions load project
skills from the root checkout (`/Users/miika/Projects/osaan`), not from
their own worktree, and the root checkout sat on a branch cut before task
06, 251 commits behind `dev`. So no session had the step, and nothing noticed:
the window counted ten PRs without checking that the thing it measured had
run. The PO kept the verifier without a second window
([Results](../iteration-10.md#results)).

Two gaps, both still open:

- **A change to a skill, an agent or a hook reaches a session only if the
  root checkout has it.** Nothing keeps it current or says when it is not.
- **Nothing checks that a required step left its evidence.** DW-5 says
  every task PR carries the verifier's table. `check-tasks --pr` already
  fails a PR that leaves a task `in-progress`; it does not look at the body.

## Scope

- **The root checkout is kept current.** At session start, in Claude Code,
  the existing hook (`scripts/prune-worktrees.mjs`, or a script it calls)
  looks at the root checkout. On a clean `dev` it moves to `origin/dev` by
  fast-forward. On any other branch, or when it cannot fast-forward, it
  changes nothing and tells the session, in the hook's message and its
  added context, that skills and agents may be stale and that the PO
  should be told.
- **A task PR's body carries the verifier's table.** The PR template gets
  a section for it, and `Verify`'s `task-status` job fails a PR that sets a
  task to `done` and has no such section with one verdict row (PASS, FAIL
  or UNVERIFIABLE) per acceptance criterion of that task.
- `docs/common-failures.md` gets a row for a skill that does not match
  `dev`, and `implement-task` names the section the check reads.

## Constraints

- A check can show that the table is there, not that the verifier ran. The
  PO reads the bodies.
- The Codex app loads skills from its own worktree, so the hook change is
  for Claude Code; the body check covers every PR.
- Which copy of `.claude/settings.json` a worktree session reads (the root
  checkout's or its own) is checked on the machine before the hook is
  designed, and decides whether the hook can fix a root that is stale.
- Tests for scripts run against a throwaway repository, never `origin`.
- **The hook fast-forwards the root checkout itself when it is on a clean
  `dev`, and only warns otherwise.** It never switches the PO's branch. PO,
  2026-12-19: "Fast-forward, else warn".
- **A task PR without the table fails `Verify`.** The job reads the PR's
  current body when it runs, since a re-run keeps the original event, so
  the failed job is re-run by hand after the body is fixed, with no push.
  The implementing agent proves that on a throwaway PR. PO, 2026-12-19:
  "Fail Verify".
- **No window.** It enforces a step and changes no number git shows, as
  [task 03](03-worktree-pruning.md) did. PO, 2026-12-19: "No window".
- **It runs before [task 10](10-verification-locks.md)**, and tasks 10 to
  15 keep their order after it, so every later PR carries the table. PO,
  2026-12-19: "Before task 10".

## Open questions

**None.**

## Acceptance criteria

- [ ] A test builds a throwaway root checkout and `origin`: on `dev`, behind
      and clean, the hook's function moves it to `origin/dev`; on a feature
      branch, or on `dev` with a commit `origin/dev` lacks, it changes
      nothing and returns a warning that names the branch. The warning
      reaches the hook's message and its added context. It fails today. It
      runs with `node --test scripts/prune-worktrees.test.mjs`.
- [ ] A test of the body check: a body for a task that goes to `done` passes
      with the section and one row per criterion, and fails without the
      section or with fewer rows; a PR that only moves a task to `refined`
      is not asked for it. It fails today. It runs with
      `node --test scripts/check-tasks.test.mjs`.
- [ ] The section name the check reads is the one in the PR template and in
      `implement-task`; a test fails when the template drops it.
- [ ] Run on the bodies of PRs #257 and #260 (merged without a table), the
      check fails; the PR says what it printed.
- [ ] `make verify` is green.
