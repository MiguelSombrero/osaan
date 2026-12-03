# Task 08: ArgoCD, cert-manager and the other add-ons on current versions, and a trusted cluster CA

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-4

## Why

At refinement the cluster ran ArgoCD v3.3.8 (latest v3.6.4), cert-manager
v1.19.5 (v1.21.3) and the Valkey chart 0.9.4 (1.1.0). The RabbitMQ
cluster operator v2.23.3 was current.

Both UI backends reach `keycloak.local` with
`NODE_TLS_REJECT_UNAUTHORIZED=0`, which turns off certificate checks for
every outbound call. The services trust the cluster CA through a
truststore that `setup-cluster.sh` builds with `keytool`. The PO decided
at iteration 2 refinement that, with cert-manager, the cluster CA is
published to `osaan-dev` and both UI backends trust it through
`NODE_EXTRA_CA_CERTS`.

## Scope

- ArgoCD, cert-manager, the RabbitMQ operator and RabbitMQ itself, and the
  Valkey chart upgraded to their current versions with the
  `upgrade-component` skill, one commit each.
- trust-manager, installed from its official chart, publishes the cluster
  CA to `osaan-dev` with a `Bundle`: a PEM that both UI backends read
  through `NODE_EXTRA_CA_CERTS`, and the Java truststore the services
  read. `NODE_TLS_REJECT_UNAUTHORIZED` leaves the values and `keytool`
  leaves the setup.

## Constraints

- **Cluster CA:** trust-manager, not a fixed CA kept in SOPS. Decided by
  the PO at refinement. `NODE_EXTRA_CA_CERTS` for both UI backends was
  decided at [iteration 2 refinement](../iteration-2/01-admin-backend.md).
- Image Updater ([task 02](02-image-versioning.md)) and External Secrets
  ([task 06](06-postgres-operator.md)) are removed, not upgraded.
- Runs after [task 03](03-bootstrap-only.md) and
  [task 04](04-secrets.md).

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` fails when a chart's values set
      `NODE_TLS_REJECT_UNAUTHORIZED`, and checks that both UI backends
      mount the trust-manager bundle
- [ ] `make cluster-status` reports every application Synced and Healthy
      on the new versions
- [ ] `make cluster-verify COMPONENTS=osaan-ui,osaan-admin-backend,employee-service`
      passes the smoke and both e2e workflows, with both UI backends
      verifying Keycloak's certificate
