package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import com.github.miguelsombrero.osaan.project_service.application.CompetenceDirectory;
import com.github.miguelsombrero.osaan.project_service.application.EmployeeDirectory;
import com.github.miguelsombrero.osaan.project_service.application.SkillCatalog;
import com.github.miguelsombrero.osaan.project_service.domain.Demand;
import com.github.miguelsombrero.osaan.project_service.domain.DemandRepository;
import com.github.miguelsombrero.osaan.project_service.domain.DemandTerms;
import com.github.miguelsombrero.osaan.project_service.domain.Project;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectDetails;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import com.github.miguelsombrero.osaan.project_service.domain.RequiredCompetence;
import com.github.miguelsombrero.osaan.project_service.domain.StaffingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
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
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.params.provider.Arguments.arguments;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(ProjectMvcTestConfiguration.class)
class DemandControllerTest {

    private static final String EXPORT = "openapi/projects.json";
    private static final String DEMAND = "/v1/projects/{projectId}/demand";
    private static final UUID PROJECT = UUID.fromString("6833ea1e-aed7-487d-bd1f-f972e8b3db61");
    private static final UUID EXISTING = UUID.fromString("0d3c6a52-6f0c-4f0a-9d0e-0c4a6b0e7a11");
    private static final UUID JAVA = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID PYTHON = UUID.fromString("10000000-0000-0000-0000-000000000002");
    private static final UUID SCRUM = UUID.fromString("10000000-0000-0000-0000-000000000003");
    private static final UUID GO = UUID.fromString("10000000-0000-0000-0000-000000000004");
    private static final UUID RUST = UUID.fromString("10000000-0000-0000-0000-000000000005");
    private static final UUID KOTLIN = UUID.fromString("10000000-0000-0000-0000-000000000006");
    private static final UUID DELETED = UUID.fromString("10000000-0000-0000-0000-000000000009");
    private static final Map<UUID, String> CATALOG = Map.of(
            JAVA, "Java", PYTHON, "Python", SCRUM, "Scrum", GO, "Go", RUST, "Rust", KOTLIN, "Kotlin");
    private static final String OWNER = "manager-subject";
    private static final String OTHER = "other-subject";
    private static final Project OWNED = new Project(PROJECT, OWNER, new ProjectDetails("Delivery", null), List.of());

    @MockitoBean
    private ProjectRepository projects;

    @MockitoBean
    private StaffingRepository staffing;

    @MockitoBean
    private DemandRepository demands;

    @MockitoBean
    private SkillCatalog skills;

    @MockitoBean
    private EmployeeDirectory employees;

    @MockitoBean
    private CompetenceDirectory competences;

    @MockitoBean
    private JwtDecoder decoder;

    private MockMvc mvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    static Stream<Arguments> acceptedDemands() {
        return Stream.of(
                arguments(body("1", competence(JAVA, "4")), 1),
                arguments(body("1", competence(JAVA, "4"), competence(PYTHON, "4")), 1),
                arguments(body("3", competence(JAVA, "4"), competence(PYTHON, "4"), competence(SCRUM, "4")), 3),
                arguments(body("5", competence(JAVA, "1"), competence(PYTHON, "5"), competence(SCRUM, "3"),
                        competence(GO, "2"), competence(RUST, "4")), 5));
    }

    @ParameterizedTest
    @MethodSource("acceptedDemands")
    void saveDemand_withinTheRules_storesItAndNamesItsSkills(String body, int people) throws Exception {
        givenOwnedProject();

        mvc.perform(save(body))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, DEMAND))
                .andExpect(jsonPath("$.people").value(people))
                .andExpect(jsonPath("$.competences[0].skillName").value("Java"));

        ArgumentCaptor<Demand> stored = ArgumentCaptor.forClass(Demand.class);
        verify(demands).save(eq(PROJECT), stored.capture());
        assertThat(stored.getValue().terms().people()).isEqualTo(people);
    }

    @Test
    void saveDemand_withoutANumberOfPeople_isForOne() throws Exception {
        givenOwnedProject();

        mvc.perform(save("""
                        {"competences": [%s, %s]}
                        """.formatted(competence(JAVA, "4"), competence(PYTHON, "4"))))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, DEMAND))
                .andExpect(jsonPath("$.people").value(1));
    }

    static Stream<Arguments> brokenRules() {
        String one = competence(JAVA, "4");
        return Stream.of(
                arguments(body("2", one), 400, "demand-too-many-people"),
                arguments(body("1"), 400, "demand-competence-count"),
                arguments(body("1", Stream.of(JAVA, PYTHON, SCRUM, GO, RUST, KOTLIN)
                        .map(skill -> competence(skill, "3")).toArray(String[]::new)), 400, "demand-competence-count"),
                arguments(body("1", one, competence(JAVA, "5")), 400, "demand-skill-repeated"),

                arguments(body("1", competence(JAVA, "0")), 400, "demand-rating-invalid"),
                arguments(body("1", competence(JAVA, "6")), 400, "demand-rating-invalid"),
                arguments(body("1", competence(JAVA, "4.5")), 400, "demand-rating-invalid"),
                arguments(body("0", one), 400, "demand-people-invalid"),
                arguments(body("1.5", one, competence(PYTHON, "4")), 400, "demand-people-invalid"));
    }

    @Test
    void unknownSkillNamesTheMissingId() throws Exception {
        givenOwnedProject();

        mvc.perform(save(body("1", competence(DELETED, "3"))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:unknown-skill"))
                .andExpect(jsonPath("$.missingSkillIds[0]").value(DELETED.toString()))
                .andExpect(matchesExport(EXPORT, DEMAND));
    }

    @ParameterizedTest
    @MethodSource("brokenRules")
    void saveDemand_breakingARule_isRefusedWithItsProblem(String body, int status, String problem) throws Exception {
        givenOwnedProject();

        mvc.perform(save(body))
                .andExpect(status().is(status))
                .andExpect(matchesExport(EXPORT, DEMAND))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:" + problem));

        verify(demands, never()).save(any(), any());
    }

    @Test
    void saveDemand_projectDeletedWhileTheCatalogWasAsked_returnsNotFound() throws Exception {
        givenOwnedProject();
        when(staffing.lockProject(PROJECT, OWNER)).thenReturn(Optional.empty());

        mvc.perform(save(body("1", competence(JAVA, "4"))))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, DEMAND));

        verify(demands, never()).save(any(), any());
    }

    @Test
    void saveDemand_catalogDown_returnsRetryableFailureAndStoresNothing() throws Exception {
        givenOwnedProject();
        when(skills.names(any())).thenThrow(new ServiceUnavailableException("skill-catalog-service is down"));

        mvc.perform(save(body("1", competence(JAVA, "4"))))
                .andExpect(status().isServiceUnavailable())
                .andExpect(matchesExport(EXPORT, DEMAND));

        verifyNoInteractions(demands, staffing);
    }

    @Test
    void getDemand_owner_returnsItWithTheSkillNames() throws Exception {
        givenOwnedProject();
        when(demands.find(PROJECT)).thenReturn(Optional.of(demand(2, JAVA, PYTHON)));

        mvc.perform(as(get(DEMAND, PROJECT), OWNER, "MANAGER"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, DEMAND))
                .andExpect(jsonPath("$.id").value(EXISTING.toString()))
                .andExpect(jsonPath("$.people").value(2))
                .andExpect(jsonPath("$.competences[1].skillName").value("Python"))
                .andExpect(jsonPath("$.competences[1].minimumRating").value(4));
    }

    @Test
    void getDemand_none_returnsNoContentAndDoesNotAskTheCatalog() throws Exception {
        givenOwnedProject();

        mvc.perform(as(get(DEMAND, PROJECT), OWNER, "MANAGER"))
                .andExpect(status().isNoContent())
                .andExpect(matchesExport(EXPORT, DEMAND));

        verifyNoInteractions(skills);
    }

    @Test
    void removeDemand_owner_returnsNoContent() throws Exception {
        givenOwnedProject();
        when(demands.remove(PROJECT)).thenReturn(true);

        mvc.perform(as(delete(DEMAND, PROJECT), OWNER, "MANAGER"))
                .andExpect(status().isNoContent())
                .andExpect(matchesExport(EXPORT, DEMAND));
    }

    @Test
    void removeDemand_projectHasNone_returnsNotFound() throws Exception {
        givenOwnedProject();

        mvc.perform(as(delete(DEMAND, PROJECT), OWNER, "MANAGER"))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, DEMAND));
    }

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "ADMIN"})
    void demands_projectOfAnotherOwner_returnNotFound(String role) throws Exception {
        givenOwnedProject();

        mvc.perform(as(get(DEMAND, PROJECT), OTHER, role))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, DEMAND));
        mvc.perform(as(put(DEMAND, PROJECT), OTHER, role).contentType(MediaType.APPLICATION_JSON)
                        .content(body("1", competence(JAVA, "4"))))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, DEMAND));
        mvc.perform(as(delete(DEMAND, PROJECT), OTHER, role))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, DEMAND));

        verifyNoInteractions(demands, skills);
    }

    @Test
    void demands_plainUser_returnForbidden() throws Exception {
        mvc.perform(as(get(DEMAND, PROJECT), OWNER, "USER"))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport(EXPORT, DEMAND));
        mvc.perform(as(put(DEMAND, PROJECT), OWNER, "USER").contentType(MediaType.APPLICATION_JSON)
                        .content(body("1", competence(JAVA, "4"))))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport(EXPORT, DEMAND));
        mvc.perform(as(delete(DEMAND, PROJECT), OWNER, "USER"))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport(EXPORT, DEMAND));

        verifyNoInteractions(projects, demands, skills);
    }

    private void givenOwnedProject() {
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));
        when(staffing.lockProject(PROJECT, OWNER)).thenReturn(Optional.of(0));
        when(skills.names(any())).thenReturn(CATALOG);
    }

    private static Demand demand(int people, UUID... skillIds) {
        return new Demand(EXISTING, new DemandTerms(
                Stream.of(skillIds).map(skill -> new RequiredCompetence(skill, 4)).toList(), people));
    }

    private MockHttpServletRequestBuilder save(String body) {
        return as(put(DEMAND, PROJECT), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private static String body(String people, String... competences) {
        return """
                {"people": %s, "competences": [%s]}
                """.formatted(people, Stream.of(competences).collect(Collectors.joining(",")));
    }

    private static String competence(UUID skill, String rating) {
        return """
                {"skillId": "%s", "minimumRating": %s}""".formatted(skill, rating);
    }

    private MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request, String subject, String role) {
        String token = subject + "-" + role;
        when(decoder.decode(token)).thenReturn(Jwt.withTokenValue(token).header("alg", "RS256")
                .subject(subject)
                .claim("realm_access", Map.of("roles", List.of(role)))
                .build());
        return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }
}
