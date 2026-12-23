package com.github.miguelsombrero.osaan.project_service.domain;

import java.util.Optional;
import java.util.UUID;

/**
 * The demands of projects. It does not check who owns the project: the caller does, and holds
 * {@link StaffingRepository#lockProject} across a read and the {@link #save} that depends on it.
 */
public interface DemandRepository {

    Optional<Demand> find(UUID projectId);

    /** Replaces the project's demand. */
    void save(UUID projectId, Demand demand);

    boolean remove(UUID projectId);

    /** Removes the demand only while it is still the project's. */
    void remove(UUID projectId, UUID demandId);
}
