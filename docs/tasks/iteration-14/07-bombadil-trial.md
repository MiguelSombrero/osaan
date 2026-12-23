# Task 07: A trial of Bombadil on the user UI

- **Status:** in-progress
- **Iteration:** [14](../iteration-14.md)
- **Covers:** DW-7

## Why

Every UI test follows a path someone scripted. Nothing tries the orders of
actions nobody thought of, and the pages where conditions, dialogs,
subscriptions, allocations and demands meet have many of them. Iteration 11
fixed focus lost after an action three times.

The e2e tests also miss errors on the paths they do take: none listens for
an uncaught exception, so a flow passes while the page throws.

[Bombadil](https://antithesishq.github.io/bombadil/browser/1-introduction.html)
(MIT, npm `@antithesishq/bombadil`, 0.9.0 on 2026-12-17) drives a browser
with random actions and checks after each one that rules written in
TypeScript hold. It is a year old, its last two minor releases broke
compatibility, and it does not guarantee that a failure replays. Whether it
finds anything Osaan's tests miss is unknown, which is what this trial is
for.

## Scope

- **The e2e tests fail on an uncaught page error**, in the user UI and the
  admin UI, on every page a test opens. This stays whatever happens to
  Bombadil.
- **A Bombadil specification for osaan-ui**: its default checks and three to
  five rules of Osaan's own, such as at most five conditions in Find talent,
  a refused allocation that keeps what was entered, loading that always ends
  in a result or an error, and focus that is not lost after a removal.
- **Two hours of exploration** of osaan-ui against `make preview`: one as a
  manager and one as a plain user, in short runs.
- **Every finding is sorted.** The agent discards false alarms with a
  reason. Each real one goes to the PO, who makes it a task in this
  iteration or the next, or drops it with a one-line reason.
- **Keep rule.** Bombadil stays only if the PO takes at least one finding as
  a task that no existing test caught, the new page error check included. If
  not, it and its specification are removed in the same PR.

Not in this task: the admin UI under Bombadil, a run in CI or Testkube, and
the fixes for findings.

## Constraints

- **Runs last**, after [task 06](06-add-one-person-from-a-team.md) has
  merged, so no page it explores is rewritten afterwards. PO, 2026-12-22:
  "Last, after task 06".
- **The keep rule is one real bug.** PO, 2026-12-22: "One real bug". A real
  bug is one reproduced without Bombadil. One that shows only under the
  Next.js dev server `make preview` runs does not count.
- **The page error check is part of this task.** PO, 2026-12-22: "Yes, in
  task 07". It goes in first, so that what it finds is not credited to
  Bombadil.
- **The time box is two hours of runs.** PO, 2026-12-22: "2 hours of runs".
  Writing and correcting the specification is outside it.
- Runs go only against `make preview`, whose data is thrown away. Random
  writes in `osaan-dev` would break the data the e2e tests rely on.
- The actions leave out sign-out, and the session comes from a sign-in made
  before the run. A session cookie is never committed or printed in the PR.
- Nothing is uploaded: the Quest options (`--quest-app`, `--quest-upload`)
  are not used.
- Bombadil is a dev dependency of `e2e/` alone, pinned to an exact version
  from the registry when the task starts. If it stays, `make verify`
  type-checks its specification, `e2e/README.md` says how to run it, and it
  gates nothing.
- With an uncaught exception planted in a page, an existing user UI test and
  an existing admin UI test fail and name it, and pass once it is removed.
  The PR shows both runs.
- A rule of the specification fails when its behaviour is broken on purpose,
  for each of Osaan's own rules, and the PR says how.
- The PR gives the length and number of the runs per user, the pages and
  dialogs they reached, every finding with the PO's decision, and the number
  of false alarms with their causes.

- **Bombadil does not stay.** The trial found two bugs, and the PO's answer to
  whether it stays was, 2026-12-23: "Remove it". Both bugs, focus lost after
  removing a selected skill on its card and after deleting a project, got
  "Task in iteration 15": [iteration 15 task 11](../iteration-15/11-keep-focus-after-removal.md).

## Open questions

**None.**

## Acceptance criteria

- [ ] The PO's decision on whether Bombadil stays is quoted in this file. If
      it does not, no dependency or specification of it is left.
- [ ] `make verify` is green.
