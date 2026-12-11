# Task 03: Blue-green for the UIs

- **Status:** needs-refinement
- **Iteration:** [9](../iteration-9.md)
- **Covers:** DW-3

## Why

When staging is promoted, each UI pod is replaced in place, and no test
sees the new version before users do. Checked on 2026-12-11:

- Staging's routes (`environments/osaan-staging/routes/`) send
  `osaan.staging.test` to the `osaan-ui` Service, and
  `admin.staging.test` to `osaan-admin-backend` for `/api/` and
  `/callback` and to `osaan-admin-ui` for the rest.
- The UIs know their own host. osaan-ui's `BETTER_AUTH_URL` and
  `NEXT_PUBLIC_APP_URL`, and the admin backend's `BASE_URL` and redirect
  URLs, are `https://<host>.staging.test`, and the `osaan-staging`
  realm's clients allow redirects to those two hosts only. A sign-in that
  starts on another host returns to the configured one, which an old
  version serves until the switch.
- The e2e suites take their host from `BASE_URL` and `ADMIN_BASE_URL` and
  run in-cluster as Testkube workflows. They run only against dev today,
  and `osaan-ui-e2e` requests 1280 Mi.
- The admin e2e suite creates skills and deletes them again.

## Scope

- **A preview.** During a promotion, each UI's new version (osaan-ui,
  osaan-admin-ui and osaan-admin-backend) is reachable on staging's own
  hosts with a preview header, and requests without it keep the old
  version.
- **E2e before the switch.** `osaan-ui-e2e` and `osaan-admin-ui-e2e` run
  against the previews, signed in through the `osaan-staging` realm, and
  leave staging's data as they found it.
- **The switch.** Each UI's traffic moves to its new version on its own
  once its suite passes: `osaan-ui-e2e` for osaan-ui, and
  `osaan-admin-ui-e2e` for both admin Rollouts. When a suite fails, the
  old version keeps serving and the preview is scaled down.
- **The admin UI moves as one.** Its frontend and backend previews are
  tested together, through the header on `admin.staging.test`, and
  neither switches without the other.

## Constraints

- **No weighted canary for the UIs** (PO, 2026-12-06,
  [iteration 9](../iteration-9.md#decided-before-refinement)): a page
  from the new version can ask the old one for asset chunks it doesn't
  have.
- **The preview is a header on the same hosts.** Decided by the PO at
  refinement on 2026-12-11 ("Header on same hosts"). Staging's routes
  send a request that carries the preview header to the preview Services,
  and the e2e suites set it on every request, so sign-in, cookies and the
  realm's redirects work unchanged. Seeing a preview in a browser needs
  an extension that sets the header. Rejected: preview hosts, which need
  a listener, certificate names, CoreDNS entries, `/etc/hosts` lines,
  realm redirects and both UIs' auth to follow the request's host.
- **The switch is automatic** ([task 01](01-argo-rollouts.md)): decided
  by the PO at refinement on 2026-12-11 ("Automatic, no tool"). Nothing
  waits for a person.
- **The routes come after the chart's release.** Staging's routes are
  read from `dev`, and the chart at the version tag. A route to a
  preview Service that does not exist yet is Degraded, so the header
  rules merge only once a release with [task 02](02-chart-strategy.md)'s
  chart is on staging.
- The Rollouts start the e2e suites as decided in
  [task 02](02-chart-strategy.md).
- **The UIs roll together** ([task 05](05-one-app-at-a-time.md)): their
  three second versions request 232 Mi in all.
- Staging's data is seeded once and kept
  ([iteration 8 task 02](../iteration-8/02-staging-environment.md)).
- Builds on [task 02](02-chart-strategy.md), which renders the `Rollout`
  and its preview Service.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test fails today and passes after: staging's routes send
      a preview request to each UI's preview Service and every other
      request to its active Service, for both UI hosts.
      `node --test scripts/*.test.mjs`
- [ ] On k3d, promoting staging to a release with a visible UI change
      serves the new version on the preview while the active hosts serve
      the old one; both e2e suites pass against the preview, and then the
      active hosts serve the new version
- [ ] On k3d, a UI image that fails an e2e test (built locally on a
      throwaway branch) is never switched to, and the active hosts keep
      serving the old version
- [ ] `make verify` passes
