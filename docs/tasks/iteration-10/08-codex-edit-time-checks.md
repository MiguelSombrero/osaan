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
  `PostToolUse` for `apply_patch`.
- The script also reads Codex's payload. That payload has no file path:
  the patch text is in `tool_input.command`, so the script takes the
  paths from its `*** Add File:`, `*** Update File:`, `*** Delete File:`
  and `*** Move to:` lines. One patch can touch several files. Each file
  is routed as in task 02, and each checker runs once.
- `AGENTS.md` says that Claude Code and Codex run the hook, and that a
  Codex user trusts it once with `/hooks`, and again after it changes.

## Constraints

- Task 02's constraints hold: the hook warns and never blocks, it checks
  its own worktree only, and each route stays under about 5 s.
- Check against the current Codex docs, and in a session, whether
  `additionalContext` reaches the model without `"decision": "block"`.

## Open questions

- If Codex shows `additionalContext` only with `"decision": "block"`, is
  that acceptable? Codex keeps the edit and only replaces the tool's
  result with the report, so the work is not blocked, but the report
  then replaces the tool's own output.
- Does this land during task 02's window, so that both harnesses count
  from then on, or only after that window closes and the PO has decided
  on task 02?
- The Codex CLI is not installed on the PO's machine. Who runs the
  in-session check, and where: the Codex app, or a CLI the PO installs?
- Does the window rule change, for example counting only Claude Code PRs
  in task 02's window if this task lands later?

## Acceptance criteria

- [ ] `node --test scripts/hooks/post-edit-check.test.mjs` passes. A Codex
      `apply_patch` payload that touches a task file and a README runs
      `check-tasks` and `check-markdown-links` once each. A patch that
      only touches files outside the worktree runs nothing.
- [ ] In a Codex session on the branch, an edit that breaks a task
      file's status row is reported in the same turn. The PR describes,
      in words, what the agent saw.
- [ ] `make verify` is green.
