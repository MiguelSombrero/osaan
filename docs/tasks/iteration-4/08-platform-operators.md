# Task 08: ArgoCD, cert-manager and the other add-ons on current versions, and a trusted cluster CA

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-4

## Why

At refinement the cluster ran ArgoCD v3.3.8 (latest v3.6.4), cert-manager
v1.19.5 (v1.21.3), Image Updater v1.2.0 (v1.5.1), External Secrets chart
2.4.0 (2.15.0) and the Valkey chart 0.9.4 (1.1.0). The RabbitMQ cluster
operator v2.23.3 was current.

Both UI backends reach `keycloak.local` with
`NODE_TLS_REJECT_UNAUTHORIZED=0`, which turns off certificate checks for
every outbound call. The services trust the cluster CA through a
truststore that `setup-cluster.sh` builds with `keytool`. The PO decided
at iteration 2 refinement that, with cert-manager, the cluster CA is
published to `osaan-dev` and both UI backends trust it through
`NODE_EXTRA_CA_CERTS`.

## Scope

- Each component kept by tasks 02–04 upgraded to its current version with
  the `upgrade-component` skill, one commit each: ArgoCD, cert-manager,
  Image Updater, External Secrets, the RabbitMQ operator and RabbitMQ
  itself, and the Valkey chart. A component removed by an earlier task is
  not upgraded.
- The cluster CA is published to `osaan-dev` the way decided at
  refinement. Both UI backends trust it through `NODE_EXTRA_CA_CERTS`, and
  `NODE_TLS_REJECT_UNAUTHORIZED` leaves their values. The services' Java
  truststore comes from the same source.

## Constraints

- Runs after [task 03](03-bootstrap-only.md) and
  [task 04](04-secrets.md).
- `NODE_EXTRA_CA_CERTS` for both UI backends was decided at
  [iteration 2 refinement](../iteration-2/01-admin-backend.md).

## Open questions

- Publish the CA with cert-manager's trust-manager (a `Bundle`, which can
  also write the Java truststore), or with the secrets mechanism?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` fails when a chart's values set
      `NODE_TLS_REJECT_UNAUTHORIZED`
- [ ] `make cluster-status` reports every application Synced and Healthy
      on the new versions
- [ ] `make cluster-verify COMPONENTS=osaan-ui,osaan-admin-backend,employee-service`
      passes the smoke and both e2e workflows, with both UI backends
      verifying Keycloak's certificate
