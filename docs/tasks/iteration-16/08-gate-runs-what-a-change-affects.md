# Task 08: The gate runs what a change affects

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-6

## Why

`make verify` and the `Verify` workflow choose what to run from lists of paths
in `scripts/verify.mjs`. Two entries are missing:

- **employee-service's API spec.** osaan-ui generates a client from it, but the
  comment beside the list says it does not, and `verify.test.mjs` expects that.
  A pull request that changes the spec can merge green with a stale client, and
  the next pull request to osaan-ui then fails.
- **`environments/osaan-dev/app-defaults/java-service.yaml`.** The services'
  configuration tests read it, but a change to it does not run them.

project-service also has no `ServiceConfigurationTest`, although the
[microservices README](../../../microservices/README.md) says that each service
has one.

## Scope

- A change to any spec osaan-ui generates from runs osaan-ui's checks.
- A change to the shared Java values runs the tests that read them.
- project-service has the configuration test the other services have.

## Constraints

- The specs are listed in `ui/osaan-ui/orval.config.ts`. The gate's list must
  not be able to fall behind it again: derive one from the other, or test that
  they agree.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test fails when a spec in osaan-ui's Orval configuration does not select
      osaan-ui, with `node --test scripts/verify.test.mjs`. It fails today for
      the employee spec.
- [ ] A test shows that the shared Java values select the services whose tests
      read them, with `node --test scripts/verify.test.mjs`. It fails today.
- [ ] project-service's configuration test passes, with `./mvnw test` in
      `microservices`.
- [ ] `make verify` is green.
