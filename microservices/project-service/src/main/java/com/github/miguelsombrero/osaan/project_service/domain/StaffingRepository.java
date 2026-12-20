package com.github.miguelsombrero.osaan.project_service.domain;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * The people of projects. The caller holds one transaction across a write, so that the locks last
 * until it commits: first {@link #lockProject}, then {@link #lockEmployee}, in that order.
 */
public interface StaffingRepository {

    /** Locks the project and returns its member count, or nothing when the owner has no such project. */
    Optional<Integer> lockProject(UUID projectId, String ownerSubject);

    /** Serializes every change to this person's allocations, whatever the project, until the transaction ends. */
    void lockEmployee(UUID employeeId);

    boolean isMember(UUID projectId, UUID employeeId);

    /** The person's allocations over all projects but this one. */
    int allocatedElsewhere(UUID employeeId, UUID projectId);

    void add(UUID projectId, Member member);

    void update(UUID projectId, Member member);

    boolean remove(UUID projectId, UUID employeeId);

    /** The allocations over all projects of each person, 0 for one in none. */
    Map<UUID, Integer> allocatedTotals(Collection<UUID> employeeIds);
}
