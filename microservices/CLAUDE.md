# Microservices — agent conventions

Loaded when you work under `microservices/`. Java 25, Spring Boot 4, Maven.

## Commands

```bash
cd microservices
./mvnw clean verify                                 # build and test all modules
./mvnw -pl skill-catalog-service -am clean verify      # one service and osaan-core
./mvnw -pl skill-catalog-service -am test -Dtest=SkillControllerTest -Dsurefire.failIfNoSpecifiedTests=false
```

`verify` runs `*IT.java` through Maven Failsafe. Repository integration
tests start PostgreSQL with Testcontainers. To run a service on the host
or in an IDE, follow the [local run commands](README.md#run-locally).

## Layout: DDD + hexagonal (ports and adapters)

Base package: `com.github.miguelsombrero.osaan.<service_snake_case>`.

- `api/` — REST controllers, request/response DTOs (records), API mappers
- `application/` — port interfaces, application services
- `domain/` — entities, value objects, domain repository interfaces
- `infrastructure/` — driven adapters (`persistence/`, `cache/`, `client/`, `config/`)

**Refactoring policy:** do not restructure package layout or architecture
without asking first. The one standing exception: when already editing a
service for another reason, moving the classes you touch toward the layout
above is fine. Re-laying out a whole service is a separate task.

## Java conventions

- Constructor injection only — Lombok `@RequiredArgsConstructor`, `private final` fields
- Do **not** use `var`; use explicit types
- Business logic in the domain layer, not in controllers or infrastructure adapters
- One class per file
- Errors: `osaan-core`'s `GlobalControllerExceptionHandler` answers invalid input 400, a data integrity violation (a duplicate name or email) 409 and a downstream 401, 403, 404 or 409 with that status. A call to another service that times out, is refused or is stopped by an open circuit breaker is a 503 (`ServiceUnavailableException`; never an empty answer). Every such call has the connect and read timeouts of `osaan-core`'s `spring.http.clients.*` (2 s and 5 s, overridable by `SPRING_HTTP_CLIENTS_CONNECT_TIMEOUT` and `SPRING_HTTP_CLIENTS_READ_TIMEOUT`). Any other failure is a 500 with a fixed text, its stack trace logged. An exception's message never reaches the client: throw `ResourceNotFoundException` for a 404 whose text you wrote for callers, and `ForbiddenException` for a 403. `application/` and `domain/` import nothing from `org.springframework.web` or `org.springframework.http` (an ArchUnit rule in `osaan-core`), so they never throw `ResponseStatusException`
- A controller declares only its success status and the 400, 404, 409 and 503 it can answer; `osaan-core`'s `ErrorContractCustomizer` documents 401, 403, 500 and the `ProblemDetail` body of every error
- Never edit a committed Flyway migration, not even a comment: Flyway refuses to start on a changed checksum
- A release's migrations must not break the release before it, which a rollback runs on the new schema: add what the new code reads, and drop or rename in a later release (`make staging-rehearsal` checks it before a promotion merges)

## Testing

Every test earns its place: it catches a mistake nothing cheaper would
([How we work](../docs/tasks/README.md#how-we-work), step 5). A test sits in
`src/test/java` in the package of the class it tests: `<Class>Test` for a
unit or slice test (`./mvnw test`), `<Class>IT` when it starts containers
(Failsafe runs it in `verify`; it needs Docker). Test classes and methods
are package-private. A test method is named `<method>_<condition>_<result>`
in camelCase segments, such as `getSkill_unknownId_returns404`: the method,
endpoint, event or setting under test, then the case (left out when there is
none), then what happens.

| What | How | Example |
|---|---|---|
| Entity, value object | JUnit 5 + AssertJ, no Spring | `SkillNameTest` |
| Application service | `@ExtendWith(MockitoExtension.class)`, `@Mock` ports, `@InjectMocks` | `CompetenceServiceTest` |
| Controller | The real MVC slice: `@SpringJUnitWebConfig(<Service>MvcTestConfiguration.class)`, `webAppContextSetup` + `springSecurity()`, a `jwt()` default request, `@MockitoBean` ports and `JwtDecoder` | `SubscriptionControllerTest`, `SkillControllerTest` |
| Security | The same slice per role and token: 401 without a token or with a bad one, 403 without the role; `<Service>LocalSecurityTest` and `<Service>SignInOffTest` for the `local` profile and sign-in off | `EmployeeSecurityTest` |
| Repository (custom queries) | `@SpringBootTest` + `@Import(TestcontainersConfiguration.class)`, whose `@ServiceConnection` beans start PostgreSQL | `CompetenceRepositoryIT` |
| Cache, REST client, events | Valkey, a `StubHttpServer`, RabbitMQ in Testcontainers | `RedisSkillCacheIT`, `CompetenceIntegrationIT`, `CompetenceRatedEventConsumerIT` |
| Configuration | `ServiceConfiguration` from `osaan-core`: the settings as k3d and a local run resolve them | `ServiceConfigurationTest` |

**Controllers:** test each endpoint's success and each 400 and 404 it can
really answer, plus one 500 per service, and never leave a response without
`.andExpect(matchesExport(<export>, <path>))`, which holds it to the
committed OpenAPI export. The real slice runs the real mapper, error
handling and security; never mock a mapper or write an error handler in a
test. Never test a write without an Authorization bearer header and a stubbed
`JwtDecoder`: with them the resource-server filter applies its real CSRF and
role rules.

**Integration tests:** each test creates rows only it can see (random
UUIDs, unique names and emails) and commits them; no rolled-back
`@Transactional` and no cleanup, so constraints and commits run as in
production. Containers take their image from `docker-compose.yaml` with
`ComposeImages.of("rabbitmq")` from `osaan-core`'s test jar, so they follow
Compose and k3d; never write an image tag in a test. Wait for
asynchronous work with Awaitility's `untilAsserted` or a receive with a
timeout, never `Thread.sleep`.

**Events:** a producer IT and a consumer IT meet at the example message in
`osaan-core/src/test/resources/messages/`. A producer
declares its consumers' groups (`requiredGroups`, with `autoBindDlq` as the
consumer has it) and waits for the broker's confirm
(`spring.rabbitmq.publisher-confirm-type: correlated`), so that no event is
dropped for lack of a queue. Its IT reads the message from the group's queue,
which the producer declared.

**Do not test:** Spring Data's own CRUD and derived behaviour, a method that
only passes a call on, values copied from a configuration file, getters,
setters and mappers on their own, or anything a test in another layer
already proves.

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
