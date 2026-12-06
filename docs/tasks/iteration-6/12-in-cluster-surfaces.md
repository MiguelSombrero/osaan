# Task 12: Actuator, employee creation and token audience locked down

- **Status:** in-progress
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-1

## Why

**Actuator is wide open.**
- `osaan-core/src/main/resources/osaan-defaults.yaml:34-37` exposes every
  actuator endpoint (`include: "*"`, `show-details: ALWAYS`), and every
  `SecurityConfig` lets `/actuator/**` through with no token.
- `charts/osaan-microservice/templates/service.yaml:20-23` publishes the
  management port 4004 on each Service, the mesh is PERMISSIVE, and no
  NetworkPolicy or AuthorizationPolicy exists.
- So any pod in the cluster, a Testkube pod or a compromised dependency, can:
  - fetch `/actuator/heapdump`, which holds the PostgreSQL, RabbitMQ and
    Valkey passwords and users' JWTs;
  - raise log levels through `/actuator/loggers`;
  - clear caches.
- Kubelet probes and Prometheus's annotation scrape reach the pod IP
  directly, so they do not need the Service port.

**employee-service trusts the request body.** It stores whatever
`keycloakId`, name and email `POST /v1/employees` sends, for any USER token
(`employee-service/…/EmployeeController.java:44-56`). A token holder
inside the cluster can create a row claiming another user's `keycloakId`
before that user's first save. That user's competences then attach to the
planted row, and their notification emails carry the planted name and
email.

**Any realm token works.** The services validate only the token's issuer
(`osaan-defaults.yaml:51-56`), so they accept an access token that the
`osaan` realm issued to any client.

## Scope

- Actuator exposes only `health` and `prometheus`, and only those are
  reachable without a token. The Services no longer publish the management
  port. Probes and Prometheus scraping keep working.
- employee-service takes the new employee's `keycloakId`, name and email
  from the caller's token, never from the body. Its OpenAPI export and its
  caller in competence-profile-service follow.
- Every service accepts only tokens whose audience includes the services. The
  realm gives both UI clients' tokens that audience, in the k3d realm and the
  Compose realm alike.

## Constraints

- No NetworkPolicy or Istio AuthorizationPolicy in this task. Closing the
  two holes in the services removes what those policies would protect, and
  ambient mode's interplay with NetworkPolicies is a task of its own if
  ever wanted.
- This task follows task [08](08-manager-roles.md) and changes the shared
  security configuration once, in osaan-core.
- The realm changes go through keycloak-config-cli, so no manual Keycloak
  step is needed. `keycloak-realm.test.mjs` keeps the two realm files in
  agreement.

## Open questions

**None.**

## Acceptance criteria

- [x] `(cd microservices && ./mvnw verify)`: Each service's
      public-endpoint IT asserts that `/actuator/health` and
      `/actuator/prometheus` answer without a token, and that
      `/actuator/heapdump` and `/actuator/env` are not exposed. It fails
      today
- [x] An employee-service test: a POST whose body names another
      `keycloakId` creates the caller's own row. A security test: a token
      without the services' audience gets 401. They fail today. Same command
- [x] A chart rendering test asserts that no Osaan Service publishes the
      management port. `node --test scripts/*.test.mjs`
- [ ] `make cluster-verify` passes the smoke and both e2e workflows, and
      Prometheus still shows the services' targets as up
