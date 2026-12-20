package com.github.miguelsombrero.osaan.project_service.application;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.project_service.domain.Allocation;
import com.github.miguelsombrero.osaan.project_service.domain.EmployeeAlreadyInProjectException;
import com.github.miguelsombrero.osaan.project_service.domain.Member;
import com.github.miguelsombrero.osaan.project_service.domain.Project;
import com.github.miguelsombrero.osaan.project_service.domain.StaffingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Each write runs in one transaction that locks the project, then the person, and only then reads
 * the numbers it checks: two writes for the same person, or for the same project, take turns, so the
 * second sees what the first committed. The employee-service call is made before, never inside.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class ProjectStaffing {

    private final StaffingRepository repository;

    public Member add(UUID projectId, String ownerSubject, UUID employeeId, Allocation allocation) {
        int count = lockProject(projectId, ownerSubject);
        repository.lockEmployee(employeeId);
        if (repository.isMember(projectId, employeeId)) {
            throw new EmployeeAlreadyInProjectException();
        }
        Project.requireRoomForAnother(count);
        allocation.requireRoom(repository.allocatedElsewhere(employeeId, projectId));
        Member member = new Member(employeeId, allocation);
        repository.add(projectId, member);
        return member;
    }

    public Member change(UUID projectId, String ownerSubject, UUID employeeId, Allocation allocation) {
        lockProject(projectId, ownerSubject);
        repository.lockEmployee(employeeId);
        if (!repository.isMember(projectId, employeeId)) {
            throw notInProject();
        }
        allocation.requireRoom(repository.allocatedElsewhere(employeeId, projectId));
        Member member = new Member(employeeId, allocation);
        repository.update(projectId, member);
        return member;
    }

    public void remove(UUID projectId, String ownerSubject, UUID employeeId) {
        lockProject(projectId, ownerSubject);
        if (!repository.remove(projectId, employeeId)) {
            throw notInProject();
        }
    }

    @Transactional(readOnly = true)
    public List<Availability> availability(Collection<UUID> employeeIds) {
        Collection<UUID> distinct = new LinkedHashSet<>(employeeIds);
        Map<UUID, Integer> allocated = repository.allocatedTotals(distinct);
        return distinct.stream()
                .map(employee -> new Availability(employee, Allocation.FULL - allocated.getOrDefault(employee, 0)))
                .toList();
    }

    private int lockProject(UUID projectId, String ownerSubject) {
        return repository.lockProject(projectId, ownerSubject)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
    }

    private static ResourceNotFoundException notInProject() {
        return new ResourceNotFoundException("The employee is not in the project");
    }
}
