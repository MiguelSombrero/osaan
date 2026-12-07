# Iteration 5 — Toolchain

Goal: every part runs on the current Node LTS and on the newest TypeScript
the lint tooling supports, CI is pinned and current, and dependency updates
arrive automatically so Osaan stays modern without another catch-up
project.

## Done when

- **DW-1:** Node 26 runs everywhere this repository chooses the Node
  version: a root `.node-version`, all three UI Dockerfiles, both workflows
  and the READMEs name it, and `make verify` fails when any of them names
  another major. The admin backend starts its OpenTelemetry tracing on
  Node 26 with no DEP0205 warning and still sends trace context
  downstream.
- **DW-2:** Both UIs and `e2e/` type-check on TypeScript 6.0 with no
  `ignoreDeprecations` in any tsconfig, so nothing TypeScript 7 removes is
  still in use, and `make verify` runs `e2e/`'s type-check.
- **DW-3:** `e2e/` and all three Testkube workflows run the same current
  Playwright version, `make verify` fails when they differ, and
  `make cluster-verify` passes the smoke and both e2e workflows on it.
- **DW-4:** Every `uses:` in `.github/workflows` is a full commit SHA with
  its version in a comment, on the current major of each action, and
  `make verify` fails on an unpinned one. The Verify workflow passes on
  the PR and the Build workflow, dispatched on the branch, builds every
  image.
- **DW-5:** Renovate's configuration validates, and a local dry run finds
  the dependencies of every npm package, Maven, every Dockerfile, Compose,
  the workflows, the ArgoCD applications and the Testkube image. Once the
  PO has installed the Renovate app, its Dependency Dashboard lists them
  and the first weekly PRs open, grouped per component.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-5/01-node-26.md) | Node 26 everywhere, and tracing on `registerHooks()` | done |
| [02](iteration-5/02-typescript-6.md) | TypeScript 6 in both UIs and `e2e/`, ready for 7 | done |
| [03](iteration-5/03-playwright.md) | Playwright 1.65 and a runner image that cannot drift from it | done |
| [04](iteration-5/04-pinned-actions.md) | GitHub Actions on current majors, pinned to commit SHAs | done |
| [05](iteration-5/05-renovate.md) | Renovate keeps every dependency current | done |

Task 01 comes first, and task 04 follows it because both edit the same
workflow lines. Task 02 comes before task 03, so the type-check it adds to
`e2e/` covers the Playwright API changes. Task 05 runs last, so the bot
does not compete with the manual upgrades.

TypeScript 7 is not a task: typescript-eslint 8.74 accepts TypeScript below
6.1 only, and the `typescript@7` package has no JavaScript API for it to
use. See [task 02](iteration-5/02-typescript-6.md). If typescript-eslint
supports 7 before this iteration closes, the PO adds a task; otherwise it
is dropped at close with that reason.

## Closing notes

On 2026-12-07 the first weekly Renovate run had happened, and the PO asked
for the iteration to be closed ("no need to test any other DW").

- **DW-5, seen on 2026-12-07:** the
  [Dependency Dashboard](https://github.com/MiguelSombrero/osaan/issues/92)
  lists the npm packages, Maven, the Dockerfiles, Compose, the workflows,
  the ArgoCD applications and the Testkube image. Four PRs opened, each in
  one component: [#124](https://github.com/MiguelSombrero/osaan/pull/124)
  and [#125](https://github.com/MiguelSombrero/osaan/pull/125) (admin
  backend and frontend),
  [#126](https://github.com/MiguelSombrero/osaan/pull/126) (the admin UI's
  root package) and
  [#127](https://github.com/MiguelSombrero/osaan/pull/127) (`e2e/`).
  `verify (scripts)`, which validates the configuration and runs the local
  extraction, passed on all four.
- **DW-1 to DW-4:** not run again at the close. They rest on the
  verification in the task PRs.

TypeScript 7 is dropped: typescript-eslint 8.74.0, still the latest on
2026-12-07, accepts TypeScript below 6.1 only.

The dashboard also reports `prom-client`, in the admin backend, as
deprecated. The PO added it to the next open iteration as
[iteration 7 task 16](iteration-7/16-prometheus-client.md).
