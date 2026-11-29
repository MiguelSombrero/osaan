package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.client;

import com.github.miguelsombrero.osaan.competence_profile_service.StubHttpServer;
import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// The REST client with the retry and circuit breaker settings of application.yaml
@SpringBootTest(properties = {
        "app.auth.disabled=true",
        "resilience4j.retry.configs.default.waitDuration=10ms"
})
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class CompetenceIntegrationIT {

    private static final StubHttpServer SERVICES = new StubHttpServer();

    private static final UUID EMPLOYEE_ID = UUID.fromString("aaaaaaaa-0000-0000-0000-000000000001");
    private static final UUID SKILL_ID = UUID.fromString("bbbbbbbb-0000-0000-0000-000000000001");
    private static final String EMPLOYEE_JSON = """
            {"id":"aaaaaaaa-0000-0000-0000-000000000001","firstName":"John","lastName":"Doe",\
            "email":"john@example.com","keycloakId":"john-subject"}""";
    private static final Employee EMPLOYEE =
            new Employee(EMPLOYEE_ID, "John", "Doe", "john@example.com", "john-subject");

    @DynamicPropertySource
    static void stubbedServices(DynamicPropertyRegistry registry) {
        registry.add("employee.service.url", SERVICES::url);
        registry.add("skill.service.url", SERVICES::url);
    }

    @Autowired
    private CompetenceDirectoryPort client;

    @Autowired
    private CircuitBreakerRegistry circuitBreakers;

    private CircuitBreaker circuitBreaker;

    @BeforeEach
    void setUp() {
        SERVICES.reset();
        circuitBreaker = circuitBreakers.circuitBreaker("competence");
        circuitBreaker.reset();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void getEmployeeByKeycloakId_returnsTheEmployee() {
        SERVICES.stub("GET", "/v1/employees/john-subject", 200, EMPLOYEE_JSON);

        assertThat(client.getEmployeeByKeycloakId("john-subject")).contains(EMPLOYEE);
    }

    @Test
    void getEmployeeByKeycloakId_returnsEmptyOn404() {
        assertThat(client.getEmployeeByKeycloakId("unknown-subject")).isEqualTo(Optional.empty());
    }

    @Test
    void createEmployee_postsTheUserAndReturnsTheCreatedEmployee() {
        SERVICES.stub("POST", "/v1/employees", 201, EMPLOYEE_JSON);

        Employee created = client.createEmployee(
                new AuthenticatedUser("john-subject", "John", "Doe", "john@example.com"));

        assertThat(created).isEqualTo(EMPLOYEE);
        String sent = SERVICES.requests().getFirst().body();
        assertThat(JsonMapper.builder().build().readValue(sent, Employee.class))
                .isEqualTo(new Employee(null, "John", "Doe", "john@example.com", "john-subject"));
    }

    @Test
    void findSkillById_returnsTheSkill() {
        SERVICES.stub("GET", "/v1/skills/" + SKILL_ID, 200, skillJson(SKILL_ID, "Java"));

        assertThat(client.findSkillById(SKILL_ID)).contains(new Skill(SKILL_ID, "Java"));
    }

    @Test
    void findSkillById_returnsEmptyOn404() {
        assertThat(client.findSkillById(SKILL_ID)).isEmpty();
    }

    // Only a 404 says the skill is gone, so an answer without one must not pass for it
    @Test
    void findSkillById_failsOnAnAnswerWithoutASkill() {
        SERVICES.stub("GET", "/v1/skills/" + SKILL_ID, 200, "");

        assertThatThrownBy(() -> client.findSkillById(SKILL_ID))
                .isInstanceOf(NullPointerException.class);
    }

    @Test
    void findSkillById_passesOnOtherErrors() {
        SERVICES.stub("GET", "/v1/skills/" + SKILL_ID, 403, "{}");

        assertThatThrownBy(() -> client.findSkillById(SKILL_ID))
                .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }

    @Test
    void findSkillByName_prefersTheExactNameOverAPartialMatch() {
        UUID javascriptId = UUID.randomUUID();
        SERVICES.stub("GET", "/v1/skills", 200,
                skillPageJson(skillJson(javascriptId, "JavaScript"), skillJson(SKILL_ID, "Java")));

        assertThat(client.findSkillByName("java")).isEqualTo(new Skill(SKILL_ID, "Java"));
    }

    @Test
    void findSkillByName_encodesTheNameOnce() {
        SERVICES.stub("GET", "/v1/skills", 200, skillPageJson(skillJson(SKILL_ID, "C++ & UX")));

        client.findSkillByName("C++ & UX");

        assertThat(SERVICES.requests().getFirst().rawQuery()).isEqualTo("query=C%2B%2B%20%26%20UX");
    }

    // A search may leave the name out; skill-catalog-service reads a blank query as no filter
    @Test
    void findSkillByName_withoutANameSendsABlankQuery() {
        SERVICES.stub("GET", "/v1/skills", 200, skillPageJson(skillJson(SKILL_ID, "Java")));

        client.findSkillByName(null);

        assertThat(SERVICES.requests().getFirst().rawQuery()).isEqualTo("query=");
    }

    @Test
    void findSkillByName_throwsNotFoundWhenNothingMatches() {
        SERVICES.stub("GET", "/v1/skills", 200, skillPageJson());

        assertThatThrownBy(() -> client.findSkillByName("cobol"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("404");
    }

    @Test
    void requestsCarryTheCallersBearerToken() {
        Jwt jwt = Jwt.withTokenValue("callers-token").header("alg", "RS256").subject("john-subject").build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
        SERVICES.stub("GET", "/v1/skills/" + SKILL_ID, 200, skillJson(SKILL_ID, "Java"));

        client.findSkillById(SKILL_ID);

        assertThat(SERVICES.requests().getFirst().authorization()).isEqualTo("Bearer callers-token");
    }

    @Test
    void getEmployees_returnsTheEmployeesForTheIds() {
        UUID otherId = UUID.randomUUID();
        SERVICES.stub("GET", "/v1/employees", 200, "[" + EMPLOYEE_JSON + "]");

        assertThat(client.getEmployees(List.of(EMPLOYEE_ID, otherId))).containsExactly(EMPLOYEE);
        assertThat(SERVICES.requests().getFirst().rawQuery())
                .isEqualTo("employeeIds=" + EMPLOYEE_ID + "&employeeIds=" + otherId);
    }

    @Test
    void getEmployees_answersWithTheFallbackWhileTheCircuitIsOpen() {
        circuitBreaker.transitionToOpenState();

        assertThat(client.getEmployees(List.of(EMPLOYEE_ID))).isEmpty();
        assertThat(SERVICES.requests()).isEmpty();
    }

    @Test
    void getEmployees_retriesServerErrorsUntilTheCircuitOpens() {
        SERVICES.stub("GET", "/v1/employees", 500, "{}");

        // Three attempts, all recorded as failures
        assertThatThrownBy(() -> client.getEmployees(List.of(EMPLOYEE_ID)))
                .isInstanceOf(HttpServerErrorException.InternalServerError.class);
        assertThat(SERVICES.requests()).hasSize(3);

        // The fifth failure fills the window and opens the circuit, so the third retry gets the fallback
        assertThat(client.getEmployees(List.of(EMPLOYEE_ID))).isEmpty();
        assertThat(SERVICES.requests()).hasSize(5);
        assertThat(circuitBreaker.getState()).isEqualTo(CircuitBreaker.State.OPEN);
    }

    private static String skillJson(UUID id, String name) {
        return "{\"id\":\"" + id + "\",\"name\":\"" + name + "\"}";
    }

    private static String skillPageJson(String... skills) {
        return "{\"skills\":[" + String.join(",", skills) + "],\"page\":0,\"size\":20,"
                + "\"totalElements\":" + skills.length + ",\"totalPages\":1,\"first\":true,\"last\":true}";
    }
}
