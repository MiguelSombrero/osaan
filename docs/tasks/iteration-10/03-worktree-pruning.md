# Task 03: Merged worktrees removed at session start, low disk reported

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-2

## Why

Every task runs in its own worktree under `.claude/worktrees/`, and
`implement-task` step 13 asks the agent to remove it after the merge. But
the merge happens later, often in another session or after this one has
ended, so worktrees pile up. Each worktree carries its own `node_modules`
and Maven `target/` directories, on a disk that the k3d cluster and other
agents' sessions also use, and a full disk breaks the cluster first.

## Scope

- A Claude Code `SessionStart` hook in `.claude/settings.json` runs
  `scripts/prune-worktrees.mjs`. It fetches `origin/dev` and removes a
  worktree under `.claude/worktrees/`, with its local branch, only when
  all of these hold:
  - its HEAD is the second parent of a first-parent merge commit on
    `origin/dev`, so a PR merged exactly this work (a fresh branch at
    `dev`'s tip does not qualify)
  - its tree is clean, untracked files included, so git removes it
    without `--force`
  - it is not the current session's worktree, it is not locked, and no
    process has its working directory inside it
- When free disk space is under 20 GB, it warns in the session and names
  the large caches by kind (Docker images, k3d, `node_modules`, Maven),
  never by path.
- `--dry-run` lists what it would remove. `implement-task` step 13 points
  to the hook instead of the manual teardown.

## Constraints

- Conservative by construction: a worktree that fails any test is kept.
  The hook never fails the session start, and a failed fetch removes
  nothing.
- **No window.** It changes no process metric, so it may land while
  [task 02](02-edit-time-checks.md) is in its window.

## Open questions

**None.**

## Acceptance criteria

- [ ] `node --test scripts/prune-worktrees.test.mjs` passes, against a
      throwaway repository. It holds a worktree merged by a merge commit
      (removed), a branch merely contained in `dev` (kept), a merged but
      dirty worktree (kept), a locked one (kept) and the current one
      (kept).
- [ ] `node scripts/prune-worktrees.mjs --dry-run` on this machine lists
      only worktrees whose PR has merged. The PR says how many it found,
      without paths.
- [ ] `make verify` is green.
