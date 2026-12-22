package com.github.miguelsombrero.osaan.project_service.application;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.project_service.domain.Demand;
import com.github.miguelsombrero.osaan.project_service.domain.DemandRepository;
import com.github.miguelsombrero.osaan.project_service.domain.DemandTerms;
import com.github.miguelsombrero.osaan.project_service.domain.StaffingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Locks the project before it reads the demands it checks, so that two additions to one project take
 * turns. The skill-catalog-service call is made before, never inside.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class DemandAdding {

    private final StaffingRepository projectLocks;
    private final DemandRepository repository;

    public Demand add(UUID projectId, String ownerSubject, DemandTerms terms) {
        projectLocks.lockProject(projectId, ownerSubject)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        Demand.requireRoomFor(repository.findByProject(projectId), terms);
        Demand demand = new Demand(UUID.randomUUID(), terms);
        repository.add(projectId, demand);
        return demand;
    }
}
