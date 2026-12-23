# Working in Osaan

Read [CLAUDE.md](CLAUDE.md) for the shared project rules and
[the roadmap](docs/tasks/README.md) for task status and the development workflow.
Never work in a subtree before reading its conventions:
[microservices](microservices/CLAUDE.md), [admin UI](ui/osaan-admin-ui/CLAUDE.md),
or [user UI](ui/osaan-ui/CLAUDE.md), whose [API routes](ui/osaan-ui/src/app/api/CLAUDE.md)
and [sign-in code](ui/osaan-ui/src/lib/auth/CLAUDE.md) have their own.

Never implement without [implement-task](.claude/skills/implement-task/SKILL.md),
refine without [refine-iteration](.claude/skills/refine-iteration/SKILL.md) or change
a version without [upgrade-component](.claude/skills/upgrade-component/SKILL.md).
A task marked `Kind: design` also follows
[design-task](.claude/skills/design-task/SKILL.md).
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

A second `SessionStart` hook, `scripts/hooks/dev-run-failures.mjs`, names each dev
Testkube workflow whose latest finished run failed. It reads the cluster for at most
3 seconds and says nothing when the cluster is off. Trust it with `/hooks` too.
