# Task 17: One hardened app chart that restarts pods on configuration change

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-6

## Why

**Two near-identical charts.** `charts/osaan-microservice` and
`charts/osaan-ui` share the same Deployment, Service, ConfigMap,
DestinationRule, helpers, trust bundle, postgres and redis env, probes and
`Recreate` logic. They differ only in a few optional blocks, and
osaan-admin-backend already runs on the "ui" chart. The values repeat
`TRACING_ENDPOINT`, `ISSUER_URI`, `POSTGRES_URL_PARAMS` and the three-line
`JAVA_TOOL_OPTIONS` in four files, and `REDIS_*` and `NODE_EXTRA_CA_CERTS`
in two. Every fix below would have to be made twice.

**No container hardening by default.**
- `charts/osaan-microservice/values.yaml:15-18` sets only a pod
  `securityContext`, and `charts/osaan-ui/values.yaml` has empty defaults.
  The hardening lives in the environment's values files.
- None of the seven Osaan Deployments sets `seccompProfile: RuntimeDefault`
  or `readOnlyRootFilesystem`. The four services also lack
  `allowPrivilegeEscalation: false` and `capabilities.drop: [ALL]`.
- `environments/osaan-dev/bootstrap/namespaces.yaml` enforces no Pod
  Security level, so a new values file that forgets the hardening is
  accepted.

**Configuration changes need a manual restart.** The charts have no
checksum annotation. A changed ConfigMap or Secret does not restart a pod,
and `docs/common-failures.md` and the root README record the manual
`rollout restart` workaround. ArgoCD shows Synced while the pods keep the
old values, and a later unrelated image bump applies them by surprise.

**Leftovers.**
- Templates set `metadata.namespace: {{ .Values.namespace }}`, defaulting
  to `osaan-dev`, in charts that should be environment-neutral
  ([architecture](../../architecture.md), Key decisions).
- The `ISTIO_MUTUAL` DestinationRules (`networking.istio.io/v1beta1`) date
  from sidecar mode, carry no other policy, and are enabled for some apps
  only.

## Scope

- **One chart.** All seven Osaan workloads deploy from one app chart with
  optional blocks. Shared Java-service values live once at environment
  level, listed before each app's own file.
- **Hardened by default.** The chart's defaults are:
  - `seccompProfile: RuntimeDefault`;
  - `allowPrivilegeEscalation: false`;
  - `capabilities.drop: [ALL]`;
  - `readOnlyRootFilesystem: true`, with an `emptyDir` for each path an
    app writes (`/tmp`, Next.js's cache).
- **Restart on change.** A change to a pod's ConfigMap or Secret restarts
  it. `docs/common-failures.md`'s row and the README's note about manual
  restarts are removed.
- Resources take their namespace from the release.
- The DestinationRules are removed.
- The `osaan-dev` namespace enforces the `restricted` Pod Security level.

## Constraints

- **Pod Security level.** Label `osaan-dev` `enforce: restricted` only if a
  server-side dry run of the label reports no violation. That includes the
  CloudNativePG and RabbitMQ pods in the namespace. Otherwise label it
  `warn: restricted`, list the violators in the PR, and leave enforcing to
  a task of its own.
- Secrets come from the separate `secrets` Application. Their restart uses a
  checksum the chart can compute (a hash value or annotation), or Stakater
  Reloader only after asking the PO, since it would be a new platform
  component.
- Follows [task 12](12-in-cluster-surfaces.md), which removes the
  management port from the Services.
- `render-chart.mjs`, `cluster-verify.mjs` and the ApplicationSets point at
  the one chart. `trust-bundle.test.mjs` then renders each app with the
  chart it really uses.

## Open questions

**None.**

## Acceptance criteria

- [ ] A chart rendering test: every Osaan workload, rendered with its real
      values, has the hardened `securityContext`; changing a ConfigMap
      value changes the pod template's checksum. The first fails today for
      the services. `node --test scripts/*.test.mjs`
- [ ] A test that every app in both ApplicationSets renders from the one
      chart without error. `node --test scripts/*.test.mjs`
- [ ] On k3d, a changed `configMap.data` value synced by ArgoCD restarts the
      pod with no manual step, and `make cluster-verify` passes the smoke
      and both e2e workflows with read-only root filesystems
- [ ] `make verify` passes
