package com.github.miguelsombrero.osaan.project_service.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProjectRepository {

    Project create(String ownerSubject, ProjectDetails details);

    List<Project> findByOwner(String ownerSubject);

    Optional<Project> find(UUID id, String ownerSubject);

    Optional<Project> update(UUID id, String ownerSubject, ProjectDetails details);

    /** Deleting a project releases the allocations of its people. */
    boolean delete(UUID id, String ownerSubject);
}
