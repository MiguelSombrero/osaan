# Task 13: Every PostgreSQL client verifies the server's certificate

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** none

## Why

[Iteration 3 task 03](../iteration-3/03-authentication.md) made the User UI
store Better Auth's accounts and provider tokens in PostgreSQL. The
cluster's PostgreSQL accepts TLS only, and the User UI connects with
`POSTGRES_SSL=true` but does not check the server's certificate: the
operator's CA is not available to the pod. Provider tokens travel over a
connection that is encrypted but not authenticated. The services' JDBC
URLs set no `sslmode`, so pgjdbc's default, `prefer`, encrypts without
verifying there too. The PO asked to note
it for iteration 4 during iteration 3.

## Scope

- PostgreSQL's server certificate is issued by cert-manager from the
  cluster CA and carries the names the services and the User UI connect
  to, so the bundle that [task 08](08-platform-operators.md) publishes
  already covers it.
- The User UI connects with certificate verification on, trusting the
  bundle through `NODE_EXTRA_CA_CERTS`. The `POSTGRES_SSL` setting no
  longer turns verification off.
- Every Spring service connects with `sslmode=verify-full` and the
  truststore from task 08.

## Constraints

- **One CA:** CloudNativePG uses certificates issued by cert-manager from
  the cluster CA (`serverTLSSecret` and `serverCASecret`), not its own
  self-generated CA. Decided by the PO at refinement. This adds a
  certificate requirement to [task 06](06-postgres-operator.md), which says
  nothing about TLS; task 06 sets up the operator and this task issues and
  verifies the certificate, so neither is implemented twice.
- **Every connection:** the User UI and all Spring services verify.
  Decided by the PO at refinement.
- Runs after tasks 06 and 08. Compose's PostgreSQL has no TLS, so local
  development keeps connecting without it.

## Open questions

**None.**

## Acceptance criteria

- [ ] A Vitest test asserts the pool verifies the server certificate when
      TLS is on: `npm test` in `ui/osaan-ui`
- [ ] A test fails when a service's JDBC URL does not use
      `sslmode=verify-full` in the cluster values: `make verify COMPONENTS=scripts`
- [ ] A connection to PostgreSQL with a certificate from another CA is
      refused, from the User UI and from a service: checked on the cluster
- [ ] `make cluster-verify COMPONENTS=osaan-ui,employee-service` passes the
      smoke and e2e workflows with verification on
