# CLAUDE.md

Guidance for agents, loaded every session: keep it under about 7 KB of rules and
commands an agent would get wrong without them. Conventions for one part of the
stack live in that subtree's own `CLAUDE.md`, which loads when you touch files there.

## Project

**Osaan** is a knowledge management system, a hobby and study project: employees
keep competence profiles; managers search them by skill, staff projects, and get
an email when a profile matches their subscription.

It is being modernized one verified step at a time. Never start iteration work
(refining, implementing or closing) without reading the roadmap and workflow in
[docs/tasks/README.md](docs/tasks/README.md).

## How we work

The product owner (PO) decides; agents write all code and docs and advise.

**Workflow**

- Skills are the entry points. Never answer a task's open questions without
  `refine-iteration`, write its code without `implement-task` (a design task's:
  `design-task` too), or change a version without `upgrade-component`.
- **Never start a task that is not `refined`**, and only the PO moves a task
  there. Record the move in its own commit, quoting the PO.
- Maintenance the PO asks for directly needs no task file, but the same worktree,
  gate and PR. Only the PO decides that something is maintenance.
- Refinement is its own PR, on `iteration-N/refinement`, merged before any of
  its tasks is implemented.
- One task, one PR, on a branch `iteration-N/<topic>` off up-to-date `dev`.
- Never commit directly to `dev`. Never merge; merging is the PO's.
- One worktree per session. Two sessions never share a checkout.
- No backlog: a finding becomes a task in the current or next iteration, or is
  dropped with a reason when the iteration closes.
- On "resume where you left off", never explore before reading
  `.claude/session-checkpoint.md` (gitignored).
- Commit messages: imperative summary line; the body says what and why and
  names the task file (for maintenance, the PO's request).

**Delivery safety**

- **Never ship values with or before the image they need** (a new variable or
  probe path): ArgoCD takes values from `dev` at once, an image only once CI
  has built it. The code goes in one PR, the values in a later one.
- **Never push to `osaan-dev-images`.** Only CI's `GITHUB_TOKEN` writes to that
  branch (the image tags the cluster runs); the PO owns its ruleset.
- Test `scripts/record-image-tags.mjs` against a throwaway bare repository,
  never against `origin`.
- **Nothing from the host machine leaves it:** no absolute home paths, tokens,
  passwords or screenshots in commits, PRs or comments.
- **Versions come from the registry, never memory.** Recent releases (Next.js
  16, Spring Boot 4.x) postdate training: read the package's docs or its site.

**Tests, docs and comments**

- Every task is proven by a test, and every test earns its place: it catches a
  mistake nothing cheaper would. No test that only restates a config value,
  guards a removal or repeats another check
  ([the rule](docs/tasks/README.md#how-we-work), step 5).
- Never verify a change by compiling it alone: run it.
- Docs stay light. Update only `CLAUDE.md` files and READMEs (when how to run or
  test changes), the Key decisions in `docs/architecture.md` (one table row per
  main decision), and `docs/common-failures.md` (its own rules say what belongs).
- Comments say only what the code cannot (a why, a constraint, a cross-file
  coupling), in a line or two: no restating, headers or dividers.
- Keep doc comments on public APIs, and pin comments (`# vX.Y.Z`): tests read them.

## Repository map

| Path | What |
|---|---|
| `microservices/` | `osaan-core` (shared library) and five Spring Boot services |
| `ui/osaan-admin-ui/` | Admin UI: React SPA (`frontend/`) + Express proxy (`backend/`) |
| `ui/osaan-ui/` | User UI: Next.js App Router |
| `e2e/` | Playwright e2e and smoke tests, run in-cluster by Testkube |
| `apps.json` | The app registry: each Osaan app once, read by ApplicationSets, scripts and `build.yml` ([fields](scripts/apps.mjs)) |
| `charts/osaan-app` | The one Helm chart of every Osaan app: defaults only |
| `environments/` | `osaan-dev/`: values per app and kind of app, platform manifests, secrets. `osaan-staging/`: `release.yaml` and its overlays |
| `argocd/` | Every ArgoCD resource: the root application, `projects/`, `apps/` (one Application per component) |
| `scripts/` | Repository scripts (Node `.mjs`, tested with `node:test`) |

## Commands

**`make verify` is the gate**, the same checks as the required `Verify` workflow,
which also [scans for CVEs](README.md#verify).

- Never push without it green. A branch that changes only Markdown:
  `make verify-changed`.
- Never pipe its long output to `tail`: write it to a file and read that.
- A command that finds a [lock](README.md#locks) held exits naming its owner: do
  other work, never delete the lock or stop the owner.
- Never debug an unexpected failure before checking `docs/common-failures.md`.
- Run a component's suite in a subshell: `(cd microservices && ./mvnw -pl employee-service -am test)`.

```bash
# Verify
make verify [COMPONENTS=osaan-ui]   # tests, lint, type-check, build
make verify-changed                 # only what differs from origin/dev
make mutation [BASE=<ref>] [TESTS=<PIT test glob>]   # surviving mutants in changed code, report-only
make doctor                         # read-only: missing tools, Docker, low disk, expired mesh certificates

# Look at it: this worktree's stack with sign-in on, one per machine
make preview [APP=osaan-admin-ui]   # osaan-ui on :3000, or the admin UI alone on :5173
make e2e-preview [APP=osaan-admin-ui] [ARGS=<spec>]  # browser tests against the preview
make preview-stop
make up | down | clean              # Docker Compose: shared infrastructure only

# Cluster (k3d osaan-dev)
make cluster-verify [COMPONENTS=employee-service]    # config, charts, Dockerfiles, smoke tests; code needs no cluster
make cluster-reset                  # every ArgoCD app back to what dev declares
make cluster-status                 # ArgoCD apps, Testkube runs, certificates
make setup-cluster | delete-cluster # the k3d cluster + ArgoCD, which installs the rest
make staging-rehearsal              # a promotion PR's branch, before it merges

# Diagnose and measure
make test-report WORKFLOW=osaan-ui-e2e   # a workflow's latest Playwright report
make trace ID=<traceId>             # one request's spans + logs (Jaeger keeps minutes); APP=<name> lists recent; NS=<ns>
make process-metrics [BETTERMENT=<merge commit>]     # PR metrics, or one betterment's window
```

Component commands: [microservices](microservices/README.md),
[admin UI](ui/osaan-admin-ui/README.md), [user UI](ui/osaan-ui/README.md),
[e2e](e2e/README.md) READMEs.

## Architecture constraints

More in [docs/architecture.md](docs/architecture.md).

- Services talk over REST and RabbitMQ domain events (Spring Cloud Stream), and
  share one PostgreSQL database in each environment.
- Browsers never call a service: each UI has a backend-for-frontend (Express;
  Next.js API routes), and Keycloak tokens stay there.
- `docker-compose.yaml` holds only shared infrastructure, at k3d's versions.
  Only k3d runs the full stack.
- CI builds the changed images on push to `dev` and tags them `:<commit sha>`,
  never `latest`.

## Local test data

Seeded users — **the username is also the password**. The full skill matrix
is in the [root README](README.md#test-data).

| Username | Role |
|---|---|
| `anna` | ADMIN |
| `mikko`, `sari` | MANAGER, USER |
| `liisa`, `jari`, `aleksi`, `kaisa`, `timo`, `emilia`, `petri` | USER |

`Java` appears on 7 of the 10 profiles with ratings 1–5, the most useful
skill for exercising search and filters.
