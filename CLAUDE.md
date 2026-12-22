# CLAUDE.md

Guidance for agents working in this repository. Loaded every session: never
let it reach 150 lines. Conventions for one part of the stack live in that
subtree's own `CLAUDE.md` (`microservices/`, `ui/osaan-admin-ui/`,
`ui/osaan-ui/`), which loads when you touch files there.

## Project

**Osaan** is a knowledge management system on a microservice landscape:
project managers find employees with a given skill set, employees keep
competence profiles, and managers subscribe to skill criteria and get an
email when a matching profile appears. A hobby and study project.

It is in a **modernization project**: every part is brought to current
stable versions and current practice, one verified step at a time. The
roadmap, the workflow and the iterations are in
[docs/tasks/README.md](docs/tasks/README.md) — never start work without reading it.

## How we work

The product owner (PO) decides; agents write all code and docs and advise.

- **Skills are the entry points:** never answer a task's open questions
  without `refine-iteration`, write its code without `implement-task` (a
  design task's: `design-task` too), or change a version without `upgrade-component`.
- **Never start a task that is not `refined`**, and only the PO moves a task
  there. Record the move in its own commit, quoting the PO. Maintenance the
  PO asks for directly needs no task file (step 11 of the workflow).
- **Refinement is its own PR**, on `iteration-N/refinement`, merged before
  any of its tasks is implemented. Then **one task, one PR**, on a branch
  `iteration-N/<topic>` off up-to-date `dev`. Never commit directly to
  `dev`. Never merge; merging is the PO's.
- **One worktree per session.** Two sessions never share a checkout.
- **Never ship values with or before the image they need** (a new variable or
  probe path): ArgoCD takes values from `dev` at once, an image only once CI
  has built it. The code goes in one PR, the values in a later one.
- **Never push to `osaan-dev-images`.** Only CI's `GITHUB_TOKEN` writes to
  that branch (the image tags the cluster runs); the PO owns its ruleset.
  Test the tag-writing script (`scripts/record-image-tags.mjs`) against a
  throwaway bare repository, never against `origin`.
- **Every task is proven by a test, and every test earns its place:** it
  catches a mistake nothing cheaper would. No test that only restates a
  config value, guards a removal or repeats another check (the rule in
  [docs/tasks/README.md](docs/tasks/README.md#how-we-work)). Never verify a
  change by compiling it alone: run it.
- **No backlog.** A finding becomes a task in the current or next iteration,
  or is dropped with a reason when the iteration closes.
- **Docs stay light.** Update only `CLAUDE.md` files and READMEs (when how to
  run or test changes), the Key decisions in `docs/architecture.md` (one
  table row per main decision), and `docs/common-failures.md` (its own rules
  say what belongs there).
- **Comments say only what the code cannot** (a why, a constraint, a
  cross-file coupling), in a line or two: no restating, headers or dividers.
  Doc comments on public APIs stay, and pin comments (`# vX.Y.Z`): tests read them.
- **Versions come from the registry, never memory.** Recent releases (Next.js
  16, Spring Boot 4.x) postdate training: read the package's docs or its site.
- **Nothing from the host machine leaves it:** no absolute home paths,
  tokens, passwords or screenshots in commits, PRs or comments.
- **On "resume where you left off"**, never explore before reading
  `.claude/session-checkpoint.md` (gitignored).
- Commit messages: imperative summary line; the body says what and why and
  names the task file (for maintenance, the PO's request).

## Repository map

| Path | What |
|---|---|
| `microservices/` | `osaan-core` (shared library) and five Spring Boot services |
| `ui/osaan-admin-ui/` | Admin UI: React SPA (`frontend/`) + Express proxy (`backend/`) |
| `ui/osaan-ui/` | User UI: Next.js App Router |
| `e2e/` | Playwright e2e and smoke tests, run in-cluster by Testkube |
| `apps.json` | The app registry: each Osaan app once. ApplicationSets, scripts and `build.yml` read it ([fields](scripts/apps.mjs)) |
| `charts/` | `osaan-app`, the one Helm chart every Osaan app deploys from: defaults only |
| `environments/` | One directory per environment. `osaan-dev/`: Helm values per app and per kind of app, platform, gateway and Testkube manifests, bootstrap files, secrets. `osaan-staging/`: `release.yaml`, its values overlays, platform, routes, realm and secrets |
| `argocd/` | Every ArgoCD resource: the root application, `projects/` (AppProjects `platform` and `osaan`) and `apps/` |
| `setup-cluster.sh` | Bootstraps: the k3d cluster, ArgoCD, the age key, the root application |
| `scripts/` | Repository scripts (Node `.mjs`, tested with `node:test`) |
| `docs/` | Architecture, common failures, roadmap and task files |

## Commands

**`make verify` is the gate**: tests, lint, type-check and build of every
component, the same checks the `Verify` workflow runs on every pull request
(required check: `verify-passed`), which also [scans for CVEs](README.md#verify).
Never push without it green (a branch that changes only Markdown: `make verify-changed`,
which `make install-hooks` makes `pre-push` run). Never pipe its long output to `tail`:
write it to a file and read that.

```bash
make verify                       # every component (scripts/verify.mjs)
make verify COMPONENTS=osaan-ui   # named components only; make verify-changed: only what differs from origin/dev
make doctor                       # read-only: names a missing tool, Docker, low Docker disk or expired mesh certificate before a run hits it
make cluster-status               # every ArgoCD app Synced and Healthy, no failed Testkube run, no expired mesh certificate, every cert-manager Certificate Ready with 30+ days left
make test-report WORKFLOW=osaan-ui-e2e   # open a workflow's latest Playwright report
make cluster-verify               # changed config, charts or Dockerfiles: local images to k3d + Testkube, auto-sync restored; code and browser specs: says no cluster is needed
make cluster-verify COMPONENTS=employee-service   # named ArgoCD apps only
make cluster-reset                # every ArgoCD app back to what dev declares
make trace ID=<traceId>           # one request's spans + log lines (Jaeger keeps only minutes); APP=<name> lists recent traces; NS=<ns>
make process-metrics              # PR metrics since 2026-11-27; BETTERMENT=<merge commit> for a window
make mutation                   # surviving mutants in the code this branch changed, report-only (PIT, Stryker); BASE=<ref>, TESTS=<PIT test glob>
make build-services               # package all Maven modules without tests
make up | down | clean | restart  # Docker Compose: shared infrastructure only
make preview [APP=osaan-admin-ui] | preview-stop  # this worktree's stack, sign-in on, one per machine: osaan-ui :3000, or the admin UI alone :5173; e2e-preview [APP=] [ARGS=<spec>]: its browser tests
make setup-cluster | delete-cluster   # k3d cluster osaan-dev + ArgoCD (which installs the rest) | its removal
```

Run one component's suite from the root in a subshell, for example `(cd microservices && ./mvnw -pl employee-service -am test)`.
Component commands are in the [microservices](microservices/README.md), [admin UI](ui/osaan-admin-ui/README.md),
[user UI](ui/osaan-ui/README.md) and [e2e](e2e/README.md) READMEs. Never debug an unexpected failure before checking
`docs/common-failures.md`. A command that finds a [lock](README.md#locks) held exits naming its owner: do other work,
never delete the lock or stop the owner.

## Architecture in brief

- Services talk over REST and RabbitMQ domain events (Spring Cloud Stream).
  They share one PostgreSQL database in each environment.
- Each UI has a backend-for-frontend: the admin UI's Express proxy, and
  osaan-ui's Next.js API routes. Keycloak (OAuth2) authenticates users of
  both UIs; sessions live in Redis/Valkey.
- `docker-compose.yaml` holds only shared infrastructure, at k3d's versions.
- k3d runs the full stack: Istio service mesh (ambient mode), ArgoCD (app-of-apps watching
  `dev`), Helm charts per workload, SOPS + age secrets that ArgoCD decrypts
  with KSOPS, CloudNativePG, cert-manager, Testkube, Mailpit, and Prometheus,
  Grafana, Jaeger, Kiali, an OpenTelemetry Collector and Loki for
  observability. The setup script only bootstraps ArgoCD; every component,
  ArgoCD itself included, is one Application in `argocd/apps` that declares
  its version and memory requests.
- CI (`.github/workflows/build.yml`) runs on push to `dev`, builds and pushes
  only the changed images to Docker Hub as `:<commit sha>` (never `latest`),
  then commits those tags to `images.yaml` on the `osaan-dev-images` branch.
  The Osaan Applications read chart and values from `dev` and the tags from
  that branch.

More in [docs/architecture.md](docs/architecture.md).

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
