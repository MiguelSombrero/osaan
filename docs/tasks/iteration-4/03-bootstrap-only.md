# Task 03: One owner per component: the setup script only bootstraps

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-2

## Why

`setup-cluster.sh` is 410 lines and installs most of the platform itself.
Istio has two owners: the script installs `istio-base`, `istiod` and the
ingress gateway with Helm, and ArgoCD manages the same three releases, so
their memory requests are written twice. The script also installs
cert-manager, the Keycloak operator, PGO, the RabbitMQ operator, ArgoCD,
Image Updater, External Secrets and Testkube with `kubectl apply` or
`helm`, then patches memory requests onto them with `kubectl set
resources`. Testkube is installed twice to get past a CRD race. It writes
a CoreDNS override, builds a Java truststore with `keytool`, and hashes
the ArgoCD admin password in a throwaway `httpd` container. Nothing
reconciles these components after setup: an upgrade means editing a pin
in the script and running it again on a cluster that already has them.
k3s itself is whatever k3d 5.9.0 defaults to.

[Iteration 1 task 14](../iteration-1/14-operators-without-olm.md) removed
OLM and left the final way of installing operators to this task, as the
PO asked at iteration 1 refinement.

## Scope

- `setup-cluster.sh` creates the k3d cluster on a pinned k3s image,
  installs ArgoCD with its Helm chart, provides the age key and applies
  the root application. Nothing else. ArgoCD then manages itself through
  an Application of its own chart.
- Every other component moves under exactly one ArgoCD Application in
  the `platform` project, at the version it runs today, ordered with sync
  waves, with its version and memory requests declared in that
  Application: Istio, cert-manager, the Keycloak, PostgreSQL and RabbitMQ
  operators, External Secrets, Image Updater (until
  [task 02](02-image-versioning.md) removes it), Testkube and the CoreDNS
  override.
- Host prerequisites the script no longer needs (`helm` beyond the
  bootstrap, `keytool`, the `httpd` image) are dropped from it and from
  the READMEs.

## Constraints

- **All components move here (binds tasks 05–10):** every component moves
  under ArgoCD in this task at its current version, so each upgrade task
  then changes one version in one Application. The iteration goal is
  worded to match. Decided by the PO at refinement.
- **Installer:** each component from its official Helm chart, pinned.
  The Keycloak and RabbitMQ operators, which publish no official chart,
  come from their release manifests through a Kustomize remote resource
  pinned to the release tag. OLM v1 and vendored manifests were rejected.
  Decided by the PO at refinement.
- Builds on [task 01](01-gitops-layout.md)'s layout and lands with or
  after [task 04](04-secrets.md), which gives the bootstrap its secrets.
- **Verifying a setup change** follows
  [iteration 1 task 14](../iteration-1/14-operators-without-olm.md): a
  fresh cluster, made only after checking that no other session is using
  the shared one and asking the PO.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` fails when `setup-cluster.sh`
      installs anything other than the cluster, ArgoCD, the age key and
      the root application, or when two Applications declare the same
      chart or release
- [ ] On a fresh cluster, `make setup-cluster` followed by
      `make cluster-status` reports every application Synced and Healthy
      without another manual step
- [ ] `make cluster-verify` passes the smoke and both e2e workflows on that
      fresh cluster
