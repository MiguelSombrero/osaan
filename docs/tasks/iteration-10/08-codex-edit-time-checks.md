# Task 08: Edit-time checks in Codex sessions too

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-2

## Why

[Task 02](02-edit-time-checks.md) runs the fast checkers after every edit,
but only in Claude Code. Codex sessions also implement Osaan tasks, and
they still meet a failing checker only at pre-push or in CI. Their PRs
fall into task 02's window too, so a hook that only one harness runs
dilutes the very numbers that decide whether it is kept. The PO asked on
[#128](https://github.com/MiguelSombrero/osaan/pull/128) whether the hooks can
run whatever the agent, and on 2026-12-07 chose a separate task for Codex.

No hook mechanism is shared by every harness. Git hooks run only at
commit and push, not after each edit. So each harness needs its own
adapter. [Codex hooks](https://developers.openai.com/codex/hooks) can do
it: `PostToolUse` fires after `apply_patch`, the matcher `Edit|Write`
matches it, and `hookSpecificOutput.additionalContext` reaches the model
in the same turn. Cursor's `afterFileEdit` is left out: forum reports say
its injected context does not reach the model.

## Scope

- `.codex/hooks.json` runs `scripts/hooks/post-edit-check.mjs` on
  `PostToolUse` for `apply_patch`. Its command finds the script from the
  session's repository root (`git rev-parse --show-toplevel`).
- The script also reads Codex's payload. That payload has no file path:
  the patch text is in `tool_input.command`, so the script takes the
  paths from its `*** Add File:`, `*** Update File:`, `*** Delete File:`
  and `*** Move to:` lines. A relative path is resolved against the
  payload's `cwd`. One patch can touch several files. Each file is routed
  as in task 02, and each checker runs once.
- The report to the user names no harness.
- `AGENTS.md` says that Claude Code and Codex run the hook. A Codex user
  trusts it once with `/hooks`, and again after its entry in
  `.codex/hooks.json` changes. In a linked worktree Codex reads that file
  from the main checkout, so the main checkout has to have it.

## Constraints

- Task 02's constraints hold: the hook warns and never blocks, it checks
  its own worktree only, and each route stays under about 5 s.
- The hook returns `additionalContext` without `"decision": "block"`.
  Checked on 2026-12-07 in the source of Codex 0.174.0-alpha.17: the
  context reaches the model either way.
- **It lands now, in task 02's window.** PO, 2026-12-07: "Now, same
  window". It goes ahead of the tasks before it in ID order. The window
  stays anchored at task 02's merge, and the Results line names the task
  PRs merged before this one. It has no window or keep rule of its own:
  the PO's decision to keep or drop task 02 covers it.
- **The implementing agent runs the Codex check.** PO, 2026-12-07:
  "Agent, bundled CLI". It runs `codex exec` from the CLI bundled with
  the ChatGPT app, with the PO's sign-in, in a throwaway clone of the
  branch. For that run only it marks the clone trusted and passes
  `--dangerously-bypass-hook-trust`. It must be a clone: a linked
  worktree would run the main checkout's hooks.

## Open questions

**None.**

## Acceptance criteria

- [ ] `node --test scripts/hooks/post-edit-check.test.mjs` passes. A Codex
      `apply_patch` payload that touches a task file and a README runs
      `check-tasks` and `check-markdown-links` once each. A patch that
      only touches files outside the worktree runs nothing.
- [ ] In a Codex session in a fresh clone of the branch, an `apply_patch`
      edit that breaks a task file's status row is reported in the same
      turn. The PR describes, in words, what the agent saw.
- [ ] `make verify` is green.
