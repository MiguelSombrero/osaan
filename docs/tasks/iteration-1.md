# Iteration 1 — Backend

Goal: the microservices build as one Maven project on current Spring, run
from smaller images, every service is tested to skill-catalog-service's
level, and the k3d cluster has room for two tasks in progress at once.

## Done when

- **DW-1:** From a clean clone with no GitHub Packages credentials, one
  Maven Wrapper command builds `osaan-core` and the four services and runs
  every unit and integration test, `*IT` classes included.
- **DW-2:** Every service runs Spring Boot 4.2 and Spring Cloud 2026.0, and
  `make verify` and `make cluster-verify` pass on them.
- **DW-3:** Service images start from a JRE base, run as a non-root user and
  are smaller than today's 551 MB.
- **DW-4:** employee-service, competence-profile-service and
  competence-matching-service have domain, service, controller and
  repository tests on the skill-catalog-service pattern, and the
  `SkillCreatedEvent` flow is tested against a real RabbitMQ.
- **DW-5:** Each service is configured one way per environment, with no
  setting repeated across profile files.
- **DW-6:** Each service's OpenAPI spec is committed, `make verify` fails
  when it no longer matches the code, and the admin UI generates its client
  from it.
- **DW-7:** Synced and idle, the k3d cluster's containers use at most
  10 GiB in `docker stats` (10.3 GiB on 2026-11-29), and a
  `make cluster-verify` of every app passes while `make verify` runs
  alongside, with no container OOM-killed. The limit was 7.5 GiB until the
  PO revised it after the iteration measured 9.2–9.4 GiB.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-1/01-one-maven-build.md) | One Maven build for the microservices | done |
| [02](iteration-1/02-spring-upgrade.md) | Spring Boot 4.2, Spring Cloud 2026.0 and the Java dependencies | done |
| [03](iteration-1/03-container-images.md) | Smaller, non-root service images | done |
| [04](iteration-1/04-employee-service-tests.md) | employee-service tests to the skill-catalog-service pattern | done |
| [05](iteration-1/05-competence-services-tests.md) | competence-profile and competence-matching tests, event flow included | done |
| [06](iteration-1/06-service-configuration.md) | One way to configure each service | done |
| [07](iteration-1/07-openapi-export.md) | Services export their OpenAPI spec | done |
| [08](iteration-1/08-competence-profile-hexagonal.md) | competence-profile-service to the hexagonal layout | done |
| [09](iteration-1/09-local-auth-disabled.md) | A local run works, signed in or not | done |
| [10](iteration-1/10-skill-cache-hits.md) | The skill cache hits in Redis | done |
| [11](iteration-1/11-slow-start-probes.md) | A slow start does not get a service killed | done |
| [12](iteration-1/12-cluster-verify-disk.md) | cluster-verify does not fill Docker's disk | done |
| [13](iteration-1/13-e2e-pod-size.md) | The e2e workflow runs in a bounded pod | done |
| [14](iteration-1/14-operators-without-olm.md) | Operators install without OLM | done |
| [15](iteration-1/15-prometheus-footprint.md) | Prometheus keeps only what the mesh views use | done |
| [16](iteration-1/16-jaeger-trace-cap.md) | Jaeger keeps a bounded number of traces | done |
| [17](iteration-1/17-keycloak-dev-size.md) | Keycloak is sized for one dev instance | done |
| [18](iteration-1/18-sidecar-scope.md) | Istio sidecars hold only the config they use | done |
| [19](iteration-1/19-dev-rollouts.md) | A dev rollout replaces pods instead of doubling them | done |
| [20](iteration-1/20-jvm-memory.md) | The services run with JVM settings sized for their containers | done |
| [21](iteration-1/21-one-k3d-node.md) | The k3d cluster runs on one node | done |
| [22](iteration-1/22-honest-scheduling.md) | The cluster schedules against the memory it has | done |
| [23](iteration-1/23-no-pgbackrest.md) | PostgreSQL runs without pgBackRest in dev | done |
| [24](iteration-1/24-notification-partial-failure.md) | One failing email does not repeat or block the others | done |
| [25](iteration-1/25-app-metrics-not-scraped.md) | Prometheus scrapes the apps' own metrics | done |
| [26](iteration-1/26-deleted-skill-profile.md) | A deleted skill does not take the whole profile with it | done |
| [27](iteration-1/27-stale-cluster-images.md) | k3d runs the images dev publishes | done |
| [28](iteration-1/28-scanned-test-containers.md) | A test starts only the containers it asks for | done |

The iteration starts once [iteration 0](iteration-0.md) tasks 05 and 06
are merged. 01 goes first: every later task builds and tests through it.
02 comes next, so tests and images are written against the Spring versions
they ship with. 08 is merged before 05, and 06 before 07.
Run 11 early to stabilize cluster verification for the remaining tasks.
09 follows 06.
Tasks 13–23 free cluster memory and go before the remaining backend
tasks; a backend task that touches different files may run beside them.
13 goes first: it removes the largest spike. 20 follows 06, 21 follows
14, and 22 goes last, using the sizes the others measured.
27 goes before DW-7 is measured, so the measurement runs dev's images.

## Closing notes

The `Done when` criteria were run on `dev` on 2026-11-29, after task 22,
and passed, DW-7 against its revised limit. Task 28 came out of those runs;
it was verified with `make verify` and a `make cluster-verify` of the four
services, without repeating DW-7.

Two findings are covered by [iteration 4](iteration-4.md): the Testkube
TestTriggers that never fire (item 9) and the verification images that
pile up in the k3d node (item 2).

The following were dropped:

- `make delete-cluster` leaves volume folders under `~/.osaan/k3d-storage`.
  The 145 old ones were moved to the Trash once, on the PO's word; clearing
  them stays a manual step.
- Under memory pressure a platform pod using more than it requests can be
  evicted before a test pod ([task 22](iteration-1/22-honest-scheduling.md)).
  Requests large enough to prevent it would break the task's 25% limit.
- No memory pressure was induced to watch eviction happen: it would put the
  shared cluster at risk to confirm standard kubelet behaviour.
- The k3s add-ons keep k3s's own memory requests, because k3s reapplies
  their manifests.
- The Keycloak realm import Job still requests 1700 Mi
  ([task 17](iteration-1/17-keycloak-dev-size.md)). It runs briefly and
  fits the node.
- TestTriggers start soon after an image update, when a recreated pod may
  still be starting ([task 19](iteration-1/19-dev-rollouts.md)). Not
  observed, and nothing waits on those runs.
- A test database connection once failed with an SSL setup error
  ([task 28](iteration-1/28-scanned-test-containers.md)). Seen once; it is
  in [common failures](../common-failures.md).

