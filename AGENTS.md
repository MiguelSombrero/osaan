# Working in Osaan

Read [CLAUDE.md](CLAUDE.md) for the shared project rules and
[the roadmap](docs/tasks/README.md) for task status and the development workflow.
Before working in a subtree, read its conventions:
[microservices](microservices/CLAUDE.md), [admin UI](ui/osaan-admin-ui/CLAUDE.md),
or [user UI](ui/osaan-ui/CLAUDE.md).

Use [implement-task](.claude/skills/implement-task/SKILL.md) for an implementation
request, [refine-iteration](.claude/skills/refine-iteration/SKILL.md) for refinement,
and [upgrade-component](.claude/skills/upgrade-component/SKILL.md) for version changes.
If your harness does not discover a skill automatically, read its linked procedure.

Claude Code and Codex run the edit-time check (`scripts/hooks/post-edit-check.mjs`)
that reports a failing checker right after an edit: a `PostToolUse` hook in
`.claude/settings.json` and in `.codex/hooks.json`. Codex runs it only once you
trust it with `/hooks`, and again after its entry in `.codex/hooks.json`
changes. In a linked worktree Codex reads `.codex/hooks.json` from the main
checkout, so the main checkout must have it. In another harness the first check
is the `pre-push` hook (`make install-hooks`), then CI.

Both also run `scripts/prune-worktrees.mjs` at session start, a `SessionStart`
hook in the same two files: it removes the worktrees under `.claude/worktrees/`
whose pull request has merged, with their branches, and warns when free disk
space is low. In Codex, trust it with `/hooks` like the edit-time check. It
never touches Codex's own worktrees; the Codex app removes those.
