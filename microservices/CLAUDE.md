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
- A controller declares only its success status and the 400 and 404 it can answer; `osaan-core`'s `ErrorContractCustomizer` documents 401, 403, 500 and the `ProblemDetail` body of every error

## Testing

Every test earns its place: it catches a mistake nothing cheaper would
([How we work](../docs/tasks/README.md#how-we-work), step 5). Unit tests run
with `./mvnw test`; `*IT.java` run in `verify` through Failsafe and start
containers, so they need Docker.

| What | How | Example |
|---|---|---|
| Entity, value object | JUnit 5 + AssertJ, no Spring | `SkillNameTest` |
| Application service | `@ExtendWith(MockitoExtension.class)`, `@Mock` ports, `@InjectMocks` | `CompetenceServiceTest` |
| Controller | The real MVC slice: `@SpringJUnitWebConfig(<Service>MvcTestConfiguration.class)`, `webAppContextSetup` + `springSecurity()`, a `jwt()` default request, `@MockitoBean` ports and `JwtDecoder` | `SubscriptionControllerTest`, `SkillControllerTest` |
| Security | The same slice per role and token: 401 without a token or with a bad one, 403 without the role; `<Service>LocalSecurityTest` and `<Service>SignInOffTest` for the `local` profile and sign-in off | `EmployeeSecurityTest` |
| Repository (custom queries) | `@SpringBootTest` + `@Import(TestcontainersConfiguration.class)`, whose `@ServiceConnection` beans start PostgreSQL | `CompetenceRepositoryIT` |
| Cache, REST client, events | Valkey, a `StubHttpServer`, RabbitMQ in Testcontainers | `RedisSkillCacheIT`, `CompetenceIntegrationIT`, `SkillCreatedEventConsumerIT` |
| Configuration | `ServiceConfiguration` from `osaan-core`: the settings as k3d and a local run resolve them | `ServiceConfigurationTest` |

**Controllers:** test each endpoint's success and each 400 and 404 it can
really answer, plus one 500 per service, and end every response with
`.andExpect(matchesExport(<export>, <path>))` so it is held to the
committed OpenAPI export. The real slice runs the real mapper, error
handling and security; never mock a mapper or write an error handler in a
test.

**Events:** a producer IT and a consumer IT meet at the example message in
`osaan-core/src/test/resources/messages/`; change it with the event.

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
