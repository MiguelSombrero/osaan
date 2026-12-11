# Task 02: A strategy per app in the chart

- **Status:** needs-refinement
- **Iteration:** [9](../iteration-9.md)
- **Covers:** DW-2

## Why

`charts/osaan-app` renders one Deployment per app, and with one replica it
sets `strategy: Recreate`, so the old pod is gone before the new one
starts. Checked on 2026-12-11:

- Staging's Applications (`argocd/apps/staging-apps-appset.yaml`) take
  the chart, dev's values and staging's overlay at the version tag in
  `environments/osaan-staging/release.yaml`. A chart change reaches
  staging only with the next release.
- The Service (`templates/service.yaml`) selects the app's pods by
  `app: <name>` and carries the waypoint labels.
- Staging's after-promotion smoke run fires on
  `deployment-image-update` in `osaan-staging`
  (`environments/osaan-dev/testkube/staging-smoke-trigger.yaml`). Testkube
  2.16.0, the latest release, watches only built-in kinds in a
  `TestTrigger` (`pod`, `deployment`, `statefulset`, …). Once staging
  runs Rollouts, that trigger never fires.
- Testkube 2.16 adds a `WorkflowTrigger` that can watch any kind, but its
  API server logs `forbidden` for it in every additional namespace: the
  chart gives it no RBAC there.
- `scripts/cluster-status.mjs` reads Applications and Testkube runs. It
  does not know a Rollout, so a paused or aborted one shows only as an
  Application's health.

## Scope

- **One value chooses.** A chart value selects `recreate`, `blueGreen` or
  `canary`. `recreate`, the default, renders today's Deployment
  unchanged. The other two render an Argo Rollouts `Rollout` with the
  same pod template, and the Services the strategy needs (a preview
  Service, or stable and canary Services).
- **Only staging chooses.** Staging's overlay sets the strategy per app;
  dev's values do not.
- **No fight with ArgoCD.** ArgoCD ignores the parts the controller
  changes at run time (the `HTTPRoute` weights, the Services' selectors),
  so self-heal does not undo a rollout.
- **The Rollouts start staging's tests.** An analysis step's Job starts
  a Testkube workflow, waits for its result and passes or fails the
  step. The `staging-smoke` trigger is removed, and `staging-smoke` runs
  after the UIs' switch instead.
- **Status.** `make cluster-status` reports a Rollout that is paused,
  degraded or aborted, by name.

## Constraints

- **Dev keeps Deployments with `Recreate`** (PO, 2026-12-06,
  [iteration 9](../iteration-9.md#decided-before-refinement)).
- **Dev's values at the tag, plus a staging overlay**
  ([iteration 8 task 02](../iteration-8/02-staging-environment.md)): the
  strategy goes in `environments/osaan-staging/values/`, and it applies
  from the first release that carries this chart.
- **Never ship values with or before the image they need** (`CLAUDE.md`):
  the chart and the staging overlay reach staging together at the
  version tag, so a release that carries this task switches staging.
- **Rollouts start the Testkube workflows, with Testkube's CLI image.**
  Decided by the PO at refinement on 2026-12-11 ("Rollouts, Testkube CLI
  image"). An analysis Job runs `kubeshop/testkube-cli` (approved as a
  new image, at a pinned version) to run a workflow and wait for it, and
  its exit code is the step's result. It runs in `osaan-staging`, so it
  meets restricted Pod Security and runs in the ambient mesh. Rejected: a
  `kubectl` image that creates a `TestWorkflowExecution` (more script of
  our own), and Testkube 2.16's new `WorkflowTrigger` (no RBAC in our
  namespaces, new, and it cannot hold back a switch, only react to one).
- **Where `staging-smoke` runs now.** Not decided at the agenda; the PO
  confirms it by moving this task to `refined`. It runs as the UIs'
  post-promotion analysis, against the active hosts after the switch,
  and keeps iteration 8's smoke run after each promotion and rollback.
  Its `TestTrigger` goes, since it would never fire.
- Builds on [task 01](01-argo-rollouts.md), the controller and its CRDs.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test fails today and passes after: for every app in the
      registry, dev's rendered chart is a Deployment with `Recreate`,
      staging's is a `Rollout` with the strategy its overlay names, and
      the Services its strategy needs exist and select its pods.
      `node --test scripts/*.test.mjs`
- [ ] On k3d with the staging ApplicationSet pointed at the branch, every
      staging app runs as a Rollout, Synced and Healthy, and dev's apps
      are unchanged
- [ ] A Rollout aborted on the cluster (its `status.abort` patched with
      `kubectl`) shows by name in
      `make cluster-status`, which exits non-zero
- [ ] `make verify` passes
