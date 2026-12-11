# Task 01: Argo Rollouts in the cluster

- **Status:** needs-refinement
- **Iteration:** [9](../iteration-9.md)
- **Covers:** DW-1

## Why

Nothing in the cluster can run two versions of an app side by side and
move traffic between them. Checked on 2026-12-11:

- Every Osaan app is a Deployment from `charts/osaan-app`, with
  `strategy: Recreate` for its one replica
  (`charts/osaan-app/templates/deployment.yaml`).
- No controller for `Rollout`, `AnalysisTemplate` or `AnalysisRun` is
  installed, and none of those CRDs exists.
- The routes are Gateway API `HTTPRoute`s (CRDs v1.7.0) on Istio 1.32.1's
  gateway and waypoints. Argo Rollouts reaches them only through the
  Gateway API traffic-router plugin (argoproj-labs), which it downloads
  at start-up.

Current releases, read from GitHub and the argo-helm index on 2026-12-11:
Argo Rollouts v1.11.0 (2026-12-09), its Helm chart `argo-rollouts`
2.43.12 (appVersion v1.10.2), and the plugin v0.18.0 (2026-11-18).

## Scope

- **The controller.** An ArgoCD Application in `argocd/apps/` installs
  the Argo Rollouts chart into its own namespace, under the `platform`
  project, with a memory request (the chart sets none) and the dashboard
  off.
- **The plugin.** The controller loads the Gateway API traffic-router
  plugin at a pinned version, with a checksum, and has the RBAC to change
  `HTTPRoute`s in `osaan-staging`.
- **The budget.** `scripts/memory-budget.mjs` counts the controller,
  and the total stays within the 75% budget.
- **Status.** `make cluster-status` covers the new Application like the
  other platform ones.

## Constraints

- **Both are new dependencies, which the PO approves first** (PO,
  2026-12-06, [iteration 9](../iteration-9.md#decided-before-refinement)).
  Neither is added before this task is `refined`.
- **Versions come from the registry**, through the `upgrade-component`
  skill's rule: the versions in `Why` are re-read at implementation.
- **Staging only.** Dev keeps Deployments with `Recreate` (PO,
  2026-12-06). The controller is cluster-wide, but nothing in `osaan-dev`
  uses it.
- **The memory budget is 75% of what the node can allocate** (PO). Measured on
  2026-12-11: 8760 Mi requested, 64% of 13.4 GiB, leaving 1528 Mi under
  the budget before the controller.

## Open questions

1. **The plugin's Istio issue.** Checked on 2026-12-11: the plugin's
   issue #89 ("Error occurs when deploying canary in istio environment
   using gateway", 2024) ended in a plugin download problem, not in
   routing. #177 (2026-04) asks for Istio-only backend kinds
   (`ServiceEntry` hostnames), which Osaan does not use. Neither blocks a
   canary between two Services. Is that enough, or is a spike wanted
   before the plugin is approved?
2. **How a rollout is promoted or aborted by hand**, if ever: the
   `kubectl-argo-rollouts` plugin (a new tool on the host), ArgoCD's
   built-in resource actions for `Rollout` (no `argocd` CLI is installed
   either), or nothing by hand, with every rollout fully automated and a
   bad one put right by reverting the promotion PR.

## Acceptance criteria

- [ ] On k3d with ArgoCD pointed at the branch, the Argo Rollouts
      Application is Synced and Healthy, and the controller's log shows
      the Gateway API plugin loaded at the pinned version
- [ ] `make verify` passes, and `scripts/memory-budget.mjs` counts the
      controller within the 75% budget
- [ ] `make cluster-status` passes with the new Application in its list
