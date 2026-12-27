package com.github.miguelsombrero.osaan.competence_profile_service.api.controller;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceDetail;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeCompetences;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceHolder;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.RecentRating;
import java.time.Instant;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.OwnCompetence;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeSearchResult;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageOwnProfilePort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ReadCompetencesPort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.SkillCondition;
import com.github.miguelsombrero.osaan.core.exception.ForbiddenException;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.context.WebApplicationContext;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(CompetenceMvcTestConfiguration.class)
class CompetenceControllerTest {

    private static final String EXPORT = "openapi/competence-profile.json";
    private static final String COMPETENCES = "/v1/competences";
    private static final UUID EMPLOYEE_ID = UUID.fromString("aaaaaaaa-0000-0000-0000-000000000001");
    private static final UUID SKILL_ID = UUID.fromString("bbbbbbbb-0000-0000-0000-000000000001");
    private static final UUID COMPETENCE_ID = UUID.fromString("cccccccc-0000-0000-0000-000000000001");

    private static final AuthenticatedUser USER =
            new AuthenticatedUser("john-subject", "John", "Doe", "john@example.com");

    private static final UUID OTHER_SKILL_ID = UUID.fromString("bbbbbbbb-0000-0000-0000-000000000002");

    private static final EmployeeSearchResult SEARCH_RESULT = new EmployeeSearchResult(
            EMPLOYEE_ID, "John", "Doe", "john@example.com", 7,
            List.of(new EmployeeSearchResult.RatedSkill(SKILL_ID, "Java", 3),
                    new EmployeeSearchResult.RatedSkill(OTHER_SKILL_ID, "Docker", 4))
    );

    private static final String VALID_COMPETENCES = """
            [{"skillId":"bbbbbbbb-0000-0000-0000-000000000001","rating":3}]
            """;

    @MockitoBean
    private ManageOwnProfilePort ownProfile;

    @MockitoBean
    private ReadCompetencesPort competences;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        Jwt token = Jwt.withTokenValue("controller-token")
                .header("alg", "RS256")
                .subject(USER.keycloakId())
                .claim("given_name", USER.firstName())
                .claim("family_name", USER.lastName())
                .claim("email", USER.email())
                .claim("realm_access", Map.of("roles", List.of("MANAGER")))
                .build();
        when(jwtDecoder.decode(token.getTokenValue())).thenReturn(token);

        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .defaultRequest(get("/").header(HttpHeaders.AUTHORIZATION, "Bearer " + token.getTokenValue()))
                .build();
    }

    @Test
    void getEmployeeCompetences_returnsEachEmployeesRatings() throws Exception {
        when(competences.getEmployeeCompetences(List.of(EMPLOYEE_ID))).thenReturn(List.of(
                new EmployeeCompetences(EMPLOYEE_ID, List.of(new CompetenceDetail(COMPETENCE_ID, "Java", 4)))));

        mockMvc.perform(get(COMPETENCES + "/employees").param("employeeIds", EMPLOYEE_ID.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].employeeId").value(EMPLOYEE_ID.toString()))
                .andExpect(jsonPath("$[0].competences[0].skillName").value("Java"))
                .andExpect(jsonPath("$[0].competences[0].rating").value(4))
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/employees"));
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 101})
    void rejectsOutOfRangeSave(int count) throws Exception {
        String skill = """
                {"skillId":"bbbbbbbb-0000-0000-0000-000000000001","rating":3}
                """;
        String body = "[" + String.join(",", java.util.Collections.nCopies(count, skill)) + "]";
        mockMvc.perform(post(COMPETENCES).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createCompetences_returns201WithSavedCompetences() throws Exception {
        Competence requested = new Competence(null, null, SKILL_ID, 3);
        Competence saved = new Competence(COMPETENCE_ID, EMPLOYEE_ID, SKILL_ID, 3);
        when(ownProfile.saveCompetences(USER, List.of(requested))).thenReturn(List.of(saved));

        mockMvc.perform(post(COMPETENCES).contentType(MediaType.APPLICATION_JSON).content(VALID_COMPETENCES))
                .andExpect(status().isCreated())
                .andExpect(matchesExport(EXPORT, COMPETENCES))
                .andExpect(jsonPath("$[0].id").value(COMPETENCE_ID.toString()))
                .andExpect(jsonPath("$[0].employeeId").value(EMPLOYEE_ID.toString()))
                .andExpect(jsonPath("$[0].skillId").value(SKILL_ID.toString()))
                .andExpect(jsonPath("$[0].rating").value(3));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            """
            [{"skillId":"bbbbbbbb-0000-0000-0000-000000000001","rating":0}]
            """,
            """
            [{"skillId":"bbbbbbbb-0000-0000-0000-000000000001","rating":6}]
            """,
            """
            [{"skillId":"bbbbbbbb-0000-0000-0000-000000000001"}]
            """,
            """
            [{"rating":3}]
            """,
            """
            [{"skillId":"not-a-uuid","rating":3}]
            """,
            "[null]",
            "{}",
            "["
    })
    void createCompetences_invalidBody_returns400BeforeCallingService(String body) throws Exception {
        mockMvc.perform(post(COMPETENCES).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, COMPETENCES));

        verifyNoInteractions(ownProfile, competences);
    }

    @Test
    void createCompetences_unknownSkill_returns404() throws Exception {
        when(ownProfile.saveCompetences(any(), any())).thenThrow(HttpClientErrorException.create(
                HttpStatus.NOT_FOUND, "Not Found", new HttpHeaders(), new byte[0], StandardCharsets.UTF_8));

        mockMvc.perform(post(COMPETENCES).contentType(MediaType.APPLICATION_JSON).content(VALID_COMPETENCES))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, COMPETENCES));
    }

    @Test
    void createCompetences_employeeCreatedByAnotherRequest_returns409() throws Exception {
        when(ownProfile.saveCompetences(any(), any())).thenThrow(HttpClientErrorException.create(
                HttpStatus.CONFLICT, "Conflict", new HttpHeaders(), new byte[0], StandardCharsets.UTF_8));

        mockMvc.perform(post(COMPETENCES).contentType(MediaType.APPLICATION_JSON).content(VALID_COMPETENCES))
                .andExpect(status().isConflict())
                .andExpect(matchesExport(EXPORT, COMPETENCES));
    }

    @Test
    void getProfile_returnsOwnProfile() throws Exception {
        Employee employee = new Employee(EMPLOYEE_ID, "John", "Doe", "john@example.com", USER.keycloakId());
        when(ownProfile.getProfile(USER)).thenReturn(new CompetenceProfile(
                employee, List.of(new OwnCompetence(COMPETENCE_ID, "Java", 4, true))));

        mockMvc.perform(get(COMPETENCES))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, COMPETENCES))
                .andExpect(jsonPath("$.employee.id").value(EMPLOYEE_ID.toString()))
                .andExpect(jsonPath("$.employee.keycloakId").doesNotHaveJsonPath())
                .andExpect(jsonPath("$.competences[0].id").value(COMPETENCE_ID.toString()))
                .andExpect(jsonPath("$.competences[0].skillName").value("Java"))
                .andExpect(jsonPath("$.competences[0].rating").value(4));
    }

    @Test
    void getProfile_noEmployeeRecord_returnsNullEmployeeAndNoCompetences() throws Exception {
        when(ownProfile.getProfile(USER)).thenReturn(new CompetenceProfile(null, List.of()));

        mockMvc.perform(get(COMPETENCES))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, COMPETENCES))
                .andExpect(jsonPath("$.employee").value(nullValue()))
                .andExpect(jsonPath("$.competences").isEmpty());
    }

    @Test
    void deleteCompetence_ownCompetence_returns204() throws Exception {
        mockMvc.perform(delete(COMPETENCES + "/{id}", COMPETENCE_ID))
                .andExpect(status().isNoContent())
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/{id}"));

        verify(ownProfile).deleteCompetence(USER, COMPETENCE_ID);
    }

    @ParameterizedTest
    @ValueSource(ints = {403, 404})
    void deleteCompetence_forbiddenOrMissing_returnsThatStatus(int statusCode) throws Exception {
        doThrow(exceptionFor(statusCode))
                .when(ownProfile).deleteCompetence(USER, COMPETENCE_ID);

        mockMvc.perform(delete(COMPETENCES + "/{id}", COMPETENCE_ID))
                .andExpect(status().is(statusCode))
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/{id}"));
    }

    @Test
    void deleteCompetence_invalidId_returns400() throws Exception {
        mockMvc.perform(delete(COMPETENCES + "/not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/{id}"));

        verifyNoInteractions(ownProfile, competences);
    }

    @Test
    void updateCompetenceRating_returnsUpdatedCompetence() throws Exception {
        when(ownProfile.updateCompetenceRating(USER, COMPETENCE_ID, 5))
                .thenReturn(new Competence(COMPETENCE_ID, EMPLOYEE_ID, SKILL_ID, 5));

        mockMvc.perform(patch(COMPETENCES + "/{id}", COMPETENCE_ID)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"rating\":5}"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/{id}"))
                .andExpect(jsonPath("$.id").value(COMPETENCE_ID.toString()))
                .andExpect(jsonPath("$.rating").value(5));
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"rating\":0}", "{\"rating\":6}", "{}", "{"})
    void updateCompetenceRating_invalidBody_returns400BeforeCallingService(String body) throws Exception {
        mockMvc.perform(patch(COMPETENCES + "/{id}", COMPETENCE_ID)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/{id}"));

        verifyNoInteractions(ownProfile, competences);
    }

    @ParameterizedTest
    @ValueSource(ints = {403, 404})
    void updateCompetenceRating_forbiddenOrMissing_returnsThatStatus(int statusCode) throws Exception {
        when(ownProfile.updateCompetenceRating(any(), any(), anyInt()))
                .thenThrow(exceptionFor(statusCode));

        mockMvc.perform(patch(COMPETENCES + "/{id}", COMPETENCE_ID)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"rating\":5}"))
                .andExpect(status().is(statusCode))
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/{id}"));
    }

    @Test
    void getRecentRatings_returnsNamesSkillAndTime() throws Exception {
        when(competences.getRecentRatings(USER)).thenReturn(List.of(new RecentRating(
                EMPLOYEE_ID, "Jane", "Roe", SKILL_ID, "Java", 4, Instant.parse("2026-12-13T10:00:00Z"))));

        mockMvc.perform(get(COMPETENCES + "/recent"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/recent"))
                .andExpect(jsonPath("$[0].firstName").value("Jane"))
                .andExpect(jsonPath("$[0].skillName").value("Java"))
                .andExpect(jsonPath("$[0].ratedAt").value("2026-12-13T10:00:00Z"));
    }

    @Test
    void search_conditions_returns200WithScoreAndSkills() throws Exception {
        when(competences.search(List.of(new SkillCondition(SKILL_ID, 3), new SkillCondition(OTHER_SKILL_ID, 4))))
                .thenReturn(List.of(SEARCH_RESULT));

        mockMvc.perform(get(COMPETENCES + "/search")
                        .param("condition", SKILL_ID + ":3").param("condition", OTHER_SKILL_ID + ":4"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/search"))
                .andExpect(jsonPath("$[0].firstName").value("John"))
                .andExpect(jsonPath("$[0].lastName").value("Doe"))
                .andExpect(jsonPath("$[0].email").value("john@example.com"))
                .andExpect(jsonPath("$[0].score").value(7))
                .andExpect(jsonPath("$[0].skills[0].skillName").value("Java"))
                .andExpect(jsonPath("$[0].skills[0].rating").value(3));
    }

    @Test
    void search_serviceRejectsTheConditions_returns400() throws Exception {
        when(competences.search(any())).thenThrow(new IllegalArgumentException("A skill is listed twice"));

        mockMvc.perform(get(COMPETENCES + "/search")
                        .param("condition", SKILL_ID + ":3").param("condition", SKILL_ID + ":4"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/search"));
    }

    @Test
    void search_noCondition_returns400() throws Exception {
        mockMvc.perform(get(COMPETENCES + "/search"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/search"));

        verifyNoInteractions(ownProfile, competences);
    }

    @ParameterizedTest
    @ValueSource(strings = {"bbbbbbbb-0000-0000-0000-000000000001", "java:3", "bbbbbbbb-0000-0000-0000-000000000001:6",
            "bbbbbbbb-0000-0000-0000-000000000001:0", "bbbbbbbb-0000-0000-0000-000000000001:high"})
    void search_malformedCondition_returns400(String condition) throws Exception {
        mockMvc.perform(get(COMPETENCES + "/search").param("condition", condition))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/search"));

        verifyNoInteractions(ownProfile, competences);
    }

    @Test
    void search_sixConditions_returns400() throws Exception {
        String[] six = java.util.stream.IntStream.rangeClosed(1, 6)
                .mapToObj(i -> "bbbbbbbb-0000-0000-0000-00000000010%d:3".formatted(i)).toArray(String[]::new);

        mockMvc.perform(get(COMPETENCES + "/search").param("condition", six))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/search"));

        verifyNoInteractions(ownProfile, competences);
    }

    @Test
    void getHolders_conditions_returns200WithTheRatingsOfEachHolder() throws Exception {
        UUID holder = UUID.fromString("cccccccc-0000-0000-0000-000000000001");
        when(competences.holders(List.of(new SkillCondition(SKILL_ID, 3), new SkillCondition(OTHER_SKILL_ID, 4))))
                .thenReturn(List.of(new CompetenceHolder(holder, List.of(new CompetenceHolder.Rating(SKILL_ID, 5)))));

        mockMvc.perform(get(COMPETENCES + "/holders")
                        .param("condition", SKILL_ID + ":3").param("condition", OTHER_SKILL_ID + ":4"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/holders"))
                .andExpect(jsonPath("$[0].employeeId").value(holder.toString()))
                .andExpect(jsonPath("$[0].ratings[0].rating").value(5));
    }

    @Test
    void getHolders_noCondition_returns400() throws Exception {
        mockMvc.perform(get(COMPETENCES + "/holders"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/holders"));

        verifyNoInteractions(ownProfile, competences);
    }

    @Test
    void getProfile_unexpectedFailure_returns500ProblemDetail() throws Exception {
        when(ownProfile.getProfile(USER)).thenThrow(new IllegalStateException("boom"));

        mockMvc.perform(get(COMPETENCES))
                .andExpect(status().isInternalServerError())
                .andExpect(matchesExport(EXPORT, COMPETENCES));
    }

    private static RuntimeException exceptionFor(int statusCode) {
        return statusCode == 403 ? new ForbiddenException("not yours") : new ResourceNotFoundException("missing");
    }

    @Test
    void getRatingHistory_malformedEmployeeId_returns400() throws Exception {
        mockMvc.perform(get(COMPETENCES + "/employees/not-a-uuid/history"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, COMPETENCES + "/employees/{employeeId}/history"));

        verifyNoInteractions(competences);
    }
}
