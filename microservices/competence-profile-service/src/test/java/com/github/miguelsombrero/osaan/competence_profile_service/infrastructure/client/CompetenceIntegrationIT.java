package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.client;

import com.github.miguelsombrero.osaan.competence_profile_service.StubHttpServer;
import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// The REST client with the retry and circuit breaker settings of application.yaml
@SpringBootTest(properties = {
        "app.auth.disabled=true",
        "resilience4j.retry.configs.default.waitDuration=10ms"
})
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class CompetenceIntegrationIT {

    private static final StubHttpServer SERVICES = new StubHttpServer();
    private static final String SEARCH = "/v1/competences/search";
    private static final String EXPORT = "openapi/competence-profile.json";
    private static final String LOOKUP = "/v1/skills/by-name";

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

    @Autowired
    private CompetenceRepository competences;

    private CircuitBreaker circuitBreaker;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        SERVICES.reset();
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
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
    void getEmployeeByKeycloakId_notFound_returnsEmpty() {
        assertThat(client.getEmployeeByKeycloakId("unknown-subject")).isEqualTo(Optional.empty());
    }

    @Test
    void createEmployee_postsTheUserAndReturnsTheCreatedEmployee() {
        SERVICES.stub("POST", "/v1/employees", 201, EMPLOYEE_JSON);

        Employee created = client.createEmployee();

        assertThat(created).isEqualTo(EMPLOYEE);
        // Who is created comes from the relayed token, not from anything sent
        assertThat(SERVICES.requests().getFirst().body()).isEmpty();
    }

    @Test
    void findSkillById_returnsTheSkill() {
        SERVICES.stub("GET", "/v1/skills/" + SKILL_ID, 200, skillJson(SKILL_ID, "Java"));

        assertThat(client.findSkillById(SKILL_ID)).contains(new Skill(SKILL_ID, "Java"));
    }

    @Test
    void findSkillById_notFound_returnsEmpty() {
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
    void findSkillById_otherError_passesItOn() {
        SERVICES.stub("GET", "/v1/skills/" + SKILL_ID, 403, "{}");

        assertThatThrownBy(() -> client.findSkillById(SKILL_ID))
                .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }

    @Test
    void findSkillsByIds_asksOnceAndLeavesOutTheSkillsTheCatalogDoesNotHave() {
        UUID unknownId = UUID.randomUUID();
        SERVICES.stub("GET", "/v1/skills/by-ids", 200, pageJson(List.of(new Skill(SKILL_ID, "Java"))));

        assertThat(client.findSkillsByIds(Set.of(SKILL_ID))).containsExactly(new Skill(SKILL_ID, "Java"));
        assertThat(client.findSkillsByIds(new LinkedHashSet<>(List.of(SKILL_ID, unknownId)))).hasSize(1);

        assertThat(SERVICES.requests().getFirst().rawQuery()).isEqualTo("ids=" + SKILL_ID);
        assertThat(SERVICES.requests().getLast().rawQuery()).isEqualTo("ids=" + SKILL_ID + "&ids=" + unknownId);
    }

    // The catalog answers at most 100 IDs a request
    @Test
    void findSkillsByIds_moreIdsThanTheCatalogTakes_asksInSeveralRequests() {
        Set<UUID> ids = Stream.generate(UUID::randomUUID).limit(101).collect(Collectors.toCollection(LinkedHashSet::new));
        SERVICES.stub("GET", "/v1/skills/by-ids", 200, pageJson(List.of()));

        client.findSkillsByIds(ids);

        assertThat(SERVICES.requests()).extracting(request -> request.rawQuery().split("&").length)
                .containsExactlyInAnyOrder(100, 1);
    }

    @Test
    void findSkillsByIds_noIds_makesNoRequest() {
        assertThat(client.findSkillsByIds(Set.of())).isEmpty();
        assertThat(SERVICES.requests()).isEmpty();
    }

    @Test
    void findSkillByName_encodesTheNameOnce() {
        SERVICES.stub("GET", LOOKUP + "?name=C%2B%2B%20%26%20UX", 200, skillJson(SKILL_ID, "C++ & UX"));

        assertThat(client.findSkillByName("C++ & UX")).contains(new Skill(SKILL_ID, "C++ & UX"));
    }

    @Test
    void search_exactNameBeyondFirstPage_returnsOnlyItsEmployees() throws Exception {
        UUID rEmployee = UUID.randomUUID();
        UUID angularEmployee = UUID.randomUUID();
        Skill r = new Skill(UUID.randomUUID(), "r");
        Skill angular = new Skill(UUID.randomUUID(), "angular");
        competences.save(new Competence(null, rEmployee, r.getId(), 5));
        competences.save(new Competence(null, angularEmployee, angular.getId(), 4));

        List<Skill> matches = new ArrayList<>(List.of(angular, r));
        for (int i = 1; i <= 20; i++) {
            matches.add(new Skill(UUID.randomUUID(), "framework " + i));
        }
        SERVICES.stub("GET", "/v1/skills?query=r", 200, firstPageJson(matches));
        SERVICES.stub("GET", LOOKUP + "?name=r", 200, skillJson(r.getId(), r.getName()));
        SERVICES.stub("GET", "/v1/employees?employeeIds=" + rEmployee, 200, employeesJson(rEmployee));
        SERVICES.stub("GET", "/v1/employees?employeeIds=" + angularEmployee, 200, employeesJson(angularEmployee));

        mockMvc.perform(get(SEARCH).param("skillName", "r").param("rating", "3"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, SEARCH))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(rEmployee.toString()))
                .andExpect(jsonPath("$[0].matchedSkills[0].skillId").value(r.getId().toString()))
                .andExpect(jsonPath("$[0].matchedSkills[0].rating").value(5));
    }

    @Test
    void search_unknownNameWithPartialMatches_returnsNoEmployees() throws Exception {
        UUID employeeId = UUID.randomUUID();
        Skill angular = new Skill(UUID.randomUUID(), "angular");
        competences.save(new Competence(null, employeeId, angular.getId(), 4));
        SERVICES.stub("GET", "/v1/skills?query=angu", 200, firstPageJson(List.of(angular)));
        SERVICES.stub("GET", LOOKUP + "?name=angu", 404, "{}");
        SERVICES.stub("GET", "/v1/employees?employeeIds=" + employeeId, 200, employeesJson(employeeId));

        mockMvc.perform(get(SEARCH).param("skillName", "angu"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, SEARCH))
                .andExpect(jsonPath("$").isEmpty());

        assertThat(SERVICES.requests()).noneMatch(request -> request.rawPath().equals("/v1/employees"));
    }

    @Test
    void requests_carryTheCallersBearerToken() {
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

    // An empty list would look like "nobody knows the skill", so an open circuit fails the call
    @Test
    void getEmployees_circuitOpen_failsWithoutCallingEmployeeService() {
        circuitBreaker.transitionToOpenState();

        assertThatThrownBy(() -> client.getEmployees(List.of(EMPLOYEE_ID)))
                .isInstanceOf(ServiceUnavailableException.class);
        assertThat(SERVICES.requests()).isEmpty();
    }

    @Test
    void getEmployees_retriesServerErrorsUntilTheCircuitOpens() {
        SERVICES.stub("GET", "/v1/employees", 500, "{}");

        // Three attempts, all recorded as failures
        assertThatThrownBy(() -> client.getEmployees(List.of(EMPLOYEE_ID)))
                .isInstanceOf(HttpServerErrorException.InternalServerError.class);
        assertThat(SERVICES.requests()).hasSize(3);

        // The fifth failure fills the window and opens the circuit, so the third retry is refused
        assertThatThrownBy(() -> client.getEmployees(List.of(EMPLOYEE_ID)))
                .isInstanceOf(ServiceUnavailableException.class);
        assertThat(SERVICES.requests()).hasSize(5);
        assertThat(circuitBreaker.getState()).isEqualTo(CircuitBreaker.State.OPEN);
    }

    private static String skillJson(UUID id, String name) {
        return "{\"id\":\"" + id + "\",\"name\":\"" + name + "\"}";
    }

    private static String employeesJson(UUID id) {
        return "[" + EMPLOYEE_JSON.replace(EMPLOYEE_ID.toString(), id.toString()) + "]";
    }

    private static String pageJson(List<Skill> skills) {
        return """
                {"skills":[%s],"page":0,"size":100,"totalElements":%d,"totalPages":1,"first":true,"last":true}
                """.formatted(skills.stream().map(skill -> skillJson(skill.getId(), skill.getName()))
                .collect(Collectors.joining(",")), skills.size());
    }

    private static String firstPageJson(List<Skill> matches) {
        List<String> skills = matches.stream()
                .sorted(Comparator.comparing(Skill::getName))
                .limit(20)
                .map(skill -> skillJson(skill.getId(), skill.getName()))
                .toList();
        return """
                {"skills":[%s],"page":0,"size":20,"totalElements":%d,"totalPages":%d,"first":true,"last":%b}
                """.formatted(String.join(",", skills), matches.size(),
                        Math.ceilDiv(matches.size(), 20), matches.size() <= 20);
    }
}
