package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import com.github.miguelsombrero.osaan.project_service.application.CompetenceDirectory;
import com.github.miguelsombrero.osaan.project_service.application.SkillCatalog;
import com.github.miguelsombrero.osaan.project_service.domain.DemandRepository;
import com.github.miguelsombrero.osaan.project_service.application.EmployeeDirectory;
import com.github.miguelsombrero.osaan.project_service.application.Person;
import com.github.miguelsombrero.osaan.project_service.domain.Member;
import com.github.miguelsombrero.osaan.project_service.domain.Allocation;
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
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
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

@SpringJUnitWebConfig(ProjectMvcTestConfiguration.class)
class ProjectMemberControllerTest {

    private static final String EXPORT = "openapi/projects.json";
    private static final String MEMBERS = "/v1/projects/{projectId}/members";
    private static final String MEMBER = MEMBERS + "/{employeeId}";
    private static final String TEAM = MEMBERS + "/team";
    private static final UUID SARI = UUID.fromString("0e1c7a52-7d6b-4b7e-a7a5-2f3f6b0f9d11");
    private static final String AVAILABILITY = "/v1/availability";
    private static final UUID PROJECT = UUID.fromString("6833ea1e-aed7-487d-bd1f-f972e8b3db61");
    private static final UUID JARI = UUID.fromString("b52f3c8d-43af-4e6e-8dfc-6a3c2f19c8a4");
    private static final String OWNER = "manager-subject";
    private static final String OTHER = "other-subject";
    private static final Person PERSON = new Person(JARI, "Jari", "Mäkinen");
    private static final Project OWNED = new Project(PROJECT, OWNER, new ProjectDetails("Delivery", null), List.of());

    @MockitoBean
    private ProjectRepository projects;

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
    void addMember_ownerAddsThemselves_createsTheMembership() throws Exception {
        // The employee is the manager's own: nothing forbids it, and nothing adds the owner by itself
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));
        when(employees.find(List.of(JARI))).thenReturn(List.of(PERSON));
        when(staffing.lockProject(PROJECT, OWNER)).thenReturn(Optional.of(0));

        mvc.perform(as(post(MEMBERS, PROJECT), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON)
                        .content(add(JARI, "50")))
                .andExpect(status().isCreated())
                .andExpect(matchesExport(EXPORT, MEMBERS))
                .andExpect(jsonPath("$.employeeId").value(JARI.toString()))
                .andExpect(jsonPath("$.allocation").value(50));

        verify(staffing).add(PROJECT, new Member(JARI, new Allocation(50)));
    }

    @Test
    void changeAllocation_ownerRaisesWithinTheFreeCapacity_returnsTheNewAllocation() throws Exception {
        when(staffing.lockProject(PROJECT, OWNER)).thenReturn(Optional.of(1));
        when(staffing.isMember(PROJECT, JARI)).thenReturn(true);
        when(staffing.allocatedElsewhere(JARI, PROJECT)).thenReturn(50);

        mvc.perform(as(patch(MEMBER, PROJECT, JARI), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON)
                        .content(allocation("50")))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, MEMBER))
                .andExpect(jsonPath("$.allocation").value(50));

        verify(staffing).update(PROJECT, new Member(JARI, new Allocation(50)));
    }

    @Test
    void removeMember_owner_returnsNoContent() throws Exception {
        when(staffing.lockProject(PROJECT, OWNER)).thenReturn(Optional.of(1));
        when(staffing.remove(PROJECT, JARI)).thenReturn(true);

        mvc.perform(as(delete(MEMBER, PROJECT, JARI), OWNER, "MANAGER"))
                .andExpect(status().isNoContent())
                .andExpect(matchesExport(EXPORT, MEMBER));
    }

    @Test
    void getProject_staffed_returnsNamesAllocationsAndCount() throws Exception {
        Project staffed = new Project(PROJECT, OWNER, OWNED.details(),
                List.of(new Member(JARI, new Allocation(0)), new Member(UUID.randomUUID(), new Allocation(30))));
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(staffed));
        when(employees.find(any())).thenReturn(List.of(PERSON));

        mvc.perform(as(get("/v1/projects/{id}", PROJECT), OWNER, "MANAGER"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, "/v1/projects/{id}"))
                .andExpect(jsonPath("$.memberCount").value(2))
                .andExpect(jsonPath("$.members[0].firstName").value("Jari"))
                .andExpect(jsonPath("$.members[0].lastName").value("Mäkinen"))
                .andExpect(jsonPath("$.members[0].allocation").value(0));
    }

    @Test
    void writeMember_plainUser_returnsForbidden() throws Exception {
        mvc.perform(as(post(MEMBERS, PROJECT), OWNER, "USER").contentType(MediaType.APPLICATION_JSON).content(add(JARI, "10")))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport(EXPORT, MEMBERS));
        mvc.perform(as(patch(MEMBER, PROJECT, JARI), OWNER, "USER").contentType(MediaType.APPLICATION_JSON).content(allocation("10")))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport(EXPORT, MEMBER));
        mvc.perform(as(delete(MEMBER, PROJECT, JARI), OWNER, "USER"))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport(EXPORT, MEMBER));
        mvc.perform(as(post(TEAM, PROJECT), OWNER, "USER").contentType(MediaType.APPLICATION_JSON).content(team(JARI)))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport(EXPORT, TEAM));

        verifyNoInteractions(projects, staffing, employees);
    }

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "ADMIN"})
    void writeMember_projectOfAnotherOwner_returnsNotFound(String role) throws Exception {
        mvc.perform(as(post(MEMBERS, PROJECT), OTHER, role).contentType(MediaType.APPLICATION_JSON).content(add(JARI, "10")))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, MEMBERS));
        mvc.perform(as(patch(MEMBER, PROJECT, JARI), OTHER, role).contentType(MediaType.APPLICATION_JSON).content(allocation("10")))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, MEMBER));
        mvc.perform(as(delete(MEMBER, PROJECT, JARI), OTHER, role))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, MEMBER));
        mvc.perform(as(post(TEAM, PROJECT), OTHER, role).contentType(MediaType.APPLICATION_JSON).content(team(JARI)))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, TEAM));

        verify(staffing, never()).add(any(), any());
        verify(staffing, never()).update(any(), any());
        verify(staffing, never()).remove(any(), any());
        verifyNoInteractions(employees);
    }

    @ParameterizedTest
    @ValueSource(strings = {"-10", "5", "10.5", "110"})
    void writeMember_allocationOffTheSteps_returnsTheInvalidAllocationProblem(String allocation) throws Exception {
        mvc.perform(as(post(MEMBERS, PROJECT), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON)
                        .content(add(JARI, allocation)))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, MEMBERS))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:allocation-invalid"));
        mvc.perform(as(patch(MEMBER, PROJECT, JARI), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON)
                        .content(allocation(allocation)))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, MEMBER))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:allocation-invalid"));

        verifyNoInteractions(staffing, employees);
    }

    @Test
    void addMember_eleventhEmployee_returnsTheProjectFullProblem() throws Exception {
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));
        when(employees.find(List.of(JARI))).thenReturn(List.of(PERSON));
        when(staffing.lockProject(PROJECT, OWNER)).thenReturn(Optional.of(10));

        mvc.perform(as(post(MEMBERS, PROJECT), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(add(JARI, "0")))
                .andExpect(status().isConflict())
                .andExpect(matchesExport(EXPORT, MEMBERS))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:project-full"));
        verify(staffing, never()).add(any(), any());
    }

    @Test
    void addMember_samePersonTwice_returnsTheAlreadyInProjectProblem() throws Exception {
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));
        when(employees.find(List.of(JARI))).thenReturn(List.of(PERSON));
        when(staffing.lockProject(PROJECT, OWNER)).thenReturn(Optional.of(1));
        when(staffing.isMember(PROJECT, JARI)).thenReturn(true);

        mvc.perform(as(post(MEMBERS, PROJECT), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(add(JARI, "10")))
                .andExpect(status().isConflict())
                .andExpect(matchesExport(EXPORT, MEMBERS))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:employee-already-in-project"));
    }

    @Test
    void addMember_unknownEmployee_returnsTheUnknownEmployeeProblem() throws Exception {
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));
        when(employees.find(List.of(JARI))).thenReturn(List.of());

        mvc.perform(as(post(MEMBERS, PROJECT), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(add(JARI, "10")))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, MEMBERS))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:employee-unknown"));
        verifyNoInteractions(staffing);
    }

    @Test
    void addMember_employeeServiceDown_returnsRetryableFailureAndTouchesNoMembership() throws Exception {
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));
        when(employees.find(List.of(JARI))).thenThrow(new ServiceUnavailableException("employee-service is down"));

        mvc.perform(as(post(MEMBERS, PROJECT), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(add(JARI, "10")))
                .andExpect(status().isServiceUnavailable())
                .andExpect(matchesExport(EXPORT, MEMBERS));
        verifyNoInteractions(staffing);
    }

    @Test
    void writeMember_overHundredTogether_returnsTheCapacityProblemAndWritesNothing() throws Exception {
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));
        when(employees.find(List.of(JARI))).thenReturn(List.of(PERSON));
        when(staffing.lockProject(PROJECT, OWNER)).thenReturn(Optional.of(1));
        when(staffing.isMember(PROJECT, JARI)).thenReturn(false, true);
        when(staffing.allocatedElsewhere(JARI, PROJECT)).thenReturn(80);

        mvc.perform(as(post(MEMBERS, PROJECT), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(add(JARI, "30")))
                .andExpect(status().isConflict())
                .andExpect(matchesExport(EXPORT, MEMBERS))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:allocation-capacity-exceeded"));
        mvc.perform(as(patch(MEMBER, PROJECT, JARI), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(allocation("30")))
                .andExpect(status().isConflict())
                .andExpect(matchesExport(EXPORT, MEMBER))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:allocation-capacity-exceeded"));

        verify(staffing, never()).add(any(), any());
        verify(staffing, never()).update(any(), any());
    }

    @Test
    void addTeam_owner_createsEveryMembership() throws Exception {
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));
        when(employees.find(any())).thenReturn(List.of(PERSON, new Person(SARI, "Sari", "Niemi")));
        when(staffing.lockProject(PROJECT, OWNER)).thenReturn(Optional.of(0));

        mvc.perform(as(post(TEAM, PROJECT), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON)
                        .content(team(JARI, SARI)))
                .andExpect(status().isCreated())
                .andExpect(matchesExport(EXPORT, TEAM))
                .andExpect(jsonPath("$[0].employeeId").value(JARI.toString()))
                .andExpect(jsonPath("$[1].employeeId").value(SARI.toString()));
    }

    @Test
    void addTeam_someoneRefused_namesEachPersonAndWhy() throws Exception {
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));
        when(employees.find(any())).thenReturn(List.of(PERSON, new Person(SARI, "Sari", "Niemi")));
        when(staffing.lockProject(PROJECT, OWNER)).thenReturn(Optional.of(1));
        when(staffing.isMember(PROJECT, JARI)).thenReturn(true);
        when(staffing.allocatedElsewhere(JARI, PROJECT)).thenReturn(0);
        when(staffing.allocatedElsewhere(SARI, PROJECT)).thenReturn(100);

        mvc.perform(as(post(TEAM, PROJECT), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON)
                        .content(team(JARI, SARI)))
                .andExpect(status().isConflict())
                .andExpect(matchesExport(EXPORT, TEAM))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:team-refused"))
                .andExpect(jsonPath("$.refusals[0].employeeId").value(JARI.toString()))
                .andExpect(jsonPath("$.refusals[0].problem").value("urn:osaan:problem:employee-already-in-project"))
                .andExpect(jsonPath("$.refusals[1].problem").value("urn:osaan:problem:allocation-capacity-exceeded"))
                .andExpect(jsonPath("$.refusals[1].free").value(0));
        verify(staffing, never()).add(any(), any());
    }

    @Test
    void addTeam_samePersonTwice_returnsTheRepeatedPersonProblem() throws Exception {
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));

        mvc.perform(as(post(TEAM, PROJECT), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON)
                        .content(team(JARI, JARI)))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, TEAM))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:team-person-repeated"));
        verifyNoInteractions(staffing, employees);
    }

    @Test
    void addTeam_nobody_returnsBadRequest() throws Exception {
        mvc.perform(as(post(TEAM, PROJECT), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(team()))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, TEAM));
        verifyNoInteractions(staffing, employees);
    }

    @Test
    void addTeam_unknownEmployee_returnsTheUnknownEmployeeProblem() throws Exception {
        when(projects.find(PROJECT, OWNER)).thenReturn(Optional.of(OWNED));
        when(employees.find(any())).thenReturn(List.of(PERSON));

        mvc.perform(as(post(TEAM, PROJECT), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON)
                        .content(team(JARI, SARI)))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, TEAM))
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:employee-unknown"));
        verifyNoInteractions(staffing);
    }

    @Test
    void changeAndRemove_personNotInTheProject_returnNotFound() throws Exception {
        when(staffing.lockProject(PROJECT, OWNER)).thenReturn(Optional.of(0));

        mvc.perform(as(patch(MEMBER, PROJECT, JARI), OWNER, "MANAGER").contentType(MediaType.APPLICATION_JSON).content(allocation("30")))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, MEMBER));
        mvc.perform(as(delete(MEMBER, PROJECT, JARI), OWNER, "MANAGER"))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, MEMBER));
    }

    @Test
    void availability_manager_returnsOnlyWhatIsFree() throws Exception {
        UUID unallocated = UUID.randomUUID();
        when(staffing.allocatedTotals(Set.of(JARI, unallocated))).thenReturn(Map.of(JARI, 70));

        mvc.perform(as(get(AVAILABILITY).param("employeeIds", JARI.toString(), unallocated.toString()), OWNER, "MANAGER"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, AVAILABILITY))
                .andExpect(jsonPath("$[0].employeeId").value(JARI.toString()))
                .andExpect(jsonPath("$[0].free").value(30))
                .andExpect(jsonPath("$[0].*", hasSize(2)))
                .andExpect(jsonPath("$[1].free").value(100));
    }

    @Test
    void availability_plainUser_returnsForbidden() throws Exception {
        mvc.perform(as(get(AVAILABILITY).param("employeeIds", JARI.toString()), OWNER, "USER"))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport(EXPORT, AVAILABILITY));
        verifyNoInteractions(staffing);
    }

    @Test
    void availability_moreThanAHundredEmployees_returnsBadRequest() throws Exception {
        mvc.perform(as(get(AVAILABILITY).param("employeeIds", ids(101)), OWNER, "MANAGER"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, AVAILABILITY));
        verifyNoInteractions(staffing);
    }

    @Test
    void availability_aHundredEmployees_isAnswered() throws Exception {
        mvc.perform(as(get(AVAILABILITY).param("employeeIds", ids(100)), OWNER, "MANAGER"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, AVAILABILITY))
                .andExpect(jsonPath("$", hasSize(100)));
    }

    private static String[] ids(int count) {
        return Stream.generate(UUID::randomUUID).limit(count).map(UUID::toString).toArray(String[]::new);
    }

    private static String add(UUID employee, String allocation) {
        return """
                {"employeeId": "%s", "allocation": %s}
                """.formatted(employee, allocation);
    }

    private static String team(UUID... people) {
        return """
                {"members": [%s]}
                """.formatted(Stream.of(people).map(person -> add(person, "10")).collect(Collectors.joining(",")));
    }

    private static String allocation(String allocation) {
        return """
                {"allocation": %s}
                """.formatted(allocation);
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
