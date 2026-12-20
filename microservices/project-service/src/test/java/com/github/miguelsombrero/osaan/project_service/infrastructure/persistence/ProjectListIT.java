package com.github.miguelsombrero.osaan.project_service.infrastructure.persistence;

import com.github.miguelsombrero.osaan.project_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.project_service.api.dto.MemberResponse;
import com.github.miguelsombrero.osaan.project_service.api.dto.ProjectResponse;
import com.github.miguelsombrero.osaan.project_service.application.EmployeeDirectory;
import com.github.miguelsombrero.osaan.project_service.application.Person;
import com.github.miguelsombrero.osaan.project_service.application.ProjectService;
import com.github.miguelsombrero.osaan.project_service.application.StaffedProject;
import com.github.miguelsombrero.osaan.project_service.domain.Allocation;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectDetails;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@SpringBootTest(properties = "spring.security.oauth2.resourceserver.jwt.issuer-uri=https://keycloak.dev.test/realms/osaan")
@Import(TestcontainersConfiguration.class)
class ProjectListIT {

    @Autowired
    private ProjectService projects;

    @MockitoBean
    private EmployeeDirectory employees;

    @Test
    void list_emptyAndStaffedProjects_reportEveryMemberFromOneEmployeeLookup() {
        String owner = UUID.randomUUID().toString();
        UUID jari = UUID.randomUUID();
        UUID kaisa = UUID.randomUUID();
        UUID timo = UUID.randomUUID();
        UUID empty = projects.create(owner, new ProjectDetails("Empty", null)).project().id();
        UUID first = projects.create(owner, new ProjectDetails("First", null)).project().id();
        UUID second = projects.create(owner, new ProjectDetails("Second", null)).project().id();
        projects.create(UUID.randomUUID().toString(), new ProjectDetails("Someone else's", null));
        when(employees.find(any())).thenReturn(List.of(new Person(jari, "Jari", "Mäkinen"), new Person(kaisa, "Kaisa", "Hautamäki"),
                new Person(timo, "Timo", "Heikkinen")));
        addMember(owner, first, jari, 0);
        addMember(owner, first, kaisa, 80);
        addMember(owner, second, kaisa, 20);
        addMember(owner, second, timo, 50);

        clearInvocations(employees);

        List<StaffedProject> listed = projects.list(owner);

        assertThat(listed).hasSize(3);
        List<ProjectResponse> responses = listed.stream().map(ProjectResponse::from).toList();
        assertThat(responses).extracting(ProjectResponse::memberCount).containsExactlyInAnyOrder(0, 2, 2);
        assertThat(responses.stream().filter(response -> response.id().equals(first)).findFirst().orElseThrow().members())
                .extracting(MemberResponse::firstName, MemberResponse::allocation)
                .containsExactlyInAnyOrder(tuple("Jari", 0), tuple("Kaisa", 80));
        assertThat(responses.stream().filter(response -> response.id().equals(second)).findFirst().orElseThrow().members())
                .extracting(MemberResponse::firstName, MemberResponse::lastName, MemberResponse::allocation)
                .containsExactlyInAnyOrder(tuple("Kaisa", "Hautamäki", 20), tuple("Timo", "Heikkinen", 50));
        assertThat(membersOf(listed, empty)).isEmpty();
        assertThat(membersOf(listed, first)).containsExactlyInAnyOrder(jari + ":0", kaisa + ":80");
        assertThat(membersOf(listed, second)).containsExactlyInAnyOrder(kaisa + ":20", timo + ":50");
        ArgumentCaptor<Collection<UUID>> asked = ArgumentCaptor.captor();
        verify(employees).find(asked.capture());
        assertThat(asked.getValue()).containsExactlyInAnyOrder(jari, kaisa, timo);
    }

    @Test
    void list_noProjectHasPeople_asksNobody() {
        String owner = UUID.randomUUID().toString();
        projects.create(owner, new ProjectDetails("Empty", null));

        assertThat(projects.list(owner)).hasSize(1);
        verify(employees, never()).find(any());
    }

    private void addMember(String owner, UUID project, UUID employee, int percent) {
        projects.addMember(project, owner, employee, new Allocation(percent));
    }

    private static List<String> membersOf(List<StaffedProject> listed, UUID project) {
        return listed.stream().filter(staffed -> staffed.project().id().equals(project)).findFirst().orElseThrow()
                .project().members().stream().map(member -> member.employeeId() + ":" + member.allocation().percent())
                .toList();
    }
}
