package com.github.miguelsombrero.osaan.competence_profile_service.api.controller;

import com.github.miguelsombrero.osaan.competence_profile_service.StubHttpServer;
import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceEventPublisher;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// The whole write: request, database and the REST calls to the other services
@SpringBootTest
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class CompetenceSaveIT {

    private static final StubHttpServer SERVICES = new StubHttpServer();

    @DynamicPropertySource
    static void stubbedServices(DynamicPropertyRegistry registry) {
        registry.add("employee.service.url", SERVICES::url);
        registry.add("skill.service.url", SERVICES::url);
    }

    @Autowired
    private CompetenceRepository repository;

    // The test binder confirms nothing, and the save is what this test is about
    @MockitoBean
    private CompetenceEventPublisher events;

    @Autowired
    private DataSource dataSource;

    private MockMvc mockMvc;

    private final UUID employeeId = UUID.randomUUID();
    private final UUID skillId = UUID.randomUUID();
    private final String subject = "saver-" + employeeId;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        SERVICES.stub("GET", "/v1/employees/" + subject, 200, """
                {"id":"%s","firstName":"Anna","lastName":"Korhonen",\
                "email":"anna.korhonen@example.com","keycloakId":"%s"}""".formatted(employeeId, subject));
        SERVICES.stub("GET", "/v1/skills/by-ids", 200, """
                {"skills":[{"id":"%s","name":"java"}],"page":0,"size":100,"totalElements":1,\
                "totalPages":1,"first":true,"last":true}""".formatted(skillId));
    }

    @Test
    void createCompetences_sameSkillTwice_savesOneRowWithTheLastRating() throws Exception {
        String body = """
                [{"skillId":"%1$s","rating":2},{"skillId":"%1$s","rating":5}]""".formatted(skillId);

        mockMvc.perform(post("/v1/competences").with(saver()).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].rating").value(5));

        assertThat(repository.findByEmployeeId(employeeId)).singleElement()
                .satisfies(competence -> assertThat(competence.getRating()).isEqualTo(5));
    }

    // Read on a connection of its own, which sees committed rows only
    @Test
    void competenceRatedEvent_savedAndChangedRating_isPublishedAfterTheCommit() throws Exception {
        List<Integer> committedRatings = new ArrayList<>();
        doAnswer(invocation -> {
            committedRatings.add(committedRating());
            return null;
        }).when(events).publishCompetenceRated(any());

        mockMvc.perform(post("/v1/competences").with(saver()).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("[{\"skillId\":\"%s\",\"rating\":2}]".formatted(skillId)))
                .andExpect(status().isCreated());
        UUID competenceId = repository.findByEmployeeId(employeeId).getFirst().getId();
        mockMvc.perform(patch("/v1/competences/{id}", competenceId).with(saver()).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"rating\":5}"))
                .andExpect(status().isOk());

        assertThat(committedRatings).containsExactly(2, 5);
    }

    private Integer committedRating() throws SQLException {
        try (Connection connection = dataSource.getConnection();
             PreparedStatement query = connection.prepareStatement(
                     "SELECT rating FROM competences WHERE employee_id = ?")) {
            query.setObject(1, employeeId);
            try (ResultSet rows = query.executeQuery()) {
                return rows.next() ? rows.getInt(1) : null;
            }
        }
    }

    private RequestPostProcessor saver() {
        return jwt().jwt(token -> token.subject(subject)).authorities(new SimpleGrantedAuthority("ROLE_USER"));
    }
}
