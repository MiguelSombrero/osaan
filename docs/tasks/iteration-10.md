# Iteration 10 — Process betterments

Goal: the spec-driven process is measured, and each betterment that
evidence supports is adopted one at a time and kept only if it pays off
here. That covers checks while the agent edits, tests that can fail for
the right reason, independent review of acceptance criteria and avoiding
or diagnosing recurring failures.

At the start of the iteration the PO approved tasks with criteria that
could be checked on the branch. Verification ran at pre-push and in CI.
Three gaps prompted the original tasks.

- Nothing checked whether a test the agent wrote could fail for the right
  reason.
- Only the implementing session reviewed its own criteria.
- Nothing measured whether any part of the process paid off.

The [failure log](../common-failures.md) now records observations under
stable IDs. Tasks 10–15 use that evidence to prevent known collisions
and test which guidance helps an agent before or after a failure.

## Decided before refinement

The PO decided on 2026-12-06, after an evidence review of spec-driven
practice compared with Osaan's process:

- **One betterment at a time.** Each task is one PR. The next starts only
  after the previous one is merged and measured over its window, and the
  PO has decided to keep, adjust or drop it. This way a change in the
  numbers has one cause.
- **A window is the next 10 task PRs** merged after the betterment.
  Osaan merges about 12 PRs a day, so a window takes about a day where two
  iterations would take about five. Only product task PRs count (branches
  `iteration-N/<topic>` of another iteration): not refinement PRs, not
  maintenance, not this iteration's own PRs. A betterment that changes no
  metric (task 03) has no window, and it may land while another is in its
  window.
- **The baseline is the history.** Task 01 computes it from the PRs
  merged since 2026-11-27, so no betterment waits for new iterations.
- **The process iteration runs alongside the product iterations**, whose
  task PRs are what each window measures.
- **The acceptance-criteria verifier is adopted after the self-review**
  (task 06). This reverses the 2026-11-28 decision that review stays only
  in the implementing session: the self-review stays, and the verifier
  runs after it.
- **Kept conditionally:** the tests-first pilot (task 07). **Dropped:**
  Given/When/Then criteria (weak evidence, and a documented risk of
  criteria inflation), and a trial of an external spec-driven tool (the
  evidence suggests it would confirm the current design).

Not taken up:

- **AI review in CI:** only if task 01's numbers show the PO's review time
  is the constraint.
- **Property-based API tests from the committed specs:** product test work
  after [iteration 6 task 19](iteration-6/19-bff-contract-check.md); if
  wanted, it becomes a task in a product iteration.
- **Syncing task status into the iteration table:** `check-tasks` already
  reports a mismatch, and task 02 shows it at edit time.

## How a window closes

Each task's file states its metric and its keep rule before it is
implemented. When its window closes, `make process-metrics` gives the
before and after numbers available from git and GitHub. Include the
task's other evidence alongside them. The next task's PR records them and
the PO's decision under [Results](#results), one line per task. The PO's
own observation of the window counts too: ten PRs is a small sample, and
the mix of tasks changes between iterations. A betterment the PO drops is
reverted in its own PR. One the PO adjusts gets a new task in this
iteration.

Nothing enforces a window, so check it by hand:

- `make process-metrics BETTERMENT=<merge commit>` prints `Window n/10`
  and the window's PRs. The merge commit is the betterment PR's
  (`gh pr view <number> --json mergeCommit`); the open window is listed
  under Results.
- Never start a task that waits on a window while it shows less than
  10/10.
- When the PO asks whether a window has closed, run it and give the
  before and after numbers as the draft Results line.
- Once a betterment with a window has merged, the next PR of this
  iteration lists its window under Results as open.

### Local evidence for tasks 12–15

`make process-metrics` identifies the PRs in each window. Git and GitHub
cannot show time spent on local probes, how a failed run recovered or
whether an agent used a hint. PO, 2026-12-14: "Leave the measurement
method open for later refinement". Decided 2026-12-20 (PO: "Machine log +
window review"):

- **A trial log, written by the mechanism.** Each mechanism of tasks 12–14
  appends one line when it fires to a file under the user's `.osaan`
  directory, outside every checkout, as the locks and the preview state are:
  the time, the task, the failure or probe ID, the branch, the milliseconds
  spent, the characters shown and what the mechanism concluded. Never
  command output, paths outside the repository or credentials. No agent
  writes it and no PR step reports it, so it covers Claude Code and Codex
  sessions in every worktree. A failure to write a line never changes a
  command's result.
- **Task 12 adds the writer and a reader** that prints the lines for a date
  range; tasks 13–15 reuse them.
- **Judgement stays with the PO.** At window close, the log gives counts and
  times; whether a diagnosis was right or a hint changed the agent's action
  is read from the window's PRs and commits, and the PO decides.
- The figures in each task file are proposals the PO reviews with the
  window's numbers. A window with too few relevant cases is reported as
  inconclusive, not as a pass.

### The measuring scripts at the close

`scripts/process-metrics.mjs` and `scripts/trial-log.mjs` exist only for
these measurements. When the iteration closes, delete both, with their
tests, make targets, documentation and the calls that write to the trial
log, unless a further experiment is planned that they would measure (PO,
2026-12-22: "I think they should be deleted if there is no more
experiments to mesure").

## Done when

- **DW-1:** The process is measured. `make process-metrics` prints the
  historical baseline and comparable PR metrics for each window. Every
  task with a window has its result and the PO's decision under Results.
- **DW-2:** Checks run while the agent works. Editing a file runs the fast
  checkers that cover it, and a failure reaches the agent in the same
  turn. A session start removes the worktrees whose PR has merged and
  warns when free disk space is low.
- **DW-3:** The context files and skills state their rules as
  prohibitions where one exists, and repeat no rule a checker enforces.
- **DW-4:** Test quality is checked. Mutants that survive in changed code
  are reported, and each one is killed or justified in the PR. The
  tests-first pilot ran on five tasks, or was dropped because the numbers
  showed no weak tests.
- **DW-5:** The criteria are checked independently. A read-only verifier
  that sees only the task file and the diff reports each criterion with
  its evidence, and every task PR carries its table.
- **DW-6:** Competing verification commands cannot change the same Maven
  output or cluster at once. The default local User UI checks handle
  shared sign-ins and stale generated route types.
- **DW-7:** Replays show which missing prerequisites are caught before
  expensive work and which failed runs can be diagnosed from read-only
  evidence. The PO's decision for each trial is recorded under Results.
- **DW-8:** Both agent harnesses take part in the targeted guidance trial.
  Results show which hints helped and whether a further troubleshooting
  skill was tried or dropped, with the reason.
- **DW-9:** A change to a skill, an agent or a hook reaches every Claude Code
  session, and a required step's output is checked in the PR. The root
  checkout sessions load skills from stays on `dev`, or the session is told
  it is stale, and a task PR without the verifier's table fails `Verify`.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-10/01-process-metrics.md) | Process metrics from git and pull request history | done |
| [02](iteration-10/02-edit-time-checks.md) | Checkers run on every edit and report to the agent | done |
| [03](iteration-10/03-worktree-pruning.md) | Merged worktrees removed at session start, low disk reported | done |
| [04](iteration-10/04-rules-as-prohibitions.md) | Context rules as prohibitions, none a checker already enforces | done |
| [05](iteration-10/05-mutation-testing.md) | Mutation testing on changed code, report-only | done |
| [06](iteration-10/06-criteria-verifier.md) | A read-only verifier checks each acceptance criterion | done |
| [07](iteration-10/07-tests-first-pilot.md) | Acceptance tests first, in a separate session (pilot) | needs-refinement |
| [08](iteration-10/08-codex-edit-time-checks.md) | Edit-time checks in Codex sessions too | done |
| [09](iteration-10/09-codex-worktree-pruning.md) | Merged worktrees pruned at Codex session start too | done |
| [10](iteration-10/10-verification-locks.md) | Prevent concurrent commands from changing the same build or cluster | done |
| [11](iteration-10/11-verification-defaults.md) | Run local User UI checks safely with the default commands | done |
| [12](iteration-10/12-verification-prerequisites.md) | Check prerequisites before expensive verification steps | done |
| [13](iteration-10/13-failure-diagnostics.md) | Diagnose failed verification runs from their own evidence | in-progress |
| [14](iteration-10/14-relevant-failure-context.md) | Show relevant failure guidance before an agent hits the problem | refined |
| [15](iteration-10/15-troubleshooting-skill.md) | Trial a troubleshooting skill only if diagnostic gaps remain | refined |
| [16](iteration-10/16-process-changes-reach-sessions.md) | Process changes reach sessions, and a required step is checked | done |

**Order.** Strictly in ID order, one at a time. Task 01 comes first
because every window needs it. Task 02 has the strongest evidence and the
lowest cost. Task 03 lands during task 02's window. Task 04 follows task
02, because task 02 decides which rules a checker now enforces. Task 05
waits for [iteration 6 task 20](iteration-6/20-honest-gates.md), so that
it measures the tests that task leaves. Task 07 starts only if task 05 or
06 shows weak tests. Task 08 is the exception to ID order: it extends
task 02 to Codex, so it lands during task 02's window and shares that
window and its decision. Task 09 extends task 03 to Codex and follows
task 08, whose `.codex/hooks.json` it adds to; like task 03, it has no
window.

Task 16 comes before task 10 (PO, 2026-12-19: "Before task 10"): it needs
no window, and from its merge every task PR carries the verifier's table.
Tasks 10 and 11 each prove a reproducible failure on their branch and
need no window. Each of tasks 12–14 has its own window of ten product PRs.
Decide each trial before starting the next. Task 15 runs only if the
PO sees a remaining gap after tasks 13 and 14. If it runs, it has its
own window. A later window is never a pre-merge acceptance criterion.

Task 07 stays `needs-refinement` (PO, 2026-12-20: "Wait for verifier
data"): its start condition is judged again once about ten task PRs carry
the verifier's table, and it is refined in a refinement PR of its own.

## Results

One line per task once its window closes: the window's PRs, the metric
before and after, and the PO's decision.

- **Tasks 02 and 08** (`make process-metrics BETTERMENT=7f7aa534`): window
  #140 #142 #139 #144 #143 #145 #151 #152 #153 #154, all merged after task
  08. Failed `Verify` runs per PR 0.11 → 0.50, commits after the PR opened
  0.89 → 0.90; every failure was on #140 and #143, drafts opened before
  `done`. The hook's wait was not measured. **Kept** (PO, 2026-12-08:
  "Keep them").
- **Task 04** (`make process-metrics BETTERMENT=d4361660`, #160): window
  #162 #163 #167 #171 #172 #173 #170 #174 #176 #177, all merged after task
  04. Failed `Verify` runs per PR 0.15 → 0.00, commits after the PR opened
  0.87 → 0.00, task PRs with criteria edited after `refined` 11% → 0%, task
  re-refined 4% → 60% (probably iteration 7's tasks rather than the rules;
  not checked), median PR size 371.5 → 105.5 changed lines. **Kept** (PO,
  2026-12-11: "Keep it").
- **Task 05** (mutation testing, report-only; `make process-metrics
  BETTERMENT=77169f13`, #202): window #212 #215 #217 #223 #227 #228 #240 #241
  #244 #245, the next 10 task PRs after it. Failed `Verify` runs per PR
  0.14 → 0.10, commits after the PR opened 0.78 → 0.70, median PR size
  360.5 → 997 changed lines (iteration 11's design tasks are large). Surviving
  mutants led to a better test in 3 of the 10 PRs (#241, #244, #245: their
  commits say so), above the bar of 1 in 5. **Kept** (PO, 2026-12-16: "Keep
  it").
- **Task 06** (criteria verifier; `make process-metrics BETTERMENT=b781137b`,
  #247): the next 10 task PRs were #248 #249 #251 #257 #255 #256 #259 #258
  #261 #260, and none carries a verifier table, so the keep rule (at least 1
  confirmed finding per 5 PRs, fewer false FAILs than confirmed ones) has no
  data. The sessions loaded `implement-task` from the root checkout, which
  sat on a branch from before this task and so had no verifier step; it now
  stays on `dev`. Failed `Verify` runs per PR 0.13 → 0.00, commits after the
  PR opened 0.74 → 0.00, which says nothing about the verifier. **Kept**
  without a second window (PO, 2026-12-19: "I want to keep task 06 verifier.
  I don't want to wait another 10 tasks."). Later PR bodies carry the table,
  and may be read afterwards for its findings.
- **Task 12** (prerequisite checks; `make process-metrics BETTERMENT=f5132f5`,
  #282): window #285 #287 #288 #290 #295 #299 #302 #315 #314 #322. The PO's
  trial log has 347 probes, all `ok`: no stop, false stop or unchecked probe.
  Probe time per run, median and highest: `make verify` 0.07 s and 0.33 s
  (141 runs, budget 2 s), `make cluster-verify` 0.9 s and 1.9 s (15 runs,
  budget 5 s). One correct stop outside the ten PRs, in a cloud session without
  Node 26, helm, kubectl or Docker. Failed `Verify` runs per PR 0.12 → 0.30,
  commits after the PR opened 0.65 → 0.30, which say nothing about the probes:
  CI does not run them. Inconclusive on catching a blocker. **Kept** (PO,
  2026-12-23: "Keep task 12, the checks cost almost nothing").
