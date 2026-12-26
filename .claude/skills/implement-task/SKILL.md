---
name: implement-task
description: Implement one refined Osaan task under docs/tasks/iteration-N/ from worktree setup through verification, branch review and pull request. Invoke before writing code for a task.
---

# Implement a task

The rules are in [docs/tasks/README.md](../../../docs/tasks/README.md#how-we-work);
this orders them.

## Procedure

1. **Never start a task that is not `refined` on `origin/dev`.** Fetch
   first. For a bare task number, use the roadmap's single `In progress`
   iteration. Ask the PO if this does not identify one eligible task. Its
   refinement PR must be merged first. Read the task file and everything it links.
   Never start an iteration 10 task while the window it waits on shows
   less than 10/10 ([how to check](../../../docs/tasks/iteration-10.md#how-a-window-closes)).
2. **Worktree and branch.** One session, one worktree; never share a
   checkout with another session. Work on a branch
   off `origin/dev` named `iteration-N/<topic>`. At most two sessions run
   heavy work at once (a k3d cluster, `make cluster-verify`, a full
   `make verify`).
3. **Checkpoint.** Write `.claude/session-checkpoint.md` (gitignored):
   branch, base commit, task file, and the steps with done or pending.
   Update it as steps finish. On "resume where you left off", read it before
   anything else.
4. **Status `in-progress`.** Set it in the task file and the iteration table
   in the first implementation commit. A task whose header says
   `Kind: design` runs the [design-task](../design-task/SKILL.md) skill from
   here: no code before the PO has chosen a direction.
5. **Test first.** Write or strengthen the test that proves the change: one
   that fails now, or, for an upgrade, one that passes before and after it.
   It must earn its place (docs/tasks/README.md, How we work): not a copy of
   a config value, a guard on a removal, or a repeat of another check.
   No implementation before that test. A version upgrade follows the
   `upgrade-component` skill. A new dependency the task did not name: ask the PO before adding it.
6. **Run what you changed.** The relevant suites, then `make verify`, green.
   Never pipe long output to `tail`, which hides the command's exit code:
   write it to a file in the scratchpad and read that.
   - Run the cheap gate that watches what you changed before the full run, which takes minutes
     to tell you the same: `node scripts/check-architecture-doc.mjs` after a Key decisions row,
     `node scripts/check-tasks.mjs` after a task file or table edit,
     `node scripts/check-markdown-links.mjs` after a doc edit.
   - Start `make verify`, `make mutation` and `make cluster-verify` with `run_in_background`
     and end the turn or do independent work; never poll them with `sleep`, as each poll is a
     model turn that re-reads the whole context.
   - Keep the context small: read a large file by range, and send build and test output to
     a file, reading only the failing lines. A context that fills forces a compaction mid-task.

   When the change touches Java or `osaan-ui` / `osaan-admin-ui` frontend
   code, run `make mutation` too. It is report-only, so it never turns
   green: each surviving mutant in the changed code is killed by a better
   test, or justified in the PR body (an equivalent mutant, logging only).
   Check each one against the code, not the count.
7. **Watch it work.** For a change to a UI, an API a UI calls or a browser
   spec, first search `e2e/` (the accessibility spec included) for the text,
   labels, routes and i18n keys the change removed or renamed, and fix those.
   Then run the specs that cover the change against `make preview` with
   `make e2e-preview` ([how](../../../e2e/README.md#run-against-make-preview)).
   A new or changed page is also checked by hand at both design widths
   ([Checked by hand](../../../docs/design.md#checked-by-hand)), and the PR
   says how.
   Never run the whole suite locally before a PR: the `browser` jobs of the
   PR's `Verify` run do, and `verify-passed` needs them. Fix a red one before
   the PR is ready.
   Run `make cluster-verify` once, before the PR opens, and let it decide:
   code, in any number of apps, and browser specs print that no cluster is
   needed and touch nothing; deployed configuration, a Dockerfile or a smoke
   test deploys to k3d (an ArgoCD app change also verifies with ArgoCD pointed
   at the branch). Never pass `COMPONENTS=` for a change that spans apps: the
   apps left out run dev's images, which do not know the new API. **Never run it
   again for a merge of `dev`, a conflict or a review fix**, unless that commit
   itself changes one of those files by hand. The dev Testkube runs after the
   merge are the check in the cluster: **fix a failed dev run forward at once.**
   A UI change is used in a browser; a backend
   change is called on its endpoint. Report what you saw, not what you
   expected. Screenshots stay in the scratchpad, never in a commit or PR.
8. **Docs, only what matters.** Update `CLAUDE.md` or a README only if the
   change alters how something is run or tested. Add a row to
   `docs/architecture.md`'s Key decisions only for a main architectural
   decision, with the alternative rejected. A reason tied to one line of
   configuration is a comment there. Follow
   [common failures](../../../docs/common-failures.md) for surprises and
   recurrences. Remove a row when your change eliminates its cause.
9. **Review your own changes in this session, then have the criteria
   verified.** The implementing agent does the review itself. Keep the diff
   in the current chat and worktree; do not invoke a reviewer command,
   delegate it to another agent, or upload it for review. The one agent you
   run is the verifier, after the review.
   - Read the task's constraints and acceptance criteria again. Inspect
     `git diff origin/dev...HEAD` for committed changes and `git diff HEAD`
     for working changes. Use `git ls-files --others --exclude-standard`
     to find and read untracked files intended for the PR.
   - Trace changed behavior through its callers. Look for a concrete input or
     failure that would break it, and check whether the tests would catch it.
     For docs and skills, walk through the instructions as their reader would.
   - Fix in-scope findings, rerun the affected checks and review the fixes.
     Record larger findings as `needs-refinement` tasks in the current or next
     iteration with a matching table row.
   - **Run the verifier** ([definition](ac-verifier.md)) once the review is
     done and its fixes are committed. Run `git status --porcelain` first and
     save the output. Start a fresh subagent on your own model without
     inherited conversation, able to run checks and request command-specific
     permissions. Use the [verifier instructions](ac-verifier.md) (in Claude
     Code, `ac-verifier`). Supply only the task file’s path. Omit your reasoning and
     a summary of the change. Run `git status --porcelain` again; if the
     output differs, stop and tell the PO. Normal ignored build products
     are expected. If only the caller can request access, obtain it for the
     blocked command and rerun the independent verifier with that access.
     Fix each FAIL and rerun it, or dispute it with a reason; check an
     UNVERIFIABLE yourself. Keep the final table for the PR body, with each
     FAIL's outcome: the fixing commit, or the dispute.
10. **Tick the criteria by running them.** For each acceptance criterion,
    run its check and tick the box only when it passes. Then set the status
    to `done` in the file and the table.
11. **Commit and open the PR.** Never open the PR before every criterion is
    ticked and the status is `done`, `make cluster-verify` included: the
    `Verify` workflow fails a PR that leaves a task `in-progress`, and
    commits pushed after the PR opens count as rework. Pushing the branch
    earlier is fine. Imperative summary line; the body says what
    and why and names the task. Push and open a PR to `dev` titled
    "Iteration N task NN: <task title>", the title starting in lower case
    unless its first word is a name ("Iteration 7 task 13: skill cache and
    delete races"), with: what changed, each acceptance criterion and what
    its check showed, what the task's `Constraints` ask the PR to report, the
    verifier's table with each FAIL's outcome, each
    surviving mutant of `make mutation` that was justified instead of killed,
    and anything skipped with the reason. Never merge.
    The table goes under the template's `## Criteria verifier` heading, one
    PASS, FAIL or UNVERIFIABLE row per acceptance criterion: the `Verify`
    job `task-status` reads the PR's current body and fails a PR that sets a
    task to `done` without it. Before opening the PR, commit and run the same
    check: `node scripts/check-tasks.mjs --pr origin/dev --body-file <file>`.
    If the job still fails, fix the body and re-run the failed
    job by hand (`gh run rerun --failed <run id>`); no push is needed.
    Never write the body without
    [the PR template](../../../.github/PULL_REQUEST_TEMPLATE.md):
    `gh pr create --body` does not apply it.
    A change whose values need a new image (a variable or probe path that
    only new code reads) is two PRs, the image first: ArgoCD takes values
    from the tip of `dev` at once, an image only after CI has built it. Only
    the second carries the task's status; open it as a draft, and say in both
    what to wait for before merging it (the Build run on `dev`, then the
    apps running the new tag).
12. **Review comments are a dialogue.** Weigh each one. If you agree, change
    the code and reply with what changed. If you disagree, reply with the
    concern and an alternative, and change nothing until it is settled.
13. **No teardown by hand.** After the merge, the next Claude Code or Codex
    session start removes the worktree and its local branch
    (`scripts/prune-worktrees.mjs`, a `SessionStart` hook in
    `.claude/settings.json` and `.codex/hooks.json`). It keeps a
    worktree that is dirty, locked, in use or the current session's own.
    `node scripts/prune-worktrees.mjs --dry-run` shows what it would remove.
    It touches only `.claude/worktrees/`. The Codex app removes its own
    worktrees; another harness's worktree you remove yourself with
    `git worktree remove <path>` and its branch.
