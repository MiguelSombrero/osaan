# Task 13: The User UI verifies PostgreSQL's certificate

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** none

## Why

[Iteration 3 task 03](../iteration-3/03-authentication.md) made the User UI
store Better Auth's accounts and provider tokens in PostgreSQL. The
cluster's PostgreSQL accepts TLS only, and the User UI connects with
`POSTGRES_SSL=true` but does not check the server's certificate: the
operator's CA is not available to the pod. Provider tokens travel over a
connection that is encrypted but not authenticated. The PO asked to note
it for iteration 4 during iteration 3.

## Scope

- The User UI connects to PostgreSQL with certificate verification on,
  against the CA of the database operator from
  [task 06](06-postgres-operator.md), distributed as in
  [task 08](08-platform-operators.md).
- The setting that turns verification off is removed or defaults to on.

## Constraints

- Runs after tasks 06 and 08.

## Open questions

- Do the Spring services' JDBC connections verify the certificate too
  (`sslmode=verify-full`), or only the User UI?

## Acceptance criteria

- [ ] A Vitest test asserts the pool verifies the server certificate when
      TLS is on: `npm test` in `ui/osaan-ui`
- [ ] A connection to PostgreSQL with a certificate from another CA is
      refused: checked on the cluster
- [ ] `make cluster-verify COMPONENTS=osaan-ui` passes the User UI e2e
      workflow with verification on
