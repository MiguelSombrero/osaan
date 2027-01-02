# Osaan modernization roadmap

Osaan has been unmaintained since September 2026. This roadmap brings every
part of it — microservices, both UIs, the k3d platform, GitOps and CI — up to
current stable versions and current practice, one verified step at a time, so
that feature development can resume as agentic, spec-driven work.

**The goal is technical quality, not documentation.** Docs stay light (see
[Documentation](#documentation)); tests and working software carry the weight.

## Iterations

Foundation first: the gates every later task relies on, then one layer at a
time, low risk before high. Each platform component is restructured and
upgraded in the same task, so nothing is changed twice.

| # | Iteration | Goal | Status |
|---|---|---|---|
| 0 | [Baseline and harness](iteration-0.md) | The stack runs from scratch, and every change can be verified locally, in CI and in k3d | ✅ Done |
| 1 | [Backend](iteration-1.md) | Microservices on current Spring, one Maven build, every service tested like skill-catalog-service | ✅ Done |
| 2 | [Admin UI](iteration-2.md) | Admin UI and its backend on current React/MUI/Vite, the backend tested for the first time | ✅ Done |
| 3 | [User UI](iteration-3.md) | osaan-ui on current Next.js, Tailwind and auth, with e2e coverage of its main flows | ✅ Done |
| 4 | [Platform](iteration-4.md) | k3d platform and GitOps restructured to current practice and current versions | ✅ Done |
| 5 | [Toolchain](iteration-5.md) | Node 26, TypeScript 6 and pinned CI everywhere, with automation that keeps it current | ✅ Done |
| 6 | [Code review fixes](iteration-6.md) | The MUST and SHOULD findings of the 2026-12-05 code review fixed: roles enforced, data and notifications right, a delivery path that cannot deploy the wrong thing | ✅ Done |
| 7 | [Code review polish](iteration-7.md) | The review's COULD findings fixed or dropped with a reason | ✅ Done |
| 8 | [Releases and staging](iteration-8.md) | A version released from `dev` and promoted by pull request to an `osaan-staging` namespace, running exactly the images and charts it names | ✅ Done |
| 10 | [Process betterments](iteration-10.md) | The process is measured, and checks while editing, mutation testing and an independent criteria verifier are each adopted one at a time and kept only if their numbers pay off. Runs alongside the product iterations | ⬜ Todo |
| 11 | [User UI design and accessibility](iteration-11.md) | Every osaan-ui page redesigned from alternatives the PO chose, a profile page, WCAG 2.2 AA held by tests, and the project review's MUST findings fixed or dropped | ✅ Done |
| 12 | [Admin UI design and accessibility](iteration-12.md) | The admin UI's shell and pages redesigned from alternatives the PO chose, WCAG 2.2 AA held by tests, the unused employees page removed, and the project review's SHOULD findings addressed | ✅ Done |
| 13 | [Projects](iteration-13.md) | Managers create projects in osaan-ui and put employees in them with an allocation, and nobody is ever allocated over 100% across all projects | ✅ Done |
| 14 | [Project demands and matching teams](iteration-14.md) | A project says which competences it needs and from how many people at most, and its owner sees every team that meets it | ✅ Done |
| 15 | [Small betterments](iteration-15.md) | Employees open colleagues' profiles and add skills the catalogue lacks, admins approve, edit or reject them, profiles show how skills grow, and the home page becomes attractive | ✅ Done |
| 16 | [Quality sweep fixes](iteration-16.md) | The findings of the 2026-12-24 quality sweep fixed or dropped: slow dependencies and overlapping changes handled, a gate and releases that check what they claim, and API contracts that say what they do | ✅ Done |
| 17 | [Better projects](iteration-17.md) | The Projects page tells which projects need competences and how many teams match, each project has its own maximum of people and a settings page, and both project pages get a new look | ⬜ Todo |
| 23 | [Progressive delivery on staging](iteration-23.md) | Releases reach `osaan-staging` without downtime: blue-green for the UIs, analysed canaries for the services, one app at a time within the memory budget | ⬜ Todo |

Every iteration has task files, written when it was refined, because
earlier iterations change what later ones need. Status: ⬜ Todo → 🔄 In progress → ✅ Done.

## How we work

The product owner (PO) decides; agents write all code and docs and advise.

1. **Refine an iteration** with the `refine-iteration` skill: the agent reads
   the iteration, sweeps each task for open questions, and asks them in one
   conversation. Answers become `Constraints`.
2. **Only the PO moves a task to `refined`.** The agent records that move in
   its own commit, quoting the PO's words.
3. **Refinement is its own PR**, on `iteration-N/refinement`: the task
   files, the answers and the `refined` commit, and no code. The PO merges
   it before any of its tasks is implemented, so every implementation
   starts from a task file that is already on `dev`.
4. **Implement one task per PR** with the `implement-task` skill, on a branch
   off up-to-date `dev` (`iteration-N/<topic>`), in its own worktree. The PR
   carries the code and the task's status changes.
5. **Every task is proven by a test, and every test earns its place.** A
   test earns it when it can catch a mistake that nothing cheaper would:
   behaviour of code, a rule every file must follow (no `latest`, non-root
   images, encrypted secrets), two places that must agree where a mismatch
   would show only in the cluster, or upstream behaviour that is not obvious.
   A test that restates a value from one file, checks that something removed
   stays removed, reads docs or templates as text, or repeats another check
   finds nothing the diff does not already show. It is not written, and is
   removed when found. An upgrade task proves the system still works with
   tests that ran before and after it.
6. **Verify by running it**, at the level the task touches:
   - `make verify` — unit tests, lint, type-check and build for what changed.
     No cluster needed. No push without it; CI runs it on every PR. A branch
     that changes only Markdown, such as a refinement, runs
     `make verify-changed` instead.
   - The browser tests — CI runs both suites on a PR that changes an app,
     `e2e/`, Compose or the realm (the `browser` jobs of `Verify`), and a red
     one fails the required check. Locally, `make e2e-preview` runs only the
     specs the change touches, against `make preview`. No cluster needed.
   - `make cluster-verify` — run it once for a task, before its PR opens; it
     decides. Code, in any number of apps, and browser specs need no cluster:
     it says so and touches nothing, and a failed dev Testkube run after the
     merge is fixed forward at once. Deployed configuration, a Dockerfile or
     a smoke test does: it builds the changed images locally, imports them
     into k3d, pauses ArgoCD auto-sync for those apps, deploys the branch's
     chart, runs the Testkube smoke and e2e workflows, and restores auto-sync.
     A branch that changes only Markdown needs no cluster and need not run it.
     **Never run it again for a merge of `dev`, a conflict or a review fix**,
     unless that commit itself changes one of those files by hand.
   - Tasks that change the ArgoCD apps themselves also verify with ArgoCD
     pointed at the branch.
7. **Upgrades follow the `upgrade-component` skill:** read the target
   version's release notes and migration guide — never memory — upgrade one
   major at a time, and record every surprise in the upgrade's commit body.
8. **Revisit decisions.** Where a past choice (layout, Helm, ArgoCD, tooling)
   has a clearly better current practice, it becomes a task in an iteration.
9. **No backlog.** A finding becomes a task in the current or next iteration,
   or is dropped with a one-line reason when the iteration closes.
10. **Merging is the PO's.** Agents open PRs; they never merge.
11. **Maintenance needs no task file when the PO says so.** Work the PO
    asks for directly, outside the iterations (test clean-up, a convention,
    a small fix), skips refinement: it runs in its own worktree on a branch
    off up-to-date `dev`, through `make verify` and a PR like any task, and
    its commit bodies name the PO's request instead of a task file. Only
    the PO decides that something is maintenance rather than a task.

An iteration closes when the PO has seen each `Done when` criterion run and
pass; the agent then sets its status above and writes its closing notes
(what was dropped and why) at the end of the iteration file.

## Documentation

Only these are kept up to date, and only with what really matters:

| File | Holds |
|---|---|
| `CLAUDE.md` | Rules and commands an agent needs every session. A subtree's own `CLAUDE.md` holds its conventions, which load when an agent touches its files. Each file stays under about 7 KB, one rule per bullet, and repeats nothing a checker, a skill or a README holds |
| [`AGENTS.md`](../../AGENTS.md) | Entry point to the shared instructions and skills for other agent harnesses |
| [`docs/design.md`](../design.md) | The standing design intent of the UIs: the accessibility standard, widths, layout rules and the chosen identity. No rejected directions |
| `docs/architecture.md` | The system's shape, and a **Key decisions** table — one row per main decision, with the alternative rejected. No ADRs. `scripts/check-architecture-doc.mjs` holds it to a word budget; when it is full, merge or drop a decision |
| `docs/common-failures.md` | Unexpected failures that can happen again: symptom, cause, fix. One row each, added when it happens; the file says what to leave out |
| `README.md` files | How to run each part and its tests; they link to the test conventions, never repeat them |
| `docs/tasks/` | Iterations and task files, frozen once done |

A task updates another doc only when it changes how something is run.

## Workflow tooling

Built in [iteration 0 task 01](iteration-0/01-agent-workflow.md) and kept
deliberately small:

| Tool | Purpose |
|---|---|
| `refine-iteration` skill | Refine an iteration, or a single task, in one conversation |
| `implement-task` skill | Take one `refined` task to a PR, worktree setup and teardown included |
| `upgrade-component` skill | Upgrade one component, one major version at a time |
| `design-task` skill | Design a page from alternatives the PO chooses among |
| `make preview` + `make preview-stop` | The worktree's stack on localhost, for the PO to look at |
| `scripts/check-tasks.mjs` | Check task files against [the template](TASK_TEMPLATE.md), with its own tests |
| `make verify` + `pre-push` hook | The local gate, the same checks CI runs |
| `.claude/session-checkpoint.md` | Gitignored progress note, read first when resuming interrupted work |

Deliberately left out: ADRs, a backlog and per-PR gate reports.
