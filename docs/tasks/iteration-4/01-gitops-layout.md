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
  `osaan-dev` uses, live under one environment directory.
- Every ArgoCD resource the repository declares (the root application,
  Applications, ApplicationSets and AppProjects) lives in one directory.
- AppProjects replace `default`. They allow only the repositories and
  destination namespaces their applications use, and only the
  cluster-scoped kinds a platform component installs.
- `scripts/cluster-verify.mjs`, `scripts/check-compose-versions.mjs`, the
  chart render tests and `CLAUDE.md`'s repository map follow the new
  paths.

## Constraints

- Restructuring only: no version changes. Every component keeps its
  version until its own upgrade task.
- Runs first: tasks 02–11 build on the new layout.
- A change to the ArgoCD apps is verified with ArgoCD pointed at the
  branch, as the [roadmap](../README.md#how-we-work) says, on the shared
  cluster's turn.

## Open questions

- Which layout: `charts/` + `environments/osaan-dev/` + `argocd/`, or one
  `deploy/` tree that holds all three?
- One AppProject for the platform and one for the Osaan apps, or one per
  component group?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` fails when an ArgoCD resource sits
      outside the agreed directory, when an Application uses the `default`
      project, or when a values file sits under `charts/`
- [ ] With ArgoCD pointed at the branch, `make cluster-status` reports
      every application Synced and Healthy
- [ ] `make cluster-verify COMPONENTS=employee-service,osaan-ui` passes
      from the new paths
