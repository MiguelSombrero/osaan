# Microservices

Four Spring Boot services and the shared `osaan-core` Maven library.
See the [architecture](../docs/architecture.md) for service responsibilities.

## Run locally

Use Java 25. From the repository root, run `make up` to start the
[shared infrastructure](../README.md#local-infrastructure). Then package
and run a service from `microservices/`. Substitute the service name as
needed. The `local` profile needs the Compose database's password in
`POSTGRES_PASSWORD`; no committed configuration file holds it. In an IDE,
set `spring.profiles.active=local` and that environment variable.

```bash
cd microservices
./mvnw -pl employee-service -am clean package -DskipTests
POSTGRES_PASSWORD=osaan_pass java -jar employee-service/target/employee-service-*.jar --spring.profiles.active=local
```

| Service | Local port | Management port | Swagger UI |
|---|---:|---:|---|
| employee-service | 8091 | 4004 | [Swagger](http://localhost:8091/swagger-ui/index.html) |
| skill-catalog-service | 8092 | 4002 | [Swagger](http://localhost:8092/swagger-ui/index.html) |
| competence-profile-service | 8093 | 4001 | [Swagger](http://localhost:8093/swagger-ui/index.html) |
| competence-matching-service | 8094 | 4003 | [Swagger](http://localhost:8094/swagger-ui/index.html) |
| osaan-core | — | — | Shared library |

Health is on the management port, for example
`curl http://localhost:4004/actuator/health` for employee-service.

### Sign-in off (the default)

The `local` profile turns sign-in off. Requests need no token, and a sent one
is ignored. The competence profile and subscription endpoints read and write
as the seeded user `mikko`.

### Sign-in on

To validate access tokens of the Compose Keycloak and apply the role checks,
also set `APP_AUTH_DISABLED=false`. Set it for every service the UI calls:
competence-profile-service passes the token on to employee-service and
skill-catalog-service. The signed-in user then owns what they read and write;
the [seeded users](../README.md#test-data) work.

```bash
APP_AUTH_DISABLED=false POSTGRES_PASSWORD=osaan_pass java -jar employee-service/target/employee-service-*.jar --spring.profiles.active=local
```

The UI that calls the services needs sign-in on too: see the
[admin UI](../ui/osaan-admin-ui/README.md#sign-in-on) and
[user UI](../ui/osaan-ui/README.md#sign-in-on) READMEs.

## Configuration

| File | Holds |
|---|---|
| [`osaan-defaults.yaml`](osaan-core/src/main/resources/osaan-defaults.yaml) in `osaan-core` | What every service shares, and what every service needs for a local run |
| `<service>/src/main/resources/application.yaml` | The service's own properties |
| `<service>/src/main/resources/application-local.yaml` | The service's own local ports and hosts |

Every property has one name in every environment. Defaults suit k3d, where
the chart sets environment variables from its ConfigMap and Secrets. A
service overrides a shared value in the second document of its
`application.yaml`, below the import. Each service's
`ServiceConfigurationTest` loads the configuration as k3d and as a local run
do, and fails on a repeated setting.

## JVM settings

The service images start the JVM with settings for a small container, listed
with their reasons in the [`Dockerfile`](Dockerfile); `java -jar` and IDE
runs keep the JVM's defaults. The heap is a share of the container's memory
limit, which the chart's [`values.yaml`](../charts/osaan-microservice/values.yaml)
sets. The Tomcat thread pool is in `osaan-defaults.yaml`, so it applies
everywhere. `scripts/service-jvm.test.mjs` checks the flags and the memory.

## Test and build

Run these from `microservices/`. The wrapper pins Maven and `-am` builds
`osaan-core` alongside the selected service.

```bash
./mvnw verify
./mvnw -pl skill-catalog-service -am verify
# One class or one method in skill-catalog-service
./mvnw -pl skill-catalog-service -am test -Dtest=SkillControllerTest -Dsurefire.failIfNoSpecifiedTests=false
./mvnw -pl skill-catalog-service -am test -Dtest=SkillControllerTest#getSkill_existingId_returns200WithSkillData -Dsurefire.failIfNoSpecifiedTests=false
```

`./mvnw test` runs unit and Spring context tests. Maven Failsafe also runs
`*IT.java` in every module during `./mvnw verify`. Integration tests that
start PostgreSQL or RabbitMQ with Testcontainers need a running Docker
daemon.

Each event's producer and consumer agree through one example message, for
[`SkillCreatedEvent`](osaan-core/src/test/resources/messages/skill-created-event.json)
and [`SkillDeletedEvent`](osaan-core/src/test/resources/messages/skill-deleted-event.json).
Change it together with the event: the event's `ProducerIT` and `ConsumerIT`
fail until both services match it.

Skill-catalog-service is the reference suite.

| Layer | Tools | Examples |
|---|---|---|
| Domain | JUnit 5, AssertJ | `SkillTest`, `SkillNameTest` |
| Application | JUnit 5, Mockito | `ManageSkillsServiceTest` |
| Controller | Spring MVC Test, Mockito | `SkillControllerTest`, `AdminSkillControllerTest` |
| Security | Spring Security Test | `SecurityConfigTest` |
| Repository | Testcontainers, `@ServiceConnection` | `CachingSkillRepositoryIntegrationIT` |
| REST client | Stub HTTP server | `CompetenceIntegrationIT` |
| Event flow | RabbitMQ in Testcontainers | `SkillCreatedEventProducerIT`, `SkillCreatedEventConsumerIT` |

From the repository root, `make build-services` packages all five Maven
modules without tests.

### Export OpenAPI specs

Each service's `OpenApiExportIT` compares its grouped `/v3/api-docs` responses
with the JSON files under that service's `openapi/` directory. The exports use
sorted JSON keys and omit the address springdoc infers from the request.
The same test holds them to the rules in `osaan-core`'s `OpenApiContractRules`:
every operation needs a token, successes are `application/json`, a 204 has no
body and errors are `ProblemDetail`. `osaan-core`'s `OpenApiDocumentsTest`
validates the committed files with swagger-parser, and controller and security
tests compare real responses with them (`ExportedContract.matchesExport`).

With Docker running, regenerate all exports from `microservices/`. The command
skips the unit tests, some of which read the exports being rewritten.

```bash
./mvnw verify -Dopenapi.rewrite=true -Dtest=NoUnitTests -Dsurefire.failIfNoSpecifiedTests=false -Dit.test=OpenApiExportIT -Dfailsafe.failIfNoSpecifiedTests=false
```

Commit the changed specs. If a springdoc group was removed or renamed, remove
its old JSON file. When the skill catalog specs change, also regenerate the
[admin frontend API code](../ui/osaan-admin-ui/README.md#generate-api-code).

### Publish a multi-architecture image manually

All four services share [`Dockerfile`](Dockerfile), which splits an already
built jar into layers on a JRE base and runs it as user 10001. After
`make build-services` and logging in to Docker Hub, run the command from the
service directory. For example, from
`microservices/competence-matching-service`:

```bash
docker buildx build --platform linux/amd64,linux/arm64 -f ../Dockerfile -t miguelsombrero/osaan-competence-matching-service:latest --push .
```

If Buildx reports that the Docker driver does not support multi-platform
builds, create a builder with the `docker-container` driver, then retry.

```bash
docker buildx create --name multiarch-builder --driver docker-container --use
```
