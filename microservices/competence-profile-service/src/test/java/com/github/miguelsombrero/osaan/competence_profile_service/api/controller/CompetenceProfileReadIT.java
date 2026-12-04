package com.github.miguelsombrero.osaan.competence_profile_service.api.controller;

import com.github.miguelsombrero.osaan.competence_profile_service.StubHttpServer;
import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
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

import java.util.UUID;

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
        SERVICES.stub("GET", "/v1/skills/" + javaId, 200, """
                {"id":"%s","name":"java"}""".formatted(javaId));
        repository.save(new Competence(null, employeeId, javaId, 4));
        repository.save(new Competence(null, employeeId, deletedId, 2));
    }

    @Test
    void getProfile_skillGoneFromTheCatalog_leavesTheCompetenceOut() throws Exception {
        // The stub answers 404 to a path it has no response for, as the catalog does for a deleted skill
        mockMvc.perform(get("/v1/competences").with(anna()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.competences[*].skillName", contains("java")));
    }

    @Test
    void getProfile_otherCatalogFailure_failsTheRead() throws Exception {
        SERVICES.stub("GET", "/v1/skills/" + deletedId, 503, "{}");

        mockMvc.perform(get("/v1/competences").with(anna()))
                .andExpect(status().isInternalServerError());
    }

    private static RequestPostProcessor anna() {
        return jwt().jwt(token -> token.subject("anna-subject"))
                .authorities(new SimpleGrantedAuthority("ROLE_USER"));
    }
}
