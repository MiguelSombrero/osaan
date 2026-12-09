# Task 16: The admin backend's metrics on a maintained client

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-9

## Why

The admin backend serves `/metrics` with `prom-client`, which the registry
marks as deprecated: "prom-client has been replaced by
@prometheus-io/client". 15.1.3 is its latest version. Renovate's
[Dependency Dashboard](https://github.com/MiguelSombrero/osaan/issues/92)
reported it on 2026-12-07 with no replacement PR, so nothing moves the
dependency unless a task does.

The replacement is the same project under the Prometheus organization
(`prometheus/client_js`). Its latest version on 2026-12-07 is 0.16.1, and
it supports Node 26.

## Scope

- The admin backend serves `/metrics` with `@prometheus-io/client` instead
  of `prom-client`, with the default process metrics it serves today.
- A metric that changes its name or disappears is named in the PR.

## Constraints

- Swept at refinement on 2026-12-09 with nothing left open. Version from
  the registry that day: `@prometheus-io/client` 0.16.1 (engines Node
  `^22 || ^24 || >=26`). It keeps `collectDefaultMetrics` and the default
  `register`, and its registry still answers `text/plain; version=0.0.4`, so
  the `/metrics` test runs unchanged before and after.

## Open questions

**None.**

## Acceptance criteria

- [ ] The `/metrics` test passes before and after the swap:
      `(cd ui/osaan-admin-ui/backend && npm test)`
- [ ] The metric names `/metrics` serves before and after are compared, and
      every difference is in the PR
- [ ] `make cluster-verify COMPONENTS=osaan-admin-backend` passes, and the
      cluster's Prometheus returns the admin backend's process metrics
