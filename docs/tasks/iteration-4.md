# Iteration 4 — Platform

Goal: the k3d platform and GitOps setup follow current practice and run
current versions, with each component restructured and upgraded in one
task and verified with `make cluster-verify`.

## Done when

- **DW-1:** Reusable charts hold no environment values, every ArgoCD
  resource lives in one directory, no application uses the `default`
  AppProject, and `make verify` fails when any of that is broken.
- **DW-2:** On a fresh cluster, `make setup-cluster` only creates the
  cluster, installs ArgoCD and provides the age key; ArgoCD installs
  everything else, one Application per component, with every secret from
  one mechanism; `make cluster-status` then reports every application
  Synced and Healthy.
- **DW-3:** `kubectl` shows each Osaan deployment running an immutable
  tag that names its commit, and `make verify` fails on a `latest` tag.
  Repeated `make cluster-verify` runs leave no images behind in the k3d
  node.
- **DW-4:** Every platform component runs the current version it had at
  its task, and `make cluster-verify` passes the smoke and both e2e
  workflows on them, with both UI backends verifying Keycloak's
  certificate.
- **DW-5:** A cluster older than a day still answers through the gateway,
  or `make cluster-status` names the pods to recreate, as task 05 decides.
- **DW-6:** An image update in `osaan-dev` runs the e2e workflow through
  its TestTrigger, a failed run is reported, and its Playwright report
  opens.
- **DW-7:** One signed-in request shows in Jaeger as one OTLP trace across
  the UI backend and the service it called, and a subscription match's
  email shows in Mailpit.
- **DW-8:** `make verify` fails when the memory requests the applications
  declare exceed the cluster's budget, and a cluster after
  `make cluster-verify` stays within it.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-4/01-gitops-layout.md) | Charts, environment values and ArgoCD applications in their own places | needs-refinement |
| [02](iteration-4/02-image-versioning.md) | Immutable image tags that name the commit | needs-refinement |
| [03](iteration-4/03-bootstrap-only.md) | One owner per component: the setup script only bootstraps | needs-refinement |
| [04](iteration-4/04-secrets.md) | One secrets mechanism, applied by ArgoCD | needs-refinement |
| [05](iteration-4/05-istio.md) | Istio 1.32 and a mesh that survives a day | needs-refinement |
| [06](iteration-4/06-postgres-operator.md) | PostgreSQL operator | needs-refinement |
| [07](iteration-4/07-keycloak.md) | Keycloak 26.8, a realm that follows git, and real admin passwords | needs-refinement |
| [08](iteration-4/08-platform-operators.md) | ArgoCD, cert-manager and the other add-ons on current versions, and a trusted cluster CA | needs-refinement |
| [09](iteration-4/09-testkube.md) | Testkube 2.16, with triggers that fire and failures you can see | needs-refinement |
| [10](iteration-4/10-observability.md) | Mailpit, current observability charts and OTLP tracing | needs-refinement |
| [11](iteration-4/11-memory-budget.md) | A memory budget for the cluster | needs-refinement |

Task 01 comes first; tasks 03 and 04 land next, together or 04 first.
The upgrades (05–10) follow on that base, and task 11 runs last. Every
task that changes the platform takes its turn on the shared k3d cluster.
