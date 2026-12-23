package com.github.miguelsombrero.osaan.project_service.application;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.project_service.domain.Demand;
import com.github.miguelsombrero.osaan.project_service.domain.DemandChangedException;
import com.github.miguelsombrero.osaan.project_service.domain.DemandRepository;
import com.github.miguelsombrero.osaan.project_service.domain.DemandTerms;
import com.github.miguelsombrero.osaan.project_service.domain.StaffingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Locks the project before it replaces the demand, so that two saves to one project take turns. Calls to other services
 * are made before, never inside.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class DemandSaving {

    private final StaffingRepository projectLocks;
    private final DemandRepository repository;

    public Demand save(UUID projectId, String ownerSubject, DemandTerms terms) {
        projectLocks.lockProject(projectId, ownerSubject)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        Demand demand = new Demand(UUID.randomUUID(), terms);
        repository.save(projectId, demand);
        return demand;
    }

    /** Replaces the demand only while it is still the one that was read, and the person still a member. */
    public Demand narrow(UUID projectId, String ownerSubject, UUID demandId, UUID employeeId, DemandTerms terms) {
        projectLocks.lockProject(projectId, ownerSubject)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        if (!projectLocks.isMember(projectId, employeeId)) {
            throw new ResourceNotFoundException("The employee is not in the project");
        }
        if (repository.find(projectId).filter(current -> current.id().equals(demandId)).isEmpty()) {
            throw new DemandChangedException();
        }
        Demand demand = new Demand(UUID.randomUUID(), terms);
        repository.save(projectId, demand);
        return demand;
    }
}
