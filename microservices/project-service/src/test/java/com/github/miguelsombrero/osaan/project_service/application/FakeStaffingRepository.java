package com.github.miguelsombrero.osaan.project_service.application;

import com.github.miguelsombrero.osaan.project_service.domain.Member;
import com.github.miguelsombrero.osaan.project_service.domain.StaffingRepository;

import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Keeps what the SQL keeps, so that the rules of ProjectStaffing can be read over several projects. */
class FakeStaffingRepository implements StaffingRepository {

    private final Map<UUID, String> owners = new HashMap<>();
    private final Map<UUID, Map<UUID, Integer>> members = new HashMap<>();

    UUID project(String owner) {
        UUID id = UUID.randomUUID();
        owners.put(id, owner);
        members.put(id, new LinkedHashMap<>());
        return id;
    }

    int allocationOf(UUID project, UUID employee) {
        return members.get(project).get(employee);
    }

    @Override
    public Optional<Integer> lockProject(UUID projectId, String ownerSubject) {
        return Optional.ofNullable(owners.get(projectId)).filter(ownerSubject::equals)
                .map(owner -> members.get(projectId).size());
    }

    @Override
    public void lockEmployee(UUID employeeId) {
    }

    @Override
    public boolean isMember(UUID projectId, UUID employeeId) {
        return members.get(projectId).containsKey(employeeId);
    }

    @Override
    public int allocatedElsewhere(UUID employeeId, UUID projectId) {
        return members.entrySet().stream()
                .filter(project -> !project.getKey().equals(projectId))
                .mapToInt(project -> project.getValue().getOrDefault(employeeId, 0)).sum();
    }

    @Override
    public void add(UUID projectId, Member member) {
        members.get(projectId).put(member.employeeId(), member.allocation().percent());
    }

    @Override
    public void update(UUID projectId, Member member) {
        members.get(projectId).put(member.employeeId(), member.allocation().percent());
    }

    @Override
    public boolean remove(UUID projectId, UUID employeeId) {
        return members.get(projectId).remove(employeeId) != null;
    }

    @Override
    public Map<UUID, Integer> allocatedTotals(Collection<UUID> employeeIds) {
        Map<UUID, Integer> totals = new HashMap<>();
        employeeIds.forEach(employee -> totals.put(employee, allocatedElsewhere(employee, null)));
        return totals;
    }
}
