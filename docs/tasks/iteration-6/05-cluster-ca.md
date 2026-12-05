# Task 05: A cluster CA that outlives the cluster

- **Status:** done
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-6

## Why

The `ca-cert` Certificate in
`environments/osaan-dev/platform/certificate/selfsigned-issuer.yaml:8-19`
sets no `duration` and no `privateKey`. It therefore gets cert-manager's
defaults: 90 days, renewed at two thirds of its life, which is around day
60. Since cert-manager 1.18 the default `rotationPolicy` is `Always`, so the
renewed CA has a new key. `osaan-ca-bundle.yaml` publishes only
`ca-secret`'s current `tls.crt`.

The JVMs read their trust store and Node reads `NODE_EXTRA_CA_CERTS` once,
at startup, and no reloader exists. The leaf certificates
(`osaan-certificate`, `keycloak-cert`, `osaan-db-server-cert`) renew on
schedules of their own.

So about 60 days after `make setup-cluster`, the old and new CAs mix:

- running services reject a gateway certificate re-issued under the new CA,
  so JWKS fetches fail and every call answers 401;
- pods restarted after the rotation reject the database's certificate if it
  is still signed by the old CA, so `sslmode=verify-full` fails and they
  crash-loop.

`make cluster-status` checks only the Istio workload certificates, so it
reports nothing.

## Scope

- The cluster CA lives 10 years and keeps its private key when it is
  re-issued, so a re-issue never invalidates the certificates it signed.
- `make cluster-status` fails, naming the certificate, when any cert-manager
  `Certificate` is not Ready or expires within 30 days.

## Constraints

- Changing `ca-cert`'s `duration` or `rotationPolicy` does not make
  cert-manager re-issue it: the spec change shows only at the next renewal.
  On k3d a re-issue was triggered by hand (the `Issuing` condition, which
  `cmctl renew` sets). Because `rotationPolicy: Never` keeps the key and the
  subject, certificates signed by the old CA stay valid; this was checked on
  k3d, not only in theory. A cluster that already runs gets its 10-year CA
  at its next renewal, with the key kept, so nothing has to be done by hand.
- The certificate check reuses `cluster-status.mjs`'s injected `kubectl`
  runner, so its unit tests need no cluster.

## Open questions

**None.**

## Acceptance criteria

- [x] Unit tests of `cluster-status.mjs`: a Certificate with
      `Ready=False`, and one whose `notAfter` is 10 days away, each make it
      exit non-zero, naming the certificate. They fail today.
      `node --test scripts/cluster-status.test.mjs`
- [x] With ArgoCD pointed at the branch on k3d, `ca-cert` shows a 10-year
      `notAfter`, its public key is unchanged from before the sync, the
      pods keep serving, and `make cluster-status` passes
- [x] `make verify` passes: proved by CI's `verify` run on the PR
      (`verify-passed`). Locally the Renovate test fails only because this
      Mac's Node is 26.12.1 and Renovate needs ^26.13.1.
