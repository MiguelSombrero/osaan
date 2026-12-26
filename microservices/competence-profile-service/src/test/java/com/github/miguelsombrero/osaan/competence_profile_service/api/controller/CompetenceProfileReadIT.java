package com.github.miguelsombrero.osaan.competence_profile_service.api.controller;

import com.github.miguelsombrero.osaan.competence_profile_service.StubHttpServer;
import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// The whole read: request, database and the REST calls to the other services
@SpringBootTest
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class CompetenceProfileReadIT {

    private static final StubHttpServer SERVICES = new StubHttpServer();
    private static final String BY_IDS = "/v1/skills/by-ids";

    @DynamicPropertySource
    static void stubbedServices(DynamicPropertyRegistry registry) {
        registry.add("employee.service.url", SERVICES::url);
        registry.add("skill.service.url", SERVICES::url);
    }

    @Autowired
    private CompetenceRepository repository;

    private MockMvc mockMvc;

    private final UUID employeeId = UUID.randomUUID();
    private final UUID javaId = UUID.randomUUID();
    private final UUID deletedId = UUID.randomUUID();

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        SERVICES.reset();
        SERVICES.stub("GET", "/v1/employees/anna-subject", 200, """
                {"id":"%s","firstName":"Anna","lastName":"Korhonen",\
                "email":"anna.korhonen@example.com","keycloakId":"anna-subject"}""".formatted(employeeId));
        SERVICES.stub("GET", BY_IDS, 200, skillsJson(javaId));
        repository.save(new Competence(null, employeeId, javaId, 4));
        repository.save(new Competence(null, employeeId, deletedId, 2));
    }

    @Test
    void getProfile_skillGoneFromTheCatalog_leavesTheCompetenceOutAndRemovesIt() throws Exception {
        // The stub answers 404 to a path it has no response for, as the catalog does for a deleted skill
        mockMvc.perform(get("/v1/competences").with(anna()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.competences[*].skillName", contains("java")));

        assertThat(repository.findByEmployeeId(employeeId)).extracting(Competence::getSkillId).containsExactly(javaId);
    }

    @ParameterizedTest
    @CsvSource(textBlock = """
            ',"approved":false', false
            ',"approved":true',  true
            '',                  true
            """)
    void getProfile_marksASkillAsNotApprovedOnlyWhenTheCatalogSaysSo(String approval, boolean approved)
            throws Exception {
        SERVICES.stub("GET", BY_IDS, 200, """
                {"skills":[{"id":"%s","name":"java"%s}],"page":0,"size":100,"totalElements":1,\
                "totalPages":1,"first":true,"last":true}""".formatted(javaId, approval));

        mockMvc.perform(get("/v1/competences").with(anna()))
                .andExpect(status().isOk())
                .andExpect(matchesExport("openapi/competence-profile.json", "/v1/competences"))
                .andExpect(jsonPath("$.competences[0].approved").value(approved));
    }

    @Test
    void getProfile_tenCompetences_asksTheCatalogOnce() throws Exception {
        List<UUID> skillIds = Stream.generate(UUID::randomUUID).limit(8).toList();
        skillIds.forEach(skillId -> repository.save(new Competence(null, employeeId, skillId, 3)));
        SERVICES.stub("GET", BY_IDS, 200, skillsJson(Stream.concat(Stream.of(javaId), skillIds.stream()).toArray(UUID[]::new)));

        mockMvc.perform(get("/v1/competences").with(anna()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.competences.length()").value(9));

        assertThat(SERVICES.requests()).filteredOn(request -> request.rawPath().startsWith("/v1/skills")).hasSize(1);
    }

    // The default read timeout of osaan-core's settings: a catalog that hangs must not hang the request
    @Test
    void getProfile_catalogNeverAnswers_returns503AfterTheReadTimeout() throws Exception {
        SERVICES.stubNeverAnswers("GET", BY_IDS);
        long start = System.nanoTime();

        mockMvc.perform(get("/v1/competences").with(anna()))
                .andExpect(status().isServiceUnavailable())
                .andExpect(matchesExport("openapi/competence-profile.json", "/v1/competences"));

        assertThat(Duration.ofNanos(System.nanoTime() - start)).isBetween(Duration.ofSeconds(5), Duration.ofSeconds(8));
    }

    @Test
    void getProfile_catalogReturns503_returns503() throws Exception {
        SERVICES.stub("GET", BY_IDS, 503, "{}");

        mockMvc.perform(get("/v1/competences").with(anna()))
                .andExpect(status().isServiceUnavailable())
                .andExpect(matchesExport("openapi/competence-profile.json", "/v1/competences"));
    }

    private String skillsJson(UUID... skillIds) {
        String skills = Stream.of(skillIds)
                .map(id -> "{\"id\":\"%s\",\"name\":\"%s\"}".formatted(id, id.equals(javaId) ? "java" : "skill " + id))
                .collect(Collectors.joining(","));
        return "{\"skills\":[" + skills + "],\"page\":0,\"size\":100,\"totalElements\":"
                + skillIds.length + ",\"totalPages\":1,\"first\":true,\"last\":true}";
    }

    private static RequestPostProcessor anna() {
        return jwt().jwt(token -> token.subject("anna-subject"))
                .authorities(new SimpleGrantedAuthority("ROLE_USER"));
    }
}
