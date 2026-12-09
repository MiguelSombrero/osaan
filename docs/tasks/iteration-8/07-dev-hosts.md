# Task 07: Dev's hosts named `<service>.dev.test`

- **Status:** needs-refinement
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-7

## Why

Checked on 2026-12-09: dev's ten gateway hosts are `.local` names. They
appear in many places:

- the gateway listeners and HTTPRoutes (`environments/osaan-dev/gateway/`);
- the certificate's SANs;
- the CoreDNS override, the realm's redirect URIs and the Keycloak
  hostname;
- the values, the Spring defaults (`osaan-defaults.yaml`) and the
  services' tests;
- the e2e configs, the READMEs and the Mac's `/etc/hosts`.

The ten hosts are `keycloak`, `osaan`, `osaan.admin`, `argocd`, `kiali`,
`grafana`, `jaeger`, `prometheus`, `rabbit` and `mail`.

`.local` is reserved for mDNS. `docs/common-failures.md` records that
macOS waits 5 s on each new connection to one of them. Staging needs hosts
of its own ([task 02](02-staging-environment.md)), and the PO chose one
`<service>.<env>` pattern for both environments.

## Scope

- **Dev's hosts.** Every dev host becomes `<service>.dev.test`:
  `osaan.dev.test`, `admin.dev.test`, `keycloak.dev.test`,
  `argocd.dev.test`, `kiali.dev.test`, `grafana.dev.test`,
  `jaeger.dev.test`, `prometheus.dev.test`, `rabbit.dev.test` and
  `mail.dev.test`.
- **No `.local` host is left.** Cluster DNS (`svc.cluster.local`) and
  `.env.local` files are not hosts and stay.
- **Docs.** The README's `/etc/hosts` block lists the new names.
  `docs/common-failures.md`'s mDNS row is removed if the wait is gone, or
  corrected if it is not.

## Constraints

- **Hosts are `<service>.<env>.test`.** Decided by the PO at refinement on
  2026-12-09. They first chose "osaan.staging (mail.staging etc.) and
  current osaan.local changes to osaan.dev (mail.dev)", then "osaan.dev.test"
  once told why bare `.dev` fails:
  - `.dev` is a public, HSTS-preloaded TLD, so browsers force HTTPS, which
    breaks the HTTP-only tool hosts;
  - anyone can register `osaan.dev`;
  - `.staging` is not reserved.

  `.test` is reserved (RFC 6761). Staging's hosts are `osaan.staging.test`,
  `admin.staging.test` and `mail.staging.test`. The shared Keycloak is
  `keycloak.dev.test`. Binds [task 02](02-staging-environment.md) and
  [task 03](03-promotion-rollback.md).
- **The issuer changes with Keycloak's host.** The tokens' issuer,
  `ISSUER_URI` and `KEYCLOAK_ISSUER` change together, so existing dev
  sessions end. Dev's data is disposable.
- **The PO updates the Mac's `/etc/hosts`.** The PR lists the lines.
- It runs before task 02.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test fails today and passes after: every host on the
      gateway, in the certificate, in the CoreDNS override, in the realm's
      redirect URIs and in the values' URLs is a `.test` name.
      `scripts/gateway-routes.test.mjs` already checks that the
      certificate covers the gateway's hosts.
      `node --test scripts/*.test.mjs`
- [ ] `make verify` passes, and `make cluster-verify` passes the smoke and
      both e2e workflows on the new hosts
- [ ] In a browser, `mikko` signs in on `osaan.dev.test` and
      `admin.dev.test`, and the tool hosts load
