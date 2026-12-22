package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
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
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(ProjectMvcTestConfiguration.class)
class DemandTeamsControllerTest {

    private static final String EXPORT = "openapi/projects.json";
    private static final String TEAMS = "/v1/projects/{projectId}/demands/{demandId}/teams";
    private static final UUID PROJECT = UUID.fromString("6833ea1e-aed7-487d-bd1f-f972e8b3db61");
    private static final UUID DEMAND = UUID.fromString("0d3c6a52-6f0c-4f0a-9d0e-0c4a6b0e7a11");
    private static final UUID JAVA = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID PYTHON = UUID.fromString("10000000-0000-0000-0000-000000000002");
    private static final UUID SCRUM = UUID.fromString("10000000-0000-0000-0000-000000000003");
    private static final UUID MEMBER = UUID.fromString("20000000-0000-0000-0000-000000000001");
    private static final UUID ANN = UUID.fromString("20000000-0000-0000-0000-000000000002");
    private static final UUID BOB = UUID.fromString("20000000-0000-0000-0000-000000000003");
    private static final String OWNER = "manager-subject";
    private static final Project OWNED = new Project(PROJECT, OWNER, new ProjectDetails("Delivery", null),
            List.of(new Member(MEMBER, new Allocation(10))));
    private static final DemandTerms JAVA_PYTHON_SCRUM = new DemandTerms(List.of(
            new RequiredCompetence(JAVA, 4), new RequiredCompetence(PYTHON, 4), new RequiredCompetence(SCRUM, 3)), 2);

    @MockitoBean
    private ProjectRepository projects;

    @MockitoBean
    private StaffingRepository staffing;

    @MockitoBean
    private DemandRepository demands;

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

    @Test
    void getTeams_owner_returnsThePeopleWithTheirRatingsAndFreeTime() throws Exception {
        givenDemand();
        when(competences.holders(JAVA_PYTHON_SCRUM.competences())).thenReturn(Map.of(
                ANN, Map.of(JAVA, 5), BOB, Map.of(PYTHON, 4, SCRUM, 3)));
        when(employees.find(any())).thenReturn(List.of(new Person(ANN, "Ann", "Aho"), new Person(BOB, "Bob", "Berg")));
        when(staffing.allocatedTotals(any())).thenReturn(Map.of(BOB, 70));

        mvc.perform(teams(OWNER, "MANAGER"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, TEAMS))
                .andExpect(jsonPath("$.teams", hasSize(1)))
                .andExpect(jsonPath("$.teams[0].people[*].lastName", contains("Aho", "Berg")))
                .andExpect(jsonPath("$.teams[0].people[0].free").value(100))
                .andExpect(jsonPath("$.teams[0].people[1].free").value(30))
                .andExpect(jsonPath("$.teams[0].people[1].competences[*].skillName", contains("Python", "Scrum")))
                .andExpect(jsonPath("$.teams[0].people[1].competences[0].rating").value(4))
                .andExpect(jsonPath("$.more").value(false))
                .andExpect(jsonPath("$.unmetCompetences", hasSize(0)));
    }

    @Test
    void getTeams_secondDemandOfTheProject_answersItsTeams() throws Exception {
        givenDemand();
        DemandTerms python = new DemandTerms(List.of(new RequiredCompetence(PYTHON, 4)), 1);
        when(demands.findByProject(PROJECT)).thenReturn(List.of(
                new Demand(UUID.randomUUID(), JAVA_PYTHON_SCRUM), new Demand(DEMAND, python)));

        mvc.perform(teams(OWNER, "MANAGER"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, TEAMS));

        verify(competences).holders(python.competences());
    }

    // The member alone has Scrum, so nobody outside the project has it
    @Test
    void getTeams_aMemberHasTheSkills_isInNoTeamAndTheSkillIsUnmet() throws Exception {
        givenDemand();
        when(competences.holders(any())).thenReturn(Map.of(
                MEMBER, Map.of(JAVA, 5, PYTHON, 5, SCRUM, 5), ANN, Map.of(JAVA, 4)));
        when(employees.find(List.of(ANN))).thenReturn(List.of(new Person(ANN, "Ann", "Aho")));

        mvc.perform(teams(OWNER, "MANAGER"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, TEAMS))
                .andExpect(jsonPath("$.teams", hasSize(0)))
                .andExpect(jsonPath("$.unmetCompetences[*].skillName", contains("Python", "Scrum")))
                .andExpect(jsonPath("$.unmetCompetences[1].minimumRating").value(3));
    }

    // As when the demands are listed: nobody could meet it
    @Test
    void getTeams_skillDeletedFromTheCatalog_removesTheDemandAndReturnsNotFound() throws Exception {
        givenDemand();
        when(skills.names(any())).thenReturn(Map.of(JAVA, "Java", PYTHON, "Python"));

        mvc.perform(teams(OWNER, "MANAGER"))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, TEAMS));

        verify(demands).remove(PROJECT, DEMAND);
        verifyNoInteractions(competences);
    }

    @Test
    void getTeams_demandNotInTheProject_returnsNotFound() throws Exception {
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));

        mvc.perform(teams(OWNER, "MANAGER"))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, TEAMS));
    }

    @Test
    void getTeams_competenceServiceDown_isUnavailable() throws Exception {
        givenDemand();
        when(competences.holders(any())).thenThrow(new ServiceUnavailableException("down"));

        mvc.perform(teams(OWNER, "MANAGER"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(matchesExport(EXPORT, TEAMS));
    }

    @Test
    void getTeams_employeeServiceDown_isUnavailable() throws Exception {
        givenDemand();
        when(competences.holders(any())).thenReturn(Map.of(ANN, Map.of(JAVA, 5)));
        when(employees.find(any())).thenThrow(new ServiceUnavailableException("down"));

        mvc.perform(teams(OWNER, "MANAGER"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(matchesExport(EXPORT, TEAMS));
    }

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "ADMIN"})
    void getTeams_projectOfAnotherOwner_returnsNotFound(String role) throws Exception {
        givenDemand();

        mvc.perform(teams("other-subject", role))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, TEAMS));

        verifyNoInteractions(demands, competences, employees);
    }

    @Test
    void getTeams_plainUser_returnsForbidden() throws Exception {
        mvc.perform(teams(OWNER, "USER"))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport(EXPORT, TEAMS));

        verifyNoInteractions(projects, demands, competences, employees);
    }

    private void givenDemand() {
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));
        when(demands.findByProject(PROJECT)).thenReturn(List.of(new Demand(DEMAND, JAVA_PYTHON_SCRUM)));
        when(skills.names(any())).thenReturn(Map.of(JAVA, "Java", PYTHON, "Python", SCRUM, "Scrum"));
    }

    private MockHttpServletRequestBuilder teams(String subject, String role) {
        String token = subject + "-" + role;
        when(decoder.decode(token)).thenReturn(Jwt.withTokenValue(token)
                .header("alg", "none")
                .subject(subject)
                .claim("realm_access", Map.of("roles", List.of(role)))
                .build());
        return get(TEAMS, PROJECT, DEMAND).header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }
}
