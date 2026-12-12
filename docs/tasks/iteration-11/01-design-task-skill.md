# Task 01: A design-task skill

- **Status:** done
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-1

## Why

The PO decided that every osaan-ui page is a design task: the agent builds
alternatives, the PO tries them and chooses, and the chosen one is built in
the same task. Nothing in the process supports that today.
`implement-task` goes from a refined task file straight to code.
`scripts/check-tasks.mjs` cannot tell a design task from any other, so one
could reach `done` without the PO ever seeing an alternative. There is also
no place for the design intent that later tasks are held against. Eight
tasks in this iteration and the admin UI's in iteration 12 depend on this
one, so it comes first.

## Scope

- **`.claude/skills/design-task/SKILL.md`**, a numbered procedure that
  runs inside `implement-task`, before any of the task's code:
  1. Read `docs/design.md`, the task file and the page as it runs today.
  2. **Ask the PO for their preferences** before any mockup: any specific
     preferences for the design, or ideas which direction to take. The
     agent does not pick the directions on its own.
  3. **Round one: three directions that differ in structure**, such as
     layout, navigation and the order and weight of information, not only
     in colour, built on the PO's answer. Each is a self-contained HTML
     mockup that makes no external request. It uses the seed data (the users and skills of the
     [root README](../../../README.md#test-data)) and Finnish text, is shown
     at the phone and the desktop width, and lists the contrast ratio of
     every colour pair it uses.
  4. **Publish them as private Artifacts.** Where the harness has none,
     write them to a gitignored directory that the PO opens in a browser.
     They are never committed.
  5. **The PO names the choice** or asks for another round, which varies
     the chosen direction. The agent records the PO's words in the task
     file (see Constraints).
  6. **Build the chosen direction** through the rest of `implement-task`,
     and check it in the running app at both widths, keyboard included,
     with the criteria axe cannot see (see Constraints).
  7. **The PO looks at the built page** on `make preview` before the PR
     opens. Changes the PO asks for are made while it runs, and
     `make preview-stop` ends it.
  8. **Update `docs/design.md`** with any standing intent the choice adds,
     never with the directions not chosen.
- **A `Kind: design` line** in a task file's header, added to
  [the template](../TASK_TEMPLATE.md). `scripts/check-tasks.mjs` refuses a
  design task without the criterion "The PO chose a direction, quoted
  here", and one at `done` whose criterion is unticked or quotes nothing.
- **`make preview` and `make preview-stop`**, through a script in
  `scripts/`: Compose's infrastructure from `docker-compose.yaml`, the four
  services packaged from the worktree and run with the `local` profile and
  sign-in on, and osaan-ui's dev server from the worktree on
  `localhost:3000`, signed in through the Compose Keycloak. It refuses to
  start while a port it needs is taken, naming the port, and
  `make preview-stop` stops what it started and removes the Compose
  project's volumes.
- **`docs/design.md`**, created with what holds before any identity is
  chosen: WCAG 2.2 AA as the minimum, the two widths and reflow at 320 px,
  the criteria axe cannot see, and the layout rules later tasks are held
  against. It is added to the kept docs in
  [README.md](../README.md#documentation).
- `implement-task` points to the skill for a design task. `CLAUDE.md`,
  `AGENTS.md` and the README's workflow tooling table list it, and
  `CLAUDE.md`'s commands list `make preview`.

## Constraints

- Decided before refinement ([iteration 11](../iteration-11.md#decided-before-refinement)):
  three directions that differ in structure; self-contained HTML with the
  seed data and Finnish text; private Artifacts, never committed;
  `docs/design.md` records no rejected directions.
- `CLAUDE.md` stays under 150 lines.
- **The widths are 375 and 1280 px**, for the mockups, the built page and
  the accessibility gate. The gate also checks reflow at 320 px (WCAG
  1.4.10). This binds every task of the iteration. PO, 2026-12-12:
  "375 + 1280, reflow at 320".
- **Every design task checks the criteria axe cannot see** on its own page
  as it is built, at both widths: focus not hidden under the sticky header
  (2.4.11), target size (2.5.8), status messages announced (4.1.3), and
  headings and landmarks. `docs/design.md` and the skill list them, and the
  PR says how each was checked. [Task 03](03-accessibility-gate.md) fixes
  only what its scan and keyboard run find. PO, 2026-12-12: "In every
  design task".
- **The PO sees the built page on a local stack** started from the
  worktree, in the PO's own browser, before the PR opens. PO, 2026-12-12:
  "Is it possible to run Docker stack from agents worktree to show the
  design in real browser? If so, I select it", then "make preview in task
  01". Only one preview runs on the machine at a time, as its ports are
  fixed. It is stopped once the PO has looked, as the cluster shares the
  machine's memory.
- **The agent asks for the PO's preferences before building any mockup**,
  so the three directions are not its own random picks. PO, 2026-12-12:
  "before creating three mockups, agent ask for my preferences".
- **A design task builds the functionality its design needs**, in the same
  task: a new page means new functionality, and the session that has
  built it has shown it. The PO may ask for a task of its own in the
  middle of a design task, which needs no documenting. PO, 2026-12-12: "I
  don't want artificially split the design and the implementation".
- **A design task records the PO's choice as a ticked criterion with the
  PO's quoted words**, and `check-tasks` enforces it. PO, 2026-12-12: "A
  ticked choice with your quote".

## Open questions

**None.**

## Acceptance criteria

- [x] `node --test scripts/check-tasks.test.mjs` passes. Its fixtures prove
      that a `Kind: design` task without the choice criterion fails, that
      one at `done` with the criterion unticked or without a quote fails,
      that one with a ticked, quoted choice passes, and that a task with
      no `Kind` line is checked as before.
- [x] `node --test scripts/preview.test.mjs` (the script's name may
      differ) passes: it proves the start refuses a taken port and names
      it, and that the stop removes only what the start began.
- [x] `make preview` from this task's worktree serves `localhost:3000`,
      where `mikko` signs in and sees his seeded skills, and
      `make preview-stop` leaves no container, process or volume behind.
- [x] `docs/design.md` exists, is listed in the kept docs, and
      `node scripts/check-markdown-links.mjs` passes.
- [x] `make verify` is green.
