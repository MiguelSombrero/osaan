# Task 14: Pod Security `restricted` enforced on `osaan-dev`

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-8

## Why

A finding of iteration 6 task 17, not a review finding. Task 17 labelled
`osaan-dev` `pod-security.kubernetes.io/warn: restricted` instead of
`enforce`, because its server-side dry run found two pods without a
`seccompProfile`:

- `mailpit` (`environments/osaan-dev/platform/mail-server/mailpit.yaml`),
  whose container `securityContext` is otherwise hardened;
- the Istio ambient `waypoint`, a Deployment that istiod generates from
  the Gateway in `environments/osaan-dev/platform/istio/waypoint.yaml`.

The seven Osaan apps, `osaan-db-1`, `rabbitmq-server-0` and `valkey`
pass. As long as the label only warns, a new manifest that drops the
hardening is admitted.

## Scope

- Mailpit and the waypoint run with `seccompProfile: RuntimeDefault`.
- `osaan-dev` is labelled `enforce: restricted`, with `warn` and `audit`
  at the same level.
- A server-side dry run of the label reports no violation.

## Constraints

- The waypoint's pod settings are set the way Istio 1.32 documents for
  generated Gateway deployments: the Gateway's
  `infrastructure.parametersRef` to a ConfigMap with a deployment overlay.
  Read the docs for the pinned version. If Istio cannot set it, stop and
  re-refine; do not exempt the namespace.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test renders every pod spec the repository declares for
      `osaan-dev` (the app chart, Mailpit, the waypoint's overlay) and
      checks each against the `restricted` rules. It fails today on Mailpit.
      `node --test scripts/*.test.mjs`
- [ ] On k3d, `kubectl label --dry-run=server --overwrite ns osaan-dev
      pod-security.kubernetes.io/enforce=restricted` prints no warning, and
      after the sync every pod in `osaan-dev` is Running
- [ ] `make verify` passes, and `make cluster-verify` passes the smoke and
      both e2e workflows
