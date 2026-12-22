package com.github.miguelsombrero.osaan.project_service.domain;

import java.util.List;
import java.util.UUID;

/**
 * The demands of projects. It does not check who owns the project: the caller does, and holds
 * {@link StaffingRepository#lockProject} across a read and the {@link #add} that depends on it.
 */
public interface DemandRepository {

    /** Oldest first. */
    List<Demand> findByProject(UUID projectId);

    void add(UUID projectId, Demand demand);

    boolean remove(UUID projectId, UUID demandId);
}
