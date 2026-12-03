# Task 01: Charts, environment values and ArgoCD applications in their own places

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-1

## Why

The reusable charts carry one environment's values: the per-service files
sit in `charts/osaan-microservice/values/` and `charts/osaan-ui/values/`,
so a second environment would have to edit the chart directories. The
ArgoCD applications are split between `argocd/app-of-apps.yaml` and the
nine files under `manifests/argocd-apps/`, one of which is an Image
Updater resource rather than an application. Every Application and both
ApplicationSets use the `default` AppProject, which allows any source
repository, any destination namespace and any cluster-scoped kind. The
repository URL and `targetRevision: dev` are repeated in each of them.

## Scope

- The charts under `charts/` hold only defaults that suit any
  environment. The `osaan-dev` values, and the manifests that only
  `osaan-dev` uses (platform, gateway, Testkube, secrets), live under
  `environments/osaan-dev/`.
- Every ArgoCD resource the repository declares lives under `argocd/`:
  the root application, `projects/` for the AppProjects and `apps/` for
  the Applications and ApplicationSets.
- Two AppProjects replace `default`: `platform` for the operators and
  add-ons, allowed the cluster-scoped kinds they install, and `osaan` for
  the seven Osaan apps, allowed only this repository and the `osaan-dev`
  namespace.
- `scripts/cluster-verify.mjs`, `scripts/check-compose-versions.mjs`, the
  chart render tests and `CLAUDE.md`'s repository map follow the new
  paths. `manifests/` is gone.

## Constraints

- **Layout (binds every task in this iteration):** `charts/`,
  `environments/osaan-dev/` and `argocd/`, with the AppProjects
  `platform` and `osaan`. Decided by the PO at refinement.
- Restructuring only: no version changes. Every component keeps its
  version until its own upgrade task.
- Runs first: tasks 02–11 build on the new layout.
- A change to the ArgoCD apps is verified with ArgoCD pointed at the
  branch, as the [roadmap](../README.md#how-we-work) says, on the shared
  cluster's turn.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` fails when an ArgoCD resource sits
      outside `argocd/`, when an Application or ApplicationSet uses the
      `default` project, or when a values file sits under `charts/`
- [ ] With ArgoCD pointed at the branch, `make cluster-status` reports
      every application Synced and Healthy
- [ ] `make cluster-verify COMPONENTS=employee-service,osaan-ui` passes
      from the new paths
