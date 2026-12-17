package com.github.miguelsombrero.osaan.competence_profile_service.api.controller;

import com.github.miguelsombrero.osaan.competence_profile_service.StubHttpServer;
import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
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
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.io.IOException;
import java.net.ServerSocket;
import java.util.UUID;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// A search while employee-service refuses connections: the breaker's own settings, not a mock
@SpringBootTest(properties = "resilience4j.retry.configs.default.waitDuration=10ms")
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class CompetenceSearchEmployeeServiceDownIT {

    private static final StubHttpServer SKILL_CATALOG = new StubHttpServer();
    private static final String SEARCH = "/v1/competences/search";
    private static final UUID SKILL_ID = UUID.randomUUID();

    @DynamicPropertySource
    static void services(DynamicPropertyRegistry registry) throws IOException {
        // A port that nothing listens on
        try (ServerSocket unused = new ServerSocket(0)) {
            int closedPort = unused.getLocalPort();
            registry.add("employee.service.url", () -> "http://localhost:" + closedPort);
        }
        registry.add("skill.service.url", SKILL_CATALOG::url);
    }

    @Autowired
    private CircuitBreakerRegistry circuitBreakers;

    @Autowired
    private CompetenceRepository repository;

    private MockMvc mockMvc;
    private CircuitBreaker circuitBreaker;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        circuitBreaker = circuitBreakers.circuitBreaker("competence");
        circuitBreaker.reset();
        SKILL_CATALOG.stub("GET", "/v1/skills/by-ids", 200,
                "{\"skills\":[{\"id\":\"%s\",\"name\":\"java\"}]}".formatted(SKILL_ID));
        repository.save(new Competence(null, UUID.randomUUID(), SKILL_ID, 4));
    }

    // An empty list would look like "nobody knows Java", so every answer is a 503, before and after
    // the refused connections have opened the circuit
    @Test
    void search_employeeServiceRefusesConnections_answers503AndOpensTheCircuit() throws Exception {
        for (int attempt = 0; attempt < 5; attempt++) {
            search().andExpect(status().isServiceUnavailable());
        }
        assertThat(circuitBreaker.getState()).isEqualTo(CircuitBreaker.State.OPEN);

        search().andExpect(status().isServiceUnavailable())
                .andExpect(matchesExport("openapi/competence-profile.json", SEARCH));
    }

    private ResultActions search() throws Exception {
        return mockMvc.perform(get(SEARCH).param("condition", SKILL_ID + ":3").with(manager()));
    }

    private static RequestPostProcessor manager() {
        return jwt().authorities(new SimpleGrantedAuthority("ROLE_MANAGER"));
    }
}
