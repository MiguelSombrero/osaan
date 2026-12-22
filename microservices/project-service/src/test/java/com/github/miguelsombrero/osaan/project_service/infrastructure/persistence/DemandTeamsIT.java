package com.github.miguelsombrero.osaan.project_service.infrastructure.persistence;

import com.github.miguelsombrero.osaan.project_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.project_service.application.CompetenceDirectory;
import com.github.miguelsombrero.osaan.project_service.application.EmployeeDirectory;
import com.github.miguelsombrero.osaan.project_service.application.Person;
import com.github.miguelsombrero.osaan.project_service.application.SkillCatalog;
import com.github.miguelsombrero.osaan.project_service.domain.Allocation;
import com.github.miguelsombrero.osaan.project_service.domain.Demand;
import com.github.miguelsombrero.osaan.project_service.domain.DemandRepository;
import com.github.miguelsombrero.osaan.project_service.domain.DemandTerms;
import com.github.miguelsombrero.osaan.project_service.domain.Member;
import com.github.miguelsombrero.osaan.project_service.domain.Project;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectDetails;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import com.github.miguelsombrero.osaan.project_service.domain.RequiredCompetence;
import com.github.miguelsombrero.osaan.project_service.domain.StaffingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.security.oauth2.resourceserver.jwt.issuer-uri=https://keycloak.dev.test/realms/osaan")
@Import(TestcontainersConfiguration.class)
class DemandTeamsIT {

    private static final int SKILLS = 5;
    private static final int HOLDERS_PER_SKILL = 40;

    @Autowired
    private DemandRepository demands;

    @Autowired
    private ProjectRepository projects;

    @Autowired
    private StaffingRepository staffing;

    @MockitoBean
    private SkillCatalog skills;

    @MockitoBean
    private CompetenceDirectory competences;

    @MockitoBean
    private EmployeeDirectory employees;

    @MockitoBean
    private JwtDecoder decoder;

    private MockMvc mvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    // 40^5, about 100 million, teams
    @Test
    void getTeams_twoHundredPeopleAndFiveSkills_answersFiftyTeamsInUnderTwoSeconds() throws Exception {
        List<UUID> skillIds = IntStream.range(0, SKILLS).mapToObj(i -> UUID.randomUUID()).toList();
        Map<UUID, Map<UUID, Integer>> holders = new HashMap<>();
        List<Person> people = new ArrayList<>();
        Project booked = projects.create("booked-owner", new ProjectDetails("Booked " + UUID.randomUUID(), null));
        for (int i = 0; i < SKILLS * HOLDERS_PER_SKILL; i++) {
            UUID id = UUID.randomUUID();
            holders.put(id, Map.of(skillIds.get(i % SKILLS), 1 + i % 5));
            people.add(new Person(id, "First" + i, "Last" + i % 17));
            if (i % 3 == 0) {
                staffing.add(booked.id(), new Member(id, new Allocation(100)));
            }
        }
        Project project = projects.create("teams-owner", new ProjectDetails("Teams " + UUID.randomUUID(), null));
        Demand demand = new Demand(UUID.randomUUID(), new DemandTerms(
                skillIds.stream().map(skill -> new RequiredCompetence(skill, 1)).toList(), SKILLS));
        demands.add(project.id(), demand);
        when(skills.names(any())).thenReturn(skillIds.stream().collect(Collectors.toMap(id -> id, id -> "Skill " + id)));
        when(competences.holders(any())).thenReturn(holders);
        when(employees.find(any())).thenReturn(people);
        when(decoder.decode("manager")).thenReturn(Jwt.withTokenValue("manager")
                .header("alg", "none")
                .subject("teams-owner")
                .claim("realm_access", Map.of("roles", List.of("MANAGER")))
                .build());

        long started = System.nanoTime();
        mvc.perform(get("/v1/projects/{projectId}/demands/{demandId}/teams", project.id(), demand.id())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer manager"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.teams", hasSize(50)))
                .andExpect(jsonPath("$.more").value(true));

        assertThat(Duration.ofNanos(System.nanoTime() - started)).isLessThan(Duration.ofSeconds(2));
    }
}
