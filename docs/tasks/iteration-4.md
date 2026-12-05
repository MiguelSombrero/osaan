# Iteration 4 — Platform

Goal: the k3d platform and GitOps setup follow current practice and run
current versions. ArgoCD owns every component, and each upgrade changes
one version in one Application, verified with `make cluster-verify`.

## Done when

- **DW-1:** Reusable charts hold no environment values, every ArgoCD
  resource lives in one directory, no application uses the `default`
  AppProject, and `make verify` fails when any of that is broken.
- **DW-2:** On a fresh cluster, `make setup-cluster` only creates the
  cluster, installs ArgoCD and provides the age key; ArgoCD installs
  everything else, one Application per component, with every secret from
  one mechanism; `make cluster-status` then reports every application
  Synced and Healthy.
- **DW-3:** `kubectl` shows each Osaan deployment running the immutable
  commit tag that the `osaan-dev-images` branch records, and `make verify`
  fails on a `latest` tag. Repeated `make cluster-verify` runs leave no
  images behind in the k3d node.
- **DW-4:** Every platform component runs the current version it had at
  its task, and `make cluster-verify` passes the smoke and both e2e
  workflows on them, with both UI backends verifying Keycloak's
  certificate.
- **DW-5:** Workload certificates in the ambient mesh outlive a day, and
  `make cluster-status` names any workload whose certificate has expired.
- **DW-6:** An image update in `osaan-dev` runs the e2e workflow through
  its TestTrigger, `make cluster-status` reports a failed run, and
  `make test-report` opens its Playwright report.
- **DW-7:** A signed-in request from each UI shows in Jaeger as one OTLP
  trace, through the OpenTelemetry Collector, across its backend and the
  service it called; Loki holds that service's logs; and a subscription
  match's email shows in Mailpit.
- **DW-8:** `make verify` fails when the memory requests the applications
  declare exceed the cluster's budget, and a cluster after
  `make cluster-verify` stays within it.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-4/01-gitops-layout.md) | Charts, environment values and ArgoCD applications in their own places | done |
| [02](iteration-4/02-image-versioning.md) | Immutable image tags that name the commit | done |
| [03](iteration-4/03-bootstrap-only.md) | One owner per component: the setup script only bootstraps | done |
| [04](iteration-4/04-secrets.md) | One secrets mechanism, applied by ArgoCD | done |
| [05](iteration-4/05-istio.md) | Istio 1.32 in ambient mode, and a mesh that survives a day | done |
| [06](iteration-4/06-postgres-operator.md) | CloudNativePG and PostgreSQL 18 | done |
| [07](iteration-4/07-keycloak.md) | Keycloak 26.8, a realm that follows git, and real admin passwords | done |
| [08](iteration-4/08-platform-operators.md) | ArgoCD, cert-manager and the other add-ons on current versions, and a trusted cluster CA | done |
| [09](iteration-4/09-testkube.md) | Testkube 2.16, with triggers that fire and failures you can see | done |
| [10](iteration-4/10-observability.md) | Mailpit, current observability charts, an OpenTelemetry Collector and Loki | done |
| [11](iteration-4/11-memory-budget.md) | A memory budget for the cluster | done |
| [12](iteration-4/12-client-address-rate-limit.md) | The real client address behind the ingress, and Better Auth's rate limit back on | done |
| [13](iteration-4/13-postgres-tls-verification.md) | Every PostgreSQL client verifies the server's certificate | done |
| [14](iteration-4/14-seeded-user-ids.md) | Seeded users keep their Keycloak ids on a fresh cluster | done |

Task 01 comes first. Task 04 lands with or before task 03, and task 02
needs only task 01. The upgrades (05–10) follow on that base: 06 before
07, and 05 before 10. Task 12 follows 05, and task 13 follows 06 and 08.
Task 11 runs last. Task 14 was found when the
iteration's close ran DW-2 on a fresh cluster, and the iteration closes after it. Every task that changes the
platform takes its turn on the shared k3d cluster.

## Closing notes

The `Done when` criteria were run on `dev` (`4d76198`) on 2026-12-04, after
task 13 and the memory budget. DW-1, DW-3, DW-4 and DW-8 passed with the
checks broken on purpose: a `values-dev.yaml` in a chart, an Application
under `environments/`, `project: default`, `tag: latest` and a 2000 Mi
request each made `make verify` fail. DW-5, DW-6 and DW-7 passed on the
cluster: mesh certificates valid for 7 days, a Testkube run with no
`cluster-verify` label, and one Jaeger trace per UI across its backend and
the services it called. DW-2 and DW-4 found a bug on a freshly created
cluster, where `make cluster-verify` failed three osaan-ui tests because
keycloak-config-cli gave the seeded users random ids. The PO added
[task 14](iteration-4/14-seeded-user-ids.md), which fixed it, and the
iteration stayed open until it was done. On 2026-12-05 the PO asked for the
iteration to be marked done on that evidence.

These findings were decided at the first close attempt:

- Kiali's Traces tab finds no traces, because the spans carry `service.name`
  and Kiali looks for `app.namespace`. The PO first sent it to iteration 5,
  which had no room for it; it is now a task in
  [iteration 7](iteration-7.md).
- Keycloak's own database connection still uses pgjdbc's `prefer`. It is
  part of the Keycloak task in [iteration 7](iteration-7.md).
- Task 13's `hostnossl all all all reject` rule in `pg_hba` goes beyond its
  task file. The PO decided to keep it.
- The e2e run that failed while PR #81's rollout restarted the pods was
  dropped: the trigger reran green and `cluster-status` reported the
  failure as designed.
