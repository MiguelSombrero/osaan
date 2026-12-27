package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.project_service.application.CompetenceDirectory;
import com.github.miguelsombrero.osaan.project_service.application.SkillCatalog;
import com.github.miguelsombrero.osaan.project_service.domain.DemandRepository;
import com.github.miguelsombrero.osaan.project_service.application.EmployeeDirectory;
import com.github.miguelsombrero.osaan.project_service.domain.DuplicateProjectNameException;
import com.github.miguelsombrero.osaan.project_service.domain.Project;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectDetails;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import com.github.miguelsombrero.osaan.project_service.domain.StaffingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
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
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(ProjectMvcTestConfiguration.class)
class ProjectControllerTest {

    private static final String EXPORT = "openapi/projects.json";
    private static final String PROJECTS = "/v1/projects";
    private static final String PROJECT = PROJECTS + "/{id}";
    private static final UUID ID = UUID.fromString("6833ea1e-aed7-487d-bd1f-f972e8b3db61");
    private static final String OWNER = "manager-subject";
    private static final String OTHER = "other-subject";
    private static final ProjectDetails DETAILS = new ProjectDetails("Delivery", "Release work");
    private static final String BODY = """
            {"name": "  Delivery  ", "description": "Release work"}
            """;
    private static final Project SAVED = new Project(ID, OWNER, DETAILS, List.of());

    @MockitoBean
    private ProjectRepository repository;

    @MockitoBean
    private StaffingRepository staffing;

    @MockitoBean
    private EmployeeDirectory employees;

    @MockitoBean
    private DemandRepository demands;

    @MockitoBean
    private SkillCatalog skills;

    @MockitoBean
    private CompetenceDirectory competences;

    @MockitoBean
    private JwtDecoder decoder;

    private MockMvc mvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void createProject_bodyNamesAnotherOwner_usesTokenSubject() throws Exception {
        when(repository.create(OWNER, DETAILS)).thenReturn(SAVED);

        mvc.perform(as(post(PROJECTS), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name": "  Delivery  ", "description": "Release work", "ownerId": "other-subject"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(matchesExport(EXPORT, PROJECTS))
                .andExpect(header().string(HttpHeaders.LOCATION, PROJECTS + "/" + ID))
                .andExpect(jsonPath("$.id").value(ID.toString()))
                .andExpect(jsonPath("$.name").value("Delivery"))
                .andExpect(jsonPath("$.description").value("Release work"))
                .andExpect(jsonPath("$.memberCount").value(0))
                .andExpect(jsonPath("$.members").isEmpty());
    }

    @Test
    void listProjects_manager_returnsOwnedProjects() throws Exception {
        when(repository.findByOwner(OWNER)).thenReturn(List.of(SAVED));

        mvc.perform(as(get(PROJECTS), OWNER, "MANAGER"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, PROJECTS))
                .andExpect(jsonPath("$[0].id").value(ID.toString()));
    }

    @Test
    void getProject_owner_returnsProject() throws Exception {
        when(repository.find(ID, OWNER)).thenReturn(Optional.of(SAVED));

        mvc.perform(as(get(PROJECT, ID), OWNER, "MANAGER"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, PROJECT))
                .andExpect(jsonPath("$.id").value(ID.toString()));
    }

    @Test
    void editProject_owner_returnsUpdatedProject() throws Exception {
        when(repository.update(ID, OWNER, DETAILS)).thenReturn(Optional.of(SAVED));

        mvc.perform(as(put(PROJECT, ID), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, PROJECT))
                .andExpect(jsonPath("$.name").value("Delivery"))
                .andExpect(jsonPath("$.description").value("Release work"));

    }
    @Test
    void patchProject_returns405() throws Exception {
        mvc.perform(as(patch(PROJECT, ID), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isMethodNotAllowed());
    }

    @Test
    void deleteProject_owner_returnsNoContent() throws Exception {
        when(repository.delete(ID, OWNER)).thenReturn(true);

        mvc.perform(as(delete(PROJECT, ID), OWNER, "MANAGER"))
                .andExpect(status().isNoContent())
                .andExpect(matchesExport(EXPORT, PROJECT));
    }

    @Test
    void createProject_admin_canOwnProjects() throws Exception {
        when(repository.create(OWNER, DETAILS)).thenReturn(SAVED);

        mvc.perform(as(post(PROJECTS), OWNER, "ADMIN").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isCreated())
                .andExpect(matchesExport(EXPORT, PROJECTS));
    }

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "ADMIN"})
    void projectById_anotherOwner_returnsNotFoundForEveryOperation(String role) throws Exception {
        mvc.perform(as(get(PROJECT, ID), OTHER, role))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, PROJECT));
        mvc.perform(as(put(PROJECT, ID), OTHER, role).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, PROJECT));
        mvc.perform(as(delete(PROJECT, ID), OTHER, role))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, PROJECT));

        verify(repository).find(ID, OTHER);
        verify(repository).update(ID, OTHER, DETAILS);
        verify(repository).delete(ID, OTHER);
    }

    @Test
    void listProjects_noToken_returnsUnauthorized() throws Exception {
        mvc.perform(get(PROJECTS))
                .andExpect(status().isUnauthorized())
                .andExpect(matchesExport(EXPORT, PROJECTS));
        verifyNoInteractions(repository);
    }

    @Test
    void listProjects_plainUser_returnsForbidden() throws Exception {
        mvc.perform(as(get(PROJECTS), OWNER, "USER"))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport(EXPORT, PROJECTS));
        verifyNoInteractions(repository);
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 101})
    void writeProject_nameOutsideBounds_returnsBadRequest(int length) throws Exception {
        String body = nameBody(length);
        mvc.perform(as(post(PROJECTS), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, PROJECTS));
        mvc.perform(as(put(PROJECT, ID), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, PROJECT));
        verifyNoInteractions(repository);
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 100})
    void writeProject_nameAtBounds_acceptsTrimmedName(int length) throws Exception {
        ProjectDetails details = new ProjectDetails("x".repeat(length), null);
        Project saved = new Project(ID, OWNER, details, List.of());
        when(repository.create(OWNER, details)).thenReturn(saved);
        when(repository.update(ID, OWNER, details)).thenReturn(Optional.of(saved));
        String body = nameBody(length);

        mvc.perform(as(post(PROJECTS), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(matchesExport(EXPORT, PROJECTS))
                .andExpect(jsonPath("$.name").value(details.name()));
        mvc.perform(as(put(PROJECT, ID), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, PROJECT))
                .andExpect(jsonPath("$.name").value(details.name()));
    }

    @Test
    void writeProject_duplicateName_returnsStableConflictCode() throws Exception {
        when(repository.create(OWNER, DETAILS)).thenThrow(new DuplicateProjectNameException());
        when(repository.update(ID, OWNER, DETAILS)).thenThrow(new DuplicateProjectNameException());

        mvc.perform(as(post(PROJECTS), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isConflict())
                .andExpect(matchesExport(EXPORT, PROJECTS))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:project-name-duplicate"));
        mvc.perform(as(put(PROJECT, ID), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isConflict())
                .andExpect(matchesExport(EXPORT, PROJECT))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:project-name-duplicate"));
    }

    @Test
    void listProjects_unexpectedFailure_returnsGenericError() throws Exception {
        when(repository.findByOwner(OWNER)).thenThrow(new IllegalStateException("Internal-only detail"));

        mvc.perform(as(get(PROJECTS), OWNER, "MANAGER"))
                .andExpect(status().isInternalServerError())
                .andExpect(matchesExport(EXPORT, PROJECTS))
                .andExpect(jsonPath("$.detail").value("An unexpected error occurred"));
    }

    @Test
    void projectById_malformedId_returnsBadRequest() throws Exception {
        mvc.perform(as(get(PROJECT, "invalid"), OWNER, "MANAGER"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, PROJECT));
        mvc.perform(as(put(PROJECT, "invalid"), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, PROJECT));
        mvc.perform(as(delete(PROJECT, "invalid"), OWNER, "MANAGER"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, PROJECT));
        verifyNoInteractions(repository);
    }

    @Test
    void createProject_tokenWithoutSubject_returnsForbidden() throws Exception {
        mvc.perform(as(post(PROJECTS), "", "MANAGER").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport(EXPORT, PROJECTS));
        verifyNoInteractions(repository);
    }

    private static String nameBody(int length) {
        return """
                {"name": "  %s  "}
                """.formatted("x".repeat(length));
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
