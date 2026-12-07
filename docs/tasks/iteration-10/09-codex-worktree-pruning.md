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

## Open questions

1. **Codex's own worktrees.** Codex keeps its worktrees outside the
   repository, under its home directory, and the Codex app manages them.
   Today none is attached to Osaan. Should the hook also remove a merged
   one there, or keep to `.claude/worktrees/`? The recommendation is to
   keep to `.claude/worktrees/` and leave Codex's worktrees to the app.
2. **Who runs the Codex check.** Should it follow task 08's decision?
   That is: the implementing agent runs `codex exec` from the bundled CLI
   in a throwaway clone, with hook trust bypassed for that run only.
3. **Does a Codex session start wait for the hook?** The docs do not
   say. Check this on the machine at refinement. If it does not wait,
   task 03's 60 s removal budget may not be needed for Codex.

## Acceptance criteria

- [ ] `node --test scripts/prune-worktrees.test.mjs` passes. It includes a
      case that runs the `SessionStart` command from `.codex/hooks.json`,
      as Codex would, in a throwaway repository, and the merged worktree
      is removed.
- [ ] In a Codex session in a fresh clone of the branch, which holds a
      merged worktree, the session start removes that worktree, and a
      forced low-disk warning reaches the agent. The PR describes, in
      words, what the agent saw.
- [ ] `make verify` is green.
