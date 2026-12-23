package com.github.miguelsombrero.osaan.project_service.application;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.project_service.domain.Allocation;
import com.github.miguelsombrero.osaan.project_service.domain.Member;
import com.github.miguelsombrero.osaan.project_service.domain.Project;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectDetails;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import com.github.miguelsombrero.osaan.project_service.domain.RepeatedPersonException;
import com.github.miguelsombrero.osaan.project_service.domain.UnknownEmployeeException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ProjectService {

    private final ProjectRepository repository;
    private final ProjectStaffing staffing;
    private final EmployeeDirectory employees;

    public StaffedProject create(String ownerSubject, ProjectDetails details) {
        return staffed(List.of(repository.create(ownerSubject, details))).getFirst();
    }

    /** The names of everyone in every project come from one lookup, not one per project. */
    public List<StaffedProject> list(String ownerSubject) {
        return staffed(repository.findByOwner(ownerSubject));
    }

    public StaffedProject get(UUID id, String ownerSubject) {
        return staffed(List.of(find(id, ownerSubject))).getFirst();
    }

    public StaffedProject edit(UUID id, String ownerSubject, ProjectDetails details) {
        Project project = repository.update(id, ownerSubject, details).orElseThrow(ProjectService::notFound);
        return staffed(List.of(project)).getFirst();
    }

    public void delete(UUID id, String ownerSubject) {
        if (!repository.delete(id, ownerSubject)) {
            throw notFound();
        }
    }

    /** Checks the project and the employee before any lock is taken: an employee-service outage changes nothing. */
    public Member addMember(UUID projectId, String ownerSubject, UUID employeeId, Allocation allocation) {
        find(projectId, ownerSubject);
        if (employees.find(List.of(employeeId)).isEmpty()) {
            throw new UnknownEmployeeException();
        }
        return staffing.add(projectId, ownerSubject, employeeId, allocation);
    }

    /** As {@link #addMember}: everyone is checked against employee-service before any lock is taken. */
    public List<Member> addTeam(UUID projectId, String ownerSubject, List<Member> team) {
        find(projectId, ownerSubject);
        Set<UUID> ids = team.stream().map(Member::employeeId).collect(Collectors.toSet());
        if (ids.size() < team.size()) {
            throw new RepeatedPersonException();
        }
        if (employees.find(ids).stream().map(Person::id).distinct().count() < ids.size()) {
            throw new UnknownEmployeeException();
        }
        return staffing.addTeam(projectId, ownerSubject, team);
    }

    public Member changeAllocation(UUID projectId, String ownerSubject, UUID employeeId, Allocation allocation) {
        return staffing.change(projectId, ownerSubject, employeeId, allocation);
    }

    public void removeMember(UUID projectId, String ownerSubject, UUID employeeId) {
        staffing.remove(projectId, ownerSubject, employeeId);
    }

    public List<Availability> availability(Collection<UUID> employeeIds) {
        return staffing.availability(employeeIds);
    }

    private Project find(UUID id, String ownerSubject) {
        return repository.find(id, ownerSubject).orElseThrow(ProjectService::notFound);
    }

    private List<StaffedProject> staffed(List<Project> projects) {
        Set<UUID> ids = projects.stream().flatMap(project -> project.members().stream())
                .map(Member::employeeId).collect(Collectors.toSet());
        Map<UUID, Person> people = ids.isEmpty() ? Map.of()
                : employees.find(ids).stream().collect(Collectors.toMap(Person::id, Function.identity(), (a, b) -> a));
        return projects.stream().map(project -> new StaffedProject(project, people)).toList();
    }

    private static ResourceNotFoundException notFound() {
        return new ResourceNotFoundException("Project not found");
    }
}
