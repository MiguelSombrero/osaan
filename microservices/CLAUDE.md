# Microservices — agent conventions

Java 25, Spring Boot 4, Maven.

## Commands

```bash
cd microservices
./mvnw clean verify                                 # build and test all modules
./mvnw -pl skill-catalog-service -am clean verify      # one service and osaan-core
./mvnw -pl skill-catalog-service -am test -Dtest=SkillControllerTest -Dsurefire.failIfNoSpecifiedTests=false
```

Run a service on the host: [local run commands](README.md#run-locally).
Regenerate the OpenAPI exports after an API change: [export](README.md#export-openapi-specs).

## Layout: DDD + hexagonal (ports and adapters)

Base package: `com.github.miguelsombrero.osaan.<service_snake_case>`.

- `api/` — REST controllers, request/response DTOs (records), API mappers
- `application/` — port interfaces, application services
- `domain/` — entities, value objects, domain repository interfaces
- `infrastructure/` — driven adapters (`persistence/`, `cache/`, `client/`, `config/`)

Ports: put an interface in front of everything a service calls (repositories, other services,
messaging). None is needed in front of an application service; keep the ones that exist.

Never restructure package layout or architecture without asking first. One
exception: when already editing a service, you may move the classes you touch
toward this layout. Re-laying out a whole service is a separate task.

## Java conventions

- Constructor injection only — Lombok `@RequiredArgsConstructor`, `private final` fields
- Do **not** use `var`; use explicit types
- Business logic in the domain layer, not in controllers or infrastructure adapters
- One class per file
- `application/` and `domain/` import nothing from `org.springframework.web` or
  `org.springframework.http` (an ArchUnit rule), so they never throw `ResponseStatusException`

## Errors

`osaan-core`'s `GlobalControllerExceptionHandler` answers:

| Situation | Status |
|---|---|
| Invalid input | 400 |
| `ForbiddenException` | 403 |
| `ResourceNotFoundException`, with a text you wrote for callers | 404 |
| Data integrity violation (a duplicate name or email) | 409 |
| A downstream 401, 403, 404 or 409 | The same status |
| A downstream timeout, refusal or open circuit breaker (`ServiceUnavailableException`) | 503, never an empty answer |
| Anything else | 500 with a fixed text, the stack trace logged |

- No other exception's message ever reaches the client
- Every call to another service has the timeouts of `osaan-core`'s `spring.http.clients.*`
  (`SPRING_HTTP_CLIENTS_CONNECT_TIMEOUT` 2 s, `SPRING_HTTP_CLIENTS_READ_TIMEOUT` 5 s)
- A controller declares only its success status and the 400, 404, 409 and 503 it can
  answer; `ErrorContractCustomizer` documents 401, 403, 500 and the `ProblemDetail` bodies

## Migrations (Flyway)

- Change a table or its seed data in the migration that creates it, not in a new `ALTER` one: only
  seeded test data exists, so never write a data migration
- Flyway refuses to start on a database that ran the old file, even for a changed comment. Say in the
  PR that it must be recreated: `make clean` locally, and in k3d delete the `osaan-db` cluster and
  restart the services ([the commands](../README.md#staging), with `osaan-dev` as the namespace)
- Never let a release's migrations break the release before it, which a rollback runs on the
  new schema: add what the new code reads, and drop or rename in a later release

## Testing

Every test earns its place ([the rule](../docs/tasks/README.md#how-we-work), step 5).

- Place: `src/test/java`, in the package of the class under test; classes and methods package-private
- `<Class>Test`: unit or slice (`./mvnw test`). `<Class>IT`: starts containers (`verify`, needs Docker)
- Method name: `<method>_<condition>_<result>` in camelCase segments, such as
  `getSkill_unknownId_returns404`. The first is the method, endpoint, event or setting
  under test; leave the condition out when there is none

| What | How | Example |
|---|---|---|
| Entity, value object | JUnit 5 + AssertJ, no Spring | `SkillNameTest` |
| Application service | `@ExtendWith(MockitoExtension.class)`, `@Mock` ports, `@InjectMocks` | `CompetenceReadServiceTest` |
| Controller | The real MVC slice: `@SpringJUnitWebConfig(<Service>MvcTestConfiguration.class)`, `webAppContextSetup` + `springSecurity()`, a `jwt()` default request, `@MockitoBean` ports and `JwtDecoder` | `SubscriptionControllerTest`, `SkillControllerTest` |
| Security | The same slice per role and token: 401 without a token or with a bad one, 403 without the role; `<Service>LocalSecurityTest` and `<Service>SignInOffTest` for the `local` profile and sign-in off | `EmployeeSecurityTest` |
| Repository (custom queries) | `@SpringBootTest` + `@Import(TestcontainersConfiguration.class)`, whose `@ServiceConnection` beans start PostgreSQL | `CompetenceRepositoryIT` |
| Cache, REST client, events | Valkey, a `StubHttpServer`, RabbitMQ in Testcontainers | `RedisSkillCacheIT`, `CompetenceIntegrationIT`, `CompetenceRatedEventConsumerIT` |
| Configuration | `ServiceConfiguration` from `osaan-core`: the settings as k3d and a local run resolve them | `ServiceConfigurationTest` |

**Controllers**

- Test each endpoint's success, each 400 and 404 it can really answer, and one 500 per service
- Never leave a response without `.andExpect(matchesExport(<export>, <path>))`, which holds
  it to the committed OpenAPI export
- Never mock a mapper or write an error handler in a test: the slice runs the real ones
- Never test a write without an Authorization bearer header and a stubbed `JwtDecoder`:
  only then does the resource-server filter apply its real CSRF and role rules

**Integration tests**

- Each test creates rows only it can see (random UUIDs, unique names and emails) and commits
  them. No rolled-back `@Transactional`, no cleanup: constraints and commits run as in production
- Never write an image tag in a test: `ComposeImages.of("rabbitmq")` (`osaan-core`'s test jar)
  reads it from `docker-compose.yaml`
- Never `Thread.sleep`: wait with Awaitility's `untilAsserted` or a receive with a timeout

**Events**

- A producer IT and a consumer IT meet at the example message in
  `osaan-core/src/test/resources/messages/`
- A producer declares its consumers' groups (`requiredGroups`, with `autoBindDlq` as the
  consumer has it) and waits for the broker's confirm (`publisher-confirm-type: correlated`),
  so no event is dropped for lack of a queue. Its IT reads from the group's queue

**Do not test:** Spring Data's own CRUD and derived behaviour, a method that only passes a
call on, values copied from a configuration file, getters, setters and mappers on their own,
or anything a test in another layer already proves.

**Style:**

- One behaviour per test; a rule over several inputs is a
  `@ParameterizedTest` (`@ValueSource`, `@CsvSource`, `@NullAndEmptySource`)
- A success path stays beside its error path, so a method that always throws fails
- Stub only what the test needs: Mockito's strict stubs fail on unused ones,
  and a `void` mock already does nothing
- `ArgumentCaptor` when the test is about what a collaborator received
- AssertJ for every assertion; Hamcrest only inside MockMvc matchers
- Fixtures are `private static final` constants with fixed UUIDs; request
  bodies are text blocks
- A blank line separates arrange, act and assert; a comment only says why,
  for a rule the code cannot show
