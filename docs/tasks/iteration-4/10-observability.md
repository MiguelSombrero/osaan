# Task 10: Mailpit, current observability charts, an OpenTelemetry Collector and Loki

- **Status:** done
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-4, DW-7

## Why

Mail goes to Mailhog v1.0.1, unmaintained since 2020, in k3d and Compose.
At refinement the observability charts were behind: Prometheus 29.6.0
(latest 31.0.2), Grafana 10.5.15, Jaeger 4.7.0 (4.20.1) and Kiali 2.25.0
(2.35.1). Grafana's admin password is `admin` in plain values.

The services export traces with `spring-boot-starter-zipkin`, the admin
backend with `@opentelemetry/exporter-zipkin`, and the Istio proxies with
Zipkin, all to Jaeger's Zipkin endpoint; osaan-ui sends none. Moving the
services to OTLP was left to this task at iteration 1 refinement, so that
the exporter changes once, with the Collector decision. Logs are read pod
by pod; log aggregation is an old TODO
([iteration 0 task 06](../iteration-0/06-todos-and-docs.md)).

## Scope

- Mailhog → Mailpit in k3d and Compose, with the competence-matching
  service's mail settings, the mail gateway route and the Compose version
  check following.
- Prometheus, Grafana, Jaeger and Kiali charts to their current versions
  with the `upgrade-component` skill.
- An OpenTelemetry Collector receives OTLP from the services, both UI
  backends and the `osaan-dev` waypoint, and forwards traces to Jaeger
  and logs to Loki.
- osaan-ui exports traces through Next.js's instrumentation hook.
- Loki in single-binary mode with a short retention, fed with the pods'
  logs by the Collector, queried from Grafana.
- Grafana's admin password from a SOPS secret.

## Constraints

- **Collector, logs and osaan-ui traces:** an OpenTelemetry Collector,
  Loki, and tracing in osaan-ui (its new OpenTelemetry dependency
  approved). OTLP straight to Jaeger, VictoriaLogs and no aggregation
  were rejected. Decided by the PO at refinement.
- Runs after [task 05](05-istio.md), whose waypoint carries the mesh's
  tracing.
- Keeps within [task 11](11-memory-budget.md)'s budget: every new pod
  declares a memory request sized from use.

## Open questions

**None.**

## Acceptance criteria

- [x] `(cd microservices && ./mvnw -pl competence-matching-service -am test)`
      asserts the OTLP endpoint and the Mailpit host in each environment
- [x] `make verify COMPONENTS=scripts` checks that nothing exports to a
      Zipkin endpoint and that Compose runs k3d's Mailpit version
- [x] `make verify COMPONENTS=osaan-ui` tests that the instrumentation
      hook registers an OTLP exporter
- [x] After `make cluster-verify`, one signed-in request from each UI
      shows in Jaeger as one trace with spans from its backend and the
      service it called, and Loki returns that service's log lines for
      the same minute
- [x] A subscription match sends an email that Mailpit's API lists

## Findings

- Mailpit rejects a sender without a domain (`553`), which Mailhog took:
  the competence-matching service now sends from
  `competence-matching-service@osaan.local`, and its test asserts it.
- Kiali reaches Jaeger over gRPC on the port of `internal_url`
  (`grpc_port` is for Tempo only), but its Traces tab finds nothing: Kiali
  looks for `<app>.<namespace>` and the ambient waypoint's
  `<service>.<namespace>.svc.cluster.local`, while the apps' spans carry
  their plain `service.name`. Jaeger's own UI and Grafana show the traces.
