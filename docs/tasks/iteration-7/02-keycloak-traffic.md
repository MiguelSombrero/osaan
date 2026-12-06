# Task 02: Keycloak traffic verified and off the public gateway

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-2

## Why

Review findings PL-17 and PL-19, checked on 2026-12-06:

- **Keycloak's database connection is not verified.** The `Keycloak` CR
  (`environments/osaan-dev/platform/keycloak/keycloak.yaml`) names
  `osaan-db-rw.osaan-dev.svc` with no JDBC SSL settings. pgjdbc then uses
  `sslmode=prefer`: encrypted when the server offers it, and never
  verified. The Osaan services already connect with `sslmode=verify-full`
  against the cluster CA (`app-defaults/java-service.yaml`).
- **Keycloak is outside the mesh.** The `keycloak` namespace has no
  `istio.io/dataplane-mode: ambient` label, so the gateway reaches
  Keycloak's port 8080 in plain HTTP. The CR also serves 8443 with
  `keycloak-cert`, which nothing uses: the HTTPRoute points at 8080.
- **In-cluster calls take the public path.** CoreDNS rewrites
  `keycloak.local` to the ingress gateway for every pod
  (`environments/osaan-dev/coredns/coredns-custom.yaml`). So the services'
  JWKS fetches and the BFFs' token, refresh and discovery calls leave
  through the ingress gateway and come back in, depending on a component
  that exists for browsers.

## Scope

- Keycloak's database connection uses `sslmode=verify-full` against the
  cluster CA, and fails to start against a server with an unknown
  certificate.
- The keycloak namespace is in the ambient mesh. The 8443 listener and
  `keycloak-cert` are removed.
- Back-channel calls to Keycloak (JWKS, token, refresh, discovery) go to
  `osaan-keycloak-service.keycloak.svc`, from the four services and both
  BFFs. Tokens keep the issuer `https://keycloak.local/realms/osaan`,
  which browsers see.
- Browser redirects, and the Testkube runners that follow them, keep using
  `keycloak.local` through the gateway, so the CoreDNS rewrite stays.

## Constraints

- Read the Keycloak operator's docs for the running version for the
  database options (`db-url-properties` or the CR's `db` fields) and the
  back-channel hostname options (`hostname-backchannel-dynamic`). Never
  rely on memory.
- **Keycloak in the ambient mesh.** Decided by the PO at refinement on
  2026-12-06 ("Into the ambient mesh"): the keycloak namespace gets
  `istio.io/dataplane-mode: ambient` like `osaan-dev`, and ztunnel carries
  the gateway's and the database's traffic with mTLS. Keycloak keeps plain
  8080. The 8443 listener and `keycloak-cert` are removed.
- **Services and both BFFs go in-cluster.** Decided by the PO at refinement
  on 2026-12-06 ("Services and both BFFs"): the four services' JWKS calls,
  and the BFFs' token, refresh and discovery calls. A BFF whose OIDC library
  cannot do it without changing the token issuer keeps the gateway for that
  call, and the PR says why.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test asserts that Keycloak's database URL carries
      `sslmode=verify-full` and the CA, and that every Osaan app's issuer
      host and back-channel host agree with the realm and the Keycloak
      Service. It fails today. `node --test scripts/*.test.mjs`
- [ ] On k3d, Keycloak's database session shows `ssl = t` in
      `pg_stat_ssl`, and the ingress gateway's access log shows no JWKS or
      token request from an Osaan pod during an e2e run
- [ ] `make verify` passes, and `make cluster-verify` passes the smoke and
      both e2e workflows
