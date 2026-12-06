# Task 02: Checkers run on every edit and report to the agent

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-2

## Why

Osaan has about fifty tested checks, but an agent first meets them at
pre-push (`make verify-changed`) or in CI, after the work is done and
committed. A failed CI check costs a push-and-wait round, and studies of
agent PRs show that each extra failed check lowers the odds of a merge.
Of the practices that recur in working agent setups, a deterministic
check that runs during the session and reports before a commit has the
strongest evidence.

## Scope

- A Claude Code `PostToolUse` hook on `Edit|Write` in
  `.claude/settings.json` runs `scripts/hooks/post-edit-check.mjs`.
- The script reads the hook payload and maps the edited path to the
  checkers that cover it:
  - `docs/tasks/` → `check-tasks.mjs`
  - any `.md` → `check-markdown-links.mjs`
  - `environments/` and other files `check-secrets.mjs` reads →
    `check-secrets.mjs`
  - `argocd/`, `charts/` and `environments/` → `check-gitops-layout.mjs`
  - `docker-compose.yaml` and the platform apps it pins →
    `check-compose-versions.mjs`
  - `argocd/apps/` → `memory-budget.mjs`
  - a source file of `osaan-ui` or `osaan-admin-ui` → ESLint on that file
    only, skipped when the component has no `node_modules`
- A failure reaches the agent as additional context: the checker's
  command and output, and an instruction to fix it before moving on. It
  also shows the user a one-line message. A pass says nothing.

## Constraints

- **It warns and never blocks.** A checker can be red mid-task, for
  example a task file written before its table row. `make verify`, the
  `pre-push` hook and CI stay the gates.
- **It checks its own worktree only.** The repository root comes from
  the script's own path, never the session's working directory. An edit
  outside that tree (another worktree, a file under `~/.claude`) runs
  nothing.
- **Each routed check stays under about 5 s.** Measured on 2026-12-06:
  the `check-*` scripts take under 0.2 s and `memory-budget.mjs` about
  4.8 s, so `memory-budget` runs only for `argocd/apps/`. Java edits get
  no hook check, since nothing fast exists for them; Maven stays in
  `make verify`.
- Only Claude Code runs this hook. Agents in other harnesses keep the
  `pre-push` hook and CI, and `AGENTS.md` says so.
- **Window:** the next 10 task PRs. **Metric:** failed `Verify` runs per
  PR, and commits after the PR opened. **Keep if** both are lower than
  the baseline and no edit waits more than about 5 s on the hook.

## Open questions

**None.**

## Acceptance criteria

- [ ] `node --test scripts/hooks/post-edit-check.test.mjs` passes. For a
      payload per route it asserts which checkers ran. A failing checker's
      output reaches `additionalContext`. A passing edit prints nothing.
      An edit outside the worktree, and a payload with no file path, run
      nothing.
- [ ] In a Claude Code session on the branch, an edit that breaks a task
      file's status row is reported in the same turn. The PR describes
      what the agent saw, in words.
- [ ] `make verify` is green.
