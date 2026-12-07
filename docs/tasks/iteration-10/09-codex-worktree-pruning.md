# Task 09: Merged worktrees pruned at Codex session start too

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-2

## Why

[Task 03](03-worktree-pruning.md) removes merged worktrees and warns about
low disk space at session start, but only Claude Code runs its hook.
Codex sessions share the same machine and disk and implement Osaan tasks
too. Until a Claude Code session starts, a full disk stays unreported to
them. The PO asked on
[#133](https://github.com/MiguelSombrero/osaan/pull/133) whether Codex
has an equivalent hook, and if so, for a task in this iteration.

It does. The [Codex hooks](https://developers.openai.com/codex/hooks)
docs list a `SessionStart` event. Its matcher applies to `source`
(`startup`, `resume`, `clear`, `compact`, `fork`). The stdin payload
carries `cwd`. JSON `hookSpecificOutput.additionalContext` reaches the
model, and `systemMessage` is shown to the user. Those are the fields
`scripts/prune-worktrees.mjs --hook` already reads and writes.

## Scope

- `.codex/hooks.json`, which [task 08](08-codex-edit-time-checks.md)
  creates, gets a `SessionStart` entry for `startup|resume`. It runs
  `scripts/prune-worktrees.mjs --hook`, finding the script from the
  session's repository root (`git rev-parse --show-toplevel`), as task 08
  does.
- The script's rules do not change. It removes only worktrees under the
  main checkout's `.claude/worktrees/`, never one with uncommitted or
  unpushed work, and never the session's own.
- `AGENTS.md` and `implement-task` step 13 say that both harnesses run
  the pruning.

## Constraints

- Task 03's constraints hold: conservative by construction, it never
  fails the session start, and a failed fetch removes nothing.
- **No window.** Like task 03, it changes no process metric.
- **After task 08**, whose `.codex/hooks.json` it extends.
- **Only `.claude/worktrees/`.** PO, 2026-12-07: "No, only
  .claude/worktrees/". The Codex app removes its own worktrees: on
  2026-12-07 its worktree folder held only empty marker folders, three of
  them from Osaan's iteration 6, and none was attached to Osaan. A hook
  that removed one would leave the app holding a thread whose folder is
  gone.
- **A Codex session waits for the hook.** Checked in the source of Codex
  0.174.0-alpha.17 (`core/src/session/turn.rs`, `hook_runtime.rs`): a
  `SessionStart` command hook runs synchronously at the start of the
  first turn, before the model is called, unless it sets `async`. The
  hook stays synchronous, so its `additionalContext` reaches the model,
  and task 03's 60 s removal budget holds. Its entry sets a 120 s
  `timeout`, as `.claude/settings.json` does; Codex's default is 600 s.
- **The implementing agent runs the Codex check**, as in
  [task 08](08-codex-edit-time-checks.md#constraints). PO, 2026-12-07:
  "Agent, like task 08". It runs `codex exec` from the CLI bundled with
  the ChatGPT app, with the PO's sign-in, in a throwaway clone of the
  branch, trusting that clone and passing
  `--dangerously-bypass-hook-trust` for that run only.
- **The low-disk warning is forced in the clone only.** PO, 2026-12-07:
  "Edit the clone's copy". For the check, the agent raises
  `MIN_FREE_GB` in the throwaway clone's copy of
  `scripts/prune-worktrees.mjs`. The script gains no setting for it.

## Open questions

**None.**

## Acceptance criteria

- [ ] `node --test scripts/prune-worktrees.test.mjs` passes. It includes a
      case that runs the `SessionStart` command from `.codex/hooks.json`,
      as Codex would, in a throwaway repository, and the merged worktree
      is removed.
- [ ] In a Codex session in a fresh clone of the branch, which holds a
      merged worktree under `.claude/worktrees/`, the session start
      removes that worktree, and the low-disk warning, forced by raising
      the threshold in the clone's copy of the script, reaches the agent.
      The PR describes, in words, what the agent saw.
- [ ] `make verify` is green.
