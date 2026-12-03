# Task 10: Mailpit, current observability charts and OTLP tracing

- **Status:** needs-refinement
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
  service's mail settings, the mail gateway and the Compose version check
  following.
- Prometheus, Grafana, Jaeger and Kiali charts to their current versions
  with the `upgrade-component` skill.
- The services, the admin backend and the Istio proxies export traces with
  OTLP, through an OpenTelemetry Collector if one is chosen.
- Log aggregation as decided at refinement.
- Grafana's admin password from [task 04](04-secrets.md)'s mechanism.

## Constraints

- Runs after [task 05](05-istio.md), whose data plane decides where the
  proxies' tracing is configured.
- Keeps within [task 11](11-memory-budget.md)'s budget: every new pod
  declares a memory request sized from use.

## Open questions

- An OpenTelemetry Collector between the apps and Jaeger, or OTLP straight
  to Jaeger?
- Log aggregation: Loki, VictoriaLogs, or none?
- Does osaan-ui start sending traces here?

## Acceptance criteria

- [ ] `(cd microservices && ./mvnw -pl competence-matching-service -am test)`
      asserts the OTLP endpoint and the Mailpit host in each environment
- [ ] `make verify COMPONENTS=scripts` checks that nothing exports to a
      Zipkin endpoint and that Compose runs k3d's Mailpit version
- [ ] After `make cluster-verify`, one signed-in admin request shows in
      Jaeger as one trace with spans from the admin backend and the
      service it called
- [ ] A subscription match sends an email that Mailpit's API lists
