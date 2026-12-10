# Task 08: Agents read a request's trace in one command

- **Status:** needs-refinement
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-8

## Why

Agents debug failed requests (an e2e run, a cluster check) from the shell.
Jaeger, Loki and Prometheus all answer through the API server's service
proxy (`kubectl get --raw .../services/<svc>:<port>/proxy/...`), as
`scripts/testkube-api.mjs` already reaches Testkube, so no MCP server or
port-forward is needed. The PO chose a repository script over a
tracing MCP server on 2026-12-10 ("Yes, new task in iteration 8"): it
adds no dependency, costs no context in sessions that do not use it, and
works for every agent that shares the cluster.

What the raw APIs return is the problem. Measured on 2026-12-10:

- Jaeger 2 answers only on `/api/v3`; `/api/traces` returns 404. Five
  `employee-service` traces from `/api/v3/traces` were 298 KB of OTLP JSON
  (132 spans in 91 resource blocks), about 75k tokens.
- One app has three names: `employee-service` for its own spans in
  Jaeger, `employee-service.osaan-dev.svc.cluster.local` for the mesh's
  spans, and `employee-service-dep` as `service_name` in Loki.
- The logs already carry the trace ID: Spring services print
  `[<traceId>-<spanId>]` in each line, and the admin backend logs JSON
  with `traceId`. Nothing joins them to the trace.

## Scope

- **A trace by ID.** `make trace ID=<traceId>` prints one request as a
  tree: per span its app, operation, duration and status, errors marked.
  Below it, the log lines that contain the trace ID, from every app, in
  time order.
- **Recent traces of an app.** `make trace APP=<name>` lists the app's
  latest traces, one line each (trace ID, start, root operation, duration,
  span count, error or not), errors first.
- **Names.** The script takes and prints the names in `apps.json`, and
  maps them to Jaeger's and Loki's names. Every span's resource carries
  `k8s.deployment.name` and `k8s.namespace.name`, the same Deployment name
  Loki uses as `service_name`.
- **One namespace.** `NS=<namespace>` (default `osaan-dev`) keeps only
  that namespace's spans and logs, plus the ingress gateway's in
  `istio-system`.
- **Reach.** Only through `kubectl get --raw` on the cluster's context.
- **Agents find it.** `CLAUDE.md`'s Commands list names the target.

## Constraints

- **A script, not an MCP server.** Decided by the PO on 2026-12-10, as
  under Why.
- **Independent of the rest of iteration 8.** It can go in any wave.
- **Traces and their logs only.** Decided by the PO at refinement on
  2026-12-10 ("Traces + logs"). Rejected: Prometheus error rates and
  latency, which a one-line PromQL query through the same proxy already
  gives compactly; and trace IDs of failed e2e runs in `make test-report`,
  which needs the Playwright tests to capture them and grows the task into
  `e2e/`.
- **A namespace option now, accepted on dev.** Decided by the PO at
  refinement on 2026-12-10 ("Namespace option now"). Jaeger and Loki are
  shared, so once [task 02](02-staging-environment.md) runs
  `osaan-staging`, its spans carry the same app names as dev's. Rejected:
  dev only, which would mix staging's traces in on the day it runs.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test fails today and passes after. From a trimmed Jaeger
      `/api/v3` response recorded from `osaan-dev`, with app and mesh spans
      of three apps, the script builds the tree in parent order, marks the
      span in error, and names each span by its `apps.json` app. From a
      Loki response, it keeps only lines with the trace ID, in time order.
      `node --test scripts/*.test.mjs`
- [ ] On `osaan-dev`, after a signed-in request through the admin UI,
      `make trace ID=<its traceId>` prints spans of `osaan-admin-backend`
      and the service it called, and their log lines, in under 10 KB
- [ ] `make trace APP=employee-service` lists its latest traces, one line
      each
- [ ] The scripts test above also covers `NS`: from a response with spans
      in two app namespaces, only the chosen one's and `istio-system`'s are
      kept
- [ ] `make verify` passes
