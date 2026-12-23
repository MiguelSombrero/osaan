package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import com.github.miguelsombrero.osaan.project_service.application.CompetenceDirectory;
import com.github.miguelsombrero.osaan.project_service.application.EmployeeDirectory;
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
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(ProjectMvcTestConfiguration.class)
class DemandNarrowingControllerTest {

    private static final String EXPORT = "openapi/projects.json";
    private static final String NARROWING = "/v1/projects/{projectId}/demand/narrowing";
    private static final UUID PROJECT = UUID.fromString("6833ea1e-aed7-487d-bd1f-f972e8b3db61");
    private static final UUID DEMAND = UUID.fromString("0d3c6a52-6f0c-4f0a-9d0e-0c4a6b0e7a11");
    private static final UUID JAVA = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID PYTHON = UUID.fromString("10000000-0000-0000-0000-000000000002");
    private static final UUID SCRUM = UUID.fromString("10000000-0000-0000-0000-000000000003");
    private static final UUID EMILIA = UUID.fromString("20000000-0000-0000-0000-000000000001");
    private static final String OWNER = "manager-subject";
    private static final Project OWNED = new Project(PROJECT, OWNER, new ProjectDetails("Delivery", null),
            List.of(new Member(EMILIA, new Allocation(10))));
    private static final DemandTerms JAVA_PYTHON_SCRUM = new DemandTerms(List.of(
            new RequiredCompetence(JAVA, 4), new RequiredCompetence(PYTHON, 4), new RequiredCompetence(SCRUM, 4)), 3);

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
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));
        when(demands.find(PROJECT)).thenReturn(Optional.of(new Demand(DEMAND, JAVA_PYTHON_SCRUM)));
        when(skills.names(any())).thenReturn(Map.of(JAVA, "Java", PYTHON, "Python", SCRUM, "Scrum"));
        when(staffing.lockProject(PROJECT, OWNER)).thenReturn(Optional.of(1));
        when(staffing.isMember(PROJECT, EMILIA)).thenReturn(true);
    }

    @Test
    void narrow_owner_savesAndAnswersWhatIsStillMissing() throws Exception {
        givenRatings(Map.of(JAVA, 5, SCRUM, 4));

        mvc.perform(narrow(OWNER, "MANAGER"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, NARROWING))
                .andExpect(jsonPath("$.people").value(1))
                .andExpect(jsonPath("$.competences[*].skillName", contains("Python")));

        verify(demands).save(eq(PROJECT), argThat(demand -> demand.terms()
                .equals(new DemandTerms(List.of(new RequiredCompetence(PYTHON, 4)), 1))));
    }

    @ParameterizedTest
    @CsvSource({
            "5, 5, 5, urn:osaan:problem:demand-all-met",
            "3, 0, 0, urn:osaan:problem:demand-nothing-met"})
    void narrow_nothingOrEverythingMet_isRefusedAndChangesNothing(int java, int python, int scrum, String type)
            throws Exception {
        givenRatings(Map.of(JAVA, java, PYTHON, python, SCRUM, scrum));

        mvc.perform(narrow(OWNER, "MANAGER"))
                .andExpect(status().isConflict())
                .andExpect(matchesExport(EXPORT, NARROWING))
                .andExpect(jsonPath("$.type").value(type));

        verify(demands, never()).save(any(), any());
    }

    @Test
    void narrow_theDemandReplacedMeanwhile_isRefused() throws Exception {
        givenRatings(Map.of(JAVA, 5));
        when(demands.find(PROJECT)).thenReturn(Optional.of(new Demand(DEMAND, JAVA_PYTHON_SCRUM)),
                Optional.of(new Demand(UUID.randomUUID(), JAVA_PYTHON_SCRUM)));

        mvc.perform(narrow(OWNER, "MANAGER"))
                .andExpect(status().isConflict())
                .andExpect(matchesExport(EXPORT, NARROWING))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:demand-changed"));

        verify(demands, never()).save(any(), any());
    }

    @Test
    void narrow_someoneNotInTheProject_returnsNotFound() throws Exception {
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(
                new Project(PROJECT, OWNER, new ProjectDetails("Delivery", null),
                List.of(new Member(UUID.randomUUID(), new Allocation(10))))));

        mvc.perform(narrow(OWNER, "MANAGER"))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, NARROWING));

        verifyNoInteractions(competences);
    }

    @Test
    void narrow_projectWithoutADemand_returnsNotFound() throws Exception {
        when(demands.find(PROJECT)).thenReturn(Optional.empty());

        mvc.perform(narrow(OWNER, "MANAGER"))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, NARROWING));
    }

    @Test
    void narrow_competenceServiceDown_isUnavailableAndChangesNothing() throws Exception {
        when(competences.holders(any())).thenThrow(new ServiceUnavailableException("down"));

        mvc.perform(narrow(OWNER, "MANAGER"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(matchesExport(EXPORT, NARROWING));

        verify(demands, never()).save(any(), any());
    }

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "ADMIN"})
    void narrow_projectOfAnotherOwner_returnsNotFound(String role) throws Exception {
        mvc.perform(narrow("other-subject", role))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, NARROWING));

        verifyNoInteractions(demands, competences);
    }

    @Test
    void narrow_plainUser_returnsForbidden() throws Exception {
        mvc.perform(narrow(OWNER, "USER"))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport(EXPORT, NARROWING));

        verifyNoInteractions(projects, demands, competences);
    }

    private void givenRatings(Map<UUID, Integer> ratings) {
        when(competences.holders(JAVA_PYTHON_SCRUM.competences())).thenReturn(Map.of(EMILIA, ratings));
    }

    private MockHttpServletRequestBuilder narrow(String subject, String role) {
        String token = subject + "-" + role;
        when(decoder.decode(token)).thenReturn(Jwt.withTokenValue(token)
                .header("alg", "none")
                .subject(subject)
                .claim("realm_access", Map.of("roles", List.of(role)))
                .build());
        return post(NARROWING, PROJECT).header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"employeeId\":\"" + EMILIA + "\"}");
    }
}
